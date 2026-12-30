// Regression tests for the calculation-audit fixes (MRP, receiving, forecast scope, OEE, cost,
// QA hold -> release eligibility, mass balance). Synthetic data in the *_test database only.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { pool } from "../src/config/database.js";
import { planningService } from "../src/modules/planning/planning.service.js";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { executiveService } from "../src/modules/executive/executive.service.js";
import { productionService } from "../src/modules/production/production.service.js";
import { computeOeeSince, startOfToday } from "../src/shared/utils/oeeMetrics.js";
import { calculateSafeOEE } from "../src/shared/engines/oeeEngine.js";
import { getIsoWeekInfo, addIsoWeeks, isoWeekStartDate } from "../src/shared/engines/forecastEngine.js";

const TAG = randomUUID().slice(0, 6).toUpperCase();
const id = () => randomUUID();
const T = id(), P1 = id(), P2 = id(), P3 = id(), P4 = id(), U1 = id(), U2 = id(), L1 = id(), L2 = id();
const PIN1 = "4829";
const PIN2 = "7316";
const q = (s: string, p: any[] = []) => pool.query(s, p);

async function cleanupTenant(tid: string) {
  const tables = (await q(
    `SELECT DISTINCT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'tenant_id' AND table_name NOT IN ('tenants', 'audit_logs')`
  )).rows.map((r: any) => r.table_name);
  await q(`DELETE FROM bom_items WHERE bom_id IN (SELECT id FROM boms WHERE tenant_id = $1)`, [tid]).catch(() => {});
  for (let pass = 0; pass < 4; pass++) {
    for (const t of tables) await q(`DELETE FROM public."${t}" WHERE tenant_id::text = $1`, [tid]).catch(() => {});
  }
  // audit_logs are immutable (RESTRICT): the tenant row may stay, everything else is removed.
  await q(`DELETE FROM tenants WHERE id = $1`, [tid]).catch(() => {});
}

async function sku(code: string, cat: string, uom: string, std = 0) {
  const sid = id();
  await q(
    `INSERT INTO skus (id, tenant_id, sku_code, name, category, uom, standard_cost, is_active) VALUES ($1, $2, $3, $3, $4, $5, $6, true)`,
    [sid, T, `${code}-${TAG}`, cat, uom, std]
  );
  return sid;
}

async function lot(skuId: string, plant: string, qty: number, status: string, reserved = 0, expiry: string | null = null, uom = "KG") {
  const lid = id();
  await q(
    `INSERT INTO inventory_lots (id, tenant_id, plant_id, sku_id, lot_number, lot_type, initial_quantity, current_quantity, reserved_quantity, uom, expiry_date, status)
     VALUES ($1, $2, $3, $4, $5, 'RAW_MATERIAL', $6, $6, $7, $8, $9, $10)`,
    [lid, T, plant, skuId, `LOT-${TAG}-${lid.slice(0, 6)}`, qty, reserved, uom, expiry, status]
  );
  return lid;
}

beforeAll(async () => {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL || "")) throw new Error("calc-fixes tests must run on a *_test database");
  await q(`INSERT INTO tenants (id, name, slug, plan, status) VALUES ($1, $2, $3, 'ENTERPRISE', 'ACTIVE')`, [T, `CALC-FIX ${TAG}`, `calc-fix-${TAG.toLowerCase()}`]);
  for (const [p, code] of [[P1, "CF-P1"], [P2, "CF-P2"], [P3, "CF-P3"], [P4, "CF-P4"]]) {
    await q(`INSERT INTO plants (id, tenant_id, code, name, city, timezone) VALUES ($1, $2, $3, $3, 'Test', 'UTC')`, [p, T, `${code}-${TAG}`]);
  }
  for (const [u, pin, n] of [[U1, PIN1, 1], [U2, PIN2, 2]] as const) {
    await q(
      `INSERT INTO users (id, tenant_id, plant_id, email, password_hash, first_name, last_name, status, digital_signature_pin_hash)
       VALUES ($1, $2, $3, $4, 'x', 'QA', $5, 'ACTIVE', $6)`,
      [u, T, P1, `calcfix${n}-${TAG.toLowerCase()}@test.local`, `Signer ${n}`, await bcrypt.hash(pin, 4)]
    );
  }
  await q(
    `INSERT INTO production_lines (id, tenant_id, plant_id, code, name, rated_speed_bph, status)
     VALUES ($1, $2, $3, $4, 'Calc Line 1', 600, 'ACTIVE'), ($5, $2, $6, $7, 'Calc Line 2', 600, 'ACTIVE')`,
    [L1, T, P1, `CF-L1-${TAG}`, L2, P2, `CF-L2-${TAG}`]
  );
});

