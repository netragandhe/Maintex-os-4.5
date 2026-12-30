import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "../src/config/database.js";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";
import { productionService } from "../src/modules/production/production.service.js";

const TENANT_A = "00000000-0000-4000-8000-00000000f100";
const TENANT_B = "00000000-0000-4000-8000-00000000f200";
const PLANT_A = "00000000-0000-4000-8000-00000000f101";
const PLANT_B = "00000000-0000-4000-8000-00000000f201";
const USER_OP_A = "00000000-0000-4000-8000-00000000f102";
const USER_MAINT_A = "00000000-0000-4000-8000-00000000f103";
const USER_ADMIN_A = "00000000-0000-4000-8000-00000000f104";
const ROLE_OP = "00000000-0000-4000-8000-00000000f111";
const ROLE_MAINT = "00000000-0000-4000-8000-00000000f112";
const ROLE_ADMIN = "00000000-0000-4000-8000-00000000f113";
const ASSET_A = "00000000-0000-4000-8000-00000000f121";
const LINE_A = "00000000-0000-4000-8000-00000000f122";
const SHIFT_A = "00000000-0000-4000-8000-00000000f131";
const SHIFT_B = "00000000-0000-4000-8000-00000000f132";
const SHIFT_C = "00000000-0000-4000-8000-00000000f133";

