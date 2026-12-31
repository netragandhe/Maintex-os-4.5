import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { buildApp } from "../src/app.js";
import { pool } from "../src/config/database.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";

describe("DEV 1: Task 5 (staffing_rosters / F13) and Task 6 (per-user notifications / F17)", () => {
  const suffix = randomUUID().slice(0, 8);
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const plantA = randomUUID();
  const plantB = randomUUID();
  const shiftAId = randomUUID();
  const shiftBId = randomUUID();

  const roleIdsA: Record<string, string> = {};
  const roleIdsB: Record<string, string> = {};
  const usersA = {
    op1: randomUUID(),
    op2: randomUUID(),
    sup1: randomUUID(),
    sup2: randomUUID(),
    ll1: randomUUID(),
    ll2: randomUUID(),
    qa1: randomUUID(),
    qa2: randomUUID(),
    ex1: randomUUID(),
    ex2: randomUUID(),
    maint: randomUUID(),
  };
  const usersB = {
    op1: randomUUID(),
    qa1: randomUUID(),
    sup1: randomUUID(),
  };

  let app: any;
  let qaNotifCodeA = "";
  let qaNotifDbIdA = 0;
  let createdRosterId = "";

  const authHeaders = (userId: string, tenantId: string, plantId: string, role: string) => ({
    Authorization: `Bearer ${app.jwt.sign({ userId, tenantId, plantId, role })}`,
  });

  beforeAll(async () => {
    const dbCheck = await pool.query(`SELECT current_database() AS db_name`);
    const dbName = String(dbCheck.rows[0]?.db_name || "");
    if (!dbName.endsWith("_test")) {
      throw new Error(`Refusing to write to non-test database "${dbName}"`);
    }

    await pool.query(
      `INSERT INTO public.tenants (id, name, slug, status)
       VALUES ($1, $2, $3, 'ACTIVE'), ($4, $5, $6, 'ACTIVE')`,
      [tenantA, `Dev1 Tenant A ${suffix}`, `dev1-a-${suffix}`, tenantB, `Dev1 Tenant B ${suffix}`, `dev1-b-${suffix}`]
    );

    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, timezone, is_active)
       VALUES ($1, $2, $3, 'Plant A', 'Dallas', 'America/Chicago', true),
              ($4, $5, $6, 'Plant B', 'Austin', 'America/Chicago', true)`,
      [plantA, tenantA, `PA-${suffix}`, plantB, tenantB, `PB-${suffix}`]
    );

    await pool.query(
      `INSERT INTO public.shifts (id, tenant_id, plant_id, code, name, start_time, end_time, is_active)
       VALUES ($1, $2, $3, 'SHIFT_A', 'Shift A (Morning)', '06:00', '14:00', true),
              ($4, $5, $6, 'SHIFT_B', 'Shift B (Evening)', '14:00', '22:00', true)`,
      [shiftAId, tenantA, plantA, shiftBId, tenantB, plantB]
    );

    const roleNames = ["operator", "supervisor", "line_lead", "quality", "executive", "maintenance"];
    for (const r of roleNames) {
      const ra = randomUUID();
      roleIdsA[r] = ra;
      await pool.query(`INSERT INTO public.roles (id, tenant_id, code, name) VALUES ($1, $2, $3, $3)`, [ra, tenantA, r]);
      if (["operator", "quality", "supervisor"].includes(r)) {
        const rb = randomUUID();
        roleIdsB[r] = rb;
        await pool.query(`INSERT INTO public.roles (id, tenant_id, code, name) VALUES ($1, $2, $3, $3)`, [rb, tenantB, r]);
      }
    }

    const insertUser = async (id: string, tenantId: string, plantId: string, roleId: string, label: string) => {
      await pool.query(
        `INSERT INTO public.users (id, tenant_id, plant_id, role_id, email, password_hash, first_name, last_name, status)
         VALUES ($1, $2, $3, $4, $5, 'hash', $6, 'Test', 'ACTIVE')`,
        [id, tenantId, plantId, roleId, `${label}-${suffix}@dev1.test`, label]
      );
      await pool.query(`INSERT INTO public.user_roles ("userId", "roleId") VALUES ($1, $2)`, [id, roleId]);
    };

    await insertUser(usersA.op1, tenantA, plantA, roleIdsA.operator, "op1a");
    await insertUser(usersA.op2, tenantA, plantA, roleIdsA.operator, "op2a");
    await insertUser(usersA.sup1, tenantA, plantA, roleIdsA.supervisor, "sup1a");
    await insertUser(usersA.sup2, tenantA, plantA, roleIdsA.supervisor, "sup2a");
    await insertUser(usersA.ll1, tenantA, plantA, roleIdsA.line_lead, "ll1a");
    await insertUser(usersA.ll2, tenantA, plantA, roleIdsA.line_lead, "ll2a");
    await insertUser(usersA.qa1, tenantA, plantA, roleIdsA.quality, "qa1a");
    await insertUser(usersA.qa2, tenantA, plantA, roleIdsA.quality, "qa2a");
    await insertUser(usersA.ex1, tenantA, plantA, roleIdsA.executive, "ex1a");
    await insertUser(usersA.ex2, tenantA, plantA, roleIdsA.executive, "ex2a");
    await insertUser(usersA.maint, tenantA, plantA, roleIdsA.maintenance, "mainta");

    await insertUser(usersB.op1, tenantB, plantB, roleIdsB.operator, "op1b");
    await insertUser(usersB.qa1, tenantB, plantB, roleIdsB.quality, "qa1b");
    await insertUser(usersB.sup1, tenantB, plantB, roleIdsB.supervisor, "sup1b");

    qaNotifCodeA = `QA-NTF-${suffix}`;
    const qaRes = await pool.query(
      `INSERT INTO public.qa_notifications (tenant_id, plant_id, notif_code, title, msg, time_str, path, type, badge, is_read)
       VALUES ($1, $2, $3, 'CCP Check Reminder', 'Verify smokehouse probe', 'Just now', '/quality/checks/ccp', 'warning', 'CCP', false)
       RETURNING id`,
      [tenantA, plantA, qaNotifCodeA]
    );
    qaNotifDbIdA = Number(qaRes.rows[0].id);

    app = await buildApp();
  });

  afterAll(async () => {
    if (app) await app.close();
    const tIds = [tenantA, tenantB];
    await pool.query(`DELETE FROM public.qa_notification_reads WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.qa_notifications WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.notification_reads WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.notifications WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.pm_shift_handoffs WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.staffing_rosters WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.user_roles WHERE "userId" = ANY($1::uuid[])`, [[...Object.values(usersA), ...Object.values(usersB)]]).catch(() => {});
    await pool.query(`DELETE FROM public.users WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.roles WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.shifts WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.plants WHERE tenant_id = ANY($1::uuid[])`, [tIds]).catch(() => {});
    await pool.query(`DELETE FROM public.tenants WHERE id = ANY($1::uuid[])`, [tIds]).catch(() => {});
  });

  it("Task 5 (F13): staffing roster CRUD writes only to staffing_rosters and leaves public.shifts definitions untouched", async () => {
    const shiftsBefore = await pool.query(
      `SELECT id, code, name, start_time, end_time, is_active FROM public.shifts WHERE tenant_id = $1 ORDER BY code`,
      [tenantA]
    );
    expect(shiftsBefore.rows).toHaveLength(1);

    // Rejects missing shift timing with no matching shift definition
    await expect(
      dashboardsService.addSupervisorStaffing(tenantA, {
        plantId: plantA,
        shiftName: "Unknown Special Shift",
        line: "Slicing Line 1",
        supervisor: "Supervisor One",
      }, usersA.sup1)
    ).rejects.toMatchObject({ statusCode: 400 });

    // Rejects foreign tenant shiftId
    await expect(
      dashboardsService.addSupervisorStaffing(tenantA, {
        plantId: plantA,
        shiftId: shiftBId,
        shiftName: "Cross-tenant attempt",
        line: "Slicing Line 1",
        supervisor: "Supervisor One",
      }, usersA.sup1)
    ).rejects.toMatchObject({ statusCode: 404 });

    // Creates roster referencing tenant A shift definition
    const created = await dashboardsService.addSupervisorStaffing(tenantA, {
      plantId: plantA,
      shiftId: shiftAId,
      shiftName: "Shift A (Morning)",
      date: "2027-01-15",
      line: "Slicing Line 1",
      supervisor: "Supervisor One",
      plannedHeadcount: 8,
      actualHeadcount: 6,
    }, usersA.sup1);
    createdRosterId = created.id;
    expect(created.shiftId).toBe(shiftAId);
    expect(created.shiftTiming).toBe("06:00 - 14:00");
    expect(created.date).toBe("2027-01-15");

    // Tenant A sees it; Tenant B does not
    const listA = await dashboardsService.getSupervisorStaffing(tenantA);
    expect(listA.some((r: any) => r.id === createdRosterId)).toBe(true);
    const listB = await dashboardsService.getSupervisorStaffing(tenantB);
    expect(listB.some((r: any) => r.id === createdRosterId)).toBe(false);

    // Cross-tenant update/assign/close/delete all fail with 404
    await expect(dashboardsService.updateSupervisorStaffing(tenantB, createdRosterId, { plannedHeadcount: 99 })).rejects.toMatchObject({ statusCode: 404 });
    await expect(dashboardsService.assignSupervisorStaffingPersonnel(tenantB, createdRosterId, { employeeName: "Eve" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(dashboardsService.closeSupervisorStaffingShift(tenantB, createdRosterId, { notes: "bad" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(dashboardsService.deleteSupervisorStaffing(tenantB, createdRosterId)).rejects.toMatchObject({ statusCode: 404 });

    // Own-tenant update, assign personnel, authorize, close, delete
    const updated = await dashboardsService.updateSupervisorStaffing(tenantA, createdRosterId, { actualHeadcount: 7 });
    expect(updated.actualHeadcount).toBe(7);

    await dashboardsService.assignSupervisorStaffingPersonnel(tenantA, createdRosterId, { employeeName: "Alex Rivera" });
    await dashboardsService.authorizeSupervisorShift(tenantA, { shiftName: "Shift A (Morning)" });
    const afterAuth = await dashboardsService.getSupervisorStaffing(tenantA);
    const authRow = afterAuth.find((r: any) => r.id === createdRosterId);
    expect(authRow.shiftStatus).toBe("In Progress");
    expect(authRow.operators).toContain("Alex Rivera");

    await dashboardsService.closeSupervisorStaffingShift(tenantA, createdRosterId, { notes: "Completed cleanly" });
    const afterClose = await dashboardsService.getSupervisorStaffing(tenantA);
    expect(afterClose.find((r: any) => r.id === createdRosterId).shiftStatus).toBe("Closed");

    await dashboardsService.deleteSupervisorStaffing(tenantA, createdRosterId);
    const afterDel = await dashboardsService.getSupervisorStaffing(tenantA);
    expect(afterDel.some((r: any) => r.id === createdRosterId)).toBe(false);

    // public.shifts MUST be completely unchanged throughout every operation
    const shiftsAfter = await pool.query(
      `SELECT id, code, name, start_time, end_time, is_active FROM public.shifts WHERE tenant_id = $1 ORDER BY code`,
      [tenantA]
    );
    expect(shiftsAfter.rows).toEqual(shiftsBefore.rows);
  });

  it("Task 6 (F17): per-user read and dismissed state isolates users in the same role across all notification modules", async () => {
    const insertNotif = async (targetRole: string, category: string, title: string, tenantId = tenantA, plantId = plantA) => {
      const res = await pool.query(
        `INSERT INTO public.notifications (tenant_id, plant_id, title, message, category, severity, target_role, is_read, link_url)
         VALUES ($1, $2, $3, 'Test message', $4, 'INFO', $5, false, '/dashboard')
         RETURNING id`,
        [tenantId, plantId, title, category, targetRole]
      );
      return String(res.rows[0].id);
    };

    const opNotifId = await insertNotif("OPERATOR", "PRODUCTION", `Op Shared ${suffix}`);
    const supNotifId = await insertNotif("SUPERVISOR", "Operations", `Sup Shared ${suffix}`);
    const llNotifId = await insertNotif("LINELEAD", "PRODUCTION", `LL Shared ${suffix}`);
    const exNotifId = await insertNotif("EXECUTIVE", "SYSTEM", `Ex Shared ${suffix}`);
    const maintNotifId = await insertNotif("MAINTENANCE", "MAINTENANCE", `Maint Only ${suffix}`);

    // 1. Shared /api/v1/notifications
    const op1Read = await app.inject({ method: "PATCH", url: `/api/v1/notifications/${opNotifId}/read`, headers: authHeaders(usersA.op1, tenantA, plantA, "operator") });
    expect(op1Read.statusCode).toBe(200);

    const op1List = (await app.inject({ method: "GET", url: "/api/v1/notifications", headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).json().data;
    const op2List = (await app.inject({ method: "GET", url: "/api/v1/notifications", headers: authHeaders(usersA.op2, tenantA, plantA, "operator") })).json().data;
    expect(op1List.find((n: any) => n.id === opNotifId)?.isRead).toBe(true);
    expect(op2List.find((n: any) => n.id === opNotifId)?.isRead).toBe(false);

    // Wrong role and wrong tenant cannot read/dismiss another role's or tenant's notification
    expect((await app.inject({ method: "PATCH", url: `/api/v1/notifications/${maintNotifId}/read`, headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/v1/notifications/${maintNotifId}`, headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).statusCode).toBe(404);
    expect((await app.inject({ method: "PATCH", url: `/api/v1/notifications/${opNotifId}/read`, headers: authHeaders(usersB.op1, tenantB, plantB, "operator") })).statusCode).toBe(404);

    // op1 deletes/dismisses opNotifId -> op2 still sees it unread
    expect((await app.inject({ method: "DELETE", url: `/api/v1/notifications/${opNotifId}`, headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).statusCode).toBe(200);
    const op1AfterDel = (await app.inject({ method: "GET", url: "/api/v1/notifications", headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).json().data;
    const op2AfterDel = (await app.inject({ method: "GET", url: "/api/v1/notifications", headers: authHeaders(usersA.op2, tenantA, plantA, "operator") })).json().data;
    expect(op1AfterDel.some((n: any) => n.id === opNotifId)).toBe(false);
    expect(op2AfterDel.find((n: any) => n.id === opNotifId)?.isRead).toBe(false);

    // 2. Operator dashboard notifications (mark-all-read & clear-all stay per-user)
    expect((await app.inject({ method: "POST", url: `/api/v1/dashboards/operator/notifications/${maintNotifId}/read`, headers: authHeaders(usersA.op2, tenantA, plantA, "operator") })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/v1/dashboards/operator/notifications/${maintNotifId}`, headers: authHeaders(usersA.op2, tenantA, plantA, "operator") })).statusCode).toBe(404);
    const opNotif2Id = await insertNotif("OPERATOR", "PRODUCTION", `Op Dash ${suffix}`);
    expect((await app.inject({ method: "POST", url: "/api/v1/dashboards/operator/notifications/read-all", headers: authHeaders(usersA.op2, tenantA, plantA, "operator") })).statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: "/api/v1/dashboards/operator/notifications/clear-all", headers: authHeaders(usersA.op2, tenantA, plantA, "operator") })).statusCode).toBe(200);
    const op1Dash = (await app.inject({ method: "GET", url: "/api/v1/dashboards/operator/notifications", headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).json().data;
    expect(op1Dash.find((n: any) => n.id === opNotif2Id)?.read).toBe(false);

    // 3. Supervisor dashboard notifications
    expect((await app.inject({ method: "PUT", url: `/api/v1/dashboards/supervisor/notifications/${maintNotifId}/read`, headers: authHeaders(usersA.sup1, tenantA, plantA, "supervisor") })).statusCode).toBe(404);
    expect((await app.inject({ method: "PUT", url: `/api/v1/dashboards/supervisor/notifications/${supNotifId}/read`, headers: authHeaders(usersA.sup1, tenantA, plantA, "supervisor") })).statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/api/v1/dashboards/supervisor/notifications/${supNotifId}`, headers: authHeaders(usersA.sup1, tenantA, plantA, "supervisor") })).statusCode).toBe(200);
    const sup2List = (await app.inject({ method: "GET", url: "/api/v1/dashboards/supervisor/notifications", headers: authHeaders(usersA.sup2, tenantA, plantA, "supervisor") })).json().data;
    expect(sup2List.find((n: any) => n.id === supNotifId)?.read).toBe(false);

    // 4. Line Lead dashboard notifications
    expect((await app.inject({ method: "PATCH", url: `/api/v1/dashboards/linelead/notifications/${maintNotifId}/read`, headers: authHeaders(usersA.ll1, tenantA, plantA, "line_lead") })).statusCode).toBe(404);
    expect((await app.inject({ method: "PATCH", url: `/api/v1/dashboards/linelead/notifications/${llNotifId}/read`, headers: authHeaders(usersA.ll1, tenantA, plantA, "line_lead") })).statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/api/v1/dashboards/linelead/notifications/${llNotifId}`, headers: authHeaders(usersA.ll1, tenantA, plantA, "line_lead") })).statusCode).toBe(200);
    const ll2List = (await app.inject({ method: "GET", url: "/api/v1/dashboards/linelead/notifications", headers: authHeaders(usersA.ll2, tenantA, plantA, "line_lead") })).json().data;
    expect(ll2List.find((n: any) => n.id === llNotifId)?.read).toBe(false);

    // 5. Executive notifications
    expect((await app.inject({ method: "POST", url: "/api/v1/executive/notifications/read", headers: authHeaders(usersA.ex1, tenantA, plantA, "executive"), payload: { id: maintNotifId } })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: "/api/v1/executive/notifications/read", headers: authHeaders(usersA.ex1, tenantA, plantA, "executive"), payload: { id: exNotifId } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/api/v1/executive/notifications/delete", headers: authHeaders(usersA.ex1, tenantA, plantA, "executive"), payload: { id: exNotifId } })).statusCode).toBe(200);
    const ex2Data = (await app.inject({ method: "GET", url: "/api/v1/executive/notifications", headers: authHeaders(usersA.ex2, tenantA, plantA, "executive") })).json().data;
    expect(ex2Data.notifications.find((n: any) => n.id === exNotifId)?.read).toBe(false);

    // 6. QA notifications (separate qa_notifications table + qa_notification_reads)
    expect((await app.inject({ method: "POST", url: "/api/v1/quality/notifications/read", headers: authHeaders(usersB.qa1, tenantB, plantB, "quality"), payload: { id: qaNotifCodeA } })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: "/api/v1/quality/notifications/read", headers: authHeaders(usersA.qa1, tenantA, plantA, "quality"), payload: { id: qaNotifCodeA } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/api/v1/quality/notifications/clear", headers: authHeaders(usersA.qa1, tenantA, plantA, "quality"), payload: { id: qaNotifCodeA } })).statusCode).toBe(200);

    const qa1List = (await app.inject({ method: "GET", url: "/api/v1/quality/notifications", headers: authHeaders(usersA.qa1, tenantA, plantA, "quality") })).json().data;
    const qa2List = (await app.inject({ method: "GET", url: "/api/v1/quality/notifications", headers: authHeaders(usersA.qa2, tenantA, plantA, "quality") })).json().data;
    expect(qa1List.some((n: any) => n.id === qaNotifCodeA)).toBe(false);
    expect(qa2List.find((n: any) => n.id === qaNotifCodeA)?.read).toBe(false);

    const qaRow = await pool.query(`SELECT is_read FROM public.qa_notifications WHERE id = $1`, [qaNotifDbIdA]);
    expect(qaRow.rows[0].is_read).toBe(false);

    // Shared notifications rows still exist with is_read = false
    const sharedRows = await pool.query(
      `SELECT count(*)::int AS n FROM public.notifications WHERE id = ANY($1::uuid[]) AND is_read = false`,
      [[opNotifId, supNotifId, llNotifId, exNotifId, maintNotifId]]
    );
    expect(sharedRows.rows[0].n).toBe(5);
  });

  it("Migration 0010 is idempotent and backfills existing is_read = true rows", async () => {
    const legacyReadRes = await pool.query(
      `INSERT INTO public.notifications (tenant_id, plant_id, title, message, category, severity, target_role, is_read, link_url)
       VALUES ($1, $2, $3, 'Already read before migration', 'SYSTEM', 'INFO', 'OPERATOR', true, '/operator/dashboard')
       RETURNING id`,
      [tenantA, plantA, `Legacy Read ${suffix}`]
    );
    const legacyId = String(legacyReadRes.rows[0].id);

    const migrationSql = fs.readFileSync(
      path.resolve(process.cwd(), "drizzle/migrations/0010_dev1_staffing_rosters_and_notification_reads.sql"),
      "utf8"
    );
    await pool.query(migrationSql);

    const op1List = (await app.inject({ method: "GET", url: "/api/v1/dashboards/operator/notifications", headers: authHeaders(usersA.op1, tenantA, plantA, "operator") })).json().data;
    expect(op1List.find((n: any) => n.id === legacyId)?.read).toBe(true);
  });
});
