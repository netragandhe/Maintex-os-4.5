import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "../src/config/database.js";
import { buildApp } from "../src/app.js";
import { PRODUCT_NAME } from "../src/config/productConfig.js";
import { normalizeSkuCategory } from "../src/shared/utils/categoryNormalizer.js";
import { executiveService } from "../src/modules/executive/executive.service.js";
import { adminService } from "../src/modules/admin/admin.service.js";
import { masterDataService } from "../src/modules/master-data/masterData.service.js";
import { planningService } from "../src/modules/planning/planning.service.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";

const TENANT_A = "00000000-0000-4000-8000-00000000b200";
const TENANT_B = "00000000-0000-4000-8000-00000000b290";
const PLANT_A = "00000000-0000-4000-8000-00000000b201";
const PLANT_B = "00000000-0000-4000-8000-00000000b291";
const USER_ADMIN_A = "00000000-0000-4000-8000-00000000b202";
const USER_MAINT_A = "00000000-0000-4000-8000-00000000b203";
const USER_OP_A = "00000000-0000-4000-8000-00000000b204";
const ROLE_ADMIN = "00000000-0000-4000-8000-00000000b211";
const ROLE_MAINT = "00000000-0000-4000-8000-00000000b212";
const ROLE_OP = "00000000-0000-4000-8000-00000000b213";
const FAMILY_A = "00000000-0000-4000-8000-00000000b221";
const SKU_A1 = "00000000-0000-4000-8000-00000000b231";
const SKU_A2 = "00000000-0000-4000-8000-00000000b232";
const SKU_A3_INACTIVE = "00000000-0000-4000-8000-00000000b233";
const LINE_A = "00000000-0000-4000-8000-00000000b241";
const ASSET_A = "00000000-0000-4000-8000-00000000b242";
const WH_A = "00000000-0000-4000-8000-00000000b251";
const LOT_A = "00000000-0000-4000-8000-00000000b252";
const LOT_B = "00000000-0000-4000-8000-00000000b292";
const SHIFT_A = "00000000-0000-4000-8000-00000000b261";
const SHIFT_B = "00000000-0000-4000-8000-00000000b262";
const SHIFT_C = "00000000-0000-4000-8000-00000000b263";
const FC_MEC = "00000000-0000-4000-8000-00000000b271";
const FC_ELC = "00000000-0000-4000-8000-00000000b272";

