import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { pool } from "../src/config/database.js";
import { FastifyInstance } from "fastify";
import { CORE_MODULES } from "../src/config/planModules.js";

const TENANT_DM = "00000000-0000-4000-8000-00000000d301";
const TENANT_OTHER = "00000000-0000-4000-8000-00000000d302";
const TENANT_EMPTY = "00000000-0000-4000-8000-00000000d303";

const PLANT_DM = "00000000-0000-4000-8000-00000000a301";
const PLANT_OTHER = "00000000-0000-4000-8000-00000000a302";
const PLANT_EMPTY = "00000000-0000-4000-8000-00000000a303";

const SKU_DM = "00000000-0000-4000-8000-00000000b301";
const SKU_OTHER = "00000000-0000-4000-8000-00000000b302";

const ROLE_WH_DM = "00000000-0000-4000-8000-00000000f301";
const ROLE_PLAN_DM = "00000000-0000-4000-8000-00000000f302";
const ROLE_WH_OTHER = "00000000-0000-4000-8000-00000000f303";
const ROLE_PLAN_EMPTY = "00000000-0000-4000-8000-00000000f304";
const ROLE_ADMIN_DM = "00000000-0000-4000-8000-00000000f305";

const USER_WH_DM = "00000000-0000-4000-8000-00000000c301";
const USER_PLAN_DM = "00000000-0000-4000-8000-00000000c302";
const USER_WH_OTHER = "00000000-0000-4000-8000-00000000c303";
const USER_PLAN_EMPTY = "00000000-0000-4000-8000-00000000c304";
const USER_ADMIN_DM = "00000000-0000-4000-8000-00000000c305";

const CO_077994 = "00000000-0000-4000-8000-00000000e301";
const CO_003428 = "00000000-0000-4000-8000-00000000e302";

const PO_077994 = "00000000-0000-4000-8000-00000000e311";
const PO_003428 = "00000000-0000-4000-8000-00000000e312";
const PO_OTHER = "00000000-0000-4000-8000-00000000e313";

const BAT_077994 = "00000000-0000-4000-8000-00000000e321";
const BAT_003428 = "00000000-0000-4000-8000-00000000e322";
const BAT_OTHER = "00000000-0000-4000-8000-00000000e323";

const LOT_RM_077994 = "00000000-0000-4000-8000-00000000e331";
const LOT_FG_077994 = "00000000-0000-4000-8000-00000000e332";
const LOT_RM_003428 = "00000000-0000-4000-8000-00000000e333";
const LOT_FG_003428 = "00000000-0000-4000-8000-00000000e334";

const FG_077994 = "00000000-0000-4000-8000-00000000e341";
const FG_003428 = "00000000-0000-4000-8000-00000000e342";

const SHP_077994 = "00000000-0000-4000-8000-00000000e351";
const SHP_003428 = "00000000-0000-4000-8000-00000000e352";

