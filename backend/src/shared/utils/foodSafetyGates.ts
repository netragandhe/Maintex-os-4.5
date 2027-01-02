import { pool } from "../../config/database.js";
import { BusinessRuleError, ConflictError } from "../errors/AppError.js";
import { isValidUuid } from "./tenantContext.js";

/**
 * R21: Sanitation Clearance Gate.
 * Blocks production start, recipe execution, and step processing whenever the line (or batch)
 * has a failed latest Pre-Op clearance, unresolved failed Pre-Op checklist items, or a
 * FAILED/BLOCKED sanitation status in line_readiness.
 */
export async function assertLineSanitationClear(
  tenantId: string,
  opts: {
    lineId?: string | null;
    lineName?: string | null;
    lineCode?: string | null;
    batchId?: string | null;
  }
): Promise<void> {
  if (!isValidUuid(tenantId)) return;

  let lineId = opts.lineId && isValidUuid(opts.lineId) ? opts.lineId : null;
  let lineName = opts.lineName ? String(opts.lineName).trim() : null;
  let lineCode = opts.lineCode ? String(opts.lineCode).trim() : null;

  // Resolve line metadata from production_lines if only lineId or batchId was supplied
  if (!lineId && opts.batchId && isValidUuid(opts.batchId)) {
    const bRes = await pool.query(
      `SELECT po.line_id
         FROM public.batches b
         JOIN public.production_orders po ON po.id = b.production_order_id
        WHERE b.tenant_id = $1::uuid AND b.id = $2::uuid
        LIMIT 1`,
      [tenantId, opts.batchId]
    );
    if (bRes.rows[0]?.line_id && isValidUuid(bRes.rows[0].line_id)) {
      lineId = bRes.rows[0].line_id;
    }
  }

  if (lineId && (!lineName || !lineCode)) {
    const lRes = await pool.query(
      `SELECT name, code FROM public.production_lines WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
      [tenantId, lineId]
    );
    if (lRes.rows[0]) {
      lineName = lineName || lRes.rows[0].name || null;
      lineCode = lineCode || lRes.rows[0].code || null;
    }
  }

  if (!lineId && !lineName && !lineCode && !opts.batchId) {
    return;
  }

  // 1. Check latest PRE-OP-CLEARANCE in ccp_checks for this line or batch
  const latestPreOpRes = await pool.query(
    `SELECT status, line_name, checked_at
       FROM public.ccp_checks
      WHERE tenant_id = $1::uuid
        AND ccp_code = 'PRE-OP-CLEARANCE'
        AND (
          ($2::uuid IS NOT NULL AND line_id = $2::uuid)
          OR ($3::text IS NOT NULL AND LOWER(COALESCE(line_name, '')) = LOWER($3::text))
          OR ($4::uuid IS NOT NULL AND batch_id = $4::uuid)
        )
      ORDER BY checked_at DESC
      LIMIT 1`,
    [tenantId, lineId, lineName, opts.batchId && isValidUuid(opts.batchId) ? opts.batchId : null]
  );

  if (latestPreOpRes.rows[0] && String(latestPreOpRes.rows[0].status || "").toUpperCase() === "FAIL") {
    throw new BusinessRuleError(
      `Sanitation clearance blocked (R21): latest Pre-Op startup inspection for ${lineName || latestPreOpRes.rows[0].line_name || "this line"} FAILED. Complete re-sanitation and pass Pre-Op clearance before starting production.`
    );
  }

  // 2. Check unresolved failed items in preop_checks for this line (or batch)
  const failedItemsRes = await pool.query(
    `SELECT id, name, line_name
       FROM public.preop_checks
      WHERE tenant_id = $1::uuid
        AND passed = false
        AND (
          ($2::uuid IS NOT NULL AND line_id = $2::uuid)
          OR ($3::text IS NOT NULL AND LOWER(COALESCE(line_name, '')) = LOWER($3::text))
          OR ($4::uuid IS NOT NULL AND batch_id = $4::uuid)
        )
      LIMIT 1`,
    [tenantId, lineId, lineName, opts.batchId && isValidUuid(opts.batchId) ? opts.batchId : null]
  );

  if (failedItemsRes.rows[0]) {
    throw new BusinessRuleError(
      `Sanitation clearance blocked (R21): failed Pre-Op inspection item '${failedItemsRes.rows[0].name}' on ${lineName || failedItemsRes.rows[0].line_name || "line"} must be cleared before starting production.`
    );
  }

  // 3. Check line_readiness table for FAILED/BLOCKED sanitation or status
  if (lineName || lineCode) {
    const lrRes = await pool.query(
      `SELECT line, line_code, sanitation, status
         FROM public.line_readiness
        WHERE tenant_id = $1::uuid
          AND (
            ($2::text IS NOT NULL AND LOWER(line_code) = LOWER($2::text))
            OR ($3::text IS NOT NULL AND LOWER(line) = LOWER($3::text))
          )
        LIMIT 1`,
      [tenantId, lineCode, lineName]
    );
    const lr = lrRes.rows[0];
    if (lr) {
      const san = String(lr.sanitation || "").toUpperCase();
      const st = String(lr.status || "").toUpperCase();
      if (san === "FAILED" || san === "BLOCKED" || st === "BLOCKED") {
        throw new BusinessRuleError(
          `Sanitation clearance blocked (R21): line '${lr.line}' sanitation status is ${san || st}. Authorized QA clearance is required before starting production.`
        );
      }
    }
  }
}

/**
 * R25 / R32: Held / Quarantined Lot Gate.
 * Blocks transfer, staging, packaging, consumption, or dispatch of any lot that is
 * quarantined/on-hold or linked to an active quality_holds record.
 */
export async function assertLotNotHeldOrBlocked(
  tenantId: string,
  lot: {
    id?: string | null;
    lotNumber: string;
    status?: string | null;
    batchId?: string | null;
    supplierLotNumber?: string | null;
    expiryDate?: Date | string | null;
  },
  operation: string,
  options?: { checkExpiry?: boolean }
): Promise<void> {
  const statusUpper = String(lot.status || "").trim().toUpperCase().replace(/\s+/g, "_");
  if (["QUARANTINE", "QUARANTINED", "ON_HOLD", "HOLD", "ACTIVE_HOLD", "BLOCKED", "REJECTED", "SCRAPPED", "DESTROYED", "RETURNED_TO_SUPPLIER"].includes(statusUpper)) {
    throw new ConflictError(
      `Cannot ${operation} lot '${lot.lotNumber}': lot status is '${lot.status}' (held/quarantined stock cannot move or be consumed).`
    );
  }

  if (options?.checkExpiry && lot.expiryDate) {
    const exp = new Date(lot.expiryDate);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() <= Date.now()) {
      throw new ConflictError(
        `Cannot ${operation} lot '${lot.lotNumber}': lot expired on ${exp.toISOString().slice(0, 10)}.`
      );
    }
  }

  if (!isValidUuid(tenantId)) return;

  const refs = Array.from(
    new Set(
      [lot.lotNumber, lot.supplierLotNumber]
        .map((v) => String(v || "").trim())
        .filter(Boolean)
    )
  );
  const batchId = lot.batchId && isValidUuid(lot.batchId) ? lot.batchId : null;

  if (refs.length === 0 && !batchId) return;

  const holdRes = await pool.query(
    `SELECT hold_id, status, reason
       FROM public.quality_holds
      WHERE tenant_id = $1::uuid
        AND UPPER(COALESCE(status, '')) NOT IN ('RELEASED', 'DESTROYED', 'CLOSED')
        AND (
          ($2::uuid IS NOT NULL AND batch_id = $2::uuid)
          OR lot_number = ANY($3::text[])
          OR batch = ANY($3::text[])
        )
      LIMIT 1`,
    [tenantId, batchId, refs]
  );

  if (holdRes.rows[0]) {
    const h = holdRes.rows[0];
    throw new ConflictError(
      `Cannot ${operation} lot '${lot.lotNumber}': active quality hold ${h.hold_id || "(active)"} (${h.reason || "QA Hold"}) blocks movement/consumption until released by QA.`
    );
  }
}
