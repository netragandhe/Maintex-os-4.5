import { pool } from "../../config/database.js";
import { NotFoundError } from "../../shared/errors/AppError.js";

const isValidUuid = (id: any): boolean =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export class ExceptionsService {
  async listExceptions(tenantId?: string, plantId?: string, severity?: string, category?: string) {
    if (!tenantId || !isValidUuid(tenantId)) return [];
    const client = await pool.connect();
    try {
      let query = `
        SELECT pe.id, pe.title, pe.severity, pe.category, pe.stage,
               pe.asset_or_order as "assetOrOrder", 
               pe.impact_description as "impactDescription",
               pe.owner, pe.escalation_level as "escalationLevel",
               pe.status, pe.resolution_notes as "resolutionNotes",
               pe.resolved_at as "resolvedAt", pe.created_at as "createdAt",
               pe.work_order_id as "workOrderId",
               wo.wo_number as "workOrderNumber"
        FROM pm_exceptions pe
        LEFT JOIN public.work_orders wo
          ON wo.id = pe.work_order_id AND wo.tenant_id = pe.tenant_id
        WHERE pe.tenant_id = $1::uuid
      `;
      const params: any[] = [tenantId];

      if (plantId && plantId !== 'ALL' && plantId !== 'PLT-01') {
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
               pe.asset_or_order as "assetOrOrder", 
               pe.impact_description as "impactDescription",
               pe.owner, pe.escalation_level as "escalationLevel",
               pe.status, pe.resolution_notes as "resolutionNotes",
               pe.resolved_at as "resolvedAt", pe.created_at as "createdAt",
               pe.work_order_id as "workOrderId",
               wo.wo_number as "workOrderNumber"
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

      const res = await client.query(`
        INSERT INTO pm_exceptions (id, tenant_id, plant_id, title, severity, category, stage, asset_or_order, impact_description, owner, escalation_level, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Active')
        RETURNING id, title, severity, category, stage, asset_or_order as "assetOrOrder", impact_description as "impactDescription", owner, escalation_level as "escalationLevel", status;
      `, [
        newId,
        resolvedTenantId,
        input.plantId || 'PLT-01',
        input.title,
        input.severity || 'P2',
        input.category || 'Equipment Stoppage',
        input.stage || 'PACKAGING',
        input.assetOrOrder || '',
        input.impactDescription || input.title,
        input.owner || 'Unassigned',
        input.escalationLevel || 'L1 - Shift Supervisor'
      ]);
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async assignException(id: string, input: { owner?: string; escalationLevel?: string }, tenantId?: string) {
    const client = await pool.connect();
    try {
      const res = await client.query(`
        UPDATE pm_exceptions
        SET owner = COALESCE($2, owner),
            escalation_level = COALESCE($3, escalation_level),
            status = CASE WHEN status = 'Active' THEN 'In Review' ELSE status END,
            updated_at = NOW()
        WHERE id = $1 AND ($4::uuid IS NULL OR tenant_id = $4::uuid)
        RETURNING id, owner, escalation_level as "escalationLevel", status;
      `, [id, input.owner, input.escalationLevel, tenantId || null]);
      if (res.rows.length === 0) throw new NotFoundError(`Exception ${id} not found.`);
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async resolveException(id: string, input: { resolutionNotes: string }, tenantId?: string) {
    const client = await pool.connect();
    try {
      const res = await client.query(`
        UPDATE pm_exceptions
        SET status = 'Resolved',
            resolution_notes = $2,
            resolved_at = NOW(),
            updated_at = NOW()
        WHERE id = $1 AND ($3::uuid IS NULL OR tenant_id = $3::uuid)
        RETURNING id, status, resolution_notes as "resolutionNotes", resolved_at as "resolvedAt";
      `, [id, input.resolutionNotes, tenantId || null]);
      if (res.rows.length === 0) throw new NotFoundError(`Exception ${id} not found.`);
      return res.rows[0];
    } finally {
      client.release();
    }
  }
}

export const exceptionsService = new ExceptionsService();
