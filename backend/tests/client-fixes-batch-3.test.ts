import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "../src/config/database.js";
import { buildApp } from "../src/app.js";
import { planningService } from "../src/modules/planning/planning.service.js";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";
import { ciService } from "../src/modules/ci/ci.service.js";
import { adminService } from "../src/modules/admin/admin.service.js";

// IDs 3bxx / 3cxx / 3dxx belong to this file only.
const TENANT_A = "00000000-0000-4000-8000-000000003b00";
const TENANT_B = "00000000-0000-4000-8000-000000003c00";
const TENANT_EMPTY = "00000000-0000-4000-8000-000000003d00";
const PLANT_A = "00000000-0000-4000-8000-000000003b01";
const PLANT_B = "00000000-0000-4000-8000-000000003c01";
const PLANT_EMPTY = "00000000-0000-4000-8000-000000003d01";
const USER_ADMIN_A = "00000000-0000-4000-8000-000000003b02";
const USER_OP_A = "00000000-0000-4000-8000-000000003b03";
const USER_MAINT_A = "00000000-0000-4000-8000-000000003b04";
const USER_MAINT2_A = "00000000-0000-4000-8000-000000003b05";
const USER_QA_A = "00000000-0000-4000-8000-000000003b06";
const USER_CI_A = "00000000-0000-4000-8000-000000003b07";
const ROLE_ADMIN = "00000000-0000-4000-8000-000000003b11";
const ROLE_OP = "00000000-0000-4000-8000-000000003b12";
const ROLE_MAINT = "00000000-0000-4000-8000-000000003b13";
const ROLE_QA = "00000000-0000-4000-8000-000000003b14";
const ROLE_CI = "00000000-0000-4000-8000-000000003b15";
const LINE_A = "00000000-0000-4000-8000-000000003b21";
const ASSET_A = "00000000-0000-4000-8000-000000003b22";
const SKU_FG_A = "00000000-0000-4000-8000-000000003b31";
const SKU_FG_B = "00000000-0000-4000-8000-000000003c31";
const PO_A = "00000000-0000-4000-8000-000000003b41";
const PO_B = "00000000-0000-4000-8000-000000003c41";
const WH_A = "00000000-0000-4000-8000-000000003b51";
const LOT_OK_A = "00000000-0000-4000-8000-000000003b52";
const LOT_HELD_A = "00000000-0000-4000-8000-000000003b53";
const LOT_EXP_A = "00000000-0000-4000-8000-000000003b54";
const SPEC_A = "00000000-0000-4000-8000-000000003b61";

