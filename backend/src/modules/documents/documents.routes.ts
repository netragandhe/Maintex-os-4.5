import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../../config/database.js";
import { documents } from "../../db/schema/common.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRoles } from "../../middleware/authorize.js";
import { formatSuccess } from "../../shared/utils/responseFormatter.js";

const documentWriteGuard = authorizeRoles([
  "quality", "qa_manager", "qa_lead", "ci_engineer", "supervisor", "plant_manager",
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
        .orderBy(desc(documents.effectiveDate));
      return reply.send(formatSuccess(rows));
    }
  );

  fastify.post(
    "/",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Create Document or SOP Record" } },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = (request as any).user;
      const body = (request.body as any) || {};
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const docCode = (body.docCode || `DOC-${Date.now().toString().slice(-6)}`).trim();
      const title = (body.title || "").trim();
      if (!title) {
        return reply.status(400).send({ success: false, message: "Document title is required" });
      }
      const authorCandidate = user?.userId || user?.id;
      const [created] = await db
        .insert(documents)
        .values({
          tenantId,
          plantId: body.plantId || null,
          docCode,
          title,
          category: body.category || "SOP",
          version: body.version || "v1.0",
          fileUrl: body.fileUrl || null,
          status: body.status || "APPROVED",
          authorId: authorCandidate && /^[0-9a-f-]{36}$/i.test(authorCandidate) ? authorCandidate : null,
        })
        .returning();
      return reply.status(201).send(formatSuccess(created, "Document created"));
    }
  );

  fastify.patch<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Update Document or SOP Record" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const { id } = request.params;
      const body = (request.body as any) || {};
      const updates: Record<string, any> = {};
      if (body.title !== undefined) updates.title = body.title;
      if (body.category !== undefined) updates.category = body.category;
      if (body.version !== undefined) updates.version = body.version;
      if (body.status !== undefined) updates.status = body.status;
      if (body.fileUrl !== undefined) updates.fileUrl = body.fileUrl;

      const [updated] = await db
        .update(documents)
        .set(updates)
        .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
        .returning();
      if (!updated) {
        return reply.status(404).send({ success: false, message: "Document not found" });
      }
      return reply.send(formatSuccess(updated, "Document updated"));
    }
  );

  fastify.delete<{ Params: { id: string } }>(
    "/:id",
    { preHandler: [documentWriteGuard], schema: { tags: ["Documents & SOPs"], summary: "Delete Document or SOP Record" } },
    async (request, reply: FastifyReply) => {
      const user = (request as any).user;
      const tenantId = user?.tenantId;
      if (!tenantId) {
        return reply.status(403).send({ success: false, message: "Tenant context is required" });
      }
      const { id } = request.params;
      const [deleted] = await db
        .delete(documents)
        .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
        .returning();
      if (!deleted) {
        return reply.status(404).send({ success: false, message: "Document not found" });
      }
      return reply.send(formatSuccess(deleted, "Document deleted"));
    }
  );
}