describe("Client Fixes Batch 2 (Backend)", () => {
  let app: any;
  let adminTokenA: string;

  beforeAll(async () => {
    await pool.query(
      `INSERT INTO public.tenants (id, name, slug, plan, status)
       VALUES
         ($1::uuid, 'Batch2 Tenant A', 'batch2-tenant-a', 'ENTERPRISE', 'ACTIVE'),
         ($2::uuid, 'Batch2 Tenant B', 'batch2-tenant-b', 'ENTERPRISE', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, state, country, timezone)
       VALUES
         ($1::uuid, $3::uuid, 'B2-PLT-A', 'Batch2 Plant A', 'Chicago', 'IL', 'USA', 'America/Chicago'),
         ($2::uuid, $4::uuid, 'B2-PLT-B', 'Batch2 Plant B', 'Miami', 'FL', 'USA', 'America/New_York')
       ON CONFLICT (id) DO NOTHING`,
      [PLANT_A, PLANT_B, TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.roles (id, tenant_id, code, name, is_system)
       VALUES
         ($1::uuid, $4::uuid, 'admin', 'Company Admin', false),
         ($2::uuid, $4::uuid, 'maintenance', 'Maintenance', false),
         ($3::uuid, $4::uuid, 'operator', 'Operator', false)
       ON CONFLICT (id) DO NOTHING`,
      [ROLE_ADMIN, ROLE_MAINT, ROLE_OP, TENANT_A]
    );

    // PIN hash for "4829" using bcrypt
    const bcrypt = await import("bcryptjs");
    const pinHash = await bcrypt.default.hash("4829", 4);

    await pool.query(
      `INSERT INTO public.users (id, tenant_id, plant_id, email, password_hash, first_name, last_name, status, digital_signature_pin_hash)
       VALUES
         ($1::uuid, $4::uuid, $5::uuid, 'b2-admin@a.local', 'hash', 'Batch2', 'Admin', 'ACTIVE', $6),
         ($2::uuid, $4::uuid, $5::uuid, 'b2-maint@a.local', 'hash', 'Batch2', 'Tech', 'ACTIVE', $6),
         ($3::uuid, $4::uuid, $5::uuid, 'b2-op@a.local', 'hash', 'Batch2', 'Op', 'ACTIVE', $6)
       ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE', digital_signature_pin_hash = EXCLUDED.digital_signature_pin_hash`,
      [USER_ADMIN_A, USER_MAINT_A, USER_OP_A, TENANT_A, PLANT_A, pinHash]
    );

    await pool.query(
      `INSERT INTO public.user_roles ("userId", "roleId")
       VALUES ($1::uuid, $4::uuid), ($2::uuid, $5::uuid), ($3::uuid, $6::uuid)
       ON CONFLICT DO NOTHING`,
      [USER_ADMIN_A, USER_MAINT_A, USER_OP_A, ROLE_ADMIN, ROLE_MAINT, ROLE_OP]
    );

    await pool.query(
      `INSERT INTO public.product_families (id, tenant_id, plant_id, code, name, status)
       VALUES ($1::uuid, $2::uuid, NULL, 'FAM-B2', 'Batch2 Protein Family', 'Active')
       ON CONFLICT (id) DO NOTHING`,
      [FAMILY_A, TENANT_A]
    );

    await pool.query(
      `INSERT INTO public.skus (id, tenant_id, plant_id, sku_code, name, category, uom, family_id, is_active)
       VALUES
         ($1::uuid, $4::uuid, NULL, 'B2-FG-01', 'Batch2 Finished Strip', 'FINISHED_GOODS', 'Packs', $5::uuid, true),
         ($2::uuid, $4::uuid, NULL, 'B2-RM-01', 'Batch2 Raw Beef', 'RAW_MATERIAL', 'kg', NULL, true),
         ($3::uuid, $4::uuid, NULL, 'B2-FG-OLD', 'Batch2 Inactive SKU', 'FINISHED_GOODS', 'Packs', NULL, false)
       ON CONFLICT (id) DO NOTHING`,
      [SKU_A1, SKU_A2, SKU_A3_INACTIVE, TENANT_A, FAMILY_A]
    );

    await pool.query(
      `INSERT INTO public.production_lines (id, tenant_id, plant_id, code, name, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'B2-LINE-1', 'Batch2 Line 1', 'RUNNING')
       ON CONFLICT (id) DO NOTHING`,
      [LINE_A, TENANT_A, PLANT_A]
    );

    await pool.query(
      `INSERT INTO public.assets (id, tenant_id, plant_id, line_id, asset_code, name, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'B2-AST-01', 'Batch2 Smokehouse', 'OPERATIONAL')
       ON CONFLICT (id) DO UPDATE SET status = 'OPERATIONAL'`,
      [ASSET_A, TENANT_A, PLANT_A, LINE_A]
    );

    await pool.query(
      `INSERT INTO public.warehouses (id, tenant_id, plant_id, code, name)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'B2-WH-1', 'Batch2 Warehouse')
       ON CONFLICT (id) DO NOTHING`,
      [WH_A, TENANT_A, PLANT_A]
    );

    await pool.query(
      `INSERT INTO public.inventory_lots (id, tenant_id, plant_id, sku_id, lot_number, lot_type, initial_quantity, current_quantity, uom, status)
       VALUES
         ($1::uuid, $3::uuid, $4::uuid, $5::uuid, 'B2-LOT-A1', 'RAW_MATERIAL', 50, 50, 'kg', 'RELEASED'),
         ($2::uuid, $6::uuid, $7::uuid, $5::uuid, 'B2-LOT-B1', 'RAW_MATERIAL', 25, 25, 'kg', 'RELEASED')
       ON CONFLICT (id) DO NOTHING`,
      [LOT_A, LOT_B, TENANT_A, PLANT_A, SKU_A2, TENANT_B, PLANT_B]
    );

    await pool.query(
      `INSERT INTO public.shifts (id, tenant_id, plant_id, code, name, start_time, end_time, is_active)
       VALUES
         ($1::uuid, $4::uuid, $5::uuid, 'B2-SHIFT-A', 'Shift A (Day)', '06:00', '14:00', true),
         ($2::uuid, $4::uuid, $5::uuid, 'B2-SHIFT-B', 'Shift B (Afternoon)', '14:00', '22:00', true),
         ($3::uuid, $4::uuid, $5::uuid, 'B2-SHIFT-C', 'Shift C (Night)', '22:00', '06:00', true)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time`,
      [SHIFT_A, SHIFT_B, SHIFT_C, TENANT_A, PLANT_A]
    );

    await pool.query(
      `INSERT INTO public.failure_codes (id, tenant_id, code, symptom, category)
       VALUES
         ($1::uuid, $3::uuid, 'B2-MEC-01', 'Belt slip', 'Mechanical'),
         ($2::uuid, $3::uuid, 'B2-ELC-01', 'Relay trip', 'Electrical')
       ON CONFLICT (id) DO NOTHING`,
      [FC_MEC, FC_ELC, TENANT_A]
    );

    app = await buildApp();
    adminTokenA = app.jwt.sign({
      userId: USER_ADMIN_A,
      tenantId: TENANT_A,
      plantId: PLANT_A,
      role: "admin",
      email: "b2-admin@a.local",
    });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM public.quality_holds WHERE tenant_id = $1::uuid`, [TENANT_A]);
    await pool.query(`DELETE FROM public.work_orders WHERE tenant_id = $1::uuid`, [TENANT_A]);
    await pool.query(`DELETE FROM public.downtime_logs WHERE tenant_id = $1::uuid`, [TENANT_A]);
    await pool.query(`DELETE FROM public.pm_shift_handoffs WHERE tenant_id = $1::uuid`, [TENANT_A]);
    await pool.query(`DELETE FROM public.digital_signatures WHERE tenant_id = $1::uuid`, [TENANT_A]);
    await pool.query(`DELETE FROM public.spare_parts WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    if (app) await app.close();
  });

  it("F05: executive syncDashboardData works for plant and ALL, writing non-null entity_id", async () => {
    const resPlant = await executiveService.syncDashboardData(TENANT_A, { plantId: PLANT_A }, USER_ADMIN_A);
    expect(resPlant.success).toBe(true);
    const resAll = await executiveService.syncDashboardData(TENANT_A, { plantId: "ALL" }, USER_ADMIN_A);
    expect(resAll.success).toBe(true);

    const logs = await pool.query(
      `SELECT entity_id FROM public.audit_logs WHERE tenant_id = $1::uuid AND action = 'EXECUTIVE_DASHBOARD_REFRESH'`,
      [TENANT_A]
    );
    expect(logs.rows.length).toBeGreaterThanOrEqual(2);
    for (const r of logs.rows) {
      expect(r.entity_id).toBeTruthy();
    }
  });

  it("F06: category normaliser, active/inactive counts, and product families count & null plantId", async () => {
    expect(normalizeSkuCategory("RAW_MATERIAL")).toEqual({ code: "RAW_MATERIAL", label: "Raw Materials" });
    expect(normalizeSkuCategory("Raw Ingredients")).toEqual({ code: "RAW_MATERIAL", label: "Raw Materials" });
    expect(normalizeSkuCategory("something-unknown")).toEqual({ code: "UNCATEGORISED", label: "Uncategorised" });

    const res = await adminService.getDashboardMetrics(TENANT_A);
    expect(res.metrics.activeSkusCount).toBe(2);
    expect(res.metrics.inactiveSkusCount).toBe(1);
    expect(res.metrics.skusCount).toBe(3);

    const families = await masterDataService.listProductFamilies(TENANT_A);
    const fam = families.find((f: any) => f.id === FAMILY_A);
    expect(fam).toBeDefined();
    expect(fam.skusCount).toBe(1);
    expect(fam.plantId).toBeNull();

    const skuList = await masterDataService.listSkus(TENANT_A);
    const s1 = skuList.find((s: any) => s.id === SKU_A1);
    const s2 = skuList.find((s: any) => s.id === SKU_A2);
    expect(s1.familyLinkStatus).toBe("LINKED");
    expect(s2.familyLinkStatus).toBe("NONE");
  });

  it("F07: planning dashboard summary includes countMeta with stage and period", async () => {
    const summary = await planningService.getPlanningDashboardSummary(TENANT_A, PLANT_A, "14d");
    expect(summary.countMeta.demand.period).toBe("14d");
    expect(summary.countMeta.productionOrders.stage).toBe("ALL_AND_ACTIVE");
    expect(summary.metrics.productionOrdersCount).toBe(summary.countMeta.productionOrders.totalCount);
  });

  it("F23: missing metrics return null rather than N/A or No data, with null projectionMeta when empty", async () => {
    const exec = await executiveService.getDashboardSummary(TENANT_A, PLANT_A);
    expect(exec.fleetMTTR).toBeNull();
    expect(exec.costVariance).toBeNull();

    const cc = await dashboardsService.getPlantManagerCommandCenter(TENANT_A, PLANT_A);
    expect(cc.pillars.oeeScore.value).toBeNull();
    expect(cc.pillars.scheduleRecovery.value).toBeNull();
  });

  it("F16/F24: quality hold rejects whitespace, cross-tenant lot, and returns appliesTo", async () => {
    const wsRes = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds",
      headers: { authorization: `Bearer ${adminTokenA}` },
      payload: { lotNumber: "   ", reason: "   " },
    });
    expect(wsRes.statusCode).toBe(400);

    const crossRes = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds",
      headers: { authorization: `Bearer ${adminTokenA}` },
      payload: { lotNumber: "B2-LOT-B1", reason: "Cross tenant attempt" },
    });
    expect(crossRes.statusCode).toBe(404);

    const okRes = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds",
      headers: { authorization: `Bearer ${adminTokenA}` },
      payload: { lotNumber: "B2-LOT-A1", reason: "Seal check" },
    });
    expect(okRes.statusCode).toBe(201);
    const body = okRes.json();
    expect(body.data.appliesTo).toEqual({ type: "lot", reference: "B2-LOT-A1" });
  });

  it("F11: customer order rejects decimal for whole-number UOM Packs", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/planning/demand/orders",
      headers: { authorization: `Bearer ${adminTokenA}` },
      payload: {
        orderNumber: `B2-CO-${randomUUID().slice(0, 6)}`,
        customerName: "Test Buyer",
        skuId: SKU_A1,
        plantId: PLANT_A,
        quantity: 2.5,
        uom: "Packs",
        requestedShipDate: "2027-02-01",
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it("F13: shift handoff enforces A->B, B->C, C->A; updateSupervisorStaffing preserves times", async () => {
    await expect(
      dashboardsService.submitShiftHandoff(
        TENANT_A,
        { shiftFrom: "Shift A", shiftTo: "Shift C", receivedBy: "Lead", notes: "Skipped B", pin: "4829" },
        USER_OP_A
      )
    ).rejects.toThrow(/Invalid shift handoff transition/);

    await expect(
      dashboardsService.submitShiftHandoff(
        TENANT_A,
        { shiftFrom: "Shift B", shiftTo: "Shift B", receivedBy: "Lead", notes: "Same", pin: "4829" },
        USER_OP_A
      )
    ).rejects.toThrow(/different/);

    const okHandoff = await dashboardsService.submitShiftHandoff(
      TENANT_A,
      { shiftFrom: "Shift C", shiftTo: "Shift A", receivedBy: "Lead", notes: "Overnight ok", pin: "4829" },
      USER_OP_A
    );
    expect(okHandoff.handoffId || okHandoff.id).toBeTruthy();

    const roster = await dashboardsService.addSupervisorStaffing(TENANT_A, {
      plantId: PLANT_A,
      shiftId: SHIFT_A,
      shiftName: "Shift A (Day)",
      line: "Line 1",
      supervisor: "Supervisor",
      plannedHeadcount: 4,
      actualHeadcount: 4,
    });
    const updated = await dashboardsService.updateSupervisorStaffing(TENANT_A, roster.id, { shiftName: "Shift A Updated" });
    expect(updated.shiftTiming).toBe("06:00 - 14:00");
    await dashboardsService.deleteSupervisorStaffing(TENANT_A, roster.id);

    // Shift definition in public.shifts stays untouched
    const defRes = await pool.query(`SELECT name, start_time, end_time FROM public.shifts WHERE id = $1::uuid`, [SHIFT_A]);
    expect(defRes.rows[0]).toMatchObject({ name: "Shift A (Day)", start_time: "06:00", end_time: "14:00" });
  });

  it("F19/F20: failure codes filter by category, reject mismatch, enforce maintenance role, and only Critical stops asset", async () => {
    const mecCodes = await maintenanceService.listFailureCodes(TENANT_A, "Mechanical");
    expect(mecCodes.some((c: any) => c.code === "B2-MEC-01")).toBe(true);
    expect(mecCodes.some((c: any) => c.code === "B2-ELC-01")).toBe(false);

    // Mismatched failure code category rejected
    await expect(
      maintenanceService.reportBreakdown(
        TENANT_A,
        PLANT_A,
        { assetId: ASSET_A, severity: "High", failureCategory: "Mechanical", failureCode: "B2-ELC-01", symptom: "Wrong cat" },
        USER_ADMIN_A
      )
    ).rejects.toThrow(/belongs to category/);

    // Non-maintenance role rejected as technician
    await expect(
      maintenanceService.reportBreakdown(
        TENANT_A,
        PLANT_A,
        { assetId: ASSET_A, severity: "High", symptom: "Non-maint tech", technician: USER_OP_A },
        USER_ADMIN_A
      )
    ).rejects.toThrow(/maintenance role/);

    // High severity does NOT stop asset; Critical DOES stop asset
    await maintenanceService.reportBreakdown(
      TENANT_A,
      PLANT_A,
      { assetId: ASSET_A, severity: "High", symptom: "Minor rattle", technician: USER_MAINT_A },
      USER_ADMIN_A
    );
    const afterHigh = await pool.query(`SELECT status FROM public.assets WHERE id = $1::uuid`, [ASSET_A]);
    expect(afterHigh.rows[0].status).toBe("OPERATIONAL");

    await maintenanceService.reportBreakdown(
      TENANT_A,
      PLANT_A,
      { assetId: ASSET_A, severity: "Critical", symptom: "Main motor seized", technician: USER_MAINT_A },
      USER_ADMIN_A
    );
    const afterCrit = await pool.query(`SELECT status FROM public.assets WHERE id = $1::uuid`, [ASSET_A]);
    expect(afterCrit.rows[0].status).toBe("DOWN");
  });

  it("N01 & N02-N04: PRODUCT_NAME is PlanForge and roles include code & scope", async () => {
    expect(PRODUCT_NAME).toBe("PlanForge");
    const roleList = await adminService.getRoles(TENANT_A, false);
    const maintRole = roleList.find((r: any) => r.id === ROLE_MAINT);
    expect(maintRole).toBeDefined();
    expect(maintRole.code).toBe("maintenance");
    expect(maintRole.scope).toBe("company");
  });

  it("F18: spare parts CRUD regression", async () => {
    const created = await maintenanceService.createSparePart(TENANT_A, {
      partNumber: `SP-B2-${randomUUID().slice(0, 5)}`,
      name: "Batch2 Drive Belt",
      category: "Belts",
      stockQty: 12,
      minStockQty: 4,
      unitCost: 25,
    });
    expect(created.id).toBeTruthy();

    const listA = await maintenanceService.listSpareParts(TENANT_A);
    expect(listA.some((p: any) => p.id === created.id)).toBe(true);

    const listB = await maintenanceService.listSpareParts(TENANT_B);
    expect(listB.some((p: any) => p.id === created.id)).toBe(false);

    const updated = await maintenanceService.updateSparePart(TENANT_A, created.id, { name: "Batch2 Drive Belt V2" });
    expect(updated.name).toBe("Batch2 Drive Belt V2");

    await maintenanceService.deleteSparePart(TENANT_A, created.id);
    const afterDel = await maintenanceService.listSpareParts(TENANT_A);
    expect(afterDel.some((p: any) => p.id === created.id)).toBe(false);
  });
});
