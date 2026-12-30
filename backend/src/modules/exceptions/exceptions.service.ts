import { pool } from "../../config/database.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../shared/errors/AppError.js";
import { logAuditTrail } from "../../middleware/auditContext.js";

const isValidUuid = (id: any): boolean =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

const ASSIGN_EXCEPTION_ROLES = new Set([
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
  "plant_manager", "supervisor", "maintenance", "line_lead",
]);

const RESOLVE_EXCEPTION_ROLES = new Set([
  "admin", "company_admin", "system_admin", "super_admin", "master_admin",
  "plant_manager", "supervisor", "maintenance",
]);

export class ExceptionsService {
  async listExceptions(tenantId?: string, plantId?: string, severity?: string, category?: string) {
    if (!tenantId || !isValidUuid(tenantId)) return [];
    const client = await pool.connect();
    try {
      let query = `
        SELECT pe.id, pe.title, pe.severity, pe.category, pe.stage,
               pe.plant_id as "plantId",
               pe.asset_or_order as "assetOrOrder", 
               pe.impact_description as "impactDescription",
               pe.owner, pe.escalation_level as "escalationLevel",
               pe.status, pe.resolution_notes as "resolutionNotes",
               pe.resolved_at as "resolvedAt", pe.created_at as "createdAt",
               pe.work_order_id as "workOrderId",
               wo.wo_number as "workOrderNumber",
               wo.status as "workOrderStatus"
        FROM pm_exceptions pe
        LEFT JOIN public.work_orders wo
          ON wo.id = pe.work_order_id AND wo.tenant_id = pe.tenant_id
        WHERE pe.tenant_id = $1::uuid
      `;
      const params: any[] = [tenantId];

      if (plantId && isValidUuid(plantId) && plantId !== 'ALL') {
        params.push(plantId);
        query += ` AND pe.plant_id = $${params.length}`;
      }
      if (severity && severity !== 'ALL') {
        params.push(severity);
        query += ` AND pe.severity = $${params.length}`;
      }
      if (category && category !== 'ALL') {
        params.push(category);
        query += ` AND pe.category = $${params.length}`;
      }

      query += ` ORDER BY CASE WHEN pe.status != 'Resolved' THEN 0 ELSE 1 END, pe.created_at DESC;`;

      const res = await client.query(query, params);
      const assetRes = await client.query(`SELECT id::text as id, name FROM assets WHERE tenant_id = $1::uuid;`, [tenantId]);
      const assetNameMap = new Map<string, string>();
      for (const a of assetRes.rows) {
        assetNameMap.set(a.id, a.name);
      }

      return res.rows.map((e: any) => {
        let title = e.title || '';
        let assetOrOrder = e.assetOrOrder || '';
        if (assetOrOrder && assetNameMap.has(assetOrOrder)) {
          assetOrOrder = assetNameMap.get(assetOrOrder)!;
        }
        const uuidMatch = title.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        if (uuidMatch && assetNameMap.has(uuidMatch[0])) {
          title = title.replace(uuidMatch[0], assetNameMap.get(uuidMatch[0])!);
        }
        return {
          ...e,
          title,
          assetOrOrder: assetOrOrder || 'N/A',
        };
      });
    } finally {
      client.release();
    }
  }