afterAll(async () => {
  await cleanupTenant(T);
});

describe("Calculation audit fixes", () => {
  it("F02: forecast for one plant ignores another plant's demand", async () => {
    const fg = await sku("CF-FG-PLANT", "FINISHED_GOODS", "Packs");
    const now = getIsoWeekInfo(new Date(), "UTC");
    const day = (d: number) => {
      const w = addIsoWeeks(now, d);
      const s = isoWeekStartDate(w.year, w.week);
      s.setUTCDate(s.getUTCDate() + 2);
      return s.toISOString().slice(0, 10);
    };
    for (const d of [-4, -3, -2, -1]) {
      await q(`INSERT INTO demand_history (tenant_id, plant_id, period, sku_id, actual_shipped_volume, forecasted_volume) VALUES ($1, $2, $3, $4, 100, 0)`, [T, P1, day(d), fg]);
      await q(`INSERT INTO demand_history (tenant_id, plant_id, period, sku_id, actual_shipped_volume, forecasted_volume) VALUES ($1, $2, $3, $4, 50, 0)`, [T, P2, day(d), fg]);
    }
    // A customer order of plant 2 in a past week must not leak into plant 1 either.
    await q(`INSERT INTO customer_orders (tenant_id, plant_id, order_number, customer_name, sku_id, quantity, requested_date, status) VALUES ($1, $2, $3, 'C', $4, 999, $5, 'OPEN')`, [T, P2, `CO-P2-${TAG}`, fg, day(-1)]);

    const r1: any = await planningService.runStatisticalForecast(T, P1, { skuId: fg, method: "4-Week Recent Average", window: 4, horizonWeeks: 2 } as any);
    expect(r1.forecasts.map((f: any) => f.finalForecast)).toEqual([100, 100]);
    const r2: any = await planningService.runStatisticalForecast(T, P2, { skuId: fg, method: "4-Week Recent Average", window: 4, horizonWeeks: 2 } as any);
    expect(r2.forecasts.map((f: any) => f.finalForecast)).toEqual([50, 50]);
    // Persisted rows are per plant.
    const rows = (await q(`SELECT plant_id, final_forecast::float AS v FROM forecasts WHERE tenant_id = $1 AND sku_id = $2 ORDER BY plant_id, period`, [T, fg])).rows;
    expect(rows.filter((r: any) => r.plant_id === P1).map((r: any) => r.v)).toEqual([100, 100]);
    expect(rows.filter((r: any) => r.plant_id === P2).map((r: any) => r.v)).toEqual([50, 50]);

    // Demand history saved with a plant of another company is rejected.
    await expect(planningService.createDemandHistory(T, { skuId: fg, period: day(-1), actualShippedVolume: 1, plantId: randomUUID() })).rejects.toThrow(/plant was not found/i);
  });

  it("R11/F08: customer order and its production order are not counted twice; expired, other-plant and quarantined stock excluded; G converted to KG", async () => {
    const fg = await sku("CF-FG-MRP", "FINISHED_GOODS", "Cases");
    const beef = await sku("CF-RM-BEEF", "RAW_MATERIAL", "KG", 2);
    const spice = await sku("CF-RM-SPICE", "RAW_MATERIAL", "KG", 5);
    const bom = id();
    await q(`INSERT INTO boms (id, tenant_id, sku_id, name, batch_size, status, is_default) VALUES ($1, $2, $3, 'CF BOM', 10, 'ACTIVE', true)`, [bom, T, fg]);
    await q(`INSERT INTO bom_items (bom_id, component_sku_id, quantity, scrap_percentage, uom) VALUES ($1, $2, 2, 0, 'KG'), ($1, $3, 500, 0, 'G')`, [bom, beef, spice]);
    await q(`INSERT INTO customer_orders (tenant_id, plant_id, order_number, customer_name, sku_id, quantity, requested_date, status) VALUES ($1, $2, $3, 'C', $4, 100, CURRENT_DATE + 3, 'OPEN')`, [T, P1, `CO-MRP-${TAG}`, fg]);
    await q(
      `INSERT INTO production_orders (tenant_id, plant_id, order_number, sku_id, target_quantity, produced_quantity, status, planned_start, planned_end)
       VALUES ($1, $2, $3, $4, 100, 0, 'PLANNED', NOW(), NOW() + interval '1 day')`,
      [T, P1, `PO-MRP-${TAG}`, fg]
    );
    await lot(beef, P1, 15, "RELEASED", 3, new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10));
    await lot(beef, P1, 10, "RELEASED", 0, new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)); // expired
    await lot(beef, P2, 50, "RELEASED"); // other plant
    await lot(beef, P1, 8, "QUARANTINED");
    const r: any = await planningService.runMrpEngineCalculation(T, P1, { productId: fg } as any);
    const mats = r.explodedItems[0].materials;
    const b = mats.find((m: any) => m.skuCode === `CF-RM-BEEF-${TAG}`);
    const s = mats.find((m: any) => m.skuCode === `CF-RM-SPICE-${TAG}`);
    expect(r.explodedItems[0].requiredUnits).toBe(100);
    expect([b.required, b.shortage]).toEqual([20, 8]); // usable 15 - 3 reserved = 12
    expect([s.required, s.shortage, String(s.uom).toUpperCase()]).toEqual([5, 5, "KG"]);
  });

  it("R13: two simultaneous receipts on one PO never exceed the ordered quantity", async () => {
    const pk = await sku("CF-PK-CARTON", "PACKAGING", "Cartons", 1);
    const mkPo = async (no: string, qty: number) =>
      q(
        `INSERT INTO purchase_orders (id, tenant_id, po_number, supplier_name, order_date, delivery_due_date, status, lines)
         VALUES ($1, $2, $3, 'CF Supplier', CURRENT_DATE::text, CURRENT_DATE::text, 'Approved', $4::jsonb)`,
        [`PO-ID-${no}`, T, no, JSON.stringify([{ itemName: `CF-PK-CARTON-${TAG}`, skuId: pk, skuCode: `CF-PK-CARTON-${TAG}`, orderedQty: qty, receivedQty: 0, unit: "Cartons", unitPrice: 1 }])]
      );
    const state = async (no: string) => {
      const po = (await q(`SELECT status, lines FROM purchase_orders WHERE tenant_id = $1 AND po_number = $2`, [T, no])).rows[0];
      const st = (await q(
        `SELECT COALESCE(SUM(l.current_quantity), 0)::float AS qty, COUNT(*)::int AS n
           FROM inventory_lots l JOIN goods_receipts g ON g.lot_number = l.lot_number AND g.tenant_id = l.tenant_id
          WHERE l.tenant_id = $1 AND g.po_number = $2`,
        [T, no]
      )).rows[0];
      return { status: po.status, received: po.lines[0].receivedQty, outstanding: po.lines[0].outstandingQty, stock: st.qty, lots: st.n };
    };
    const rcv = (no: string, qty: number) => warehouseService.receiveFromPurchaseOrder(T, P1, { poNumber: no, lineIndex: 0, receivingQuantity: qty });

    // Sequential 10 + 20 on 30.
    const a = `PO-CF-A-${TAG}`;
    await mkPo(a, 30);
    await rcv(a, 10);
    expect(await state(a)).toMatchObject({ status: "Partially Received", received: 10, outstanding: 20, stock: 10, lots: 1 });
    await rcv(a, 20);
    expect(await state(a)).toMatchObject({ status: "Received", received: 30, outstanding: 0, stock: 30, lots: 2 });
    await expect(rcv(a, 1)).rejects.toThrow(/Over-receiving blocked/);
    expect(await state(a)).toMatchObject({ received: 30, stock: 30, lots: 2 }); // reload: unchanged

    // 10 received, then two 20s at the same time: exactly one is accepted.
    const b = `PO-CF-B-${TAG}`;
    await mkPo(b, 30);
    await rcv(b, 10);
    const results = await Promise.allSettled([rcv(b, 20), rcv(b, 20)]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(String(rejected.reason?.message)).toMatch(/Over-receiving blocked/);
    expect(await state(b)).toMatchObject({ status: "Received", received: 30, outstanding: 0, stock: 30, lots: 2 });

    // Five 10s at the same time on a fresh PO of 30: three accepted, stock 30.
    const c = `PO-CF-C-${TAG}`;
    await mkPo(c, 30);
    const many = await Promise.allSettled([1, 2, 3, 4, 5].map(() => rcv(c, 10)));
    expect(many.filter((x) => x.status === "fulfilled")).toHaveLength(3);
    expect(await state(c)).toMatchObject({ received: 30, outstanding: 0, stock: 30, lots: 3 });
  });

  it("R41: OEE keeps the standard formula and flags output above rated speed instead of showing 100%", async () => {
    const fg = await sku("CF-FG-OEE", "FINISHED_GOODS", "Cases", 10);
    await q(
      `INSERT INTO production_orders (tenant_id, plant_id, order_number, sku_id, line_id, target_quantity, produced_quantity, scrap_quantity, status, planned_start, planned_end, actual_start, actual_end)
       VALUES ($1, $2, $3, $4, $5, 800, 700, 50, 'COMPLETED', NOW() - interval '2 hours', NOW(), NOW() - interval '120 minutes', NOW())`,
      [T, P3, `PO-OEE-${TAG}`, fg, L1]
    );
    await q(`INSERT INTO downtime_logs (tenant_id, plant_id, line_id, reason_code, start_time, end_time, duration_minutes) VALUES ($1, $2, $3, 'Jam', NOW() - interval '60 minutes', NOW() - interval '30 minutes', 30)`, [T, P3, L1]);
    const ok = (await computeOeeSince(T, P3, startOfToday())).total;
    expect([ok.availability, ok.performance, ok.quality, ok.oee, ok.dataIssue]).toEqual([75, 83.3, 93.3, 58.3, null]);

    await q(
      `INSERT INTO production_orders (tenant_id, plant_id, order_number, sku_id, line_id, target_quantity, produced_quantity, scrap_quantity, status, planned_start, planned_end, actual_start, actual_end)
       VALUES ($1, $2, $3, $4, $5, 100, 1500, 0, 'COMPLETED', NOW() - interval '1 hour', NOW(), NOW() - interval '60 minutes', NOW())`,
      [T, P4, `PO-OEEX-${TAG}`, fg, L1]
    );
    const bad = (await computeOeeSince(T, P4, startOfToday())).total;
    expect(bad.performance).toBe(250);
    expect(bad.oee).toBeNull();
    expect(bad.dataIssue).toMatch(/above the rated line speed/);

    const safeBad = calculateSafeOEE({ plannedProductionMinutes: 60, downtimeMinutes: 0, idealCycleTimeSeconds: 6, totalUnitsProduced: 1500, goodUnitsProduced: 1500 });
    expect(safeBad.overallOEEPercent).toBeNull();
    expect(safeBad.performancePercent).toBe(250);
    expect(safeBad.dataIssue).not.toBeNull();
  });

  it("R40/S09: standard cost on good output, scrap not counted twice, cost per finished case", async () => {
    const fg = await sku("CF-FG-COST", "FINISHED_GOODS", "Cases", 10);
    const rm = await sku("CF-RM-COST", "RAW_MATERIAL", "KG", 2);
    const bom = id();
    await q(`INSERT INTO boms (id, tenant_id, sku_id, name, batch_size, status, is_default) VALUES ($1, $2, $3, 'Cost BOM', 1, 'ACTIVE', true)`, [bom, T, fg]);
    await q(`INSERT INTO bom_items (bom_id, component_sku_id, quantity, scrap_percentage, uom) VALUES ($1, $2, 2, 0, 'KG')`, [bom, rm]);
    await q(`INSERT INTO labour_standards (tenant_id, line_id, line_name, standard_crew, std_labor_hours_per_1k_units, direct_cost_per_hour) VALUES ($1, $2, 'Calc Line 1', 1, 100, '$20.00')`, [T, L1]);
    const o = id(), on = `PO-COST-${TAG}`, b = id(), bn = `BC-${TAG}`;
    await q(
      `INSERT INTO production_orders (id, tenant_id, plant_id, order_number, sku_id, line_id, target_quantity, produced_quantity, scrap_quantity, status, planned_start, planned_end)
       VALUES ($1, $2, $3, $4, $5, $6, 10, 8, 2, 'COMPLETED', NOW() - interval '2 hours', NOW())`,
      [o, T, P1, on, fg, L1]
    );
    await q(`INSERT INTO batches (id, tenant_id, plant_id, production_order_id, batch_number, sku_id, target_volume, actual_volume, uom, status, completed_at) VALUES ($1, $2, $3, $4, $5, $6, 10, 8, 'Cases', 'COMPLETED', NOW())`, [b, T, P1, o, bn, fg]);
    const lc = await lot(rm, P1, 100, "RELEASED");
    await q(`INSERT INTO inventory_transactions (tenant_id, plant_id, lot_id, sku_id, type, quantity, uom, reference_type, reference_id) VALUES ($1, $2, $3, $4, 'CONSUMPTION', 20, 'KG', 'PRODUCTION_ORDER', $5)`, [T, P1, lc, rm, on]);
    const st = (await q(`INSERT INTO staff (tenant_id, plant_id, employee_code, name, designation, shift_code, is_available) VALUES ($1, $2, $3, 'CF Operator', 'Operator', 'Shift A', true) RETURNING id`, [T, P1, `EMP-CF-${TAG}`])).rows[0].id;
    await q(
      `INSERT INTO batch_labour_records (tenant_id, plant_id, processing_batch_id, employee_id, started_at, ended_at, actual_duration, duration_unit, recorded_by)
       VALUES ($1, $2, $3, $4, NOW() - interval '1 hour', NOW(), 60, 'MINUTES', $5)`,
      [T, P1, b, st, U1]
    );

    const c: any = await executiveService.calculateActualProductionCost(T, bn);
    expect(c.rawMaterialCost).toBe(40);
    expect(c.labourCost).toBe(20);
    expect(c.scrapCost).toBe(20); // reported, not added
    expect(c.overheadCost).toBeNull(); // not configured -> not invented
    expect(c.totalActualCost).toBe(60);
    expect(c.standardCostTarget).toBe(80);
    expect(c.varianceAmount).toBe(-20);
    expect(c.variancePercent).toBe(-25);
    expect(c.costPerFinishedUnit).toBe(7.5);

    // Overhead is used only when the company configures it.
    await executiveService.updateCostConfig(T, { overheadPerUnit: 1.5 });
    const c2: any = await executiveService.calculateActualProductionCost(T, bn);
    expect(c2.overheadCost).toBe(12); // 8 good cases x 1.50 per unit
    expect(c2.totalActualCost).toBe(72);
    expect(c2.costPerFinishedUnit).toBe(9);
    await executiveService.updateCostConfig(T, { overheadPerUnit: 0 });
  });

  it("R29: held cases are excluded; after an authorized hold release and QA dual-sign release they become eligible once", async () => {
    const fg = await sku("CF-FG-CASE", "FINISHED_GOODS", "Cases", 10);
    const o = id();
    await q(
      `INSERT INTO production_orders (id, tenant_id, plant_id, order_number, sku_id, line_id, target_quantity, produced_quantity, status, planned_start, planned_end, actual_start, uom)
       VALUES ($1, $2, $3, $4, $5, $6, 100, 0, 'RUNNING', NOW(), NOW() + interval '1 day', NOW(), 'Cases')`,
      [o, T, P1, `PO-R29-${TAG}`, fg, L1]
    );
    const ids: string[] = [];
    for (let i = 1; i <= 10; i++) {
      const bid = id();
      ids.push(bid);
      const bn = `B29-${TAG}-${String(i).padStart(2, "0")}`;
      await q(
        `INSERT INTO batches (id, tenant_id, plant_id, production_order_id, batch_number, sku_id, target_volume, actual_volume, uom, status, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, 10, 10, 'Cases', 'COMPLETED', NOW())`,
        [bid, T, P1, o, bn, fg]
      );
      await q(`INSERT INTO ccp_checks (tenant_id, plant_id, batch_id, ccp_code, ccp_name, uom, status, batch_number) VALUES ($1, $2, $3, 'CCP1', 'Cook temp', 'C', 'PASS', $4)`, [T, P1, bid, bn]);
    }
    const sign = (bid: string, disposition: string, user: string, pin: string) =>
      qualityService.authorizeBatchRelease(T, P1, { batchId: bid, disposition, signaturePin: pin, comments: "calc-fix" }, user, "127.0.0.1", "quality");
    const release = async (bid: string) => {
      await sign(bid, "RELEASED", U1, PIN1);
      await sign(bid, "RELEASED", U2, PIN2);
    };
    const eligible = async () =>
      (await q(`SELECT COALESCE(SUM(current_quantity), 0)::float AS qty, COUNT(*)::int AS n FROM inventory_lots WHERE tenant_id = $1 AND sku_id = $2 AND status = 'RELEASED'`, [T, fg])).rows[0];

    for (const bid of ids.slice(0, 8)) await release(bid);
    for (const bid of ids.slice(8)) await sign(bid, "QUARANTINED", U1, PIN1);
    expect(await eligible()).toEqual({ qty: 80, n: 8 });

    // Held batch cannot be released while the hold is active.
    await expect(sign(ids[8], "RELEASED", U1, PIN1)).rejects.toThrow(/only completed batches|active quality hold/);

    // Unauthorized role cannot release the hold; wrong PIN cannot either.
    const holds = (await q(`SELECT hold_id, batch_id FROM quality_holds WHERE tenant_id = $1 AND batch_id = ANY($2::uuid[]) AND status = 'ACTIVE_HOLD'`, [T, ids.slice(8)])).rows;
    expect(holds).toHaveLength(2);
    await expect(qualityService.releaseQualityHold(T, P1, { holdId: holds[0].hold_id, signaturePin: PIN1, reason: "x" }, U1, {}, "operator")).rejects.toThrow(/only Quality or Admin/);
    await expect(qualityService.releaseQualityHold(T, P1, { holdId: holds[0].hold_id, signaturePin: "0000", reason: "x" }, U1, {}, "quality")).rejects.toThrow(/PIN/);
    expect(await eligible()).toEqual({ qty: 80, n: 8 });

    // Authorized hold release returns the batch to the QA queue (not released by itself).
    for (const h of holds) {
      await qualityService.releaseQualityHold(T, P1, { holdId: h.hold_id, signaturePin: PIN1, reason: "Lab results cleared" }, U1, {}, "quality");
    }
    const st = (await q(`SELECT status FROM batches WHERE id = ANY($1::uuid[])`, [ids.slice(8)])).rows.map((r: any) => r.status);
    expect(st).toEqual(["QA_PENDING", "QA_PENDING"]);
    expect(await eligible()).toEqual({ qty: 80, n: 8 });

    for (const bid of ids.slice(8)) await release(bid);
    expect(await eligible()).toEqual({ qty: 100, n: 10 });
    const order = (await q(`SELECT produced_quantity::float AS p, status FROM production_orders WHERE id = $1`, [o])).rows[0];
    expect(order).toEqual({ p: 100, status: "RELEASED_TO_WAREHOUSE" });

    // Signing again cannot count the cases twice.
    await expect(sign(ids[9], "RELEASED", U1, PIN1)).rejects.toThrow(/final QA disposition/);
    expect(await eligible()).toEqual({ qty: 100, n: 10 });
  });

  it("R29: batch mass balance uses this batch's share of order issues, never another batch's rows, and never adds KG to cases", async () => {
    const fg = await sku("CF-FG-MB", "FINISHED_GOODS", "Cases", 10);
    const pk = await sku("CF-PK-MB", "PACKAGING", "Cases", 1);
    const o = id(), on = `PO-MB-${TAG}`;
    await q(
      `INSERT INTO production_orders (id, tenant_id, plant_id, order_number, sku_id, target_quantity, status, planned_start, planned_end, uom)
       VALUES ($1, $2, $3, $4, $5, 20, 'RUNNING', NOW(), NOW() + interval '1 day', 'Cases')`,
      [o, T, P1, on, fg]
    );
    const b1 = id(), b10 = id();
    await q(
      `INSERT INTO batches (id, tenant_id, plant_id, production_order_id, batch_number, sku_id, target_volume, actual_volume, uom, status)
       VALUES ($1, $3, $4, $5, $6, $7, 10, 10, 'Cases', 'COMPLETED'), ($2, $3, $4, $5, $8, $7, 10, 0, 'Cases', 'PROCESSING')`,
      [b1, b10, T, P1, o, `MB-${TAG}-1`, fg, `MB-${TAG}-10`]
    );
    const lp = await lot(pk, P1, 100, "RELEASED", 0, null, "Cases");
    // Order-level issue of 24 cases (split 12/12), a batch-level row for batch -10 only, and a KG issue.
    await q(
      `INSERT INTO inventory_transactions (tenant_id, plant_id, lot_id, sku_id, type, quantity, uom, reference_type, reference_id) VALUES
         ($1, $2, $3, $4, 'CONSUMPTION', 24, 'Cases', 'PRODUCTION_ORDER', $5),
         ($1, $2, $3, $4, 'CONSUMPTION', 5, 'Cases', 'BATCH', $6),
         ($1, $2, $3, $4, 'CONSUMPTION', 50, 'KG', 'PRODUCTION_ORDER', $7)`,
      [T, P1, lp, pk, `${on}:LOT:abcd1234`, `MB-${TAG}-10`, `${on}:LOT:kg000001`]
    );
    const mb: any = await productionService.reconcileBatchMassBalance(T, `MB-${TAG}-1`);
    expect(mb.inputSource).toBe("MATERIAL_LEDGER");
    expect(mb.totalInput).toBe(12);
    expect(mb.goodOutput).toBe(10);
    expect(mb.processLoss).toBe(2);
    expect(mb.reconciled).toBe(true);
    expect(mb.yieldPercent).toBe(83.33);
    expect(mb.unitIssue).toMatch(/KG/);

    const mb10: any = await productionService.reconcileBatchMassBalance(T, `MB-${TAG}-10`);
    expect(mb10.totalInput).toBe(17); // 12 share + its own 5
    expect(mb10.remainingWip).toBe(17);
  });
});
