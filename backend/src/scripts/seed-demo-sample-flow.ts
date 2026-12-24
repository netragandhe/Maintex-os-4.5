import { pool } from "../config/database.js";
import { DEMO_TENANT_ID, DEMO_PLANT_ID } from "./seed-demo-company.js";

/**
 * Demo sample flow — gives a freshly reset "Demo Meats Pvt Ltd" tenant a small, coherent
 * end-to-end story so reviewers do not land on empty screens:
 *
 *   BAT-DM-077994  released + shipped     (PO -> batch -> CCP PASS -> QA release -> FG lot -> shipment)
 *   BAT-DM-003428  on QA hold             (CCP FAIL -> open deviation -> active quality hold, FG quarantined)
 *   BAT-DM-003501  awaiting QA sign-off   (CCP PASS, no holds -> "Ready for Sign-Off" in the release queue)
 *
 * Only reset-demo-company.ts calls this, AFTER seedDemoCompany(). Tests that call seedDemoCompany()
 * directly are unaffected. All rows use fixed ids in the ...d7xx range and are inserted with
 * ON CONFLICT DO NOTHING inside one transaction, so running it twice is safe.
 *
 * The raw-material lot it consumes (LOT-DM-RM-077994) is its own, already-depleted lot; the seeded
 * 500 kg LOT-DM-RM-001 and LOT-DM-PK-001 are left untouched so MRP / APS demos keep working.
 */

export type DemoSeedIds = {
  tenantId: string;
  plantId: string;
  companyId: string;
  bins: { rmCooler: string; fgFreezer: string; quarantine: string; staging: string };
  lines: { processing: string; packaging: string };
  skus: { raw: string; finished: string; packaging: string };
  bomId: string;
  routingId: string;
  users: Record<string, { id: string; email: string }>;
};

const id = (suffix: string) => `00000000-0000-4000-8000-00000000d7${suffix}`;

const IDS = {
  rmLot: id("01"),
  // Released + shipped
  po1: id("11"),
  batch1: id("12"),
  ccp1: id("13"),
  ccp1b: id("14"),
  release1: id("15"),
  fgLot1: id("16"),
  fg1: id("17"),
  co1: id("18"),
  ship1: id("19"),
  txIssue1: id("1a"),
  txReceipt1: id("1b"),
  txShip1: id("1c"),
  gen1: id("1d"),
  // On hold
  po2: id("21"),
  batch2: id("22"),
  ccp2: id("23"),
  dev2: id("24"),
  hold2: id("25"),
  fgLot2: id("26"),
  txIssue2: id("27"),
  gen2: id("28"),
  // Awaiting sign-off
  po3: id("31"),
  batch3: id("32"),
  ccp3: id("33"),
  ccp3b: id("34"),
  txIssue3: id("35"),
};

export const DEMO_SAMPLE_BATCHES = ["BAT-DM-077994", "BAT-DM-003428", "BAT-DM-003501"] as const;

const SAMPLE_LOT_NUMBERS = ["LOT-DM-RM-077994", "FG-BAT-DM-077994", "FG-BAT-DM-003428"];
const SAMPLE_SHIPMENTS = ["SHP-DM-077994"];

const daysAgo = (d: number, hour = 8) => {
  const t = new Date();
  t.setUTCHours(hour, 0, 0, 0);
  return new Date(t.getTime() - d * 86400000);
};
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Returns the identifiers that already belong to ANOTHER tenant. batch_number, lot_number and
 * shipment_number are globally unique, so inserting ours would fail; in that case the flow is skipped.
 */
async function findForeignConflicts(client: any, tenantId: string): Promise<string[]> {
  const { rows } = await client.query(
    `SELECT batch_number AS ref FROM public.batches WHERE batch_number = ANY($2::text[]) AND tenant_id <> $1::uuid
     UNION ALL
     SELECT lot_number FROM public.inventory_lots WHERE lot_number = ANY($3::text[]) AND tenant_id <> $1::uuid
     UNION ALL
     SELECT shipment_number FROM public.shipment_orders WHERE shipment_number = ANY($4::text[]) AND tenant_id IS DISTINCT FROM $1::uuid`,
    [tenantId, [...DEMO_SAMPLE_BATCHES], SAMPLE_LOT_NUMBERS, SAMPLE_SHIPMENTS]
  );
  return rows.map((r: any) => r.ref);
}