  async getException(id: string, tenantId?: string) {
    if (!tenantId || !isValidUuid(tenantId)) return undefined;
    const client = await pool.connect();
    try {
      const res = await client.query(`
        SELECT pe.id, pe.title, pe.severity, pe.category, pe.stage,
               pe.plant_id as "plantId",
               pe.asset_or_order as "assetOrOrder", 
               pe.impact_description as "impactDescription",
               pe.owner, pe.escalation_level as "escalationLevel",
               pe.status, pe.resolution_notes as "resolutionNotes",
               pe.resolved_at as "resolvedAt", pe.created_at as "createdAt",
               pe.work_order_id as "workOrderId",
               wo.wo_number as "workOrderNumber",
               wo.status as "workOrderStatus"
        FROM pm_exceptions pe
        LEFT JOIN public.work_orders wo
          ON wo.id = pe.work_order_id AND wo.tenant_id = pe.tenant_id
        WHERE pe.id = $1 AND pe.tenant_id = $2::uuid;
      `, [id, tenantId]);
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async createException(input: {
    tenantId?: string;
    title: string;
    severity: string;
    category: string;
    stage?: string;
    assetOrOrder?: string;
    impactDescription: string;
    owner?: string;
    escalationLevel?: string;
    plantId?: string;
    actorUserId?: string;
    ipAddress?: string;
  }) {
    const client = await pool.connect();
    try {
      const maxRes = await client.query(
        `SELECT COALESCE(MAX(CAST(SUBSTRING(id FROM 'EX-2026-([0-9]+)') AS INTEGER)), 100) + 1 as next_num
         FROM pm_exceptions
         WHERE id ~ '^EX-2026-[0-9]+$';`
      );
      const newId = `EX-2026-${maxRes.rows[0].next_num}`;
      const resolvedTenantId = input.tenantId && isValidUuid(input.tenantId) ? input.tenantId : null;
      let resolvedPlantId = input.plantId && isValidUuid(input.plantId) ? input.plantId : null;
      if (!resolvedPlantId && resolvedTenantId) {
        const pRes = await client.query(`SELECT id FROM public.plants WHERE tenant_id = $1::uuid ORDER BY created_at ASC LIMIT 1`, [resolvedTenantId]);
        resolvedPlantId = pRes.rows[0]?.id || null;
      }

      const res = await client.query(`
        INSERT INTO pm_exceptions (id, tenant_id, plant_id, title, severity, category, stage, asset_or_order, impact_description, owner, escalation_level, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Active')
        RETURNING id, title, severity, category, stage, plant_id as "plantId", asset_or_order as "assetOrOrder", impact_description as "impactDescription", owner, escalation_level as "escalationLevel", status;
      `, [
        newId,
        resolvedTenantId,
        resolvedPlantId || 'PLT-01',
        input.title,
        input.severity || 'P2',
        input.category || 'Equipment Stoppage',
        input.stage || 'PACKAGING',
        input.assetOrOrder || '',
        input.impactDescription || input.title,
        input.owner || 'Unassigned',
        input.escalationLevel || 'L1 - Shift Supervisor'
      ]);
      if (resolvedTenantId) {
        await logAuditTrail({
          tenantId: resolvedTenantId,
          plantId: resolvedPlantId || undefined,
          userId: input.actorUserId || undefined,
          action: "CREATE_EXCEPTION",
          entityType: "pm_exceptions",
          entityId: newId,
          newValues: res.rows[0],
          ipAddress: input.ipAddress,
        });
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async assignException(
    id: string,
    input: { owner?: string; escalationLevel?: string },
    tenantId?: string,
    actor?: { userId?: string; role?: string; ipAddress?: string }
  ) {
    if (actor?.role && !ASSIGN_EXCEPTION_ROLES.has(String(actor.role).toLowerCase())) {
      throw new ForbiddenError("Your role is not authorized to assign exceptions.");
    }
    const client = await pool.connect();
    try {
      const res = await client.query(`
        UPDATE pm_exceptions
        SET owner = COALESCE($2, owner),
            escalation_level = COALESCE($3, escalation_level),
            status = CASE WHEN UPPER(status) = 'ACTIVE' THEN 'In Review' ELSE status END,
            updated_at = NOW()
        WHERE id = $1 AND tenant_id = $4::uuid
        RETURNING id, plant_id as "plantId", owner, escalation_level as "escalationLevel", status;
      `, [id, input.owner, input.escalationLevel, tenantId || null]);
      if (res.rows.length === 0) throw new NotFoundError(`Exception ${id} not found.`);
      if (tenantId && isValidUuid(tenantId)) {
        await logAuditTrail({
          tenantId,
          plantId: isValidUuid(res.rows[0].plantId) ? res.rows[0].plantId : undefined,
          userId: actor?.userId || undefined,
          action: "ASSIGN_EXCEPTION",
          entityType: "pm_exceptions",
          entityId: id,
          newValues: { owner: res.rows[0].owner, escalationLevel: res.rows[0].escalationLevel, status: res.rows[0].status },
          ipAddress: actor?.ipAddress,
        });
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async resolveException(
    id: string,
    input: { resolutionNotes: string },
    tenantId?: string,
    actor?: { userId?: string; role?: string; ipAddress?: string }
  ) {
    if (actor?.role && !RESOLVE_EXCEPTION_ROLES.has(String(actor.role).toLowerCase())) {
      throw new ForbiddenError("Your role is not authorized to resolve exceptions.");
    }
    const client = await pool.connect();
    try {
      const checkRes = await client.query(`
        SELECT pe.id, pe.plant_id as "plantId", pe.status, pe.work_order_id as "workOrderId",
               wo.wo_number as "woNumber", wo.status as "woStatus"
        FROM public.pm_exceptions pe
        LEFT JOIN public.work_orders wo
          ON wo.id = pe.work_order_id AND wo.tenant_id = pe.tenant_id
        WHERE pe.id = $1 AND pe.tenant_id = $2::uuid
        LIMIT 1
      `, [id, tenantId || null]);
      const existing = checkRes.rows[0];
      if (!existing) throw new NotFoundError(`Exception ${id} not found.`);

      if (existing.workOrderId) {
        const woSt = String(existing.woStatus || "").toUpperCase();
        if (!["COMPLETED", "CLOSED", "CANCELLED"].includes(woSt)) {
          throw new ConflictError(`Complete work order ${existing.woNumber} first.`);
        }
      }

      const res = await client.query(`
        UPDATE pm_exceptions
        SET status = 'Resolved',
            resolution_notes = $2,
            resolved_at = NOW(),
            updated_at = NOW()
        WHERE id = $1 AND tenant_id = $3::uuid
        RETURNING id, plant_id as "plantId", status, resolution_notes as "resolutionNotes", resolved_at as "resolvedAt";
      `, [id, input.resolutionNotes, tenantId || null]);
      if (res.rows.length === 0) throw new NotFoundError(`Exception ${id} not found.`);
      if (tenantId && isValidUuid(tenantId)) {
        await logAuditTrail({
          tenantId,
          plantId: isValidUuid(res.rows[0].plantId) ? res.rows[0].plantId : undefined,
          userId: actor?.userId || undefined,
          action: "RESOLVE_EXCEPTION",
          entityType: "pm_exceptions",
          entityId: id,
          newValues: { status: "Resolved", resolutionNotes: input.resolutionNotes },
          ipAddress: actor?.ipAddress,
        });
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }
}

export const exceptionsService = new ExceptionsService();
