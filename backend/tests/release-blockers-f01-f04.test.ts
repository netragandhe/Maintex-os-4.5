import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "../src/config/database.js";
import { buildApp } from "../src/app.js";
import { planningService } from "../src/modules/planning/planning.service.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";
import { exceptionsService } from "../src/modules/exceptions/exceptions.service.js";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";
import { masterDataService } from "../src/modules/master-data/masterData.service.js";
import { productionService } from "../src/modules/production/production.service.js";
import { getIsoWeekInfo, addIsoWeeks, isoWeekStartDate } from "../src/shared/engines/forecastEngine.js";

const RUN_TAG = randomUUID().slice(0, 8).toUpperCase();
const TENANT_A = "00000000-0000-4000-8000-00000000f100";
const TENANT_B = "00000000-0000-4000-8000-00000000f200";
const PLANT_A1 = "00000000-0000-4000-8000-00000000f101";
const PLANT_A2 = "00000000-0000-4000-8000-00000000f102";
const PLANT_B1 = "00000000-0000-4000-8000-00000000f201";
const USER_A = "00000000-0000-4000-8000-00000000f103";
const COMPANY_A = "00000000-0000-4000-8000-00000000f104";

const SKU_ACTIVE_FG = "00000000-0000-4000-8000-00000000f111";
const SKU_INACTIVE_FG = "00000000-0000-4000-8000-00000000f112";
const SKU_RAW = "00000000-0000-4000-8000-00000000f113";
const SKU_PLANT_A2 = "00000000-0000-4000-8000-00000000f114";
const SKU_FORECAST = "00000000-0000-4000-8000-00000000f115";
const SKU_NO_HIST = "00000000-0000-4000-8000-00000000f116";
const LINE_A2 = "00000000-0000-4000-8000-00000000f121";
const LINE_A1 = "00000000-0000-4000-8000-00000000f122";

