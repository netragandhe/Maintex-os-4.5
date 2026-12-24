import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { pool } from "../src/config/database.js";
import { dashboardsService } from "../src/modules/dashboards/dashboards.service.js";
import { authorize } from "../src/middleware/authorize.js";
import { seedDemoCompany } from "../src/scripts/seed-demo-company.js";

/**
 * Regression tests for the operator-screen tenant leaks and the post-reset permission bug:
 *  - Operator notifications only show the caller's company (and only broadcast or own-user rows).
 *  - Work instructions never fall back to another company's orders, routings or SOP steps.
 *  - After a demo reset, Planner and Plant Manager can view/create production orders.
 */

const id = (s: string) => `00000000-0000-4000-8000-00000000d8${s}`;
const TENANT_A = id("01");
const TENANT_B = id("02");
const PLANT_A = id("11");
const PLANT_B = id("12");
const USER_A1 = id("21");
const USER_A2 = id("22");
const USER_B1 = id("23");
// Same SKU code in both companies, so a code/name based routing lookup would cross tenants.
const SKU_A = id("31");
const SKU_B = id("32");
const ORDER_A = id("41");
const ORDER_B = id("42");
const ROUTING_B = id("51");
const SHARED_SKU_CODE = "SKU-LEAK-SHARED";