describe("Client Fixes Batch 3 (F08, F09, F12, F14, F15, F17, F18, F21, F22, Audit Actor)", () => {
  let app: any;
  let opTokenA: string;
  let maintTokenA: string;

  beforeAll(async () => {
    const dbName = String((await pool.query(`SELECT current_database() AS db_name`)).rows[0]?.db_name || "");
    if (!dbName.endsWith("_test")) {
      throw new Error(`Refusing to run batch 3 write tests against non-test database "${dbName}"`);
    }

    await pool.query(
      `INSERT INTO public.tenants (id, name, slug, plan, status)
       VALUES
         ($1::uuid, 'Batch3 Tenant A', 'b3-3b00-a', 'ENTERPRISE', 'ACTIVE'),
         ($2::uuid, 'Batch3 Tenant B', 'b3-3c00-b', 'ENTERPRISE', 'ACTIVE'),
         ($3::uuid, 'Batch3 Tenant Empty', 'b3-3d00-empty', 'ENTERPRISE', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_A, TENANT_B, TENANT_EMPTY]
    );

    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, state, country, timezone)
       VALUES
         ($1::uuid, $4::uuid, 'B3-PLT-A', 'Batch3 Plant A', 'Chicago', 'IL', 'USA', 'America/Chicago'),
         ($2::uuid, $5::uuid, 'B3-PLT-B', 'Batch3 Plant B', 'Miami', 'FL', 'USA', 'America/New_York'),
         ($3::uuid, $6::uuid, 'B3-PLT-E', 'Batch3 Plant Empty', 'Dallas', 'TX', 'USA', 'America/Chicago')
       ON CONFLICT (id) DO NOTHING`,
      [PLANT_A, PLANT_B, PLANT_EMPTY, TENANT_A, TENANT_B, TENANT_EMPTY]
    );

    await pool.query(
      `INSERT INTO public.roles (id, tenant_id, code, name, is_system)
       VALUES
         ($1::uuid, $6::uuid, 'admin', 'Company Admin', false),
         ($2::uuid, $6::uuid, 'operator', 'Operator', false),
         ($3::uuid, $6::uuid, 'maintenance', 'Maintenance Tech', false),
         ($4::uuid, $6::uuid, 'quality', 'QA Inspector', false),
         ($5::uuid, $6::uuid, 'ci_engineer', 'CI Engineer', false)
       ON CONFLICT (id) DO NOTHING`,
      [ROLE_ADMIN, ROLE_OP, ROLE_MAINT, ROLE_QA, ROLE_CI, TENANT_A]
    );

    const bcrypt = await import("bcryptjs");
    const passHash = await bcrypt.default.hash("DemoUser123!", 4);
    const pinHash = await bcrypt.default.hash("4829", 4);

    await pool.query(
      `INSERT INTO public.users (id, tenant_id, plant_id, email, password_hash, first_name, last_name, status, digital_signature_pin_hash)
       VALUES
         ($1::uuid, $7::uuid, $8::uuid, 'b3-3b00-admin@a.local', $9, 'Alice', 'Admin', 'ACTIVE', $10),
         ($2::uuid, $7::uuid, $8::uuid, 'b3-3b00-op@a.local', $9, 'Bob', 'Operator', 'ACTIVE', $10),
         ($3::uuid, $7::uuid, $8::uuid, 'b3-3b00-maint@a.local', $9, 'Mike', 'Tech', 'ACTIVE', $10),
         ($4::uuid, $7::uuid, $8::uuid, 'b3-3b00-maint2@a.local', $9, 'Sara', 'LeadTech', 'ACTIVE', $10),
         ($5::uuid, $7::uuid, $8::uuid, 'b3-3b00-qa@a.local', $9, 'Quinn', 'Analyst', 'ACTIVE', $10),
         ($6::uuid, $7::uuid, $8::uuid, 'b3-3b00-ci@a.local', $9, 'Carl', 'Engineer', 'ACTIVE', $10)
       ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE', email = EXCLUDED.email, digital_signature_pin_hash = EXCLUDED.digital_signature_pin_hash`,
      [USER_ADMIN_A, USER_OP_A, USER_MAINT_A, USER_MAINT2_A, USER_QA_A, USER_CI_A, TENANT_A, PLANT_A, passHash, pinHash]
    );

    await pool.query(
      `INSERT INTO public.user_roles ("userId", "roleId")
       VALUES
         ($1::uuid, $7::uuid),
         ($2::uuid, $8::uuid),
         ($3::uuid, $9::uuid),
         ($4::uuid, $9::uuid),
         ($5::uuid, $10::uuid),
         ($6::uuid, $11::uuid)
       ON CONFLICT DO NOTHING`,
      [USER_ADMIN_A, USER_OP_A, USER_MAINT_A, USER_MAINT2_A, USER_QA_A, USER_CI_A, ROLE_ADMIN, ROLE_OP, ROLE_MAINT, ROLE_QA, ROLE_CI]
    );

    await pool.query(
      `INSERT INTO public.production_lines (id, tenant_id, plant_id, code, name)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'B3-LINE-1', 'Batch3 Line 1')
       ON CONFLICT (id) DO NOTHING`,
      [LINE_A, TENANT_A, PLANT_A]
    );

    await pool.query(
      `INSERT INTO public.assets (id, tenant_id, plant_id, line_id, asset_code, name, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'B3-AST-01', 'Batch3 Smokehouse', 'OPERATIONAL')
       ON CONFLICT (id) DO UPDATE SET status = 'OPERATIONAL'`,
      [ASSET_A, TENANT_A, PLANT_A, LINE_A]
    );

    await pool.query(
      `INSERT INTO public.skus (id, tenant_id, sku_code, name, category, uom, is_active)
       VALUES
         ($1::uuid, $3::uuid, 'B3-FG-01', 'Batch3 Beef Strips', 'FINISHED_GOODS', 'Packs', true),
         ($2::uuid, $4::uuid, 'B3-FG-B1', 'Batch3 TenantB Strips', 'FINISHED_GOODS', 'Packs', true)
       ON CONFLICT (id) DO NOTHING`,
      [SKU_FG_A, SKU_FG_B, TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.production_orders (id, tenant_id, plant_id, line_id, sku_id, order_number, order_type, target_quantity, produced_quantity, uom, status, planned_start, planned_end)
       VALUES
         ($1::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'B3-PO-PLANNED', 'PACKAGING', 100, 0, 'Packs', 'PLANNED', NOW(), NOW() + INTERVAL '8 hours'),
         ($2::uuid, $7::uuid, $8::uuid, NULL, $9::uuid, 'B3-PO-TENANTB', 'PACKAGING', 50, 0, 'Packs', 'PLANNED', NOW(), NOW() + INTERVAL '8 hours')
       ON CONFLICT (id) DO NOTHING`,
      [PO_A, PO_B, TENANT_A, PLANT_A, LINE_A, SKU_FG_A, TENANT_B, PLANT_B, SKU_FG_B]
    );

    await pool.query(
      `INSERT INTO public.warehouses (id, tenant_id, plant_id, code, name)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'B3-WH-1', 'Batch3 Warehouse')
       ON CONFLICT (id) DO NOTHING`,
      [WH_A, TENANT_A, PLANT_A]
    );

    await pool.query(
      `INSERT INTO public.inventory_lots (id, tenant_id, plant_id, sku_id, lot_number, lot_type, status, initial_quantity, current_quantity, uom, expiry_date)
       VALUES
         ($1::uuid, $4::uuid, $5::uuid, $6::uuid, 'B3-LOT-OK', 'RAW_MATERIAL', 'RELEASED', 100, 100, 'kg', NOW() + INTERVAL '60 days'),
         ($2::uuid, $4::uuid, $5::uuid, $6::uuid, 'B3-LOT-HELD', 'RAW_MATERIAL', 'ACTIVE_HOLD', 100, 100, 'kg', NOW() + INTERVAL '60 days'),
         ($3::uuid, $4::uuid, $5::uuid, $6::uuid, 'B3-LOT-EXP', 'RAW_MATERIAL', 'RELEASED', 100, 100, 'kg', NOW() - INTERVAL '10 days')
       ON CONFLICT (id) DO NOTHING`,
      [LOT_OK_A, LOT_HELD_A, LOT_EXP_A, TENANT_A, PLANT_A, SKU_FG_A]
    );

    await pool.query(
      `INSERT INTO public.quality_specs (id, tenant_id, spec_id, parameter_name, parameter, sku_id, min_tolerance, max_tolerance, target_value, uom, is_ccp, status)
       VALUES ($1::uuid, $2::uuid, 'B3-CCP-01', 'Cook Core Temp', 'Temperature', $3::uuid, 71, 85, 75, 'C', true, 'APPROVED')
       ON CONFLICT (id) DO NOTHING`,
      [SPEC_A, TENANT_A, SKU_FG_A]
    );

    app = await buildApp();
    opTokenA = app.jwt.sign({ userId: USER_OP_A, tenantId: TENANT_A, plantId: PLANT_A, role: "operator", email: "b3-3b00-op@a.local" });
    maintTokenA = app.jwt.sign({ userId: USER_MAINT_A, tenantId: TENANT_A, plantId: PLANT_A, role: "maintenance", email: "b3-3b00-maint@a.local" });
  });

  afterAll(async () => {
    const tids = `'${TENANT_A}'::uuid, '${TENANT_B}'::uuid, '${TENANT_EMPTY}'::uuid`;
    const errors: string[] = [];
    const cleanup = async (statement: string) => {
      try {
        await pool.query(statement);
      } catch (err) {
        errors.push(`${(err as Error).message} -> ${statement}`);
      }
    };

    await cleanup(`DELETE FROM public.ci_rca_evidence WHERE rca_id IN (SELECT id FROM public.ci_rca_investigations WHERE tenant_id IN (${tids}))`);
    await cleanup(`DELETE FROM public.ci_capa_actions WHERE rca_id IN (SELECT id FROM public.ci_rca_investigations WHERE tenant_id IN (${tids}))`);
    await cleanup(`DELETE FROM public.ci_rca_investigations WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.ci_losses WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.ci_projects WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.spare_consumption WHERE work_order_id IN (SELECT id FROM public.work_orders WHERE tenant_id IN (${tids}))`);
    await cleanup(`DELETE FROM public.spare_parts WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.calibrations WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.pm_schedules WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.notifications WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.qa_notifications WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.digital_signatures WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.qa_audit_trail WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.deviations WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.quality_holds WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.ccp_checks WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.quality_specs WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.pm_exceptions WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.work_orders WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.downtime_logs WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.batches WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.production_orders WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.inventory_lots WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.warehouses WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.skus WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.assets WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.production_lines WHERE tenant_id IN (${tids})`);
    await cleanup(`DELETE FROM public.user_roles WHERE "userId" IN (SELECT id FROM public.users WHERE tenant_id IN (${tids}))`);
    await cleanup(`DELETE FROM public.roles WHERE tenant_id IN (${tids})`);
    // audit_logs is append-only (trg_audit_logs_immutable), so its rows stay, and so do the tenants, plants
    // and users they point to. The next run reuses those rows: their IDs belong to this file only.
    await cleanup(`DELETE FROM public.users WHERE tenant_id IN (${tids}) AND tenant_id NOT IN (SELECT tenant_id FROM public.audit_logs WHERE tenant_id IS NOT NULL)`);
    await cleanup(`DELETE FROM public.plants WHERE tenant_id IN (${tids}) AND tenant_id NOT IN (SELECT tenant_id FROM public.audit_logs WHERE tenant_id IS NOT NULL)`);
    await cleanup(`DELETE FROM public.tenants WHERE id IN (${tids}) AND id NOT IN (SELECT tenant_id FROM public.audit_logs WHERE tenant_id IS NOT NULL)`);
    if (app) await app.close();
    if (errors.length > 0) {
      throw new Error(`Batch 3 cleanup failed:\n${errors.join("\n")}`);
    }
  });

  it("F08: Planner dashboard reports mrpEvaluation.evaluated=false with reason when MRP has not evaluated", async () => {
    const summary: any = await planningService.getPlanningDashboardSummary(TENANT_EMPTY, PLANT_EMPTY, "14d");
    expect(summary.mrpEvaluation).toBeDefined();
    expect(summary.mrpEvaluation.evaluated).toBe(false);
    expect(summary.mrpEvaluation.reason).toBe("NO_DEMAND");
  });

  it("F09: Traceability rejects orphan/foreign batches, searches created batch by number, and never returns sample data", async () => {
    const unknown: any = await warehouseService.getTraceability(TENANT_A, "NO-SUCH-LOT-B3");
    expect(unknown.notFound).toBe(true);
    expect(unknown.activeLot).toBeNull();

    await expect(
      warehouseService.createTraceabilityBatch(TENANT_A, { batchNumber: "ORPHAN-01", targetVolume: 10 })
    ).rejects.toThrow(/production order is required/i);

    await expect(
      warehouseService.createTraceabilityBatch(TENANT_A, { productionOrderId: PO_B, batchNumber: "CROSS-01", targetVolume: 10 })
    ).rejects.toThrow(/not authorized/i);

    const bat = await warehouseService.createTraceabilityBatch(TENANT_A, {
      productionOrderId: PO_A,
      batchNumber: "B3-BAT-TRACE-01",
      targetVolume: 100,
    });
    expect(bat.batchNumber).toBe("B3-BAT-TRACE-01");

    const found: any = await warehouseService.getTraceability(TENANT_A, "B3-BAT-TRACE-01");
    expect(found.notFound).toBe(false);
    expect(found.batches.some((b: any) => b.batchNumber === "B3-BAT-TRACE-01")).toBe(true);
  });

  it("F12: Operator, Line Lead, and Plant Manager only show RUNNING/IN_PROGRESS orders (never PLANNED)", async () => {
    const opDash: any = await dashboardsService.getOperatorDashboard(TENANT_A, PLANT_A);
    expect(opDash.activeOrder.orderNumber).toBe("No Active Order");

    const llDash: any = await dashboardsService.getLineLeadDashboard(TENANT_A, PLANT_A);
    expect(llDash.packaging.activeRun).toBeNull();

    const pmDash: any = await dashboardsService.getPlantManagerCommandCenter(TENANT_A, PLANT_A);
    const line1 = (pmDash.lineStatuses || []).find((l: any) => l.id === LINE_A);
    expect(line1?.activeOrder).toBeNull();
  });

  it("F14 & F15: CCP check sets inspector from JWT, out-of-limit creates hold+deviation, and D3 blocks Admin batch release", async () => {
    const bat = await warehouseService.createTraceabilityBatch(TENANT_A, {
      productionOrderId: PO_A,
      batchNumber: "B3-BAT-CCP-01",
      targetVolume: 100,
    });

    const ccpRes: any = await qualityService.recordCcpCheck(
      TENANT_A,
      PLANT_A,
      {
        batchId: bat.id,
        specId: SPEC_A,
        actualValue: 60, // Below min 71 -> FAIL
        inspectorName: "Spoofed Name",
        signaturePin: "4829",
      },
      USER_QA_A
    );
    expect(ccpRes.status).toBe("FAIL");
    expect(ccpRes.operator).toBe("Quinn Analyst");
    expect(ccpRes.holdId).toBeTruthy();
    expect(ccpRes.deviationId).toBeTruthy();

    await expect(
      qualityService.authorizeBatchRelease(
        TENANT_A,
        PLANT_A,
        { batchId: bat.batchNumber, disposition: "RELEASED", signaturePin: "4829" },
        USER_ADMIN_A,
        "127.0.0.1",
        "admin"
      )
    ).rejects.toThrow(/Segregation of duties/i);
  });

  it("F17: Notifications are role/user/tenant scoped, read survives reload, and barcode scans classify UNKNOWN/HELD/EXPIRED/DUPLICATE/DEMO", async () => {
    await pool.query(
      `INSERT INTO public.notifications (tenant_id, plant_id, title, message, category, severity, target_role, is_read, link_url)
       VALUES
         ($1::uuid, $2::uuid, 'Op Alert 1', 'Operator only', 'PRODUCTION', 'INFO', 'OPERATOR', false, '/operator/dashboard'),
         ($1::uuid, $2::uuid, 'Maint Alert 1', 'Maintenance only', 'MAINTENANCE', 'WARNING', 'MAINTENANCE', false, '/maintenance/work-orders')`,
      [TENANT_A, PLANT_A]
    );

    const opNotifsRes = await app.inject({ method: "GET", url: "/api/v1/notifications", headers: { Authorization: `Bearer ${opTokenA}` } });
    expect(opNotifsRes.statusCode).toBe(200);
    const opList = opNotifsRes.json().data;
    expect(opList.some((n: any) => n.title === "Op Alert 1")).toBe(true);
    expect(opList.some((n: any) => n.title === "Maint Alert 1")).toBe(false);

    const opAlert = opList.find((n: any) => n.title === "Op Alert 1");
    await app.inject({ method: "PATCH", url: `/api/v1/notifications/${opAlert.id}/read`, headers: { Authorization: `Bearer ${opTokenA}` } });

    const opReloadRes = await app.inject({ method: "GET", url: "/api/v1/notifications", headers: { Authorization: `Bearer ${opTokenA}` } });
    const reloaded = opReloadRes.json().data.find((n: any) => n.id === opAlert.id);
    expect(reloaded.isRead).toBe(true);

    // Barcode scan checks
    const unknownScan: any = await dashboardsService.parseBarcode(TENANT_A, { code: "NO-SUCH-LOT" });
    expect(unknownScan.scanOutcome).toBe("UNKNOWN");
    expect(unknownScan.usable).toBe(false);

    const heldScan: any = await dashboardsService.parseBarcode(TENANT_A, { code: "B3-LOT-HELD" });
    expect(heldScan.scanOutcome).toBe("HELD");
    expect(heldScan.usable).toBe(false);

    const expScan: any = await dashboardsService.parseBarcode(TENANT_A, { code: "B3-LOT-EXP" });
    expect(expScan.scanOutcome).toBe("EXPIRED");
    expect(expScan.usable).toBe(false);

    const demoScan: any = await dashboardsService.parseBarcode(TENANT_A, { code: "PAL-2026-990", type: "pallet", demo: true });
    expect(demoScan.demo).toBe(true);
    expect(demoScan.usable).toBe(false);

    await expect(
      dashboardsService.attachLotToBatch(TENANT_A, { lotId: "B3-LOT-EXP", batchId: "B3-BAT-TRACE-01" }, USER_OP_A)
    ).rejects.toThrow(/expired/i);

    await dashboardsService.attachLotToBatch(TENANT_A, { lotId: "B3-LOT-OK", batchId: "B3-BAT-TRACE-01" }, USER_OP_A);
    await expect(
      dashboardsService.attachLotToBatch(TENANT_A, { lotId: "B3-LOT-OK", batchId: "B3-BAT-TRACE-01" }, USER_OP_A)
    ).rejects.toThrow(/Duplicate scan/i);
  });

  it("F18: getReliabilityMetrics returns null (never 720.0 / 100.0% / 95.0%) when no breakdown data exists", async () => {
    const invalidRel: any = await maintenanceService.getReliabilityMetrics("not-a-uuid");
    expect(invalidRel.plantOverall.mtbfHours).toBeNull();
    expect(invalidRel.plantOverall.availability).toBeNull();
    expect(invalidRel.plantOverall.oee).toBeNull();

    const emptyRel: any = await maintenanceService.getReliabilityMetrics(TENANT_B, PLANT_B);
    expect(emptyRel.plantOverall.mtbfHours).toBeNull();
    expect(emptyRel.plantOverall.overallAvailability).toBeNull();
  });

  it("F21: Maintenance lifecycle E2E (fault -> assign -> issue/return part -> complete -> sign-off -> close + PM & calibration)", async () => {
    const part: any = await maintenanceService.createSparePart(TENANT_A, {
      partNumber: `B3-PRT-${Date.now()}`,
      name: "Drive Belt",
      currentStock: 10,
      minStockLevel: 2,
      unitCost: 20,
    });

    const bd: any = await maintenanceService.reportBreakdown(
      TENANT_A,
      PLANT_A,
      { assetId: ASSET_A, severity: "Critical", failureCategory: "Mechanical", symptom: "Belt snapped" },
      USER_OP_A
    );
    const woId = bd.linkedWorkOrderId || bd.workOrderId;
    expect(woId).toBeTruthy();

    await maintenanceService.updateWorkOrder(TENANT_A, woId, { technician: USER_MAINT_A });
    await maintenanceService.issueWorkOrderPart(TENANT_A, { workOrderId: woId, partNumber: part.partNumber, qty: 5 });
    const retRes: any = await maintenanceService.issueWorkOrderPart(TENANT_A, { workOrderId: woId, partNumber: part.partNumber, qty: -2, action: "RETURN" });
    expect(retRes.stockAfter).toBe(7); // 10 - 5 + 2 = 7

    await maintenanceService.resolveBreakdown(TENANT_A, bd.id, { resolution: "Replaced belt", durationMinutes: 120 });

    // Sign off by a DIFFERENT person (USER_MAINT2_A) closes the WO
    const closed: any = await maintenanceService.signOffWorkOrder(TENANT_A, woId, { comments: "Verified running" }, USER_MAINT2_A);
    expect(closed.status).toBe("CLOSED");

    const rel: any = await maintenanceService.getReliabilityMetrics(TENANT_A, PLANT_A);
    expect(rel.plantOverall.mttrHours).toBe(2); // 120 min = 2 hrs
    expect(rel.plantOverall.mtbfHours).toBe(720); // 720 operating hrs / 1 breakdown = 720
    expect(rel.plantOverall.totalMaintenanceCostMonth).toBe(60); // 3 * $20 = $60

    // PM schedule & Calibration history + nextDueDate
    const nextDue = "2027-03-01";
    const pm: any = await maintenanceService.createPMSchedule(TENANT_A, PLANT_A, {
      title: "Monthly Belt Check",
      assetId: ASSET_A,
      frequency: "Monthly",
      dueDate: nextDue,
    });
    expect(pm.dueDate).toBe(nextDue);

    const cal: any = await maintenanceService.createCalibration(TENANT_A, {
      assetId: ASSET_A,
      name: "Temp Probe",
      certificate: "CAL-B3-01",
      nextDueDate: nextDue,
    });
    expect(cal.nextDueDate).toBe(nextDue);
  });

  it("F22: CI lifecycle E2E rejects closure without evidence or effectiveness check, and counts savings once", async () => {
    const loss = await ciService.createLoss(
      { eventName: "Seal jam", plantId: PLANT_A, category: "Downtime Loss", stage: "PACKAGING", durationMinutes: 60, financialImpact: 500, notes: "Seal jam" },
      { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" }
    );
    expect(loss.id).toBeTruthy();

    const rca = await ciService.createInvestigation(
      { title: "Seal Jam RCA", plantId: PLANT_A, assetId: ASSET_A, lineId: LINE_A, lossRef: loss.id },
      { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" }
    );

    // Ensure no stale evidence rows from prior interrupted test runs
    await pool.query(`DELETE FROM public.ci_rca_evidence WHERE rca_id = $1`, [rca.id]);

    // Closure without evidence -> rejected
    await expect(
      ciService.advanceInvestigationPhase(rca.id, "Closed", { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A })
    ).rejects.toThrow(/without supporting evidence/i);

    await ciService.createEvidence(
      { rcaId: rca.id, title: "Jaw Temp Photo", category: "Photo", details: "Jaw misaligned 2mm" },
      { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" }
    );

    await ciService.updateInvestigation(
      rca.id,
      { occurrenceCause: "Loose guide bolt", escapeCause: "Missing pre-run torque check" },
      { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A }
    );

    const capa = await ciService.createCapaAction(
      { rcaId: rca.id, description: "Add torque check to pre-op", owner: "Carl Engineer", targetDate: "2027-01-20", actionType: "Corrective" },
      { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" }
    );

    // Closure without effectiveness check -> rejected
    await expect(
      ciService.advanceInvestigationPhase(rca.id, "Closed", { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A })
    ).rejects.toThrow(/effectiveness check/i);

    // The CAPA owner cannot verify their own action; a different person can
    await expect(
      ciService.verifyCapaEffectiveness(capa.id, "Effective", { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" }, "Verified 14 days zero jams")
    ).rejects.toThrow(/cannot self-verify/i);
    await ciService.verifyCapaEffectiveness(capa.id, "Effective", { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_QA_A, userName: "Quinn Analyst" }, "Verified 14 days zero jams");

    const closedRca = await ciService.advanceInvestigationPhase(rca.id, "Closed", { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A });
    expect(closedRca.status).toBe("Closed");

    // Savings counted once even if verified/locked twice
    const proj = await ciService.createProject(
      { name: "Seal Jam Reduction", plantId: PLANT_A, projectedSavingsAnnual: 12000, realizedSavingsYTD: 4500 },
      { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" }
    );
    await ciService.verifyAndLockBenefit(proj.id, { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" });
    await ciService.verifyAndLockBenefit(proj.id, { tenantId: TENANT_A, plantId: PLANT_A, userId: USER_CI_A, userName: "Carl Engineer" });

    const benefits = await ciService.getBenefitsSummary(PLANT_A, TENANT_A);
    expect(benefits.realizedSavingsTotal).toBe(4500);
    expect(benefits.verifiedCount).toBe(1);
  });

  it("Audit Log Actor: returns name, email, role, and 'Unknown user' when user is missing", async () => {
    await pool.query(
      `INSERT INTO public.audit_logs (id, tenant_id, user_id, entity_type, entity_id, action)
       VALUES
         ($1::uuid, $3::uuid, $4::uuid, 'SKU', 'B3-FG-01', 'UPDATED'),
         ($2::uuid, $3::uuid, NULL, 'SKU', 'B3-FG-01', 'DELETED')`,
      [randomUUID(), randomUUID(), TENANT_A, USER_ADMIN_A]
    );

    const logs = await adminService.getAuditLogs(TENANT_A);
    const known = logs.find((l: any) => l.action === "UPDATED" && l.entityId === "B3-FG-01");
    expect(known.user).toBe("Alice Admin");
    expect(known.userEmail).toBe("b3-3b00-admin@a.local");
    expect(known.userRole).toBe("Company Admin");

    const unknown = logs.find((l: any) => l.action === "DELETED" && l.entityId === "B3-FG-01");
    expect(unknown.user).toBe("Unknown user");
    expect(unknown.userEmail).toBeNull();
  });
});
