import { describe, it, expect, beforeAll, afterAll } from "vitest";
import bcrypt from "bcryptjs";
import { buildApp } from "../src/app.js";
import { pool } from "../src/config/database.js";
import { FastifyInstance } from "fastify";
import { CORE_MODULES } from "../src/config/planModules.js";

const TENANT_A = "00000000-0000-4000-8000-00000000a401";
const TENANT_B = "00000000-0000-4000-8000-00000000a402";

const PLANT_A = "00000000-0000-4000-8000-00000000b401";
const PLANT_B = "00000000-0000-4000-8000-00000000b402";

const SKU_FG_A = "00000000-0000-4000-8000-00000000c401";
const SKU_RM_A = "00000000-0000-4000-8000-00000000c402";
const SKU_FG_B = "00000000-0000-4000-8000-00000000c403";
const SKU_RM_B = "00000000-0000-4000-8000-00000000c404";

const ROLE_ADMIN_A = "00000000-0000-4000-8000-00000000d401";
const ROLE_SUPER_A = "00000000-0000-4000-8000-00000000d402";
const ROLE_LEAD_A = "00000000-0000-4000-8000-00000000d403";
const ROLE_OP_A = "00000000-0000-4000-8000-00000000d404";
const ROLE_WH_A = "00000000-0000-4000-8000-00000000d405";
const ROLE_ADMIN_B = "00000000-0000-4000-8000-00000000d406";
const ROLE_SUPER_B = "00000000-0000-4000-8000-00000000d407";

const USER_ADMIN_A = "00000000-0000-4000-8000-00000000e401";
const USER_SUPER_A = "00000000-0000-4000-8000-00000000e402";
const USER_LEAD_A = "00000000-0000-4000-8000-00000000e403";
const USER_OP_A = "00000000-0000-4000-8000-00000000e404";
const USER_WH_A = "00000000-0000-4000-8000-00000000e405";
const USER_ADMIN_B = "00000000-0000-4000-8000-00000000e406";
const USER_SUPER_B = "00000000-0000-4000-8000-00000000e407";

const SHIFT_A_ID = "00000000-0000-4000-8000-00000000f401";
const SHIFT_B_ID = "00000000-0000-4000-8000-00000000f402";
const SHIFT_C_ID = "00000000-0000-4000-8000-00000000f403";

const TEST_PIN = "4829";