describe("DevB: operator screens never leak another company's data", () => {
  beforeAll(async () => {
    const dbName = (await pool.query(`SELECT current_database() AS db`)).rows[0]?.db || "";
    if (!String(dbName).endsWith("_test")) throw new Error(`Refusing to run against non-test database "${dbName}"`);

    await cleanup();
    for (const [tid, slug] of [[TENANT_A, "leak-a"], [TENANT_B, "leak-b"]]) {
      await pool.query(
        `INSERT INTO public.tenants (id, name, slug, status) VALUES ($1::uuid, $2, $2, 'ACTIVE') ON CONFLICT (id) DO NOTHING`,
        [tid, slug]
      );
    }
    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city) VALUES
         ($1::uuid, $2::uuid, 'PLT-LEAK-A', 'Leak Plant A', 'A-City'),
         ($3::uuid, $4::uuid, 'PLT-LEAK-B', 'Leak Plant B', 'B-City')
       ON CONFLICT (id) DO NOTHING`,
      [PLANT_A, TENANT_A, PLANT_B, TENANT_B]
    );
    await pool.query(
      `INSERT INTO public.users (id, tenant_id, email, password_hash, first_name, last_name, status) VALUES
         ($1::uuid, $4::uuid, 'leak-a1@test.local', 'x', 'A', 'One', 'ACTIVE'),
         ($2::uuid, $4::uuid, 'leak-a2@test.local', 'x', 'A', 'Two', 'ACTIVE'),
         ($3::uuid, $5::uuid, 'leak-b1@test.local', 'x', 'B', 'One', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [USER_A1, USER_A2, USER_B1, TENANT_A, TENANT_B]
    );
    await pool.query(
      `INSERT INTO public.skus (id, tenant_id, sku_code, name, category, uom) VALUES
         ($1::uuid, $3::uuid, $5, 'Shared Product', 'FINISHED_GOOD', 'EA'),
         ($2::uuid, $4::uuid, $5, 'Shared Product', 'FINISHED_GOOD', 'EA')
       ON CONFLICT (id) DO NOTHING`,
      [SKU_A, SKU_B, TENANT_A, TENANT_B, SHARED_SKU_CODE]
    );
    await pool.query(
      `INSERT INTO public.production_orders (id, tenant_id, plant_id, order_number, sku_id, target_quantity, status, planned_start, planned_end) VALUES
         ($1::uuid, $3::uuid, $5::uuid, 'PO-LEAK-A-001', $7::uuid, 10, 'RELEASED', NOW(), NOW() + interval '8 hours'),
         ($2::uuid, $4::uuid, $6::uuid, 'PO-LEAK-B-001', $8::uuid, 10, 'RUNNING',  NOW(), NOW() + interval '8 hours')
       ON CONFLICT (id) DO NOTHING`,
      [ORDER_A, ORDER_B, TENANT_A, TENANT_B, PLANT_A, PLANT_B, SKU_A, SKU_B]
    );
    await pool.query(
      `INSERT INTO public.routings (id, tenant_id, routing_code, sku_id) VALUES ($1::uuid, $2::uuid, 'RTG-LEAK-B-SECRET', $3::uuid)
       ON CONFLICT (id) DO NOTHING`,
      [ROUTING_B, TENANT_B, SKU_B]
    );
    await pool.query(
      `INSERT INTO public.routing_steps (routing_id, sequence, operation_code, operation_name, instructions)
       VALUES ($1::uuid, 1, 'B-OP', 'Company B secret step', 'B-only instructions')`,
      [ROUTING_B]
    );
    await pool.query(
      `INSERT INTO public.notifications (tenant_id, user_id, title, message) VALUES
         ($1::uuid, NULL,       'A broadcast', 'for all of company A'),
         ($1::uuid, $2::uuid,   'A to user 1', 'for A1 only'),
         ($1::uuid, $3::uuid,   'A to user 2', 'for A2 only'),
         ($4::uuid, NULL,       'B broadcast', 'company B secret'),
         ($4::uuid, $5::uuid,   'B to user 1', 'company B secret')`,
      [TENANT_A, USER_A1, USER_A2, TENANT_B, USER_B1]
    );
  });

  afterAll(async () => {
    await cleanup();
  });

  it("operator notifications show only the caller's company and own/broadcast rows", async () => {
    const titles = (await dashboardsService.getOperatorNotifications(TENANT_A, USER_A1)).map((n: any) => n.title).sort();
    expect(titles).toEqual(["A broadcast", "A to user 1"]);

    const noUser = (await dashboardsService.getOperatorNotifications(TENANT_A)).map((n: any) => n.title);
    expect(noUser).toEqual(["A broadcast"]);

    expect(await dashboardsService.getOperatorNotifications("", USER_A1)).toEqual([]);
    expect(await dashboardsService.getOperatorNotifications("not-a-uuid")).toEqual([]);
  });

  it("work instructions never return another company's order or routing", async () => {
    const wi: any = await dashboardsService.getWorkInstructions(TENANT_A);
    expect(wi.activeOrderNumber).toBe("PO-LEAK-A-001");
    expect(wi.allOrders.map((o: any) => o.orderNumber)).toEqual(["PO-LEAK-A-001"]);
    expect(wi.workInstructions).not.toContain("RTG-LEAK-B-SECRET");
    expect(JSON.stringify(wi.steps)).not.toContain("Company B secret step");

    // Asking for company B's order by number must not reveal it.
    const targeted: any = await dashboardsService.getWorkInstructions(TENANT_A, "PO-LEAK-B-001");
    expect(targeted.activeOrderNumber).not.toBe("PO-LEAK-B-001");
    expect(JSON.stringify(targeted)).not.toContain("RTG-LEAK-B-SECRET");

    // Company B still sees its own routing steps.
    const own: any = await dashboardsService.getWorkInstructions(TENANT_B);
    expect(own.activeOrderNumber).toBe("PO-LEAK-B-001");
    expect(own.workInstructions).toContain("RTG-LEAK-B-SECRET");
    expect(JSON.stringify(own.steps)).toContain("Company B secret step");
  });

  it("without an organization the operator screens return nothing", async () => {
    const wi: any = await dashboardsService.getWorkInstructions("");
    expect(wi.hasActiveOrder).toBe(false);
    expect(wi.allOrders).toEqual([]);
    expect(await dashboardsService.getOperatorJobs("")).toEqual([]);
    const jobs = await dashboardsService.getOperatorJobs(TENANT_A);
    expect(JSON.stringify(jobs)).not.toContain("PO-LEAK-B-001");
  });

  it("after a demo reset, Planner and Plant Manager can view and create production orders (even with lowercase permission rows)", async () => {
    let seed = await seedDemoCompany();
    const roleIds: string[] = [];
    for (const roleCode of ["planner", "plant_manager"]) {
      const { rows } = await pool.query(`SELECT role_id FROM public.users WHERE id = $1::uuid`, [seed.users[roleCode]?.id]);
      expect(rows[0]?.role_id, `${roleCode} role assigned`).toBeTruthy();
      roleIds.push(rows[0].role_id);
    }

    // Reproduce the reset condition: the demo roles have no permissions yet, and the Production
    // permission rows are stored with a lowercase module name (as some migrations/tests create them).
    const renamed = await pool.query(
      `UPDATE public.permissions SET module = 'production' WHERE module = 'Production' RETURNING id`
    );
    try {
      await pool.query(`DELETE FROM public.role_permissions WHERE role_id = ANY($1::uuid[])`, [roleIds]);
      seed = await seedDemoCompany();
    } finally {
      if (renamed.rows.length) {
        await pool.query(`UPDATE public.permissions SET module = 'Production' WHERE id = ANY($1::uuid[])`, [
          renamed.rows.map((r: any) => r.id),
        ]);
      }
    }

    for (const roleCode of ["planner", "plant_manager"]) {
      const userId = seed.users[roleCode]?.id;
      const { rows } = await pool.query(`SELECT role_id FROM public.users WHERE id = $1::uuid`, [userId]);
      const user = { id: userId, userId, tenantId: seed.tenantId, roleId: rows[0]?.role_id, role: roleCode };
      for (const perm of ["production.view", "production.create"]) {
        await expect(authorize(perm)({ user } as any, {} as any), `${roleCode} ${perm}`).resolves.toBeUndefined();
      }
    }
  });
});

async function cleanup() {
  await pool.query(`DELETE FROM public.notifications WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
  await pool.query(`DELETE FROM public.routing_steps WHERE routing_id = $1::uuid`, [ROUTING_B]);
  await pool.query(`DELETE FROM public.routings WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
  await pool.query(`DELETE FROM public.production_orders WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
  await pool.query(`DELETE FROM public.skus WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
  await pool.query(`DELETE FROM public.users WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
  await pool.query(`DELETE FROM public.plants WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
  await pool.query(`DELETE FROM public.tenants WHERE id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]);
}