export async function seedDemoSampleFlow(seed: DemoSeedIds): Promise<{ seeded: boolean; reason?: string }> {
  if (seed.tenantId !== DEMO_TENANT_ID || seed.plantId !== DEMO_PLANT_ID) {
    throw new Error(`REFUSED: demo sample flow only runs for tenant ${DEMO_TENANT_ID}`);
  }
  const t = seed.tenantId;
  const p = seed.plantId;
  const qaUser = seed.users.quality?.id || seed.users.admin?.id;
  const operatorUser = seed.users.operator?.id || seed.users.admin?.id;
  const warehouseUser = seed.users.warehouse?.id || seed.users.admin?.id;
  if (!qaUser) throw new Error("Demo sample flow needs the seeded quality (or admin) user.");

  const client = await pool.connect();
  try {
    const conflicts = await findForeignConflicts(client, t);
    if (conflicts.length) {
      const reason = `identifiers already used by another tenant: ${conflicts.join(", ")}`;
      console.warn(`Demo sample flow skipped — ${reason}`);
      return { seeded: false, reason };
    }

    await client.query("BEGIN");
    const q = (text: string, params: any[]) => client.query(text, params);

    // ---------- Raw-material lot consumed by the sample batches (fully used up) ----------
    await q(
      `INSERT INTO public.inventory_lots (id, tenant_id, plant_id, company_id, sku_id, lot_number, lot_type, supplier_name, supplier_lot_number,
                                          initial_quantity, current_quantity, reserved_quantity, uom, location_bin_id, mfg_date, expiry_date, status, received_date)
       VALUES ($1, $2, $3, $4, $5, 'LOT-DM-RM-077994', 'RAW_MATERIAL', 'Midwest Ranchers Co.', 'MRC-2026-077994',
               90, 0, 0, 'kg', $6, $7::timestamptz, $8, 'CONSUMED', $7::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.rmLot, t, p, seed.companyId, seed.skus.raw, seed.bins.rmCooler, daysAgo(9), daysAgo(-5)]
    );

    // ---------- Production orders ----------
    const insertOrder = async (
      orderId: string, orderNumber: string, status: string, target: number, produced: number, startDaysAgo: number, notes: string
    ) => {
      const start = daysAgo(startDaysAgo, 6);
      const end = daysAgo(startDaysAgo, 14);
      await q(
        `INSERT INTO public.production_orders (id, tenant_id, plant_id, company_id, order_number, sku_id, line_id, target_quantity, produced_quantity,
                                               status, priority, planned_start, planned_end, actual_start, actual_end, notes, order_type, uom,
                                               bom_id, routing_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'NORMAL', $11, $12, $11, $12, $13, 'PROCESSING', 'Packs', $14, $15, $16)
         ON CONFLICT (id) DO NOTHING`,
        [orderId, t, p, seed.companyId, orderNumber, seed.skus.finished, seed.lines.processing, target, produced,
         status, start, end, notes, seed.bomId, seed.routingId, seed.users.planner?.id || null]
      );
    };
    await insertOrder(IDS.po1, "PO-DM-077994", "RELEASED_TO_WAREHOUSE", 100, 100, 7, "Demo sample: released and shipped order.");
    await insertOrder(IDS.po2, "PO-DM-003428", "COMPLETED", 100, 0, 3, "Demo sample: batch on QA hold after a cook CCP failure.");
    await insertOrder(IDS.po3, "PO-DM-003501", "COMPLETED", 100, 0, 1, "Demo sample: batch awaiting QA sign-off.");

    // ---------- Batches ----------
    const insertBatch = async (batchId: string, orderId: string, batchNumber: string, status: string, actual: number, doneDaysAgo: number) => {
      await q(
        `INSERT INTO public.batches (id, tenant_id, plant_id, production_order_id, batch_number, sku_id, recipe_version, tank_number,
                                     target_volume, actual_volume, uom, current_step, progress_percent, status, started_at, completed_at,
                                     completed_by, completed_by_user_id, notes)
         VALUES ($1, $2, $3, $4, $5, $6, '1.0', 'SMOKEHOUSE-1', 100, $7, 'Packs', 5, 100, $8, $9, $10, 'Demo Operator', $11, 'Demo sample flow')
         ON CONFLICT (id) DO NOTHING`,
        [batchId, t, p, orderId, batchNumber, seed.skus.finished, actual, status, daysAgo(doneDaysAgo, 6), daysAgo(doneDaysAgo, 13), operatorUser]
      );
    };
    await insertBatch(IDS.batch1, IDS.po1, "BAT-DM-077994", "RELEASED", 100, 7);
    await insertBatch(IDS.batch2, IDS.po2, "BAT-DM-003428", "QA_PENDING", 98, 3);
    await insertBatch(IDS.batch3, IDS.po3, "BAT-DM-003501", "QA_PENDING", 99, 1);

    // ---------- CCP checks ----------
    const insertCcp = async (
      ccpId: string, batchId: string, batchNumber: string, code: string, name: string, actual: number,
      min: number, max: number, target: number, status: string, checkedDaysAgo: number, specId: string, notes: string
    ) => {
      await q(
        `INSERT INTO public.ccp_checks (id, tenant_id, plant_id, company_id, line_id, batch_id, batch_number, ccp_code, ccp_name, target_value, actual_value,
                                        critical_limit_min, critical_limit_max, critical_limit, uom, status, operator_id, operator, line_name,
                                        checked_at, notes, spec_id, check_type, evaluation_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'C', $15, $16, 'Demo Operator', 'Processing Line 1',
                 $17, $18, $19, 'MEASURED', $15)
         ON CONFLICT (id) DO NOTHING`,
        [ccpId, t, p, seed.companyId, seed.lines.processing, batchId, batchNumber, code, name, target, actual,
         min, max, `${min}-${max} C`, status, operatorUser, daysAgo(checkedDaysAgo, 11), notes, specId]
      );
    };
    // spec_id on ccp_checks is a uuid FK to quality_specs; the seed's CCP spec ids are fixed.
    const cookSpec = "00000000-0000-4000-8000-00000000d361";
    const chillSpec = "00000000-0000-4000-8000-00000000d362";
    await insertCcp(IDS.ccp1, IDS.batch1, "BAT-DM-077994", "CCP-COOK-01", "Thermal Cook Core Temp", 76, 72, 85, 76, "PASS", 7, cookSpec, "Core temp within limits.");
    await insertCcp(IDS.ccp1b, IDS.batch1, "BAT-DM-077994", "CCP-CHILL-01", "Post-Cook Chill Core Temp", 2.5, 0, 4, 2, "PASS", 7, chillSpec, "Chill within limits.");
    await insertCcp(IDS.ccp2, IDS.batch2, "BAT-DM-003428", "CCP-COOK-01", "Thermal Cook Core Temp", 68.4, 72, 85, 76, "FAIL", 3, cookSpec, "Core temp below 72 C critical limit — batch held.");
    await insertCcp(IDS.ccp3, IDS.batch3, "BAT-DM-003501", "CCP-COOK-01", "Thermal Cook Core Temp", 77.2, 72, 85, 76, "PASS", 1, cookSpec, "Core temp within limits.");
    await insertCcp(IDS.ccp3b, IDS.batch3, "BAT-DM-003501", "CCP-CHILL-01", "Post-Cook Chill Core Temp", 2.1, 0, 4, 2, "PASS", 1, chillSpec, "Chill within limits.");

    // ---------- Raw-material consumption (feeds backward traceability) ----------
    const insertTx = async (
      txId: string, lotId: string, skuId: string, type: string, qty: number, uom: string, refType: string, refId: string,
      orderId: string | null, notes: string, by: string | null, when: Date, fromBin: string | null, toBin: string | null
    ) => {
      await q(
        `INSERT INTO public.inventory_transactions (id, tenant_id, plant_id, company_id, lot_id, sku_id, type, quantity, uom, from_bin_id, to_bin_id,
                                                    reference_type, reference_id, processing_order_id, notes, performed_by, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         ON CONFLICT (id) DO NOTHING`,
        [txId, t, p, seed.companyId, lotId, skuId, type, qty, uom, fromBin, toBin, refType, refId, orderId, notes, by, when]
      );
    };
    await insertTx(IDS.txIssue1, IDS.rmLot, seed.skus.raw, "ISSUE", 30, "kg", "BATCH", "BAT-DM-077994", IDS.po1,
      "Beef trim issued to BAT-DM-077994", operatorUser, daysAgo(7, 6), seed.bins.rmCooler, null);
    await insertTx(IDS.txIssue2, IDS.rmLot, seed.skus.raw, "ISSUE", 30, "kg", "BATCH", "BAT-DM-003428", IDS.po2,
      "Beef trim issued to BAT-DM-003428", operatorUser, daysAgo(3, 6), seed.bins.rmCooler, null);
    await insertTx(IDS.txIssue3, IDS.rmLot, seed.skus.raw, "ISSUE", 30, "kg", "BATCH", "BAT-DM-003501", IDS.po3,
      "Beef trim issued to BAT-DM-003501", operatorUser, daysAgo(1, 6), seed.bins.rmCooler, null);

    // ---------- BAT-DM-077994: QA release -> FG lot -> shipment ----------
    await q(
      `INSERT INTO public.qa_releases (id, tenant_id, plant_id, batch_id, disposition, disposition_by, digital_signature_pin_used, comments, released_at)
       VALUES ($1, $2, $3, $4, 'RELEASED', $5, true, 'All CCPs in spec; no holds or deviations. Released for shipment.', $6)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.release1, t, p, IDS.batch1, qaUser, daysAgo(6, 9)]
    );
    await q(
      `INSERT INTO public.inventory_lots (id, tenant_id, plant_id, company_id, sku_id, lot_number, lot_type, supplier_lot_number,
                                          initial_quantity, current_quantity, reserved_quantity, uom, location_bin_id, mfg_date, expiry_date, status, received_date)
       VALUES ($1, $2, $3, $4, $5, 'FG-BAT-DM-077994', 'FINISHED_GOOD', 'BAT-DM-077994', 100, 40, 0, 'Packs', $6, $7, $8, 'RELEASED', $9)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.fgLot1, t, p, seed.companyId, seed.skus.finished, seed.bins.fgFreezer, daysAgo(7), daysAgo(-83), daysAgo(6, 9)]
    );
    await insertTx(IDS.txReceipt1, IDS.fgLot1, seed.skus.finished, "RECEIPT", 100, "Packs", "QA_RELEASE", "QAREL:BAT-DM-077994", IDS.po1,
      "Finished goods from QA-released batch BAT-DM-077994", qaUser, daysAgo(6, 9), null, seed.bins.fgFreezer);
    await insertTx(IDS.txShip1, IDS.fgLot1, seed.skus.finished, "SHIPMENT", 60, "Packs", "SHIPMENT", "SHP-DM-077994", null,
      "Dispatched 60 packs to Heartland Grocers", warehouseUser, daysAgo(5, 15), seed.bins.fgFreezer, null);
    await q(
      `INSERT INTO public.lot_genealogies (id, tenant_id, parent_lot_id, child_lot_id, batch_id, quantity_used, uom, created_at)
       VALUES ($1, $2, $3, $4, $5, 30, 'kg', $6)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.gen1, t, IDS.rmLot, IDS.fgLot1, IDS.batch1, daysAgo(6, 9)]
    );
    await q(
      `INSERT INTO public.finished_goods (id, tenant_id, plant_id, sku, product_name, finished_lot, batch_number, quantity, storage_location,
                                         production_date, expiry_date, qa_status, shipment_status, destination, temp_check, notes, created_at, updated_at)
       VALUES ($1, $2, $3, 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', 'FG-BAT-DM-077994', 'BAT-DM-077994', '40 Packs', 'FG-FREEZER',
               $4, $5, 'QA Released', 'Partially Shipped', 'Heartland Grocers', '-18 C', 'Demo sample: 60 of 100 packs shipped on SHP-DM-077994', $6, $6)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.fg1, t, p, isoDate(daysAgo(7)), isoDate(daysAgo(-83)), daysAgo(6, 9)]
    );
    await q(
      `INSERT INTO public.customer_orders (id, tenant_id, plant_id, order_number, customer_name, sku_id, quantity, uom, priority,
                                           requested_date, scheduled_date, status, delivery_address)
       VALUES ($1, $2, $3, 'CO-DM-077994', 'Heartland Grocers', $4, 60, 'Packs', 'NORMAL', $5, $5, 'FULFILLED', 'Heartland Grocers DC, Des Moines, IA')
       ON CONFLICT (id) DO NOTHING`,
      [IDS.co1, t, p, seed.skus.finished, daysAgo(5, 12)]
    );
    await q(
      `INSERT INTO public.shipment_orders (id, tenant_id, plant_id, shipment_number, customer_name, carrier, tracking_number, status, dispatch_date,
                                           shipped_lots, order_number, finished_goods, batch_lot, quantity, destination, trailer_no, seal_no, bol_number,
                                           customer_order_id, sku_id, shipped_quantity, uom, pallet_count, inventory_deducted, inventory_deducted_at,
                                           created_at, updated_at)
       VALUES ($1, $2, $3, 'SHP-DM-077994', 'Heartland Grocers', 'ColdChain Freight', 'CCF-077994', 'Dispatched', $4,
               $5::jsonb, 'CO-DM-077994', 'Demo Smoked Beef Strips 250g', 'FG-BAT-DM-077994', '60 Packs', 'Des Moines, IA',
               'TRL-4471', 'SEAL-077994', 'BOL-SHP-DM-077994', $6, $7, 60, 'Packs', 1, true, $4, $4, $4)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.ship1, t, p, daysAgo(5, 15),
       JSON.stringify([{ lotNumber: "FG-BAT-DM-077994", batchNumber: "BAT-DM-077994", quantity: 60, uom: "Packs" }]),
       IDS.co1, seed.skus.finished]
    );

    // ---------- BAT-DM-003428: CCP failure -> open deviation -> active hold, FG quarantined ----------
    await q(
      `INSERT INTO public.deviations (id, tenant_id, plant_id, deviation_number, title, description, category, severity, status,
                                      reported_by, reported_by_name, hold_id, created_at, updated_at)
       VALUES ($1, $2, $3, 'DEV-DM-003428', 'Cook CCP failure on BAT-DM-003428',
               'CCP-COOK-01 core temperature read 68.4 C against a 72 C critical limit on BAT-DM-003428. Batch placed on hold pending re-cook assessment.',
               'TEMP_EXCURSION', 'HIGH', 'OPEN', $4, 'Demo Quality', 'HLD-DM-003428', $5::timestamptz, $5::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.dev2, t, p, qaUser, daysAgo(3, 12)]
    );
    await q(
      `INSERT INTO public.quality_holds (id, tenant_id, plant_id, hold_id, lot_number, batch, batch_id, reason, severity, status,
                                         hold_by, hold_at, held_by_name, notes, date, created_at, updated_at)
       VALUES ($1, $2, $3, 'HLD-DM-003428', 'BAT-DM-003428', 'BAT-DM-003428', $4, 'CCP-COOK-01 below critical limit (68.4 C < 72 C)',
               'HIGH', 'ACTIVE_HOLD', $5, $6::timestamptz, 'Demo Quality', 'See DEV-DM-003428', $7, $6::timestamptz, $6::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.hold2, t, p, IDS.batch2, qaUser, daysAgo(3, 12), isoDate(daysAgo(3))]
    );
    await q(
      `INSERT INTO public.inventory_lots (id, tenant_id, plant_id, company_id, sku_id, lot_number, lot_type, supplier_lot_number,
                                          initial_quantity, current_quantity, reserved_quantity, uom, location_bin_id, mfg_date, expiry_date, status, received_date)
       VALUES ($1, $2, $3, $4, $5, 'FG-BAT-DM-003428', 'FINISHED_GOOD', 'BAT-DM-003428', 98, 98, 0, 'Packs', $6, $7, $8, 'QUARANTINED', $9)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.fgLot2, t, p, seed.companyId, seed.skus.finished, seed.bins.quarantine, daysAgo(3), daysAgo(-87), daysAgo(3, 13)]
    );
    await q(
      `INSERT INTO public.lot_genealogies (id, tenant_id, parent_lot_id, child_lot_id, batch_id, quantity_used, uom, created_at)
       VALUES ($1, $2, $3, $4, $5, 30, 'kg', $6)
       ON CONFLICT (id) DO NOTHING`,
      [IDS.gen2, t, IDS.rmLot, IDS.fgLot2, IDS.batch2, daysAgo(3, 13)]
    );

    await client.query("COMMIT");
    return { seeded: true };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
