import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, roles, users, subscriptions, staff, shifts, productionLines, skus, productionOrders, batches } from "../src/db/schema/index.js";
import { workforceService } from "../src/modules/workforce/workforce.service.js";
import { planningService } from "../src/modules/planning/planning.service.js";

describe("MP-2 WP-B: Qualifications (R08), Labour Constraints (R18), Shift Dispatch (R20), Batch Labour (R38), Staffing Forecast (R39)", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantId = "";
  let plantId = "";
  let shiftAId = "";
  let line1Id = "";
  let line2Id = "";
  let skuId = "";
  let emp1Id = "";
  let emp2Id = "";
  let supToken = "";
  let opToken = "";

  beforeAll(async () => {
    app = await buildApp();
    const [t] = await db
      .insert(tenants)
      .values({ name: `MP2 WPB Co ${suffix}`, slug: `mp2-wpb-${suffix}`, code: `WPB-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
      .returning();
    tenantId = t.id;

    await db.insert(subscriptions).values({
      tenantId,
      planId: "enterprise",
      planName: "MaintenX OS Complete",
      amount: 0,
      status: "ACTIVE",
      currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
    });

    const [p] = await db
      .insert(plants)
      .values({ tenantId, code: `PLT-WPB-${suffix}`, name: "WPB Plant", city: "Dallas", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [sh] = await db
      .insert(shifts)
      .values({ tenantId, plantId, code: `SH-A-${suffix}`, name: "Shift A", startTime: "06:00", endTime: "14:00", status: "ACTIVE" })
      .returning();
    shiftAId = sh.id;

    const [l1] = await db
      .insert(productionLines)
      .values({ tenantId, plantId, code: `PK-1-${suffix}`, name: "Packaging Line 1", nominalSpeedBpm: 10, status: "ACTIVE" }) // 600 units/hr
      .returning();
    const [l2] = await db
      .insert(productionLines)
      .values({ tenantId, plantId, code: `PK-2-${suffix}`, name: "High-Speed Packaging Line 2", nominalSpeedBpm: 100, status: "ACTIVE" }) // 6000 units/hr
      .returning();
    line1Id = l1.id;
    line2Id = l2.id;

    const [sk] = await db
      .insert(skus)
      .values({ tenantId, skuCode: `FG-WPB-${suffix}`, name: "Smoked Strips", category: "FINISHED_GOOD", uom: "Cases" })
      .returning();
    skuId = sk.id;

    const [e1] = await db
      .insert(staff)
      .values({ tenantId, plantId, employeeCode: `EMP-1-${suffix}`, name: "Alice Operator", designation: "Operator", status: "ACTIVE" })
      .returning();
    const [e2] = await db
      .insert(staff)
      .values({ tenantId, plantId, employeeCode: `EMP-2-${suffix}`, name: "Bob Backup", designation: "Operator", status: "ACTIVE" })
      .returning();
    emp1Id = e1.id;
    emp2Id = e2.id;

    const makeRoleToken = async (code: string) => {
      const [r] = await db.insert(roles).values({ tenantId, name: code, code }).returning();
      const [u] = await db
        .insert(users)
        .values({ tenantId, plantId, roleId: r.id, email: `${code}.wpb.${suffix}@test.local`, passwordHash: "x", firstName: code, lastName: "T", status: "ACTIVE" })
        .returning();
      return app.jwt.sign({ userId: u.id, tenantId, plantId, role: code, email: u.email });
    };
    supToken = await makeRoleToken("supervisor");
    opToken = await makeRoleToken("operator");
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.employee_attendance WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.employee_shift_assignments WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.employee_qualifications WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.batches WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.staff WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.shifts WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_lines WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("R08 & R18: Blocks expired qualification, blocks worker double-booking with valid alternative, and flags packaging capacity overload", async () => {
    // RBAC: operator cannot create qualifications (403)
    const opAttempt = await app.inject({
      method: "POST",
      url: "/api/v1/workforce/qualifications",
      headers: { authorization: `Bearer ${opToken}` },
      payload: { employeeId: emp1Id, qualificationType: "HACCP", issueDate: "2025-01-01", expiryDate: "2028-01-01" },
    });
    expect(opAttempt.statusCode).toBe(403);

    // Give Alice an EXPIRED HACCP cert and ACTIVE Thermal cert; give Bob an ACTIVE Thermal cert
    await workforceService.createQualification(tenantId, {
      employeeId: emp1Id,
      qualificationType: "HACCP_LINE",
      certificateCode: "CERT-EXP-1",
      issueDate: "2023-01-01",
      expiryDate: "2024-01-01", // expired!
    });
    await workforceService.createQualification(tenantId, {
      employeeId: emp1Id,
      qualificationType: "THERMAL_OP",
      certificateCode: "CERT-ACT-1",
      issueDate: "2025-01-01",
      expiryDate: "2028-12-31",
    });
    await workforceService.createQualification(tenantId, {
      employeeId: emp2Id,
      qualificationType: "THERMAL_OP",
      certificateCode: "CERT-ACT-2",
      issueDate: "2025-01-01",
      expiryDate: "2028-12-31",
    });

    // Reminders includes Alice's expired HACCP_LINE cert
    const reminders = await workforceService.getRenewalReminders(tenantId);
    expect(reminders.some((r: any) => r.certificateCode === "CERT-EXP-1" && r.status === "EXPIRED")).toBe(true);

    const start = new Date("2027-01-10T06:00:00Z").toISOString();
    const end = new Date("2027-01-10T10:00:00Z").toISOString(); // 4 hours

    // 1. Expired qualification blocked (422)
    await expect(
      workforceService.assignWorkerToShift(tenantId, {
        employeeId: emp1Id,
        shiftId: shiftAId,
        lineId: line1Id,
        requiredSkill: "HACCP_LINE",
        startTime: start,
        endTime: end,
      })
    ).rejects.toThrow(/expired/i);

    // 2. Packaging capacity overload blocked (line1 max = 600/hr * 4h = 2400; request 5000 -> blocked with line2 alternative!)
    await expect(
      workforceService.assignWorkerToShift(tenantId, {
        employeeId: emp1Id,
        shiftId: shiftAId,
        lineId: line1Id,
        requiredSkill: "THERMAL_OP",
        plannedUnits: 5000,
        startTime: start,
        endTime: end,
      })
    ).rejects.toMatchObject({
      statusCode: 422,
      details: expect.objectContaining({
        conflictType: "PACKAGING_CAPACITY_OVERLOAD",
        suggestedAlternativeLines: expect.arrayContaining([expect.objectContaining({ id: line2Id })]),
      }),
    });

    // 3. Valid qualified assignment succeeds
    const assigned = await workforceService.assignWorkerToShift(tenantId, {
      employeeId: emp1Id,
      shiftId: shiftAId,
      lineId: line1Id,
      requiredSkill: "THERMAL_OP",
      plannedUnits: 1000,
      startTime: start,
      endTime: end,
    });
    expect(assigned.id).toBeTruthy();

    // 4. Overlapping assignment for Alice -> 409 DOUBLE_BOOKING suggesting Bob as valid qualified alternative!
    await expect(
      workforceService.assignWorkerToShift(tenantId, {
        employeeId: emp1Id,
        shiftId: shiftAId,
        lineId: line2Id,
        requiredSkill: "THERMAL_OP",
        startTime: new Date("2027-01-10T08:00:00Z").toISOString(),
        endTime: new Date("2027-01-10T12:00:00Z").toISOString(),
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      details: expect.objectContaining({
        conflictType: "WORKER_DOUBLE_BOOKING",
        suggestedAlternatives: expect.arrayContaining([expect.objectContaining({ id: emp2Id })]),
      }),
    });
  });

  it("R38 & R39: Calculates actual attendance less breaks per completed batch and flags shift staffing shortages", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        lineId: line1Id,
        shiftId: shiftAId,
        orderNumber: `PO-WPB-${suffix}`,
        skuId,
        targetQuantity: "50",
        uom: "Cases",
        status: "RELEASED",
        orderType: "PROCESSING",
        plannedStart: new Date("2027-01-11T06:00:00Z"),
        plannedEnd: new Date("2027-01-11T14:00:00Z"), // 8 hours required on Shift A (currently only 4h scheduled!)
      })
      .returning();

    await db.insert(batches).values([
      { tenantId, plantId, productionOrderId: po.id, skuId, batchNumber: `BAT-WPB-1-${suffix}`, targetVolume: "25", actualVolume: "25", uom: "Cases", status: "COMPLETED" },
      { tenantId, plantId, productionOrderId: po.id, skuId, batchNumber: `BAT-WPB-2-${suffix}`, targetVolume: "25", actualVolume: "25", uom: "Cases", status: "RELEASED" },
    ]);

    // Record 8.5h clock-in/out with 30 min break = 8.00 actual hours @ $25/hr = $200
    const att = await workforceService.recordAttendance(tenantId, {
      employeeId: emp1Id,
      shiftId: shiftAId,
      clockIn: "2027-01-11T06:00:00Z",
      clockOut: "2027-01-11T14:30:00Z",
      breakMinutes: 30,
      hourlyRate: 25,
    });
    expect(att.actualHours).toBe(8);
    expect(att.labourCost).toBe(200);

    // 8 actual hours / 2 completed batches = 4.00 hrs/batch, $100/batch
    const kpiRes = await app.inject({
      method: "GET",
      url: "/api/v1/workforce/labour-kpi",
      headers: { authorization: `Bearer ${supToken}` },
    });
    expect(kpiRes.statusCode).toBe(200);
    const kpi = kpiRes.json().data;
    expect(kpi.totalActualHours).toBe(8);
    expect(kpi.completedBatches).toBe(2);
    expect(kpi.hoursPerCompletedBatch).toBe(4);
    expect(kpi.costPerCompletedBatch).toBe(100);

    // R39: required staffing comes from the line's configured standard crew; without one the order
    // is not counted and is reported instead of assuming a crew size.
    const noCrew = await workforceService.getShiftStaffingForecast(tenantId, plantId);
    const shANoCrew = noCrew.shifts.find((s: any) => s.shiftId === shiftAId);
    expect(shANoCrew?.requiredHours).toBe(0);
    expect(shANoCrew?.ordersWithoutCrewStandard).toBe(1);
    expect(shANoCrew?.shiftDurationHours).toBe(8);
    expect(noCrew.warnings.length).toBe(1);
    await pool.query(
      `INSERT INTO public.labour_standards (tenant_id, standard_id, line_id, line_name, standard_crew, status)
       VALUES ($1::uuid, $2, $3, 'Packaging Line 1', 1, 'Active')`,
      [tenantId, `LS-WPB-${suffix}`, line1Id]
    );

    // Shift A requires 8h x crew 1 = 8h, has 4h scheduled -> shortage = 4h!
    const forecast = await workforceService.getShiftStaffingForecast(tenantId, plantId);
    expect(forecast.hasShortage).toBe(true);
    const shA = forecast.shifts.find((s: any) => s.shiftId === shiftAId);
    expect(shA?.requiredHours).toBe(8);
    expect(shA?.scheduledHours).toBe(4);
    expect(shA?.shortageHours).toBe(4);
    expect(shA?.isUnderstaffed).toBe(true);

    // Assign Bob for 4h on Shift A -> shortage becomes 0!
    await workforceService.assignWorkerToShift(tenantId, {
      employeeId: emp2Id,
      shiftId: shiftAId,
      lineId: line1Id,
      startTime: "2027-01-11T10:00:00Z",
      endTime: "2027-01-11T14:00:00Z",
    });
    const forecastAfter = await workforceService.getShiftStaffingForecast(tenantId, plantId);
    expect(forecastAfter.hasShortage).toBe(false);
  });
});