describe("MP-03 (Bug 4): Batch Traceability, Production Orders & Warehouse", () => {
  let app: FastifyInstance;
  let dmWarehouseToken: string;
  let dmPlannerToken: string;
  let dmAdminToken: string;
  let otherWarehouseToken: string;
  let emptyPlannerToken: string;
  let createdHeldBatchId: string;
  const createdHeldBatchNumber = "BAT-DM-MP03-HELD-01";

  beforeAll(async () => {
    const dbCheck = await pool.query(`SELECT current_database() AS db_name`);
    const dbName = String(dbCheck.rows[0]?.db_name || "");
    if (!dbName.endsWith("_test")) {
      throw new Error(`Refusing to run MP-03 write tests against non-test database "${dbName}"`);
    }

    app = await buildApp();
    await app.ready();

    await pool.query(`
      INSERT INTO public.tenants (id, name, slug, status) VALUES
        ('${TENANT_DM}', 'Demo Meats Pvt Ltd (MP03)', 'mp03-demo-meats', 'ACTIVE'),
        ('${TENANT_OTHER}', 'Other Foods Inc (MP03)', 'mp03-other-foods', 'ACTIVE'),
        ('${TENANT_EMPTY}', 'Empty Tenant Corp (MP03)', 'mp03-empty-corp', 'ACTIVE')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.plans (id, name, modules) VALUES
        ('enterprise', 'Enterprise', '${JSON.stringify(CORE_MODULES)}'::jsonb)
      ON CONFLICT (id) DO NOTHING;
    `);

    for (const tid of [TENANT_DM, TENANT_OTHER, TENANT_EMPTY]) {
      await pool.query(`
        INSERT INTO public.subscriptions (tenant_id, plan_id, plan_name, billing_cycle, amount, status, current_period_start, current_period_end)
        SELECT '${tid}', 'enterprise', 'Enterprise', 'ANNUAL', '0.00', 'ACTIVE', NOW(), NOW() + interval '365 days'
        WHERE NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE tenant_id = '${tid}');
      `);
      for (const mod of CORE_MODULES) {
        await pool.query(`
          INSERT INTO public.tenant_modules (tenant_id, module_key, is_enabled)
          VALUES ('${tid}', '${mod}', true)
          ON CONFLICT DO NOTHING;
        `);
      }
    }

    await pool.query(`
      INSERT INTO public.plants (id, tenant_id, code, name, city, timezone, is_active) VALUES
        ('${PLANT_DM}', '${TENANT_DM}', 'DM-MP03-P1', 'Demo Meats Plant 1', 'Chicago', 'America/Chicago', true),
        ('${PLANT_OTHER}', '${TENANT_OTHER}', 'OT-MP03-P1', 'Other Foods Plant 1', 'Dallas', 'America/Chicago', true),
        ('${PLANT_EMPTY}', '${TENANT_EMPTY}', 'EM-MP03-P1', 'Empty Tenant Plant', 'Austin', 'America/Chicago', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.skus (id, tenant_id, plant_id, sku_code, name, category, uom, is_active) VALUES
        ('${SKU_DM}', '${TENANT_DM}', '${PLANT_DM}', 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', 'FINISHED_GOODS', 'Packs', true),
        ('${SKU_OTHER}', '${TENANT_OTHER}', '${PLANT_OTHER}', 'OT-FG-01', 'Other Product 500g', 'FINISHED_GOODS', 'Packs', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.roles (id, tenant_id, code, name) VALUES
        ('${ROLE_WH_DM}', '${TENANT_DM}', 'warehouse', 'Warehouse Manager'),
        ('${ROLE_PLAN_DM}', '${TENANT_DM}', 'planner', 'Production Planner'),
        ('${ROLE_ADMIN_DM}', '${TENANT_DM}', 'admin', 'Company Admin'),
        ('${ROLE_WH_OTHER}', '${TENANT_OTHER}', 'warehouse', 'Warehouse Manager'),
        ('${ROLE_PLAN_EMPTY}', '${TENANT_EMPTY}', 'planner', 'Production Planner')
      ON CONFLICT (id) DO NOTHING;
    `);

    for (const [mod, action] of [
      ["production", "view"],
      ["production", "create"],
      ["production", "edit"],
      ["warehouse", "view"],
      ["warehouse", "create"],
      ["warehouse", "edit"],
      ["planning", "view"],
      ["planning", "create"],
    ]) {
      const code = `${mod}.${action}`;
      const permRes = await pool.query(
        `INSERT INTO public.permissions (code, module, action, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description
         RETURNING id`,
        [code, mod, action, code]
      );
      const permId = permRes.rows[0].id;
      for (const roleId of [ROLE_WH_DM, ROLE_PLAN_DM, ROLE_ADMIN_DM, ROLE_WH_OTHER, ROLE_PLAN_EMPTY]) {
        await pool.query(
          `INSERT INTO public.role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [roleId, permId]
        );
      }
    }

    await pool.query(`
      INSERT INTO public.users (id, tenant_id, plant_id, role_id, email, password_hash, first_name, last_name, status) VALUES
        ('${USER_WH_DM}', '${TENANT_DM}', '${PLANT_DM}', '${ROLE_WH_DM}', 'wh@mp03-demo.test', 'hash', 'Demo', 'Warehouse', 'ACTIVE'),
        ('${USER_PLAN_DM}', '${TENANT_DM}', '${PLANT_DM}', '${ROLE_PLAN_DM}', 'planner@mp03-demo.test', 'hash', 'Demo', 'Planner', 'ACTIVE'),
        ('${USER_ADMIN_DM}', '${TENANT_DM}', '${PLANT_DM}', '${ROLE_ADMIN_DM}', 'admin@mp03-demo.test', 'hash', 'Demo', 'Admin', 'ACTIVE'),
        ('${USER_WH_OTHER}', '${TENANT_OTHER}', '${PLANT_OTHER}', '${ROLE_WH_OTHER}', 'wh@mp03-other.test', 'hash', 'Other', 'Warehouse', 'ACTIVE'),
        ('${USER_PLAN_EMPTY}', '${TENANT_EMPTY}', '${PLANT_EMPTY}', '${ROLE_PLAN_EMPTY}', 'planner@mp03-empty.test', 'hash', 'Empty', 'Planner', 'ACTIVE')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.user_roles ("userId", "roleId") VALUES
        ('${USER_WH_DM}', '${ROLE_WH_DM}'),
        ('${USER_PLAN_DM}', '${ROLE_PLAN_DM}'),
        ('${USER_ADMIN_DM}', '${ROLE_ADMIN_DM}'),
        ('${USER_WH_OTHER}', '${ROLE_WH_OTHER}'),
        ('${USER_PLAN_EMPTY}', '${ROLE_PLAN_EMPTY}')
      ON CONFLICT DO NOTHING;
    `);

    // Seed Customer Orders, Production Orders, Batches, Lots, Transactions, Finished Goods & Shipments
    await pool.query(`
      INSERT INTO public.customer_orders (id, tenant_id, plant_id, order_number, customer_name, sku_id, quantity, uom, requested_date, status) VALUES
        ('${CO_077994}', '${TENANT_DM}', '${PLANT_DM}', 'CO-DM-077994', 'Midwest Grocers', '${SKU_DM}', 100, 'Packs', '2027-01-08', 'Open'),
        ('${CO_003428}', '${TENANT_DM}', '${PLANT_DM}', 'CO-DM-003428', 'Midwest Grocers', '${SKU_DM}', 100, 'Packs', '2027-01-09', 'Open')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.production_orders (id, tenant_id, plant_id, order_number, sku_id, target_quantity, produced_quantity, uom, status, order_type, planned_start, planned_end) VALUES
        ('${PO_077994}', '${TENANT_DM}', '${PLANT_DM}', 'PO-DM-077994', '${SKU_DM}', 100, 100, 'Packs', 'RELEASED_TO_WAREHOUSE', 'PROCESSING', NOW() - interval '2 days', NOW() - interval '1 day'),
        ('${PO_003428}', '${TENANT_DM}', '${PLANT_DM}', 'PO-DM-003428', '${SKU_DM}', 100, 100, 'Packs', 'RELEASED_TO_WAREHOUSE', 'PROCESSING', NOW() - interval '2 days', NOW() - interval '1 day'),
        ('${PO_OTHER}', '${TENANT_OTHER}', '${PLANT_OTHER}', 'PO-OT-999999', '${SKU_OTHER}', 50, 50, 'Packs', 'RELEASED', 'PROCESSING', NOW() - interval '2 days', NOW() - interval '1 day')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.batches (id, tenant_id, plant_id, production_order_id, batch_number, sku_id, recipe_version, target_volume, actual_volume, uom, tank_number, status, current_step, progress_percent) VALUES
        ('${BAT_077994}', '${TENANT_DM}', '${PLANT_DM}', '${PO_077994}', 'BAT-DM-077994', '${SKU_DM}', 'v1.0', 100, 100, 'Packs', 'Processing Line 1', 'Released', 4, 100),
        ('${BAT_003428}', '${TENANT_DM}', '${PLANT_DM}', '${PO_003428}', 'BAT-DM-003428', '${SKU_DM}', 'v1.0', 100, 100, 'Packs', 'Processing Line 1', 'Released', 4, 100),
        ('${BAT_OTHER}', '${TENANT_OTHER}', '${PLANT_OTHER}', '${PO_OTHER}', 'BAT-OT-999999', '${SKU_OTHER}', 'v1.0', 50, 50, 'Packs', 'Other Tank 1', 'Released', 4, 100)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.inventory_lots (id, tenant_id, plant_id, lot_number, lot_type, sku_id, supplier_name, initial_quantity, current_quantity, uom, status) VALUES
        ('${LOT_RM_077994}', '${TENANT_DM}', '${PLANT_DM}', 'LOT-RM-E2E-077994', 'RAW_MATERIAL', '${SKU_DM}', 'Prime Farms Co', 50, 50, 'kg', 'QUARANTINED'),
        ('${LOT_FG_077994}', '${TENANT_DM}', '${PLANT_DM}', 'LOT-FG-E2E-077994', 'FINISHED_GOOD', '${SKU_DM}', 'Internal', 60, 60, 'Packs', 'RELEASED'),
        ('${LOT_RM_003428}', '${TENANT_DM}', '${PLANT_DM}', 'LOT-RM-E2E-003428', 'RAW_MATERIAL', '${SKU_DM}', 'Prime Farms Co', 50, 50, 'kg', 'QUARANTINED'),
        ('${LOT_FG_003428}', '${TENANT_DM}', '${PLANT_DM}', 'LOT-FG-E2E-003428', 'FINISHED_GOOD', '${SKU_DM}', 'Internal', 60, 60, 'Packs', 'RELEASED')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.inventory_transactions (tenant_id, plant_id, lot_id, type, quantity, uom, reference_type, reference_id, notes) VALUES
        ('${TENANT_DM}', '${PLANT_DM}', '${LOT_RM_077994}', 'ISSUE', 50, 'kg', 'BATCH', 'BAT-DM-077994', 'Issued to BAT-DM-077994'),
        ('${TENANT_DM}', '${PLANT_DM}', '${LOT_FG_077994}', 'RECEIPT', 60, 'Packs', 'QA_RELEASE', 'QAREL:BAT-DM-077994', 'Released from BAT-DM-077994'),
        ('${TENANT_DM}', '${PLANT_DM}', '${LOT_RM_003428}', 'ISSUE', 50, 'kg', 'BATCH', 'BAT-DM-003428', 'Issued to BAT-DM-003428'),
        ('${TENANT_DM}', '${PLANT_DM}', '${LOT_FG_003428}', 'RECEIPT', 60, 'Packs', 'QA_RELEASE', 'QAREL:BAT-DM-003428', 'Released from BAT-DM-003428');
    `);

    await pool.query(`
      INSERT INTO public.finished_goods (id, tenant_id, plant_id, sku, product_name, finished_lot, batch_number, quantity, storage_location, qa_status, shipment_status, destination) VALUES
        ('${FG_077994}', '${TENANT_DM}', '${PLANT_DM}', 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', 'FG-BAT-DM-077994', 'BAT-DM-077994', '100 Packs', 'Cold Room A', 'QA Released', 'Ready to Ship', 'Midwest Grocers'),
        ('${FG_003428}', '${TENANT_DM}', '${PLANT_DM}', 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', 'FG-BAT-DM-003428', 'BAT-DM-003428', '100 Packs', 'Cold Room A', 'QA Released', 'Ready to Ship', 'Midwest Grocers')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.shipment_orders (id, tenant_id, plant_id, shipment_number, order_number, customer_name, destination, status, shipped_lots, carrier) VALUES
        ('${SHP_077994}', '${TENANT_DM}', '${PLANT_DM}', 'SHP-DM-077994', 'CO-DM-077994', 'Midwest Grocers', 'Chicago DC', 'Dispatched', '["LOT-FG-E2E-077994"]'::jsonb, 'ColdChain Logistics'),
        ('${SHP_003428}', '${TENANT_DM}', '${PLANT_DM}', 'SHP-DM-003428', 'CO-DM-003428', 'Midwest Grocers', 'Chicago DC', 'Dispatched', '["LOT-FG-E2E-003428"]'::jsonb, 'ColdChain Logistics')
      ON CONFLICT (id) DO NOTHING;
    `);

    dmWarehouseToken = app.jwt.sign({ userId: USER_WH_DM, tenantId: TENANT_DM, plantId: PLANT_DM, role: "warehouse" });
    dmPlannerToken = app.jwt.sign({ userId: USER_PLAN_DM, tenantId: TENANT_DM, plantId: PLANT_DM, role: "planner" });
    dmAdminToken = app.jwt.sign({ userId: USER_ADMIN_DM, tenantId: TENANT_DM, plantId: PLANT_DM, role: "admin" });
    otherWarehouseToken = app.jwt.sign({ userId: USER_WH_OTHER, tenantId: TENANT_OTHER, plantId: PLANT_OTHER, role: "warehouse" });
    emptyPlannerToken = app.jwt.sign({ userId: USER_PLAN_EMPTY, tenantId: TENANT_EMPTY, plantId: PLANT_EMPTY, role: "planner" });
  });

  afterAll(async () => {
    const tids = `'${TENANT_DM}','${TENANT_OTHER}','${TENANT_EMPTY}'`;
    await pool.query(`DELETE FROM public.recall_events WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.quality_holds WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.shipment_orders WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.finished_goods WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.inventory_transactions WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.inventory_lots WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.batches WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.production_orders WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.customer_orders WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.user_roles WHERE "userId" IN ('${USER_WH_DM}','${USER_PLAN_DM}','${USER_ADMIN_DM}','${USER_WH_OTHER}','${USER_PLAN_EMPTY}');`).catch(() => {});
    await pool.query(`DELETE FROM public.users WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.role_permissions WHERE role_id IN ('${ROLE_WH_DM}','${ROLE_PLAN_DM}','${ROLE_ADMIN_DM}','${ROLE_WH_OTHER}','${ROLE_PLAN_EMPTY}');`).catch(() => {});
    await pool.query(`DELETE FROM public.roles WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.skus WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.plants WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.tenant_modules WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.subscriptions WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.tenants WHERE id IN (${tids});`).catch(() => {});
    await app.close();
  });

  // 1. Planner Batch & Production Order Counts + Tenant Isolation
  it("1. Planner processing batches and production orders reconcile per tenant (Demo Meats vs Empty Org)", async () => {
    const dmBatchesRes = await app.inject({
      method: "GET",
      url: "/api/v1/planning/processing-batches",
      headers: { Authorization: `Bearer ${dmPlannerToken}` },
    });
    expect(dmBatchesRes.statusCode).toBe(200);
    const dmBatches = dmBatchesRes.json().data;
    expect(dmBatches.length).toBe(2);
    expect(dmBatches.map((b: any) => b.batchNumber).sort()).toEqual(["BAT-DM-003428", "BAT-DM-077994"]);
    expect(dmBatches.every((b: any) => b.productionOrderId && b.productionOrderNumber?.startsWith("PO-DM-"))).toBe(true);

    const dmOrdersRes = await app.inject({
      method: "GET",
      url: "/api/v1/production/orders",
      headers: { Authorization: `Bearer ${dmPlannerToken}` },
    });
    expect(dmOrdersRes.statusCode).toBe(200);
    expect(dmOrdersRes.json().data.length).toBe(2);

    const emptyBatchesRes = await app.inject({
      method: "GET",
      url: "/api/v1/planning/processing-batches",
      headers: { Authorization: `Bearer ${emptyPlannerToken}` },
    });
    expect(emptyBatchesRes.statusCode).toBe(200);
    expect(emptyBatchesRes.json().data).toEqual([]);

    const emptyOrdersRes = await app.inject({
      method: "GET",
      url: "/api/v1/production/orders",
      headers: { Authorization: `Bearer ${emptyPlannerToken}` },
    });
    expect(emptyOrdersRes.statusCode).toBe(200);
    expect(emptyOrdersRes.json().data).toEqual([]);
  });

  // 2. Exact Batch Traceability for BAT-DM-077994 & BAT-DM-003428 (Warehouse + 360 Genealogy)
  it("2. Traces BAT-DM-077994 and BAT-DM-003428 end-to-end with real DB records (no mock supermarkets)", async () => {
    for (const [batchNum, poNum, coNum, shpNum] of [
      ["BAT-DM-077994", "PO-DM-077994", "CO-DM-077994", "SHP-DM-077994"],
      ["BAT-DM-003428", "PO-DM-003428", "CO-DM-003428", "SHP-DM-003428"],
    ]) {
      const whRes = await app.inject({
        method: "GET",
        url: `/api/v1/warehouse/traceability?lot=${encodeURIComponent(batchNum)}`,
        headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      });
      expect(whRes.statusCode).toBe(200);
      const payload = whRes.json().data;
      expect(payload.notFound).toBe(false);
      expect(payload.activeLot.lotNumber).toBe(batchNum);
      expect(payload.activeLot.productionOrder?.orderNumber).toBe(poNum);
      expect(payload.activeLot.customerOrder?.orderNumber).toBe(coNum);
      expect(payload.activeLot.forwardTrace.shipments.some((s: any) => s.shipmentNumber === shpNum)).toBe(true);
      expect(payload.activeLot.lots.length).toBeGreaterThanOrEqual(2);
      expect(payload.activeLot.transactions.length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(payload)).not.toContain("Crestview Supermarkets");
      expect(JSON.stringify(payload)).not.toContain("Atlas Wholesale Club");

      const genRes = await app.inject({
        method: "GET",
        url: `/api/v1/traceability/genealogy/${encodeURIComponent(batchNum)}`,
        headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      });
      expect(genRes.statusCode).toBe(200);
      const gen = genRes.json().data;
      expect(gen.centerLot).toBe(batchNum);
      expect(gen.productionOrder?.orderNumber).toBe(poNum);
      expect(gen.customerOrder?.orderNumber).toBe(coNum);
      expect(gen.shipments.some((s: any) => s.shipmentNumber === shpNum)).toBe(true);
      expect(JSON.stringify(gen)).not.toContain("Crestview Supermarkets");
      expect(JSON.stringify(gen)).not.toContain("Atlas Wholesale Club");
    }
  });

  // 3. Empty ?lot= parameter handling
  it("3. Empty ?lot= query returns tenant batch list cleanly without false notFound", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/warehouse/traceability?lot=",
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
    });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.notFound).toBe(false);
    expect(data.batches.length).toBeGreaterThanOrEqual(2);
    expect(data.batches.every((b: any) => !String(b.batchNumber).includes("OT-999999"))).toBe(true);
  });

  // 4. Unknown batch lookup
  it("4. Unknown batch lookup returns notFound=true on warehouse traceability and 404 on genealogy", async () => {
    const whRes = await app.inject({
      method: "GET",
      url: "/api/v1/warehouse/traceability?lot=BAT-DOES-NOT-EXIST-999",
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
    });
    expect(whRes.statusCode).toBe(200);
    expect(whRes.json().data.notFound).toBe(true);
    expect(whRes.json().data.activeLot).toBeNull();

    const genRes = await app.inject({
      method: "GET",
      url: "/api/v1/traceability/genealogy/BAT-DOES-NOT-EXIST-999",
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
    });
    expect(genRes.statusCode).toBe(404);
  });

  // 5. Cross-tenant batch lookup & cross-tenant Production Order rejection
  it("5. Rejects cross-tenant batch lookup and cross-tenant Production Order association", async () => {
    // Tenant B cannot trace Demo Meats batch via warehouse traceability
    const crossWh = await app.inject({
      method: "GET",
      url: "/api/v1/warehouse/traceability?lot=BAT-DM-077994",
      headers: { Authorization: `Bearer ${otherWarehouseToken}` },
    });
    expect(crossWh.statusCode).toBe(200);
    expect(crossWh.json().data.notFound).toBe(true);
    expect(crossWh.json().data.activeLot).toBeNull();

    // Tenant B cannot trace Demo Meats batch via 360 genealogy
    const crossGen = await app.inject({
      method: "GET",
      url: "/api/v1/traceability/genealogy/BAT-DM-077994",
      headers: { Authorization: `Bearer ${otherWarehouseToken}` },
    });
    expect(crossGen.statusCode).toBe(404);

    // Tenant B cannot create a batch linked to Demo Meats' Production Order
    const crossCreate = await app.inject({
      method: "POST",
      url: "/api/v1/warehouse/traceability/batch",
      headers: { Authorization: `Bearer ${otherWarehouseToken}` },
      payload: {
        batchNumber: "BAT-CROSS-TENANT-ATTEMPT",
        productionOrderId: PO_077994,
        targetVolume: 50,
        uom: "Packs",
        recipeVersion: "v1.0",
      },
    });
    expect(crossCreate.statusCode).toBe(403);

    // Planner cannot create processing batch linked to foreign tenant PO
    const crossPlannerCreate = await app.inject({
      method: "POST",
      url: "/api/v1/planning/processing-batches",
      headers: { Authorization: `Bearer ${dmPlannerToken}` },
      payload: {
        batchCode: "BAT-DM-FOREIGN-PO",
        productionOrderId: PO_OTHER,
        targetVolume: 50,
        uom: "Packs",
      },
    });
    expect(crossPlannerCreate.statusCode).toBe(403);
  });

  // 6. Missing Production Order rejection
  it("6. Rejects batch creation when productionOrderId is missing (400)", async () => {
    const whNoPo = await app.inject({
      method: "POST",
      url: "/api/v1/warehouse/traceability/batch",
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      payload: {
        batchNumber: "BAT-DM-NO-PO",
        targetVolume: 100,
        uom: "Packs",
      },
    });
    expect(whNoPo.statusCode).toBe(400);
    expect(JSON.stringify(whNoPo.json()).toLowerCase()).toContain("production order");

    const planNoPo = await app.inject({
      method: "POST",
      url: "/api/v1/planning/processing-batches",
      headers: { Authorization: `Bearer ${dmPlannerToken}` },
      payload: {
        batchCode: "BAT-PLAN-NO-PO",
        targetVolume: 100,
        uom: "Packs",
      },
    });
    expect(planNoPo.statusCode).toBe(400);
  });

  // 7. Held Batch creation + Quality Hold persistence
  it("7. Creates a batch with authorized Production Order and persists Held status + active Quality Hold", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/warehouse/traceability/batch",
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      payload: {
        batchNumber: createdHeldBatchNumber,
        productionOrderId: PO_077994,
        targetVolume: 120,
        uom: "Packs",
        tankNumber: "Tank T-04",
        recipeVersion: "v1.0",
        notes: "MP-03 held batch test",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().data;
    expect(created.batchNumber).toBe(createdHeldBatchNumber);
    expect(created.productionOrderId).toBe(PO_077994);
    createdHeldBatchId = created.id;

    // Apply Quality Hold via recall endpoint (exact flow used by Traceability.jsx when status === "Held")
    const holdRes = await app.inject({
      method: "POST",
      url: "/api/v1/warehouse/traceability/recall",
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      payload: {
        lotNumber: createdHeldBatchNumber,
        action: "HOLD",
        reason: "MP-03 QA Metal Detector Check",
      },
    });
    expect(holdRes.statusCode).toBe(200);

    // Verify DB persistence in both public.batches and public.quality_holds
    const batchRow = await pool.query(
      `SELECT id, status, production_order_id, recipe_version FROM public.batches WHERE id = $1 AND tenant_id = $2`,
      [createdHeldBatchId, TENANT_DM]
    );
    expect(batchRow.rows.length).toBe(1);
    expect(batchRow.rows[0].status).toBe("Held");
    expect(batchRow.rows[0].production_order_id).toBe(PO_077994);
    expect(batchRow.rows[0].recipe_version).toBe("v1.0");

    const holdRows = await pool.query(
      `SELECT id, status, reason, batch_id FROM public.quality_holds WHERE batch_id = $1 AND tenant_id = $2`,
      [createdHeldBatchId, TENANT_DM]
    );
    expect(holdRows.rows.length).toBeGreaterThanOrEqual(1);
    expect(holdRows.rows[0].status).toBe("ACTIVE_HOLD");
    expect(holdRows.rows[0].reason).toContain("MP-03 QA Metal Detector Check");
  });

  // 8. Refresh / reopen persistence across Warehouse & Planner
  it("8. Held batch, Production Order link, and Quality Hold persist across fresh API reads in Warehouse and Planner", async () => {
    const whTrace = await app.inject({
      method: "GET",
      url: `/api/v1/warehouse/traceability?lot=${encodeURIComponent(createdHeldBatchNumber)}`,
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
    });
    expect(whTrace.statusCode).toBe(200);
    const activeLot = whTrace.json().data.activeLot;
    expect(activeLot.lotNumber).toBe(createdHeldBatchNumber);
    expect(activeLot.isQuarantined).toBe(true);
    expect(activeLot.qaStatus).toContain("MP-03 QA Metal Detector Check");
    expect(activeLot.productionOrder?.id).toBe(PO_077994);
    expect(activeLot.productionOrder?.orderNumber).toBe("PO-DM-077994");

    const plannerRes = await app.inject({
      method: "GET",
      url: "/api/v1/planning/processing-batches",
      headers: { Authorization: `Bearer ${dmPlannerToken}` },
    });
    expect(plannerRes.statusCode).toBe(200);
    const foundInPlanner = plannerRes.json().data.find((b: any) => b.batchNumber === createdHeldBatchNumber);
    expect(foundInPlanner).toBeTruthy();
    expect(foundInPlanner.productionOrderId).toBe(PO_077994);
    expect(foundInPlanner.productionOrderNumber).toBe("PO-DM-077994");
  });

  // 9. Edit batch preserves/updates Production Order linkage & rejects cross-tenant PO
  it("9. Edit batch retains or updates tenant-scoped Production Order and rejects foreign PO (403)", async () => {
    // Reject foreign tenant PO on update
    const crossEdit = await app.inject({
      method: "PUT",
      url: `/api/v1/warehouse/traceability/batch/${createdHeldBatchId}`,
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      payload: {
        batchNumber: createdHeldBatchNumber,
        productionOrderId: PO_OTHER,
        targetVolume: 120,
      },
    });
    expect(crossEdit.statusCode).toBe(403);

    // Update to valid same-tenant PO (PO_003428)
    const validEdit = await app.inject({
      method: "PUT",
      url: `/api/v1/warehouse/traceability/batch/${createdHeldBatchId}`,
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      payload: {
        batchNumber: createdHeldBatchNumber,
        productionOrderId: PO_003428,
        targetVolume: 125,
        tankNumber: "Tank T-05",
      },
    });
    expect(validEdit.statusCode).toBe(200);
    expect(validEdit.json().data.productionOrderId).toBe(PO_003428);

    // Edit omitting productionOrderId preserves PO_003428
    const keepEdit = await app.inject({
      method: "PUT",
      url: `/api/v1/warehouse/traceability/batch/${createdHeldBatchId}`,
      headers: { Authorization: `Bearer ${dmWarehouseToken}` },
      payload: {
        targetVolume: 130,
      },
    });
    expect(keepEdit.statusCode).toBe(200);
    expect(keepEdit.json().data.productionOrderId).toBe(PO_003428);
  });

  // 10. Real Recall Simulation + API error propagation on unknown/cross-tenant lots
  it("10. Digital recall simulation persists real DB-derived impactSummary and returns 404 for unknown/cross-tenant lots", async () => {
    const simRes = await app.inject({
      method: "POST",
      url: "/api/v1/traceability/recall/simulate",
      headers: { Authorization: `Bearer ${dmAdminToken}` },
      payload: {
        lotNumber: "BAT-DM-077994",
        reason: "MP-03 Real Recall Audit",
      },
    });
    expect(simRes.statusCode).toBe(200);
    const simData = simRes.json().data;
    expect(simData.targetLotNumber).toBe("BAT-DM-077994");
    expect(simData.impactSummary.customersAffected).toContain("Midwest Grocers");
    expect(JSON.stringify(simData)).not.toContain("Crestview Supermarkets");
    expect(JSON.stringify(simData)).not.toContain("Atlas Wholesale Club");

    const crossSim = await app.inject({
      method: "POST",
      url: "/api/v1/traceability/recall/simulate",
      headers: { Authorization: `Bearer ${otherWarehouseToken}` },
      payload: {
        lotNumber: "BAT-DM-077994",
        reason: "Cross-tenant attempt",
      },
    });
    expect(crossSim.statusCode).toBe(404);
  });
});