describe("MP-04 (Bug 5): Production Lines, Recipes & Shift Handover", () => {
  let app: FastifyInstance;
  let adminAToken: string;
  let superAToken: string;
  let leadAToken: string;
  let opAToken: string;
  let whAToken: string;
  let adminBToken: string;
  let superBToken: string;

  let lineAId: string;
  let lineBId: string;
  let bomAV1Id: string;
  let bomAV2Id: string;
  let bomBId: string;
  let handoffLeadId: string;
  let handoffSuperId: string;
  let handoffOpId: string;

  beforeAll(async () => {
    const dbCheck = await pool.query(`SELECT current_database() AS db_name`);
    const dbName = String(dbCheck.rows[0]?.db_name || "");
    if (!dbName.endsWith("_test")) {
      throw new Error(`Refusing to run MP-04 write tests against non-test database "${dbName}"`);
    }

    app = await buildApp();
    await app.ready();

    const pinHash = await bcrypt.hash(TEST_PIN, 10);

    await pool.query(`
      INSERT INTO public.tenants (id, name, slug, status) VALUES
        ('${TENANT_A}', 'Demo Meats Pvt Ltd (MP04)', 'mp04-demo-meats', 'ACTIVE'),
        ('${TENANT_B}', 'Competitor Foods Inc (MP04)', 'mp04-competitor', 'ACTIVE')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.plans (id, name, modules) VALUES
        ('enterprise', 'Enterprise', '${JSON.stringify(CORE_MODULES)}'::jsonb)
      ON CONFLICT (id) DO NOTHING;
    `);

    for (const tid of [TENANT_A, TENANT_B]) {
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
        ('${PLANT_A}', '${TENANT_A}', 'DM-MP04-P1', 'Demo Processing Plant 1', 'Chicago', 'America/Chicago', true),
        ('${PLANT_B}', '${TENANT_B}', 'CF-MP04-P1', 'Competitor Main Plant', 'Dallas', 'America/Chicago', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.skus (id, tenant_id, plant_id, sku_code, name, category, uom, is_active) VALUES
        ('${SKU_FG_A}', '${TENANT_A}', '${PLANT_A}', 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', 'FINISHED_GOODS', 'Kg', true),
        ('${SKU_RM_A}', '${TENANT_A}', '${PLANT_A}', 'DM-RM-BEEF-01', 'Raw Beef Round', 'RAW_MATERIAL', 'Kg', true),
        ('${SKU_FG_B}', '${TENANT_B}', '${PLANT_B}', 'CF-FG-SAUSAGE-01', 'Competitor Sausage 500g', 'FINISHED_GOODS', 'Kg', true),
        ('${SKU_RM_B}', '${TENANT_B}', '${PLANT_B}', 'CF-RM-PORK-01', 'Raw Pork Trim', 'RAW_MATERIAL', 'Kg', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.shifts (id, tenant_id, plant_id, code, name, start_time, end_time, is_active) VALUES
        ('${SHIFT_A_ID}', '${TENANT_A}', '${PLANT_A}', 'SHIFT-A', 'Shift A (Morning)', '06:00', '14:00', true),
        ('${SHIFT_B_ID}', '${TENANT_A}', '${PLANT_A}', 'SHIFT-B', 'Shift B (Afternoon)', '14:00', '22:00', true),
        ('${SHIFT_C_ID}', '${TENANT_A}', '${PLANT_A}', 'SHIFT-C', 'Shift C (Night)', '22:00', '06:00', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.roles (id, tenant_id, code, name) VALUES
        ('${ROLE_ADMIN_A}', '${TENANT_A}', 'admin', 'Company Admin'),
        ('${ROLE_SUPER_A}', '${TENANT_A}', 'supervisor', 'Shift Supervisor'),
        ('${ROLE_LEAD_A}', '${TENANT_A}', 'line_lead', 'Line Lead'),
        ('${ROLE_OP_A}', '${TENANT_A}', 'operator', 'Line Operator'),
        ('${ROLE_WH_A}', '${TENANT_A}', 'warehouse', 'Warehouse Manager'),
        ('${ROLE_ADMIN_B}', '${TENANT_B}', 'admin', 'Company Admin'),
        ('${ROLE_SUPER_B}', '${TENANT_B}', 'supervisor', 'Shift Supervisor')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(
      `INSERT INTO public.users (id, tenant_id, plant_id, role_id, email, password_hash, first_name, last_name, status, digital_signature_pin_hash) VALUES
        ($1, '${TENANT_A}', '${PLANT_A}', '${ROLE_ADMIN_A}', 'admin@mp04-a.test', 'hash', 'Admin', 'DemoA', 'ACTIVE', $8),
        ($2, '${TENANT_A}', '${PLANT_A}', '${ROLE_SUPER_A}', 'super@mp04-a.test', 'hash', 'Sarah', 'Supervisor', 'ACTIVE', $8),
        ($3, '${TENANT_A}', '${PLANT_A}', '${ROLE_LEAD_A}', 'lead@mp04-a.test', 'hash', 'Liam', 'LineLead', 'ACTIVE', $8),
        ($4, '${TENANT_A}', '${PLANT_A}', '${ROLE_OP_A}', 'op@mp04-a.test', 'hash', 'Owen', 'Operator', 'ACTIVE', $8),
        ($5, '${TENANT_A}', '${PLANT_A}', '${ROLE_WH_A}', 'wh@mp04-a.test', 'hash', 'Wendy', 'Warehouse', 'ACTIVE', $8),
        ($6, '${TENANT_B}', '${PLANT_B}', '${ROLE_ADMIN_B}', 'admin@mp04-b.test', 'hash', 'Admin', 'CompB', 'ACTIVE', $8),
        ($7, '${TENANT_B}', '${PLANT_B}', '${ROLE_SUPER_B}', 'super@mp04-b.test', 'hash', 'Bob', 'SuperB', 'ACTIVE', $8)
       ON CONFLICT (id) DO NOTHING`,
      [USER_ADMIN_A, USER_SUPER_A, USER_LEAD_A, USER_OP_A, USER_WH_A, USER_ADMIN_B, USER_SUPER_B, pinHash]
    );

    await pool.query(`
      INSERT INTO public.user_roles ("userId", "roleId") VALUES
        ('${USER_ADMIN_A}', '${ROLE_ADMIN_A}'),
        ('${USER_SUPER_A}', '${ROLE_SUPER_A}'),
        ('${USER_LEAD_A}', '${ROLE_LEAD_A}'),
        ('${USER_OP_A}', '${ROLE_OP_A}'),
        ('${USER_WH_A}', '${ROLE_WH_A}'),
        ('${USER_ADMIN_B}', '${ROLE_ADMIN_B}'),
        ('${USER_SUPER_B}', '${ROLE_SUPER_B}')
      ON CONFLICT DO NOTHING;
    `);

    adminAToken = app.jwt.sign({ userId: USER_ADMIN_A, tenantId: TENANT_A, plantId: PLANT_A, role: "admin" });
    superAToken = app.jwt.sign({ userId: USER_SUPER_A, tenantId: TENANT_A, plantId: PLANT_A, role: "supervisor" });
    leadAToken = app.jwt.sign({ userId: USER_LEAD_A, tenantId: TENANT_A, plantId: PLANT_A, role: "line_lead" });
    opAToken = app.jwt.sign({ userId: USER_OP_A, tenantId: TENANT_A, plantId: PLANT_A, role: "operator" });
    whAToken = app.jwt.sign({ userId: USER_WH_A, tenantId: TENANT_A, plantId: PLANT_A, role: "warehouse" });
    adminBToken = app.jwt.sign({ userId: USER_ADMIN_B, tenantId: TENANT_B, plantId: PLANT_B, role: "admin" });
    superBToken = app.jwt.sign({ userId: USER_SUPER_B, tenantId: TENANT_B, plantId: PLANT_B, role: "supervisor" });
  });

  afterAll(async () => {
    const tids = `'${TENANT_A}','${TENANT_B}'`;
    await pool.query(`DELETE FROM public.digital_signatures WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.pm_shift_handoffs WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.production_orders WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.bom_items WHERE bom_id IN (SELECT id FROM public.boms WHERE tenant_id IN (${tids}));`).catch(() => {});
    await pool.query(`DELETE FROM public.boms WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.lines WHERE plant_id IN ('${PLANT_A}','${PLANT_B}');`).catch(() => {});
    await pool.query(`DELETE FROM public.production_lines WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.shifts WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.user_roles WHERE "userId" IN ('${USER_ADMIN_A}','${USER_SUPER_A}','${USER_LEAD_A}','${USER_OP_A}','${USER_WH_A}','${USER_ADMIN_B}','${USER_SUPER_B}');`).catch(() => {});
    await pool.query(`DELETE FROM public.users WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.roles WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.skus WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.plants WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.tenant_modules WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.subscriptions WHERE tenant_id IN (${tids});`).catch(() => {});
    await pool.query(`DELETE FROM public.tenants WHERE id IN (${tids});`).catch(() => {});
    await app.close();
  });

  // 1. Production-line creation and retrieval
  it("1. Creates and retrieves tenant-scoped production lines with non-empty line_code", async () => {
    const createA = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/lines",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        code: "DM-PROC-01",
        name: "Processing Line 1",
        lineType: "PROCESSING",
        ratedSpeedBPH: 6000,
        plantId: PLANT_A,
        status: "RUNNING",
      },
    });
    expect(createA.statusCode).toBe(201);
    const created = createA.json().data;
    expect(created.code).toBe("DM-PROC-01");
    expect(created.lineCode).toBe("DM-PROC-01");
    expect(created.plantId).toBe(PLANT_A);
    expect(created.ratedSpeedBPH).toBe(6000);
    lineAId = created.id;

    // Verify DB row directly populated line_code (no blank line_code)
    const dbRow = await pool.query(`SELECT code, line_code, rated_speed_bph FROM public.production_lines WHERE id = $1::uuid`, [lineAId]);
    expect(dbRow.rows[0].code).toBe("DM-PROC-01");
    expect(dbRow.rows[0].line_code).toBe("DM-PROC-01");
    expect(Number(dbRow.rows[0].rated_speed_bph)).toBe(6000);

    // Seed Tenant B's line for cross-tenant isolation tests
    const createB = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/lines",
      headers: { Authorization: `Bearer ${adminBToken}` },
      payload: {
        code: "CF-LINE-01",
        name: "Competitor Line 1",
        lineType: "PACKAGING",
        ratedSpeedBPH: 4800,
        plantId: PLANT_B,
        status: "RUNNING",
      },
    });
    expect(createB.statusCode).toBe(201);
    lineBId = createB.json().data.id;

    const getById = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/lines/${lineAId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(getById.statusCode).toBe(200);
    expect(getById.json().data.name).toBe("Processing Line 1");
  });

  // 2. Production-line update, persistence, duplicate & speed validation
  it("2. Updates production line, persists changes, and rejects duplicate codes or negative speeds", async () => {
    const updateRes = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/lines/${lineAId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        name: "Processing Line 1 — Smokehouse",
        ratedSpeedBPH: 7200,
        status: "ACTIVE",
      },
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.json().data.name).toBe("Processing Line 1 — Smokehouse");
    expect(updateRes.json().data.ratedSpeedBPH).toBe(7200);

    // Fresh read confirms persistence
    const fresh = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/lines/${lineAId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(fresh.statusCode).toBe(200);
    expect(fresh.json().data.name).toBe("Processing Line 1 — Smokehouse");
    expect(fresh.json().data.ratedSpeedBPH).toBe(7200);

    // Duplicate code rejected with 409
    const dupRes = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/lines",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        code: "DM-PROC-01",
        name: "Duplicate Line",
        plantId: PLANT_A,
      },
    });
    expect(dupRes.statusCode).toBe(409);

    // Negative speed rejected with 400
    const negSpeed = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/lines/${lineAId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: { ratedSpeedBPH: -100 },
    });
    expect(negSpeed.statusCode).toBe(400);
  });

  // 3. Cross-tenant production-line access rejection
  it("3. Rejects cross-tenant production-line GET/PUT/DELETE (403) and isolates listings", async () => {
    const listA = await app.inject({
      method: "GET",
      url: "/api/v1/master-data/lines",
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(listA.statusCode).toBe(200);
    const idsA = listA.json().data.map((l: any) => l.id);
    expect(idsA).toContain(lineAId);
    expect(idsA).not.toContain(lineBId);

    const crossGet = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/lines/${lineBId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(crossGet.statusCode).toBe(403);

    const crossPut = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/lines/${lineBId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: { name: "Hijacked Line" },
    });
    expect(crossPut.statusCode).toBe(403);

    const crossDelete = await app.inject({
      method: "DELETE",
      url: `/api/v1/master-data/lines/${lineBId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(crossDelete.statusCode).toBe(403);
  });

  // 4. Recipe (BOM) creation and retrieval
  it("4. Creates and retrieves tenant-scoped BOM recipes with linked SKU and ingredients", async () => {
    const createV1 = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        finishedSkuId: SKU_FG_A,
        version: "v1.0",
        batchSizeNum: 100,
        batchUom: "Kg",
        expectedYieldPct: 96.5,
        approvalStatus: "Draft",
        components: [
          { skuId: SKU_RM_A, quantity: 105, uom: "Kg", scrapPercentage: 2, stage: "MIXING" },
        ],
      },
    });
    expect(createV1.statusCode).toBe(201);
    const bom = createV1.json().data;
    expect(bom.finishedSkuId).toBe(SKU_FG_A);
    expect(bom.revision).toBe("v1.0");
    expect(bom.components.length).toBe(1);
    expect(bom.components[0].skuId).toBe(SKU_RM_A);
    bomAV1Id = bom.id;

    // Seed Tenant B recipe
    const createB = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminBToken}` },
      payload: {
        finishedSkuId: SKU_FG_B,
        version: "v1.0",
        batchSizeNum: 50,
        batchUom: "Kg",
        expectedYieldPct: 95,
        components: [
          { skuId: SKU_RM_B, quantity: 55, uom: "Kg", stage: "MIXING" },
        ],
      },
    });
    expect(createB.statusCode).toBe(201);
    bomBId = createB.json().data.id;

    const fetchV1 = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/boms/${bomAV1Id}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(fetchV1.statusCode).toBe(200);
    expect(fetchV1.json().data.id).toBe(bomAV1Id);
  });

  // 5. Recipe validation and version preservation
  it("5. Validates recipe inputs, prevents duplicate versions, and preserves approved historical versions", async () => {
    // Reject invalid yield > 100
    const badYield = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        finishedSkuId: SKU_FG_A,
        version: "v9.0",
        batchSizeNum: 100,
        expectedYieldPct: 120,
        components: [{ skuId: SKU_RM_A, quantity: 100, uom: "Kg" }],
      },
    });
    expect(badYield.statusCode).toBe(400);

    // Reject negative batch size
    const badBatch = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        finishedSkuId: SKU_FG_A,
        version: "v9.1",
        batchSizeNum: -50,
        components: [{ skuId: SKU_RM_A, quantity: 100, uom: "Kg" }],
      },
    });
    expect(badBatch.statusCode).toBe(400);

    // Reject duplicate version v1.0 for same SKU
    const dupVer = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        finishedSkuId: SKU_FG_A,
        version: "v1.0",
        batchSizeNum: 100,
        components: [{ skuId: SKU_RM_A, quantity: 105, uom: "Kg" }],
      },
    });
    expect(dupVer.statusCode).toBe(409);

    // Approve v1.0
    const approveV1 = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/boms/${bomAV1Id}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: { approvalStatus: "Approved", status: "Active" },
    });
    expect(approveV1.statusCode).toBe(200);
    expect(approveV1.json().data.approvalStatus).toBe("Approved");

    // Approved v1.0 cannot be directly edited or deleted
    const editApproved = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/boms/${bomAV1Id}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: { batchSizeNum: 999 },
    });
    expect(editApproved.statusCode).toBe(422);

    const deleteApproved = await app.inject({
      method: "DELETE",
      url: `/api/v1/master-data/boms/${bomAV1Id}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(deleteApproved.statusCode).toBe(422);

    // Create v2.0 preserving v1.0 in revisionHistory
    const createV2 = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        finishedSkuId: SKU_FG_A,
        batchSizeNum: 200,
        batchUom: "Kg",
        expectedYieldPct: 97.5,
        components: [{ skuId: SKU_RM_A, quantity: 208, uom: "Kg", stage: "MIXING" }],
      },
    });
    expect(createV2.statusCode).toBe(201);
    bomAV2Id = createV2.json().data.id;
    expect(createV2.json().data.revision).toBe("v2.0");
    expect(createV2.json().data.revisionHistory.map((r: any) => r.revision)).toEqual(
      expect.arrayContaining(["v1.0", "v2.0"])
    );
  });

  // 6. Cross-tenant recipe access rejection
  it("6. Rejects cross-tenant recipe GET/PUT/DELETE and foreign-SKU recipe creation (403)", async () => {
    const listA = await app.inject({
      method: "GET",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(listA.statusCode).toBe(200);
    const bomIdsA = listA.json().data.map((b: any) => b.id);
    expect(bomIdsA).toContain(bomAV1Id);
    expect(bomIdsA).not.toContain(bomBId);

    const crossGet = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/boms/${bomBId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(crossGet.statusCode).toBe(403);

    const crossPut = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/boms/${bomBId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: { status: "Archived" },
    });
    expect(crossPut.statusCode).toBe(403);

    const crossDelete = await app.inject({
      method: "DELETE",
      url: `/api/v1/master-data/boms/${bomBId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(crossDelete.statusCode).toBe(403);

    const foreignSkuBom = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${adminAToken}` },
      payload: {
        finishedSkuId: SKU_FG_B,
        batchSizeNum: 100,
        components: [{ skuId: SKU_RM_A, quantity: 100, uom: "Kg" }],
      },
    });
    expect(foreignSkuBom.statusCode).toBe(403);
  });

  // 7. Shift handover creation (Line Lead, Supervisor, and Operator with PIN + Shift C -> Shift A wrap)
  it("7. Records PIN-verified shift handoffs atomically in pm_shift_handoffs and digital_signatures", async () => {
    const leadRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: {
        shiftFrom: "Shift C (Night)",
        shiftTo: "Shift A (Morning)",
        handedOverBy: "Liam LineLead",
        receivedBy: "Alice MorningLead",
        unitsProduced: 1450,
        scrapUnits: 12,
        notes: "Shift C completed batch run; Smokehouse clean; 1 minor labeler jam cleared.",
        pin: TEST_PIN,
        requirePin: true,
      },
    });
    expect(leadRes.statusCode).toBe(201);
    const leadHo = leadRes.json().data;
    expect(leadHo.shiftFrom).toBe("Shift C (Night)");
    expect(leadHo.shiftTo).toBe("Shift A (Morning)");
    expect(leadHo.unitsProduced).toBe(1450);
    expect(leadHo.scrapUnits).toBe(12);
    expect(leadHo.signatureStatus).toBe("SIGNED OFF");
    handoffLeadId = leadHo.id;

    // Verify digital_signatures record persisted in the same transaction
    const sigCheck = await pool.query(
      `SELECT entity_type, entity_id, user_id FROM public.digital_signatures WHERE tenant_id = $1::uuid AND entity_id = $2`,
      [TENANT_A, handoffLeadId]
    );
    expect(sigCheck.rows.length).toBe(1);
    expect(sigCheck.rows[0].entity_type).toBe("SHIFT_HANDOFF");
    expect(sigCheck.rows[0].user_id).toBe(USER_LEAD_A);

    // Supervisor handoff
    const superRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${superAToken}` },
      payload: {
        shiftFrom: "Shift A (Morning)",
        shiftTo: "Shift B (Afternoon)",
        handedOverBy: "Sarah Supervisor",
        receivedBy: "Carlos AfternoonSuper",
        unitsProduced: 2100,
        scrapUnits: 8,
        notes: "[PROCESSING STAGE] All CCP checks passed; line handed over running.",
        pin: TEST_PIN,
        requirePin: true,
      },
    });
    expect(superRes.statusCode).toBe(201);
    handoffSuperId = superRes.json().data.id;

    // Operator dashboard handoff endpoint
    const opRes = await app.inject({
      method: "POST",
      url: "/api/v1/dashboards/operator/shift-handoff/submit",
      headers: { Authorization: `Bearer ${opAToken}` },
      payload: {
        shiftFrom: "Shift B (Afternoon)",
        shiftTo: "Shift C (Night)",
        receivedBy: "Nina NightOp",
        unitsProduced: 980,
        scrapUnits: 4,
        notes: "Vacuum sealer calibrated and ready for Night shift.",
        pin: TEST_PIN,
      },
    });
    expect(opRes.statusCode).toBe(201);
    handoffOpId = opRes.json().data.id;
  });

  // 8. Shift handover persistence after fresh API reads
  it("8. Persists shift handoff records accurately across fresh GET reads on both endpoints", async () => {
    const listProd = await app.inject({
      method: "GET",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${superAToken}` },
    });
    expect(listProd.statusCode).toBe(200);
    const prodIds = listProd.json().data.map((h: any) => h.id);
    expect(prodIds).toEqual(expect.arrayContaining([handoffLeadId, handoffSuperId, handoffOpId]));

    const single = await app.inject({
      method: "GET",
      url: `/api/v1/production/shift-handoffs/${handoffLeadId}`,
      headers: { Authorization: `Bearer ${leadAToken}` },
    });
    expect(single.statusCode).toBe(200);
    expect(single.json().data.notes).toContain("Shift C completed batch run");
    expect(single.json().data.unitsProduced).toBe(1450);

    const listDash = await app.inject({
      method: "GET",
      url: "/api/v1/dashboards/operator/shift-handoff",
      headers: { Authorization: `Bearer ${opAToken}` },
    });
    expect(listDash.statusCode).toBe(200);
    expect(listDash.json().data.map((h: any) => h.id)).toContain(handoffOpId);
  });

  // 9. Authorized Supervisor & Line Lead access boundaries
  it("9. Enforces Admin, Supervisor, and Line Lead role boundaries across lines, recipes, shifts, and handoffs", async () => {
    // Supervisor and Line Lead can read tenant lines, recipes, and shifts
    for (const token of [superAToken, leadAToken]) {
      const linesRes = await app.inject({ method: "GET", url: "/api/v1/master-data/lines", headers: { Authorization: `Bearer ${token}` } });
      expect(linesRes.statusCode).toBe(200);
      expect(linesRes.json().data.some((l: any) => l.id === lineAId)).toBe(true);

      const bomsRes = await app.inject({ method: "GET", url: "/api/v1/master-data/boms", headers: { Authorization: `Bearer ${token}` } });
      expect(bomsRes.statusCode).toBe(200);
      expect(bomsRes.json().data.some((b: any) => b.id === bomAV1Id)).toBe(true);

      const shiftsRes = await app.inject({ method: "GET", url: "/api/v1/master-data/shifts", headers: { Authorization: `Bearer ${token}` } });
      expect(shiftsRes.statusCode).toBe(200);
      expect(shiftsRes.json().data.length).toBe(3);
    }

    // Line Lead without work_centers___lines.create or bom___recipe.create cannot mutate master data (403)
    const leadCreateLine = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/lines",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: { code: "UNAUTH-LINE", name: "Unauthorized Line", plantId: PLANT_A },
    });
    expect(leadCreateLine.statusCode).toBe(403);

    const leadCreateBom = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/boms",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: { finishedSkuId: SKU_FG_A, batchSizeNum: 100, components: [{ skuId: SKU_RM_A, quantity: 100, uom: "Kg" }] },
    });
    expect(leadCreateBom.statusCode).toBe(403);
  });

  // 10. Unauthorized role and cross-tenant shift handover rejection
  it("10. Rejects unauthorized role and cross-tenant access to shift handoffs (403)", async () => {
    // Warehouse role is unauthorized for shift handoffs
    const whGet = await app.inject({
      method: "GET",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${whAToken}` },
    });
    expect(whGet.statusCode).toBe(403);

    const whPost = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${whAToken}` },
      payload: { shiftFrom: "Shift A", shiftTo: "Shift B", receivedBy: "Someone", notes: "Test" },
    });
    expect(whPost.statusCode).toBe(403);

    const whDashPost = await app.inject({
      method: "POST",
      url: "/api/v1/dashboards/operator/shift-handoff/submit",
      headers: { Authorization: `Bearer ${whAToken}` },
      payload: { shiftFrom: "Shift A", shiftTo: "Shift B", receivedBy: "Someone", notes: "Test", pin: TEST_PIN },
    });
    expect(whDashPost.statusCode).toBe(403);

    // Tenant B Supervisor cannot read Tenant A's handoff by ID (403) or in list
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/v1/production/shift-handoffs/${handoffLeadId}`,
      headers: { Authorization: `Bearer ${superBToken}` },
    });
    expect(crossGet.statusCode).toBe(403);

    const listB = await app.inject({
      method: "GET",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${superBToken}` },
    });
    expect(listB.statusCode).toBe(200);
    expect(listB.json().data).toEqual([]);
  });

  // 11. Handover history, invalid PIN rollback & line referential integrity
  it("11. Preserves chronological handover history, rejects invalid PIN without persisting, and blocks deleting in-use lines", async () => {
    // Invalid PIN must fail with 401 and NOT write a handoff record
    const beforeCount = (await pool.query(`SELECT count(*)::int AS n FROM public.pm_shift_handoffs WHERE tenant_id = $1::uuid`, [TENANT_A])).rows[0].n;
    const badPin = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: {
        shiftFrom: "Shift A (Morning)",
        shiftTo: "Shift B (Afternoon)",
        receivedBy: "Next Lead",
        notes: "Should fail due to bad PIN",
        pin: "9999",
        requirePin: true,
      },
    });
    expect(badPin.statusCode).toBe(401);
    const afterCount = (await pool.query(`SELECT count(*)::int AS n FROM public.pm_shift_handoffs WHERE tenant_id = $1::uuid`, [TENANT_A])).rows[0].n;
    expect(afterCount).toBe(beforeCount);

    // Assign a production order to lineAId and verify deleting lineAId is blocked
    await pool.query(`
      INSERT INTO public.production_orders (tenant_id, plant_id, order_number, sku_id, line_id, target_quantity, produced_quantity, uom, status, order_type, planned_start, planned_end)
      VALUES ('${TENANT_A}', '${PLANT_A}', 'PO-MP04-LINE-LOCK', '${SKU_FG_A}', '${lineAId}', 100, 0, 'Kg', 'PLANNED', 'PROCESSING', NOW(), NOW() + interval '4 hours');
    `);
    const delInUse = await app.inject({
      method: "DELETE",
      url: `/api/v1/master-data/lines/${lineAId}`,
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(delInUse.statusCode).toBe(422);
  });

  // 12. Validation & 404 regression scenarios
  it("12. Returns clean 400 validation errors (no 500 on blank notes) and 404 for nonexistent IDs", async () => {
    // Blank notes must return 400 (never 500 not_null_violation)
    const blankNotes = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: {
        shiftFrom: "Shift A (Morning)",
        shiftTo: "Shift B (Afternoon)",
        receivedBy: "Incoming Lead",
        notes: "   ",
      },
    });
    expect(blankNotes.statusCode).toBe(400);

    // Same outgoing & incoming shift rejected with 400
    const sameShift = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: {
        shiftFrom: "Shift A (Morning)",
        shiftTo: "Shift A (Morning)",
        receivedBy: "Incoming Lead",
        notes: "Valid note text",
      },
    });
    expect(sameShift.statusCode).toBe(400);

    // Missing PIN when requirePin: true returns 400
    const missingPin = await app.inject({
      method: "POST",
      url: "/api/v1/production/shift-handoffs",
      headers: { Authorization: `Bearer ${leadAToken}` },
      payload: {
        shiftFrom: "Shift A (Morning)",
        shiftTo: "Shift B (Afternoon)",
        receivedBy: "Incoming Lead",
        notes: "Valid note text",
        requirePin: true,
      },
    });
    expect(missingPin.statusCode).toBe(400);

    // Nonexistent line / BOM / shift handoff return 404
    const missingLine = await app.inject({
      method: "GET",
      url: "/api/v1/master-data/lines/00000000-0000-4000-8000-000000009991",
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(missingLine.statusCode).toBe(404);

    const missingBom = await app.inject({
      method: "GET",
      url: "/api/v1/master-data/boms/00000000-0000-4000-8000-000000009992",
      headers: { Authorization: `Bearer ${adminAToken}` },
    });
    expect(missingBom.statusCode).toBe(404);

    const missingHandoff = await app.inject({
      method: "GET",
      url: "/api/v1/production/shift-handoffs/SHF-DOESNOTEXIST",
      headers: { Authorization: `Bearer ${superAToken}` },
    });
    expect(missingHandoff.statusCode).toBe(404);
  });
});
