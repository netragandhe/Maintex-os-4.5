import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { pool } from "../src/config/database.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";
import { exceptionsService } from "../src/modules/exceptions/exceptions.service.js";

const TENANT_A = "00000000-0000-4000-8000-00000000d300"; // Demo Meats Pvt Ltd
const TENANT_B = "00000000-0000-4000-8000-000000009998"; // Unrelated tenant for isolation check

describe("DevB: P1 Emergency & Mechanical Breakdown Linked Work Orders", () => {
  let actorUserId: string;
  let createdFixtureTenant = false;
  const FIXTURE_PLANT_ID = "00000000-0000-4000-8000-00000000d301";
  const FIXTURE_USER_ID = "00000000-0000-4000-8000-00000000d302";
  const createdTicketIds: string[] = [];
  const createdWorkOrderIds: string[] = [];

  beforeAll(async () => {
    const tenantRes = await pool.query(`SELECT id FROM public.tenants WHERE id = $1::uuid LIMIT 1`, [TENANT_A]);
    if (!tenantRes.rows[0]?.id) {
      createdFixtureTenant = true;
      await pool.query(
        `INSERT INTO public.tenants (id, name, slug, plan, status)
         VALUES ($1::uuid, 'Demo Meats Pvt Ltd', 'demo-meats-test', 'ENTERPRISE', 'ACTIVE')`,
        [TENANT_A]
      );
      await pool.query(
        `INSERT INTO public.plants (id, tenant_id, code, name, city, state, country, timezone)
         VALUES ($1::uuid, $2::uuid, 'PLT-DEMO-01', 'Demo Plant 1', 'Chicago', 'IL', 'USA', 'America/Chicago')`,
        [FIXTURE_PLANT_ID, TENANT_A]
      );
      await pool.query(
        `INSERT INTO public.users (id, tenant_id, email, password_hash, first_name, last_name, status)
         VALUES ($1::uuid, $2::uuid, 'devb-test@demomeats.local', 'hash', 'Test', 'Operator', 'ACTIVE')`,
        [FIXTURE_USER_ID, TENANT_A]
      );
      actorUserId = FIXTURE_USER_ID;
      return;
    }

    const userRes = await pool.query(
      `SELECT id FROM public.users WHERE tenant_id = $1::uuid AND status = 'ACTIVE' LIMIT 1`,
      [TENANT_A]
    );
    expect(userRes.rows[0]?.id).toBeTruthy();
    actorUserId = userRes.rows[0].id;
  });

  afterAll(async () => {
    if (createdTicketIds.length > 0) {
      await pool.query(`DELETE FROM public.digital_signatures WHERE entity_id = ANY($1::text[]) AND tenant_id = $2::uuid`, [
        createdTicketIds,
        TENANT_A,
      ]);
      await pool.query(`DELETE FROM public.pm_exceptions WHERE id = ANY($1::text[]) AND tenant_id = $2::uuid`, [
        createdTicketIds,
        TENANT_A,
      ]);
    }
    if (createdWorkOrderIds.length > 0) {
      await pool.query(`DELETE FROM public.work_orders WHERE id = ANY($1::uuid[]) AND tenant_id = $2::uuid`, [
        createdWorkOrderIds,
        TENANT_A,
      ]);
    }
    if (createdFixtureTenant) {
      await pool.query(`DELETE FROM public.notifications WHERE tenant_id = $1::uuid`, [TENANT_A]);
      await pool.query(`DELETE FROM public.users WHERE id = $1::uuid AND tenant_id = $2::uuid`, [FIXTURE_USER_ID, TENANT_A]);
      await pool.query(`DELETE FROM public.plants WHERE id = $1::uuid AND tenant_id = $2::uuid`, [FIXTURE_PLANT_ID, TENANT_A]);
      await pool.query(`DELETE FROM public.tenants WHERE id = $1::uuid`, [TENANT_A]);
    }
    await pool.end();
  });

  it("triggerEmergencyCall creates 1 open P1 pm_exception + 1 open P1 work order linked both ways, isolated per tenant, and not auto-closed on resolve", async () => {
    const res = await dashboardsService.triggerEmergencyCall(
      TENANT_A,
      { hazardType: "Test Emergency Ammonia Leak" },
      actorUserId
    );

    expect(res.ticketId).toMatch(/^EX-EMG-/);
    expect(res.workOrderId).toBeTruthy();
    expect(res.workOrderNumber).toMatch(/^WO-\d{4}-/);

    createdTicketIds.push(res.ticketId);
    if (res.workOrderId) createdWorkOrderIds.push(res.workOrderId);

    // 1. Verify pm_exceptions row
    const excRes = await pool.query(
      `SELECT id, tenant_id, severity, status, work_order_id FROM public.pm_exceptions WHERE id = $1 AND tenant_id = $2::uuid`,
      [res.ticketId, TENANT_A]
    );
    expect(excRes.rows).toHaveLength(1);
    expect(excRes.rows[0].severity).toBe("P1");
    expect(excRes.rows[0].status).toBe("Active");
    expect(excRes.rows[0].work_order_id).toBe(res.workOrderId);

    // 2. Verify work_orders row
    const woRes = await pool.query(
      `SELECT id, tenant_id, wo_number, asset_id, priority, type, status, description, reported_by
       FROM public.work_orders WHERE id = $1::uuid AND tenant_id = $2::uuid`,
      [res.workOrderId, TENANT_A]
    );
    expect(woRes.rows).toHaveLength(1);
    expect(woRes.rows[0].wo_number).toBe(res.workOrderNumber);
    expect(woRes.rows[0].asset_id).toBeNull();
    expect(woRes.rows[0].priority).toBe("P1_CRITICAL");
    expect(woRes.rows[0].type).toBe("EMERGENCY_BREAKDOWN");
    expect(woRes.rows[0].status).toBe("OPEN");
    expect(woRes.rows[0].description).toContain(res.ticketId);
    expect(woRes.rows[0].reported_by).toBe(actorUserId);

    // 3. Verify another tenant sees neither
    const otherExcList = await exceptionsService.listExceptions(TENANT_B);
    expect(otherExcList.some((e: any) => e.id === res.ticketId)).toBe(false);

    const otherExcGet = await exceptionsService.getException(res.ticketId, TENANT_B);
    expect(otherExcGet).toBeUndefined();

    const otherWoRes = await pool.query(
      `SELECT id FROM public.work_orders WHERE id = $1::uuid AND tenant_id = $2::uuid`,
      [res.workOrderId, TENANT_B]
    );
    expect(otherWoRes.rows).toHaveLength(0);

    // 4. Resolving the exception while linked WO is OPEN must return 409 (F03 lifecycle)
    await expect(
      dashboardsService.dispatchEscalation(TENANT_A, {
        id: res.ticketId,
        action: "resolve",
        resolutionNotes: "Test resolution check",
      }, actorUserId, "supervisor")
    ).rejects.toMatchObject({ statusCode: 409 });

    // Complete linked work order first, then resolve exception -> WO stays COMPLETED (not auto-closed)
    await pool.query(`UPDATE public.work_orders SET status = 'COMPLETED', completed_at = NOW() WHERE id = $1::uuid`, [
      res.workOrderId,
    ]);
    await dashboardsService.dispatchEscalation(TENANT_A, {
      id: res.ticketId,
      action: "resolve",
      resolutionNotes: "Test resolution check",
    }, actorUserId, "supervisor");

    const excAfter = await pool.query(`SELECT status FROM public.pm_exceptions WHERE id = $1 AND tenant_id = $2::uuid`, [
      res.ticketId,
      TENANT_A,
    ]);
    expect(excAfter.rows[0].status).toBe("Resolved");

    const woAfter = await pool.query(`SELECT status FROM public.work_orders WHERE id = $1::uuid AND tenant_id = $2::uuid`, [
      res.workOrderId,
      TENANT_A,
    ]);
    expect(woAfter.rows[0].status).toBe("COMPLETED");
  });

  it("submitReportIssue creates a linked work order for P1 Mechanical breakdown, and skips work order for P2", async () => {
    const p1Res = await dashboardsService.submitReportIssue(
      TENANT_A,
      {
        issueType: "Mechanical breakdown",
        assetId: "PLANT-WIDE",
        severity: "P1",
        description: "Conveyor motor seized",
      },
      actorUserId
    );
    expect(p1Res.ticketId).toMatch(/^EX-2026-/);
    expect(p1Res.workOrderId).toBeTruthy();
    expect(p1Res.workOrderNumber).toMatch(/^WO-\d{4}-/);

    createdTicketIds.push(p1Res.ticketId);
    if (p1Res.workOrderId) createdWorkOrderIds.push(p1Res.workOrderId);

    const p2Res = await dashboardsService.submitReportIssue(
      TENANT_A,
      {
        issueType: "Mechanical breakdown",
        assetId: "PLANT-WIDE",
        severity: "P2",
        description: "Minor belt squeak",
      },
      actorUserId
    );
    expect(p2Res.ticketId).toMatch(/^EX-2026-/);
    expect(p2Res.workOrderId).toBeNull();
    expect(p2Res.workOrderNumber).toBeNull();

    createdTicketIds.push(p2Res.ticketId);
  });
});