describe("Release Blockers F01-F04 + Build Safety", () => {
  beforeAll(async () => {
    await pool.query(
      `INSERT INTO public.tenants (id, name, slug, plan, status)
       VALUES
         ($1::uuid, 'F01-F04 Tenant A', 'f01-f04-tenant-a', 'ENTERPRISE', 'ACTIVE'),
         ($2::uuid, 'F01-F04 Tenant B', 'f01-f04-tenant-b', 'ENTERPRISE', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.companies (id, tenant_id, name, code, status)
       VALUES ($1::uuid, $2::uuid, 'F01-F04 Company A', 'CMP-F01A', 'Active')
       ON CONFLICT (id) DO NOTHING`,
      [COMPANY_A, TENANT_A]
    );

    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, state, country, timezone)
       VALUES
         ($1::uuid, $4::uuid, 'MAIN-A1', 'Main Site A1', 'Chicago', 'IL', 'USA', 'America/Chicago'),
         ($2::uuid, $4::uuid, 'SEC-A2', 'Second Site A2', 'Dallas', 'TX', 'USA', 'America/Chicago'),
         ($3::uuid, $5::uuid, 'MAIN-B1', 'Tenant B Plant', 'Miami', 'FL', 'USA', 'America/New_York')
       ON CONFLICT (id) DO NOTHING`,
      [PLANT_A1, PLANT_A2, PLANT_B1, TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.users (id, tenant_id, plant_id, email, password_hash, first_name, last_name, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'f01-user@tenant-a.local', 'hash', 'Planner', 'A', 'ACTIVE')
       ON CONFLICT (id) DO UPDATE SET plant_id = EXCLUDED.plant_id`,
      [USER_A, TENANT_A, PLANT_A2]
    );

    await pool.query(
      `INSERT INTO public.skus (id, tenant_id, plant_id, sku_code, name, category, uom, is_active)
       VALUES
         ($1::uuid, $7::uuid, NULL, 'DM-FG-STRIP-01', 'Demo Beef Strips', 'FINISHED_GOODS', 'Packs', true),
         ($2::uuid, $7::uuid, $8::uuid, 'DM-FG-INACT-01', 'Inactive Sausage', 'FINISHED_GOODS', 'Packs', false),
         ($3::uuid, $7::uuid, $8::uuid, 'DM-RM-TRIM-01', 'Raw Beef Trim', 'RAW_MATERIAL', 'KG', true),
         ($4::uuid, $7::uuid, $9::uuid, 'DM-FG-P2ONLY-01', 'Plant 2 Product', 'FINISHED_GOODS', 'Packs', true),
         ($5::uuid, $7::uuid, NULL, 'DM-FG-FCST-01', 'Forecast Test Product', 'FINISHED_GOODS', 'Packs', true),
         ($6::uuid, $7::uuid, NULL, 'DM-FG-NOHIST-01', 'No History Product', 'FINISHED_GOODS', 'Packs', true)
       ON CONFLICT (id) DO UPDATE SET is_active = EXCLUDED.is_active, plant_id = EXCLUDED.plant_id`,
      [SKU_ACTIVE_FG, SKU_INACTIVE_FG, SKU_RAW, SKU_PLANT_A2, SKU_FORECAST, SKU_NO_HIST, TENANT_A, PLANT_A1, PLANT_A2]
    );

    await pool.query(
      `INSERT INTO public.production_lines (id, tenant_id, plant_id, code, name, status)
       VALUES
         ($1::uuid, $3::uuid, $4::uuid, 'LINE-A2', 'Plant 2 Line', 'RUNNING'),
         ($2::uuid, $3::uuid, $5::uuid, 'LINE-A1', 'Plant 1 Line', 'RUNNING')
       ON CONFLICT (id) DO NOTHING`,
      [LINE_A2, LINE_A1, TENANT_A, PLANT_A2, PLANT_A1]
    );
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM public.digital_signatures WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.notifications WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.pm_exceptions WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.work_orders WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.production_orders WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.forecasts WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.demand_history WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.query(`DELETE FROM public.customer_orders WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
    await pool.end();
  });

  it("Build Safety: GET /health includes commit and buildTime ('unknown' when unset)", async () => {
    const prevCommit = process.env.BUILD_COMMIT;
    const prevTime = process.env.BUILD_TIME;
    delete process.env.BUILD_COMMIT;
    delete process.env.RAILWAY_GIT_COMMIT_SHA;
    delete process.env.GIT_COMMIT;
    delete process.env.BUILD_TIME;

    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.commit).toBe("unknown");
    expect(body.buildTime).toBe("unknown");
    await app.close();

    if (prevCommit !== undefined) process.env.BUILD_COMMIT = prevCommit;
    if (prevTime !== undefined) process.env.BUILD_TIME = prevTime;
  });

  it("F01: saves uom, rejects concurrent duplicate PO (409), rejects inactive/raw/unknown SKU without UUID leak, rejects invalid plant, preserves 2027-01-15", async () => {
    const poNum = `PO-F01-${RUN_TAG}`;
    const [r1, r2] = await Promise.allSettled([
      planningService.createCustomerOrder(TENANT_A, PLANT_A1, {
        orderNumber: poNum,
        customerName: "Fresh Mart",
        skuId: SKU_ACTIVE_FG,
        quantity: 2,
        uom: "Packs",
        requestedShipDate: "2027-01-15",
        plantId: PLANT_A1,
      }),
      planningService.createCustomerOrder(TENANT_A, PLANT_A1, {
        orderNumber: `  ${poNum.toLowerCase()}  `,
        customerName: "Fresh Mart",
        skuId: SKU_ACTIVE_FG,
        quantity: 2,
        uom: "Packs",
        requestedShipDate: "2027-01-15",
        plantId: PLANT_A1,
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0].reason as any).statusCode).toBe(409);
    expect((rejected[0].reason as Error).message).toMatch(new RegExp(`Customer PO ${poNum} already exists`, "i"));

    const created = (fulfilled[0] as PromiseFulfilledResult<any>).value;
    expect(created.uom).toBe("Packs");
    expect(created.requestedShipDate).toBe("2027-01-15");

    const dbOrder = await pool.query(`SELECT uom, requested_date FROM public.customer_orders WHERE id = $1::uuid`, [created.id]);
    expect(dbOrder.rows[0].uom).toBe("Packs");

    // Unknown UUID SKU must NOT leak the UUID
    const fakeUuid = "00000000-0000-4000-8000-999999999999";
    await expect(
      planningService.createCustomerOrder(TENANT_A, PLANT_A1, {
        orderNumber: `PO-UNK-${RUN_TAG}`,
        customerName: "Fresh Mart",
        skuId: fakeUuid,
        quantity: 1,
        plantId: PLANT_A1,
      })
    ).rejects.toSatisfy((err: any) => err.statusCode === 400 && !String(err.message).includes(fakeUuid));

    // Inactive & raw material rejected
    await expect(
      planningService.createCustomerOrder(TENANT_A, PLANT_A1, {
        orderNumber: `PO-INACT-${RUN_TAG}`,
        customerName: "Fresh Mart",
        skuId: SKU_INACTIVE_FG,
        quantity: 1,
        plantId: PLANT_A1,
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      planningService.createCustomerOrder(TENANT_A, PLANT_A1, {
        orderNumber: `PO-RAW-${RUN_TAG}`,
        customerName: "Fresh Mart",
        skuId: SKU_RAW,
        quantity: 1,
        plantId: PLANT_A1,
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    // Invalid plant rejected (no silent fallback)
    await expect(
      planningService.createCustomerOrder(TENANT_A, PLANT_A1, {
        orderNumber: `PO-BADPLT-${RUN_TAG}`,
        customerName: "Fresh Mart",
        skuId: SKU_ACTIVE_FG,
        quantity: 1,
        plantId: PLANT_B1,
      })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("F02: completed weeks only (excludes future 2027), no double-counting, 100/120/80/100 -> 100, insufficient history saves nothing, rerun preserves Approved", async () => {
    const currentIso = getIsoWeekInfo(new Date(), "America/Chicago");
    const w1 = addIsoWeeks(currentIso, -4);
    const w2 = addIsoWeeks(currentIso, -3);
    const w3 = addIsoWeeks(currentIso, -2);
    const w4 = addIsoWeeks(currentIso, -1);

    // Insert 4 completed weeks in demand_history for plant A1: 100, 120, 80, 100
    await pool.query(
      `INSERT INTO public.demand_history (tenant_id, plant_id, sku_id, product_code, period, actual_shipped_volume)
       VALUES
         ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $3, 100),
         ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $4, 120),
         ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $5, 80),
         ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $6, 100)`,
      [TENANT_A, SKU_FORECAST, w1.key, w2.key, w3.key, w4.key, PLANT_A1]
    );
    // F02 plant scope: the same weeks shipped from ANOTHER plant must not change Plant A1's forecast.
    await pool.query(
      `INSERT INTO public.demand_history (tenant_id, plant_id, sku_id, product_code, period, actual_shipped_volume)
       VALUES ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $3, 50),
              ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $4, 50),
              ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $5, 50),
              ($1::uuid, $7::uuid, $2::uuid, 'DM-FG-FCST-01', $6, 50)`,
      [TENANT_A, SKU_FORECAST, w1.key, w2.key, w3.key, w4.key, PLANT_A2]
    );

    // Also insert a future 2027 order AND an overlapping customer order in w4 (must NOT double-count or count future)
    await pool.query(
      `INSERT INTO public.customer_orders (tenant_id, plant_id, order_number, customer_name, sku_id, quantity, uom, requested_date, status)
       VALUES
         ($1::uuid, $2::uuid, $3, 'Overlap Cust', $4::uuid, 500, 'Packs', $5, 'Open'),
         ($1::uuid, $2::uuid, $6, 'Future Cust', $4::uuid, 9999, 'Packs', '2027-06-15T12:00:00Z', 'Open')`,
      [TENANT_A, PLANT_A1, `PO-OVLP-${RUN_TAG}`, SKU_FORECAST, isoWeekStartDate(w4.year, w4.week), `PO-FUT-${RUN_TAG}`]
    );

    const res = await planningService.runStatisticalForecast(TENANT_A, PLANT_A1, {
      skuId: SKU_FORECAST,
      method: "4-Week Recent Average",
      horizonWeeks: 2,
      window: 4,
      promoUpliftPercent: 0,
    });

    expect(res.forecasts).toHaveLength(2);
    expect(res.forecasts[0].baselineForecast).toBe(100);
    expect(res.forecasts[1].baselineForecast).toBe(100);

    // Mark first week Approved, rerun -> Approved row preserved, second week updated idempotently
    await pool.query(
      `UPDATE public.forecasts SET status = 'Approved' WHERE tenant_id = $1::uuid AND sku_id = $2::uuid AND period = $3`,
      [TENANT_A, SKU_FORECAST, res.forecasts[0].period]
    );
    const rerun = await planningService.runStatisticalForecast(TENANT_A, PLANT_A1, {
      skuId: SKU_FORECAST,
      method: "4-Week Recent Average",
      horizonWeeks: 2,
      window: 4,
      promoUpliftPercent: 10,
    });
    expect(rerun.skippedPeriods).toHaveLength(1);
    const fcRows = await pool.query(
      `SELECT period, status, final_forecast FROM public.forecasts WHERE tenant_id = $1::uuid AND sku_id = $2::uuid`,
      [TENANT_A, SKU_FORECAST]
    );
    expect(fcRows.rows).toHaveLength(2);

    // No history SKU -> 400 Insufficient history and 0 rows saved
    await expect(
      planningService.runStatisticalForecast(TENANT_A, PLANT_A1, {
        skuId: SKU_NO_HIST,
        method: "4-Week Recent Average",
        horizonWeeks: 2,
        window: 4,
      })
    ).rejects.toSatisfy((err: any) => err.statusCode === 400 && /Insufficient history: need 4 weeks, found 0/i.test(err.message));

    const noHistRows = await pool.query(`SELECT id FROM public.forecasts WHERE tenant_id = $1::uuid AND sku_id = $2::uuid`, [
      TENANT_A,
      SKU_NO_HIST,
    ]);
    expect(noHistRows.rows).toHaveLength(0);
  });

  it("F03: stores user's plant, enforces scope, assign -> In Review, role checks (403), 409 while WO open, WO completion -> In Review -> Resolved", async () => {
    const emg = await dashboardsService.triggerEmergencyCall(
      TENANT_A,
      { hazardType: "F03 Ammonia Sensor Trip" },
      USER_A,
      PLANT_A2
    );
    expect(emg.plantId).toBe(PLANT_A2);
    expect(emg.workOrderId).toBeTruthy();

    // Plant scope: PLANT_A2 sees it, PLANT_A1 and TENANT_B do not
    const listA2 = await exceptionsService.listExceptions(TENANT_A, PLANT_A2);
    const listA1 = await exceptionsService.listExceptions(TENANT_A, PLANT_A1);
    const listB = await exceptionsService.listExceptions(TENANT_B, PLANT_B1);
    expect(listA2.some((e: any) => e.id === emg.ticketId)).toBe(true);
    expect(listA1.some((e: any) => e.id === emg.ticketId)).toBe(false);
    expect(listB.some((e: any) => e.id === emg.ticketId)).toBe(false);

    // Line lead can assign -> In Review; operator gets 403
    await expect(
      exceptionsService.assignException(emg.ticketId, { owner: "Tech 1" }, TENANT_A, { userId: USER_A, role: "operator" })
    ).rejects.toMatchObject({ statusCode: 403 });

    const assigned = await exceptionsService.assignException(emg.ticketId, { owner: "Tech 1" }, TENANT_A, {
      userId: USER_A,
      role: "line_lead",
    });
    expect(assigned.status).toBe("In Review");

    // Line lead cannot resolve (403)
    await expect(
      exceptionsService.resolveException(emg.ticketId, { resolutionNotes: "Try" }, TENANT_A, {
        userId: USER_A,
        role: "line_lead",
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    // Supervisor cannot resolve while WO is OPEN (409)
    await expect(
      exceptionsService.resolveException(emg.ticketId, { resolutionNotes: "Try" }, TENANT_A, {
        userId: USER_A,
        role: "supervisor",
      })
    ).rejects.toSatisfy((err: any) => err.statusCode === 409 && /Complete work order WO-/i.test(err.message));

    // Unknown alert -> 404 via dispatchEscalation
    await expect(
      dashboardsService.dispatchEscalation(TENANT_A, { id: "EX-DOES-NOT-EXIST", action: "resolve" }, USER_A, "supervisor")
    ).rejects.toMatchObject({ statusCode: 404 });

    // Complete WO (requires IN_PROGRESS -> COMPLETED with actualHours > 0)
    await pool.query(`UPDATE public.work_orders SET status = 'IN_PROGRESS', assigned_to = $1::uuid WHERE id = $2::uuid`, [
      USER_A,
      emg.workOrderId,
    ]);
    await maintenanceService.updateWorkOrderStatus(TENANT_A, emg.workOrderId!, {
      status: "COMPLETED",
      actualHours: 1.5,
    });

    const resolved = await exceptionsService.resolveException(
      emg.ticketId,
      { resolutionNotes: "Verified repair complete" },
      TENANT_A,
      { userId: USER_A, role: "supervisor" }
    );
    expect(resolved.status).toBe("Resolved");
  });

  it("F04: listSkus returns null plantId when null, createOrder rejects PLT-01, cross-plant line/SKU, and cross-tenant IDs", async () => {
    const skuList = await masterDataService.listSkus(TENANT_A);
    const tenantWideSku = skuList.find((s: any) => s.id === SKU_ACTIVE_FG);
    expect(tenantWideSku.plantId).toBeNull();

    // Reject "PLT-01" when not a real plant code in tenant
    await expect(
      productionService.createOrder(TENANT_A, "PLT-01", {
        companyId: COMPANY_A,
        plantId: "PLT-01",
        skuId: SKU_ACTIVE_FG,
        quantity: 50,
        uom: "Packs",
        orderType: "PACKAGING",
      }, USER_A)
    ).rejects.toMatchObject({ statusCode: 400 });

    // Reject SKU belonging to PLANT_A2 when order plant is PLANT_A1
    await expect(
      productionService.createOrder(TENANT_A, PLANT_A1, {
        companyId: COMPANY_A,
        plantId: PLANT_A1,
        skuId: SKU_PLANT_A2,
        quantity: 50,
        uom: "Packs",
        orderType: "PACKAGING",
      }, USER_A)
    ).rejects.toMatchObject({ statusCode: 400 });

    // Reject Line belonging to PLANT_A2 when order plant is PLANT_A1
    await expect(
      productionService.createOrder(TENANT_A, PLANT_A1, {
        companyId: COMPANY_A,
        plantId: PLANT_A1,
        skuId: SKU_ACTIVE_FG,
        lineId: LINE_A2,
        quantity: 50,
        uom: "Packs",
        orderType: "PACKAGING",
      }, USER_A)
    ).rejects.toMatchObject({ statusCode: 400 });

    // Cross-tenant forged plant/SKU rejected for Tenant B
    await expect(
      productionService.createOrder(TENANT_B, PLANT_A1, {
        plantId: PLANT_A1,
        skuId: SKU_ACTIVE_FG,
        quantity: 50,
        uom: "Packs",
        orderType: "PACKAGING",
      }, USER_A)
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
