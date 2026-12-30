import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  roles,
  users,
  subscriptions,
  staff,
  shifts,
  productionLines,
  assets,
  skus,
  apsSchedules,
} from "../src/db/schema/index.js";
import { planningService } from "../src/modules/planning/planning.service.js";

describe("DEV 3: Workforce Attendance (R38), Overhead Config (R40), Observability (R53), R17 & R19", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantA = "";
  let tenantB = "";
  let plantA = "";
  let plantB = "";
  let shiftC = "";
  let empA = "";
  let lineA = "";
  let assetA = "";
  let skuA = "";
  let adminTokenA = "";
  let execTokenA = "";
  let pmTokenA = "";
  let opTokenA = "";
  let adminTokenB = "";

  beforeAll(async () => {
    app = await buildApp();
    const [tA] = await db
      .insert(tenants)
      .values({ name: `Dev3 Co A ${suffix}`, slug: `dev3-a-${suffix}`, code: `D3A-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
      .returning();
    const [tB] = await db
      .insert(tenants)
      .values({ name: `Dev3 Co B ${suffix}`, slug: `dev3-b-${suffix}`, code: `D3B-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
      .returning();
    tenantA = tA.id;
    tenantB = tB.id;

    await db.insert(subscriptions).values([
      { tenantId: tenantA, planId: "enterprise", planName: "MaintenX OS Complete", amount: 0, status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * 86400000) },
      { tenantId: tenantB, planId: "enterprise", planName: "MaintenX OS Complete", amount: 0, status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * 86400000) },
    ]);

    const [pA] = await db.insert(plants).values({ tenantId: tenantA, code: `D3PA-${suffix}`, name: "Dev3 Plant A", city: "Chicago", status: "ACTIVE" }).returning();
    const [pB] = await db.insert(plants).values({ tenantId: tenantB, code: `D3PB-${suffix}`, name: "Dev3 Plant B", city: "Miami", status: "ACTIVE" }).returning();
    plantA = pA.id;
    plantB = pB.id;

    const [sh] = await db.insert(shifts).values({ tenantId: tenantA, plantId: plantA, code: `SH-C-${suffix}`, name: "Shift C (Night)", startTime: "22:00", endTime: "06:00", status: "ACTIVE" }).returning();
    shiftC = sh.id;

    const [e] = await db.insert(staff).values({ tenantId: tenantA, plantId: plantA, employeeCode: `D3-E-${suffix}`, name: "Night Operator", designation: "Operator", status: "ACTIVE" }).returning();
    empA = e.id;

    const [l] = await db.insert(productionLines).values({ tenantId: tenantA, plantId: plantA, code: `D3-L1-${suffix}`, name: "Dev3 Line 1", nominalSpeedBpm: 20, status: "ACTIVE" }).returning();
    lineA = l.id;

    const [ast] = await db.insert(assets).values({ tenantId: tenantA, plantId: plantA, lineId: lineA, assetCode: `D3-A1-${suffix}`, name: "Dev3 Sealer", status: "UNDER_REPAIR" }).returning();
    assetA = ast.id;

    const [sk] = await db.insert(skus).values({ tenantId: tenantA, skuCode: `D3-FG-${suffix}`, name: "Dev3 Beef Pack", category: "FINISHED_GOODS", uom: "Packs" }).returning();
    skuA = sk.id;

    const makeToken = async (tid: string, pid: string, code: string) => {
      const [r] = await db.insert(roles).values({ tenantId: tid, name: code, code }).returning();
      const [u] = await db
        .insert(users)
        .values({ tenantId: tid, plantId: pid, roleId: r.id, email: `${code}.d3.${suffix}@${tid.slice(0, 6)}.local`, passwordHash: "x", firstName: code, lastName: "D3", status: "ACTIVE" })
        .returning();
      return app.jwt.sign({ userId: u.id, tenantId: tid, plantId: pid, role: code, email: u.email });
    };

    adminTokenA = await makeToken(tenantA, plantA, "admin");
    execTokenA = await makeToken(tenantA, plantA, "executive");
    pmTokenA = await makeToken(tenantA, plantA, "plant_manager");
    opTokenA = await makeToken(tenantA, plantA, "operator");
    adminTokenB = await makeToken(tenantB, plantB, "admin");
  }, 25000);

  afterAll(async () => {
    for (const tid of [tenantA, tenantB]) {
      if (!tid) continue;
      await pool.query("DELETE FROM public.employee_attendance WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.pm_schedule_versions WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.aps_schedules WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.assets WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.production_lines WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.staff WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.shifts WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.audit_logs WHERE tenant_id = $1::uuid", [tid]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid", [tid]).catch(() => {});
    }
    await app.close();
  });

  it("R38: Records midnight-crossing attendance, lists tenant/plant-scoped rows, and isolates other tenants", async () => {
    const postRes = await app.inject({
      method: "POST",
      url: "/api/v1/workforce/attendance",
      headers: { authorization: `Bearer ${adminTokenA}` },
      payload: {
        employeeId: empA,
        shiftId: shiftC,
        workDate: "2026-12-30",
        clockIn: "22:00",
        clockOut: "06:00",
        breakMinutes: 30,
      },
    });
    expect(postRes.statusCode).toBe(201);
    expect(postRes.json().data.actualHours).toBe(7.5);

    const listA = await app.inject({
      method: "GET",
      url: "/api/v1/workforce/attendance",
      headers: { authorization: `Bearer ${adminTokenA}` },
    });
    expect(listA.statusCode).toBe(200);
    expect(listA.json().data.length).toBeGreaterThanOrEqual(1);
    expect(listA.json().data[0].actualHours).toBe(7.5);

    const listB = await app.inject({
      method: "GET",
      url: "/api/v1/workforce/attendance",
      headers: { authorization: `Bearer ${adminTokenB}` },
    });
    expect(listB.statusCode).toBe(200);
    expect(listB.json().data).toEqual([]);
  });

  it("R40: GET/PUT /executive/cost-config returns null when unset, enforces role check, and isolates tenants", async () => {
    const initialA = await app.inject({
      method: "GET",
      url: "/api/v1/executive/cost-config",
      headers: { authorization: `Bearer ${execTokenA}` },
    });
    expect(initialA.statusCode).toBe(200);
    expect(initialA.json().data.overheadRatePerHour).toBeNull();
    expect(initialA.json().data.overheadPerUnit).toBeNull();

    // plant_manager cannot modify overhead cost rates (403)
    const pmPut = await app.inject({
      method: "PUT",
      url: "/api/v1/executive/cost-config",
      headers: { authorization: `Bearer ${pmTokenA}` },
      payload: { overheadRatePerHour: 45 },
    });
    expect(pmPut.statusCode).toBe(403);

    const execPut = await app.inject({
      method: "PUT",
      url: "/api/v1/executive/cost-config",
      headers: { authorization: `Bearer ${execTokenA}` },
      payload: { overheadRatePerHour: 42.5, overheadPerUnit: 1.75 },
    });
    expect(execPut.statusCode).toBe(200);
    expect(execPut.json().data.overheadRatePerHour).toBe(42.5);
    expect(execPut.json().data.overheadPerUnit).toBe(1.75);

    // Tenant B remains null
    const getB = await app.inject({
      method: "GET",
      url: "/api/v1/executive/cost-config",
      headers: { authorization: `Bearer ${adminTokenB}` },
    });
    expect(getB.statusCode).toBe(200);
    expect(getB.json().data.overheadRatePerHour).toBeNull();
  });

  it("R53: GET /admin/observability/metrics returns latency, error count, and DB ping for admin only", async () => {
    const opRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/observability/metrics",
      headers: { authorization: `Bearer ${opTokenA}` },
    });
    expect(opRes.statusCode).toBe(403);

    const adminRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/observability/metrics",
      headers: { authorization: `Bearer ${adminTokenA}` },
    });
    expect(adminRes.statusCode).toBe(200);
    const body = adminRes.json().data;
    expect(body).toHaveProperty("serverErrorCount");
    expect(body).toHaveProperty("latencyMs");
    expect(body.database.connected).toBe(true);
    expect(typeof body.database.latencyMs).toBe("number");
  });

  it("R17 & R19: Flags overlapping line orders and under-repair machine before dispatch, and supersedes prior schedule versions", async () => {
    const t0 = new Date("2027-02-01T08:00:00Z");
    const t1 = new Date("2027-02-01T12:00:00Z");
    const tOverlapStart = new Date("2027-02-01T10:00:00Z");
    const tOverlapEnd = new Date("2027-02-01T14:00:00Z");

    await db.insert(apsSchedules).values([
      { tenantId: tenantA, plantId: plantA, lineId: lineA, skuId: skuA, orderNumber: `D3-O1-${suffix}`, quantity: 100, startTime: t0, endTime: t1, status: "SCHEDULED" },
      { tenantId: tenantA, plantId: plantA, lineId: lineA, skuId: skuA, orderNumber: `D3-O2-${suffix}`, quantity: 100, startTime: tOverlapStart, endTime: tOverlapEnd, status: "SCHEDULED" },
    ]);

    const validation: any = await planningService.validateSchedule(tenantA);
    expect(validation.isPublishable).toBe(false);
    expect(validation.lineOverlapConflicts.length).toBeGreaterThanOrEqual(1);
    expect(validation.maintenanceConflicts.length).toBeGreaterThanOrEqual(1);

    // R19: Publish v1 then v2 -> v1 becomes Superseded, readable in listScheduleVersions, only v2 is current
    const v1: any = await planningService.createScheduleVersion(tenantA, { title: "Week 5 v1", reason: "Initial" });
    await planningService.publishSchedule(tenantA, { versionId: v1.versionId, notes: "Publish v1" });

    const v2: any = await planningService.createScheduleVersion(tenantA, { title: "Week 5 v2", reason: "Updated" });
    await planningService.publishSchedule(tenantA, { versionId: v2.versionId, notes: "Publish v2" });

    const versions: any[] = await planningService.listScheduleVersions(tenantA);
    const rowV1 = versions.find((v) => v.versionId === v1.versionId);
    const rowV2 = versions.find((v) => v.versionId === v2.versionId);
    expect(rowV1?.status).toBe("Superseded");
    expect(rowV2?.status).toBe("Published");

    const currentFloor: any = await planningService.getPublishSchedule(tenantA);
    expect(currentFloor?.activePublishedVersion).toBe(v2.versionId);
    expect(versions.filter((v) => v.status === "Published")).toHaveLength(1);
  });
});
