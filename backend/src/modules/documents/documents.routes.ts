import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq, and, desc, sql } from "drizzle-orm";
import { db } from "../../config/database.js";
import { documents } from "../../db/schema/common.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRoles } from "../../middleware/authorize.js";
import { formatSuccess } from "../../shared/utils/responseFormatter.js";
import { logAuditTrail } from "../../middleware/auditContext.js";
import { isValidUuid } from "../../shared/utils/tenantContext.js";

const documentWriteGuard = authorizeRoles([
  "quality", "qa_manager", "qa_lead", "ci_engineer", "supervisor", "plant_manager",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);

const documentPublishGuard = authorizeRoles([
  "quality", "qa_manager", "qa_lead", "plant_manager",
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
]);

export async function documentsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", authenticate);

  fastify.get(
    "/",
    { schema: { tags: ["Documents & SOPs"], summary: "List Tenant Documents & SOPs" } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const rows = await db
        .select()
        .from(documents)
        .where(eq(documents.tenantId, tenantId))
        .orderBy(desc(documents.revisionNumber), desc(documents.effectiveDate));
      return reply.send(formatSuccess(rows));
    }
  );

  // R07: Retrieve complete immutable revision history for a document code
  fastify.get<{ Params: { docCode: string } }>(
    "/:docCode/history",
    { schema: { tags: ["Documents & SOPs"], summary: "Get Document/SOP Revision History (R07)" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const rows = await db
        .select()
        .from(documents)
        .where(and(eq(documents.tenantId, tenantId), eq(documents.docCode, request.params.docCode)))
        .orderBy(desc(documents.revisionNumber), desc(documents.effectiveDate));
      return reply.send(formatSuccess(rows));
    }
  );

  fastify.post(
    "/",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Create Draft Document or SOP Record (R07)" } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = (request as any).user;
      const body = (request.body as any) || {};
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const docCode = String(body.docCode || `DOC-${Date.now().toString().slice(-6)}`).trim();
      const title = String(body.title || "").trim();
      if (!title) {
        return reply.status(400).send({ success: false, message: "Document title is required" });
      }

      // Compute next revision number if docCode already exists
      const existingRevs = await db
        .select({ maxRev: sql<number>`coalesce(max(${documents.revisionNumber}), 0)` })
        .from(documents)
        .where(and(eq(documents.tenantId, tenantId), eq(documents.docCode, docCode)));
      const nextRev = Number(existingRevs[0]?.maxRev || 0) + 1;

      const requestedStatus = String(body.status || "DRAFT").trim().toUpperCase();
      const allowedInitial = ["DRAFT", "REVIEW"].includes(requestedStatus) ? requestedStatus : "DRAFT";
      const authorCandidate = user?.userId || user?.id;

      const [created] = await db
        .insert(documents)
        .values({
          tenantId,
          plantId: isValidUuid(body.plantId) ? body.plantId : null,
          docCode,
          title,
          category: body.category || "SOP",
          version: body.version || `v${nextRev}.0`,
          revisionNumber: nextRev,
          fileUrl: body.fileUrl || null,
          contentSnapshot: body.contentSnapshot || body.content || null,
          changeReason: body.changeReason || body.reason || "Initial revision",
          status: allowedInitial,
          authorId: authorCandidate && isValidUuid(authorCandidate) ? authorCandidate : null,
        })
        .returning();

      await logAuditTrail({
        tenantId,
        userId: authorCandidate && isValidUuid(authorCandidate) ? authorCandidate : undefined,
        action: "SOP_REVISION_CREATED",
        entityType: "Document",
        entityId: created.id,
        newValues: { docCode: created.docCode, version: created.version, revisionNumber: created.revisionNumber, status: created.status },
      });

      return reply.status(201).send(formatSuccess(created, "Document draft created"));
    }
  );

  // R07: Submit Draft for Review (DRAFT -> REVIEW)
  fastify.post<{ Params: { id: string } }>(
    "/:id/submit-review",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Submit SOP Draft for Review (DRAFT -> REVIEW)" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) return reply.status(403).send({ success: false, message: "Tenant context is required" });

      const [doc] = await db
        .select()
        .from(documents)
        .where(and(eq(documents.id, request.params.id), eq(documents.tenantId, tenantId)))
        .limit(1);
      if (!doc) return reply.status(404).send({ success: false, message: "Document not found" });
      if (String(doc.status).toUpperCase() !== "DRAFT") {
        return reply.status(409).send({ success: false, message: `Only DRAFT documents can be submitted for review (current: ${doc.status}).` });
      }

      const [updated] = await db
        .update(documents)
        .set({ status: "REVIEW" })
        .where(and(eq(documents.id, doc.id), eq(documents.tenantId, tenantId)))
        .returning();

      await logAuditTrail({
        tenantId,
        userId: isValidUuid(user.userId) ? user.userId : undefined,
        action: "SOP_SUBMITTED_FOR_REVIEW",
        entityType: "Document",
        entityId: doc.id,
        oldValues: { status: doc.status },
        newValues: { status: "REVIEW", version: doc.version },
      });

      return reply.send(formatSuccess(updated, "Document submitted for review"));
    }
  );

  // R07: Publish Revision (DRAFT/REVIEW -> PUBLISHED; supersedes prior PUBLISHED revision)
  fastify.post<{ Params: { id: string } }>(
    "/:id/publish",
    { preHandler: [documentPublishGuard], schema: { tags: ["Documents & SOPs"], summary: "Publish SOP Revision & Supersede Prior Version (R07)" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) return reply.status(403).send({ success: false, message: "Tenant context is required" });

      const [doc] = await db
        .select()
        .from(documents)
        .where(and(eq(documents.id, request.params.id), eq(documents.tenantId, tenantId)))
        .limit(1);
      if (!doc) return reply.status(404).send({ success: false, message: "Document not found" });

      const curStatus = String(doc.status).toUpperCase();
      if (!["DRAFT", "REVIEW"].includes(curStatus)) {
        return reply.status(409).send({ success: false, message: `Cannot publish document in status '${doc.status}'.` });
      }

      const publisherId = isValidUuid(user.userId) ? user.userId : null;
      const now = new Date();

      const published = await db.transaction(async (tx) => {
        // Supersede any existing PUBLISHED revision of the same docCode within this tenant
        await tx
          .update(documents)
          .set({ status: "SUPERSEDED", supersededBy: doc.id })
          .where(
            and(
              eq(documents.tenantId, tenantId),
              eq(documents.docCode, doc.docCode),
              eq(documents.status, "PUBLISHED")
            )
          );

        const [pub] = await tx
          .update(documents)
          .set({
            status: "PUBLISHED",
            approvedBy: publisherId,
            publishedBy: publisherId,
            publishedAt: now,
            effectiveDate: now,
          })
          .where(and(eq(documents.id, doc.id), eq(documents.tenantId, tenantId)))
          .returning();
        return pub;
      });

      await logAuditTrail({
        tenantId,
        userId: publisherId || undefined,
        action: "SOP_REVISION_PUBLISHED",
        entityType: "Document",
        entityId: published.id,
        oldValues: { status: curStatus },
        newValues: { status: "PUBLISHED", docCode: published.docCode, version: published.version, revisionNumber: published.revisionNumber, publishedBy: publisherId },
      });

      return reply.send(formatSuccess(published, `Document ${published.docCode} ${published.version} published`));
    }
  );

  // R07: Create a new DRAFT revision from an existing document without mutating historical published copy
  fastify.post<{ Params: { id: string } }>(
    "/:id/revise",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Create New Draft Revision Preserving Published Copy (R07)" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) return reply.status(403).send({ success: false, message: "Tenant context is required" });
      const body = (request.body as any) || {};

      const [source] = await db
        .select()
        .from(documents)
        .where(and(eq(documents.id, request.params.id), eq(documents.tenantId, tenantId)))
        .limit(1);
      if (!source) return reply.status(404).send({ success: false, message: "Source document not found" });

      const existingRevs = await db
        .select({ maxRev: sql<number>`coalesce(max(${documents.revisionNumber}), 0)` })
        .from(documents)
        .where(and(eq(documents.tenantId, tenantId), eq(documents.docCode, source.docCode)));
      const nextRev = Number(existingRevs[0]?.maxRev || source.revisionNumber || 1) + 1;
      const authorId = isValidUuid(user.userId) ? user.userId : null;

      const [revised] = await db
        .insert(documents)
        .values({
          tenantId,
          plantId: source.plantId,
          docCode: source.docCode,
          title: body.title || source.title,
          category: body.category || source.category,
          version: body.version || `v${nextRev}.0`,
          revisionNumber: nextRev,
          fileUrl: body.fileUrl ?? source.fileUrl,
          contentSnapshot: body.contentSnapshot ?? body.content ?? source.contentSnapshot,
          changeReason: body.changeReason || body.reason || `Revision ${nextRev} from ${source.version}`,
          status: "DRAFT",
          authorId,
        })
        .returning();

      await logAuditTrail({
        tenantId,
        userId: authorId || undefined,
        action: "SOP_NEW_REVISION_DRAFTED",
        entityType: "Document",
        entityId: revised.id,
        oldValues: { sourceId: source.id, sourceVersion: source.version },
        newValues: { version: revised.version, revisionNumber: nextRev, changeReason: revised.changeReason },
      });

      return reply.status(201).send(formatSuccess(revised, `Draft revision ${revised.version} created`));
    }
  );

  fastify.patch<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Update Draft/Review Document Record (Blocks Published Overwrite)" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const { id } = request.params;
      const [existing] = await db
        .select()
        .from(documents)
        .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
        .limit(1);
      if (!existing) {
        return reply.status(404).send({ success: false, message: "Document not found" });
      }
      // R07: Published and Superseded documents cannot be silently overwritten
      if (["PUBLISHED", "SUPERSEDED", "APPROVED"].includes(String(existing.status || "").toUpperCase())) {
        return reply.status(409).send({
          success: false,
          message: `Document ${existing.docCode} (${existing.version}) is ${existing.status} and cannot be overwritten. Use /revise to create a new DRAFT revision.`,
        });
      }

      const body = (request.body as any) || {};
      const updates: Record<string, any> = {};
      if (body.title !== undefined) updates.title = body.title;
      if (body.category !== undefined) updates.category = body.category;
      if (body.version !== undefined) updates.version = body.version;
      if (body.fileUrl !== undefined) updates.fileUrl = body.fileUrl;
      if (body.contentSnapshot !== undefined || body.content !== undefined) {
        updates.contentSnapshot = body.contentSnapshot ?? body.content;
      }
      if (body.changeReason !== undefined || body.reason !== undefined) {
        updates.changeReason = body.changeReason ?? body.reason;
      }

      const [updated] = await db
        .update(documents)
        .set(updates)
        .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
        .returning();
      return reply.send(formatSuccess(updated, "Document updated"));
    }
  );

  fastify.delete<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Delete Draft Document Record (Blocks Historical Published Copies)" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const { id } = request.params;
      const [existing] = await db
        .select()
        .from(documents)
        .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
        .limit(1);
      if (!existing) {
        return reply.status(404).send({ success: false, message: "Document not found" });
      }
      if (["PUBLISHED", "SUPERSEDED", "APPROVED"].includes(String(existing.status || "").toUpperCase())) {
        return reply.status(409).send({
          success: false,
          message: `Cannot delete ${existing.status} SOP revision ${existing.docCode} (${existing.version}); historical copies must be preserved.`,
        });
      }
      const [deleted] = await db
        .delete(documents)
        .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
        .returning();
      return reply.send(formatSuccess(deleted, "Draft document deleted"));
    }
  );
}