describe("Follow-up Fixes (Items 2, 3, 4)", () => {
  const createdShiftIds: string[] = [];

  beforeAll(async () => {
    await pool.query(
      `INSERT INTO public.tenants (id, name, slug, plan, status)
       VALUES
         ($1::uuid, 'Followup Tenant A', 'followup-tenant-a', 'ENTERPRISE', 'ACTIVE'),
         ($2::uuid, 'Followup Tenant B', 'followup-tenant-b', 'ENTERPRISE', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, state, country, timezone)
       VALUES
         ($1::uuid, $3::uuid, 'FU-PLT-A', 'Followup Plant A', 'Chicago', 'IL', 'USA', 'America/Chicago'),
         ($2::uuid, $4::uuid, 'FU-PLT-B', 'Followup Plant B', 'Miami', 'FL', 'USA', 'America/New_York')
       ON CONFLICT (id) DO NOTHING`,
      [PLANT_A, PLANT_B, TENANT_A, TENANT_B]
    );

    await pool.query(
      `INSERT INTO public.roles (id, tenant_id, code, name, is_system)
       VALUES
         ($1::uuid, $4::uuid, 'operator', 'Operator', false),
         ($2::uuid, $4::uuid, 'maintenance', 'Maintenance Tech', false),
         ($3::uuid, $4::uuid, 'admin', 'Admin', false)
       ON CONFLICT (id) DO NOTHING`,
      [ROLE_OP, ROLE_MAINT, ROLE_ADMIN, TENANT_A]
    );

    const bcrypt = await import("bcryptjs");
    const passHash = await bcrypt.default.hash("DemoUser123!", 4);
    const pinHash = await bcrypt.default.hash("4829", 4);

    await pool.query(
      `INSERT INTO public.users (id, tenant_id, plant_id, email, password_hash, first_name, last_name, status, digital_signature_pin_hash)
       VALUES
         ($1::uuid, $4::uuid, $5::uuid, 'fu-op@test.local', $6, 'Op', 'User', 'ACTIVE', $7),
         ($2::uuid, $4::uuid, $5::uuid, 'fu-maint@test.local', $6, 'Maint', 'Tech', 'ACTIVE', $7),
         ($3::uuid, $4::uuid, $5::uuid, 'fu-admin@test.local', $6, 'Admin', 'User', 'ACTIVE', $7)
       ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE', digital_signature_pin_hash = EXCLUDED.digital_signature_pin_hash`,
      [USER_OP_A, USER_MAINT_A, USER_ADMIN_A, TENANT_A, PLANT_A, passHash, pinHash]
    );

    await pool.query(
      `INSERT INTO public.user_roles ("userId", "roleId")
       VALUES
         ($1::uuid, $4::uuid),
         ($2::uuid, $5::uuid),
         ($3::uuid, $6::uuid)
       ON CONFLICT DO NOTHING`,
      [USER_OP_A, USER_MAINT_A, USER_ADMIN_A, ROLE_OP, ROLE_MAINT, ROLE_ADMIN]
    );

    await pool.query(
      `INSERT INTO public.production_lines (id, tenant_id, plant_id, code, name)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'FU-LINE-01', 'Followup Line 1')
       ON CONFLICT (id) DO NOTHING`,
      [LINE_A, TENANT_A, PLANT_A]
    );

    await pool.query(
      `INSERT INTO public.assets (id, tenant_id, plant_id, line_id, asset_code, name, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'FU-AST-01', 'Followup Mixer', 'OPERATIONAL')
       ON CONFLICT (id) DO NOTHING`,
      [ASSET_A, TENANT_A, PLANT_A, LINE_A]
    );

    await pool.query(
      `INSERT INTO public.shifts (id, tenant_id, plant_id, code, name, start_time, end_time, is_active)
       VALUES
         ($1::uuid, $4::uuid, $5::uuid, 'SHIFT_A', 'Shift A (Day)', '06:00', '14:00', true),
         ($2::uuid, $4::uuid, $5::uuid, 'SHIFT_B', 'Shift B (Afternoon)', '14:00', '22:00', true),
         ($3::uuid, $4::uuid, $5::uuid, 'SHIFT_C', 'Shift C (Night)', '22:00', '06:00', true)
       ON CONFLICT (id) DO NOTHING`,
      [SHIFT_A, SHIFT_B, SHIFT_C, TENANT_A, PLANT_A]
    );
  });

  afterAll(async () => {
    const tids = `'${TENANT_A}'::uuid, '${TENANT_B}'::uuid`;
    for (const sid of createdShiftIds) {
      await pool.query(`DELETE FROM public.staffing_rosters WHERE id = $1::uuid`, [sid]).catch(() => {});
      await pool.query(`DELETE FROM public.shifts WHERE id = $1::uuid`, [sid]).catch(() => {});
    }
    await pool.query(`DELETE FROM public.digital_signatures WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.pm_shift_handoffs WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.pm_exceptions WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.work_orders WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.downtime_logs WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.shifts WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.assets WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.production_lines WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.user_roles WHERE "userId" IN ($1::uuid, $2::uuid, $3::uuid)`, [USER_OP_A, USER_MAINT_A, USER_ADMIN_A]).catch(() => {});
    await pool.query(`DELETE FROM public.users WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.roles WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.plants WHERE tenant_id IN (${tids})`).catch(() => {});
    await pool.query(`DELETE FROM public.tenants WHERE id IN (${tids})`).catch(() => {});
  });

  it("Item 2: resolveBreakdown and updateWorkOrder move linked Active pm_exceptions to In Review (never Resolved)", async () => {
    // Case 1: resolveBreakdown
    const wo1Id = randomUUID();
    const dt1Id = randomUUID();
    const ex1Id = `EX-FU-${randomUUID().slice(0, 6).toUpperCase()}`;
    const exOtherTenantId = `EX-FU-OT-${randomUUID().slice(0, 4).toUpperCase()}`;

    await pool.query(
      `INSERT INTO public.downtime_logs (id, tenant_id, plant_id, line_id, asset_id, reason_code, category, start_time, comments)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'MECH', 'UNPLANNED', NOW() - INTERVAL '15 minutes', 'Belt snapped')`,
      [dt1Id, TENANT_A, PLANT_A, LINE_A, ASSET_A]
    );
    await pool.query(
      `INSERT INTO public.work_orders (id, tenant_id, plant_id, asset_id, wo_number, title, type, priority, status, assigned_to, downtime_log_id)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, 'Fix belt', 'BREAKDOWN', 'P1', 'IN_PROGRESS', $6::uuid, $7::uuid)`,
      [wo1Id, TENANT_A, PLANT_A, ASSET_A, `WO-FU-${Date.now()}`, USER_MAINT_A, dt1Id]
    );
    await pool.query(
      `INSERT INTO public.pm_exceptions (id, tenant_id, plant_id, title, category, severity, impact_description, status, work_order_id)
       VALUES ($1, $2::uuid, $3::uuid, 'Belt emergency', 'MECHANICAL', 'P1', 'Line stopped', 'Active', $4::uuid)`,
      [ex1Id, TENANT_A, PLANT_A, wo1Id]
    );
    // Cross-tenant guard row referencing same wo1Id
    await pool.query(
      `INSERT INTO public.pm_exceptions (id, tenant_id, plant_id, title, category, severity, impact_description, status, work_order_id)
       VALUES ($1, $2::uuid, $3::uuid, 'Other tenant', 'MECHANICAL', 'P1', 'Line stopped', 'Active', $4::uuid)`,
      [exOtherTenantId, TENANT_B, PLANT_B, wo1Id]
    );

    await maintenanceService.resolveBreakdown(TENANT_A, dt1Id, {
      resolution: "Replaced drive belt and verified tension",
      durationMinutes: 15,
    });

    const ex1After = (await pool.query(`SELECT status FROM public.pm_exceptions WHERE id = $1`, [ex1Id])).rows[0];
    expect(ex1After.status).toBe("In Review");

    const exOtherAfter = (await pool.query(`SELECT status FROM public.pm_exceptions WHERE id = $1`, [exOtherTenantId])).rows[0];
    expect(exOtherAfter.status).toBe("Active");

    // Case 2: updateWorkOrder to COMPLETED
    const wo2Id = randomUUID();
    const ex2Id = `EX-FU-${randomUUID().slice(0, 6).toUpperCase()}`;
    await pool.query(
      `INSERT INTO public.work_orders (id, tenant_id, plant_id, asset_id, wo_number, title, type, priority, status, assigned_to, actual_hours)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, 'Motor check', 'BREAKDOWN', 'P1', 'IN_PROGRESS', $6::uuid, 1.5)`,
      [wo2Id, TENANT_A, PLANT_A, ASSET_A, `WO-FU2-${Date.now()}`, USER_MAINT_A]
    );
    await pool.query(
      `INSERT INTO public.pm_exceptions (id, tenant_id, plant_id, title, category, severity, impact_description, status, work_order_id)
       VALUES ($1, $2::uuid, $3::uuid, 'Motor overheat', 'MECHANICAL', 'P1', 'Line stopped', 'Active', $4::uuid)`,
      [ex2Id, TENANT_A, PLANT_A, wo2Id]
    );

    await maintenanceService.updateWorkOrder(TENANT_A, wo2Id, {
      status: "COMPLETED",
      actualHours: 1.5,
      resolution: "Cleared fan intake",
    });

    const ex2After = (await pool.query(`SELECT status FROM public.pm_exceptions WHERE id = $1`, [ex2Id])).rows[0];
    expect(ex2After.status).toBe("In Review");
  });

  it("Item 3: createShiftHandoff and submitShiftHandoff enforce A->B->C->A against configured plant shifts", async () => {
    // Reject B -> B in productionService.createShiftHandoff
    await expect(
      productionService.createShiftHandoff(
        TENANT_A,
        PLANT_A,
        {
          shiftFrom: "Shift B (Afternoon)",
          shiftTo: "Shift B (Afternoon)",
          receivedBy: "Lead B",
          notes: "Same shift should fail",
        },
        { userId: USER_OP_A, name: "Op User" }
      )
    ).rejects.toThrow(/different/i);

    // Reject skipped shift A -> C in productionService.createShiftHandoff
    await expect(
      productionService.createShiftHandoff(
        TENANT_A,
        PLANT_A,
        {
          shiftFrom: "Shift A (Day)",
          shiftTo: "Shift C (Night)",
          receivedBy: "Lead C",
          notes: "Skipped shift should fail",
        },
        { userId: USER_OP_A, name: "Op User" }
      )
    ).rejects.toThrow(/Invalid shift handoff transition/i);

    // Reject custom unconfigured shift name so it cannot bypass the rule
    await expect(
      productionService.createShiftHandoff(
        TENANT_A,
        PLANT_A,
        {
          shiftFrom: "Custom Alpha",
          shiftTo: "Custom Beta",
          receivedBy: "Lead X",
          notes: "Custom bypass attempt",
        },
        { userId: USER_OP_A, name: "Op User" }
      )
    ).rejects.toThrow(/not a configured shift/i);

    await expect(
      dashboardsService.submitShiftHandoff(
        TENANT_A,
        {
          shiftFrom: "Custom Alpha",
          shiftTo: "Custom Beta",
          receivedBy: "Lead X",
          notes: "Custom bypass attempt",
          pin: "4829",
        },
        USER_OP_A
      )
    ).rejects.toThrow(/not a configured shift/i);

    // Accept valid A -> B in productionService.createShiftHandoff
    const created = await productionService.createShiftHandoff(
      TENANT_A,
      PLANT_A,
      {
        shiftFrom: "Shift A (Day)",
        shiftTo: "Shift B (Afternoon)",
        receivedBy: "Lead B",
        notes: "Clean handoff A to B",
        unitsProduced: 100,
        scrapUnits: 2,
      },
      { userId: USER_OP_A, name: "Op User" }
    );
    expect(created.id).toBeTruthy();
  });

  it("Item 4: addSupervisorStaffing removes 06:00-14:30 default and uses configured shift times or rejects", async () => {
    // No shiftTiming and no matching configured shift -> ValidationError
    await expect(
      dashboardsService.addSupervisorStaffing(TENANT_A, {
        plantId: PLANT_A,
        shiftName: "Unconfigured Weekend Shift",
        line: "Line 1",
        supervisor: "Supervisor A",
      })
    ).rejects.toThrow(/Shift timing is required/i);

    // No shiftTiming, but matches configured Shift B (14:00 - 22:00) -> uses 14:00 - 22:00
    const created = await dashboardsService.addSupervisorStaffing(TENANT_A, {
      plantId: PLANT_A,
      shiftName: "Shift B (Afternoon)",
      line: "Line 1",
      supervisor: "Supervisor A",
    });
    createdShiftIds.push(created.id);
    expect(created.shiftTiming).toBe("14:00 - 22:00");
  });
});
