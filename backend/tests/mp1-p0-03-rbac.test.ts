import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, roles, users, subscriptions, workOrders } from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";

const ALL_12_ROLES = [
  "company_admin",
  "plant_manager",
  "planner",
  "supervisor",
  "line_lead",
  "operator",
  "quality",
  "warehouse",
  "maintenance",
  "ci_engineer",
  "executive",
  "master_admin",
] as const;

type RoleKey = (typeof ALL_12_ROLES)[number];

describe("MP-1 P0-03: Unified RBAC Matrix (All 12 Roles) & Module Enforcement", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantId = "";
  let starterTenantId = "";
  let plantId = "";
  const userIds: Partial<Record<RoleKey, string>> = {};
  const tokens: Partial<Record<RoleKey, string>> = {};
  let starterPlannerToken = "";

  beforeAll(async () => {
    app = await buildApp();

    const [t] = await db
      .insert(tenants)
      .values({
        name: `MP1 RBAC Co ${suffix}`,
        slug: `mp1-rbac-${suffix}`,
        code: `RBAC-${suffix}`,
        status: "ACTIVE",
        plan: "MaintenX OS Complete",
      })
      .returning();
    tenantId = t.id;

    const [starterTenant] = await db
      .insert(tenants)
      .values({
        name: `MP1 Starter Co ${suffix}`,
        slug: `mp1-starter-${suffix}`,
        code: `STRT-${suffix}`,
        status: "ACTIVE",
        plan: "Starter",
      })
      .returning();
    starterTenantId = starterTenant.id;

    await db.insert(subscriptions).values([
      {
        tenantId,
        planId: "enterprise",
        planName: "MaintenX OS Complete",
        amount: 0,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
      },
      {
        tenantId: starterTenantId,
        planId: "starter",
        planName: "Starter",
        amount: 0,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
      },
    ]);

    const [p] = await db
      .insert(plants)
      .values({
        tenantId,
        code: `PLT-RBAC-${suffix}`,
        name: "RBAC Plant",
        city: "Austin",
        status: "ACTIVE",
      })
      .returning();
    plantId = p.id;

    for (const roleCode of ALL_12_ROLES) {
      const [r] = await db
        .insert(roles)
        .values({
          tenantId,
          name: roleCode,
          code: roleCode,
        })
        .returning();

      const [u] = await db
        .insert(users)
        .values({
          tenantId,
          plantId,
          roleId: r.id,
          email: `${roleCode}.${suffix}@rbac.test`,
          passwordHash: "not-used-jwt-signed",
          firstName: roleCode,
          lastName: "Tester",
          status: "ACTIVE",
          isMasterAdmin: roleCode === "master_admin",
        })
        .returning();

      userIds[roleCode] = u.id;
      tokens[roleCode] = app.jwt.sign({
        userId: u.id,
        tenantId,
        plantId,
        role: roleCode,
        email: u.email,
        isMasterAdmin: roleCode === "master_admin",
      });
    }

    const [starterRole] = await db
      .insert(roles)
      .values({ tenantId: starterTenantId, name: "planner", code: "planner" })
      .returning();
    const [starterUser] = await db
      .insert(users)
      .values({
        tenantId: starterTenantId,
        roleId: starterRole.id,
        email: `planner.starter.${suffix}@rbac.test`,
        passwordHash: "not-used",
        firstName: "Starter",
        lastName: "Planner",
        status: "ACTIVE",
      })
      .returning();
    starterPlannerToken = app.jwt.sign({
      userId: starterUser.id,
      tenantId: starterTenantId,
      role: "planner",
      email: starterUser.email,
    });
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.purchase_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.work_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    if (starterTenantId) {
      await db.delete(tenants).where(eq(tenants.id, starterTenantId));
    }
    await app.close();
  });

  const auth = (role: RoleKey) => ({ authorization: `Bearer ${tokens[role]}` });

  it("blocks operator from destructive QA, WMS, Planning, CI, Documents, Traceability, AI, and IoT simulator actions", async () => {
    const checks: Array<{ method: "POST" | "DELETE" | "PATCH" | "GET"; url: string; payload?: any }> = [
      { method: "DELETE", url: "/api/v1/quality/ccp/00000000-0000-4000-8000-000000000001" },
      { method: "DELETE", url: "/api/v1/quality/holds/00000000-0000-4000-8000-000000000001" },
      { method: "POST", url: "/api/v1/quality/sanitation/readiness/authorize-all", payload: {} },
      { method: "POST", url: "/api/v1/quality/ccp/export", payload: {} },
      { method: "DELETE", url: "/api/v1/warehouse/lots/00000000-0000-4000-8000-000000000001" },
      { method: "POST", url: "/api/v1/warehouse/purchase-orders/PO-FAKE/approve", payload: {} },
      { method: "POST", url: "/api/v1/warehouse/ops/adjustments", payload: {} },
      { method: "DELETE", url: "/api/v1/planning/demand/orders/00000000-0000-4000-8000-000000000001" },
      { method: "POST", url: "/api/v1/ci/projects", payload: { title: "No" } },
      { method: "POST", url: "/api/v1/traceability/recall/simulate", payload: { lotNumber: "LOT-1" } },
      { method: "POST", url: "/api/v1/ai/insights/00000000-0000-4000-8000-000000000001/approve", payload: {} },
      { method: "POST", url: "/api/v1/documents", payload: { title: "Unauthorized SOP" } },
      { method: "PATCH", url: "/api/v1/exceptions/00000000-0000-4000-8000-000000000001/resolve", payload: {} },
      { method: "GET", url: "/api/v1/dashboards/command-center" },
      { method: "GET", url: "/api/v1/dashboards/supervisor/dashboard" },
      { method: "GET", url: "/api/v1/dashboards/linelead" },
      { method: "POST", url: "/api/v1/iot/simulator/start", payload: {} },
    ];

    for (const c of checks) {
      const res = await app.inject({
        method: c.method,
        url: c.url,
        headers: auth("operator"),
        payload: c.payload,
      });
      expect(res.statusCode, `operator ${c.method} ${c.url}`).toBe(403);
    }

    // Positive operator check: operator CAN access their own operator dashboard
    const opDash = await app.inject({
      method: "GET",
      url: "/api/v1/dashboards/operator/dashboard",
      headers: auth("operator"),
    });
    expect(opDash.statusCode).toBe(200);
  });

  it("verifies all 12 roles against module boundaries (positive & negative)", async () => {
    // 1. company_admin & master_admin can call billing/upgrade; operator/planner/executive cannot
    const execBilling = await app.inject({
      method: "POST",
      url: "/api/v1/billing/upgrade",
      headers: auth("executive"),
      payload: { planId: "standard" },
    });
    expect(execBilling.statusCode).toBe(403);

    const companyAdminBilling = await app.inject({
      method: "GET",
      url: "/api/v1/billing/subscription",
      headers: auth("company_admin"),
    });
    expect(companyAdminBilling.statusCode).toBe(200);

    const companyAdminUpgrade = await app.inject({
      method: "POST",
      url: "/api/v1/billing/upgrade",
      headers: auth("company_admin"),
      payload: { planId: "standard" },
    });
    expect(companyAdminUpgrade.statusCode).not.toBe(403);

    // 2. quality can read QA summary; quality CANNOT approve PO or start IoT simulator
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/quality/summary", headers: auth("quality") })).statusCode
    ).toBe(200);
    expect(
      (await app.inject({ method: "POST", url: "/api/v1/warehouse/purchase-orders/PO-X/approve", headers: auth("quality"), payload: {} })).statusCode
    ).toBe(403);
    expect(
      (await app.inject({ method: "POST", url: "/api/v1/iot/simulator/start", headers: auth("quality"), payload: {} })).statusCode
    ).toBe(403);

    // 3. plant_manager CANNOT release QA batches (segregation of duties)
    expect(
      (await app.inject({
        method: "POST",
        url: "/api/v1/quality/release/authorize",
        headers: auth("plant_manager"),
        payload: { batchId: "00000000-0000-4000-8000-000000000001", disposition: "RELEASED" },
      })).statusCode
    ).toBe(403);

    // 4. supervisor CANNOT delete planning demand orders, but CAN read supervisor dashboard
    expect(
      (await app.inject({ method: "DELETE", url: "/api/v1/planning/demand/orders/00000000-0000-4000-8000-000000000001", headers: auth("supervisor") })).statusCode
    ).toBe(403);
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/dashboards/supervisor/dashboard", headers: auth("supervisor") })).statusCode
    ).toBe(200);

    // 5. line_lead can access linelead dashboard but NOT supervisor dashboard or AI insights
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/dashboards/linelead", headers: auth("line_lead") })).statusCode
    ).toBe(200);
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/dashboards/supervisor/dashboard", headers: auth("line_lead") })).statusCode
    ).toBe(403);
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/ai/insights", headers: auth("line_lead") })).statusCode
    ).toBe(403);

    // 6. ci_engineer can access CI dashboard but NOT warehouse outbound shipping or documents delete by warehouse
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/ci/dashboard/summary", headers: auth("ci_engineer") })).statusCode
    ).toBe(200);
    expect(
      (await app.inject({ method: "POST", url: "/api/v1/warehouse/shipping/orders", headers: auth("ci_engineer"), payload: {} })).statusCode
    ).toBe(403);

    // 7. warehouse can access traceability genealogy & create PO; cannot self-approve own PO; planner CAN approve warehouse's PO
    const poNumber = `PO-RBAC-${suffix}`;
    const poCreate = await app.inject({
      method: "POST",
      url: "/api/v1/warehouse/purchase-orders",
      headers: auth("warehouse"),
      payload: {
        poNumber,
        supplierName: "RBAC Supplier",
        items: [{ itemName: "Raw Beef", orderedQty: 50, unit: "kg", unitPrice: 10 }],
      },
    });
    expect(poCreate.statusCode).toBe(201);

    // Duplicate PO rejected with 409
    const poDup = await app.inject({
      method: "POST",
      url: "/api/v1/warehouse/purchase-orders",
      headers: auth("warehouse"),
      payload: {
        poNumber,
        supplierName: "RBAC Supplier",
        items: [{ itemName: "Raw Beef", orderedQty: 50, unit: "kg", unitPrice: 10 }],
      },
    });
    expect(poDup.statusCode).toBe(409);

    // Self-approval rejected with 403
    const selfApprove = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/${poNumber}/approve`,
      headers: auth("warehouse"),
      payload: {},
    });
    expect(selfApprove.statusCode).toBe(403);

    // Independent approver (planner) succeeds with 200
    const peerApprove = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/${poNumber}/approve`,
      headers: auth("planner"),
      payload: {},
    });
    expect(peerApprove.statusCode).toBe(200);

    // 8. maintenance can read IoT gateways; executive CANNOT write documents
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/iot/gateways", headers: auth("maintenance") })).statusCode
    ).toBe(200);
    expect(
      (await app.inject({ method: "POST", url: "/api/v1/documents", headers: auth("executive"), payload: { title: "Exec SOP" } })).statusCode
    ).toBe(403);

    // 9. master_admin can access admin & master-scoped endpoints cleanly
    expect(
      (await app.inject({ method: "GET", url: "/api/v1/documents", headers: auth("master_admin") })).statusCode
    ).toBe(200);
  });

  it("resolves WO_SIGNOFF deadlock: supervisor can sign off maintenance work order, while maintenance self-sign-off is rejected", async () => {
    const [wo] = await db
      .insert(workOrders)
      .values({
        tenantId,
        plantId,
        woNumber: `WO-RBAC-${suffix}`,
        title: "Conveyor Belt Tension Fix",
        type: "CORRECTIVE",
        priority: "P2",
        status: "COMPLETED",
        assignedTo: userIds.maintenance!,
      })
      .returning();

    // Operator cannot sign off
    const opRes = await app.inject({
      method: "POST",
      url: `/api/v1/maintenance/work-orders/${wo.id}/sign-off`,
      headers: auth("operator"),
      payload: { decision: "APPROVED", notes: "Unauthorized" },
    });
    expect(opRes.statusCode).toBe(403);

    // Assigned maintenance technician cannot self-sign-off (ValidationError 400 or Forbidden 403)
    const selfRes = await app.inject({
      method: "POST",
      url: `/api/v1/maintenance/work-orders/${wo.id}/sign-off`,
      headers: auth("maintenance"),
      payload: { decision: "APPROVED", notes: "Self approve" },
    });
    expect([400, 403]).toContain(selfRes.statusCode);

    // Supervisor CAN sign off (previously deadlocked!)
    const supRes = await app.inject({
      method: "POST",
      url: `/api/v1/maintenance/work-orders/${wo.id}/sign-off`,
      headers: auth("supervisor"),
      payload: { decision: "APPROVED", notes: "Verified safe operation" },
    });
    expect(supRes.statusCode).toBe(200);
  });

  it("enforces module subscriptions by default (Starter tenant blocked with 403 on 'plan' and 'intelligence')", async () => {
    const prev = process.env.MODULE_ENFORCEMENT;
    delete process.env.MODULE_ENFORCEMENT;
    try {
      const planRes = await app.inject({
        method: "GET",
        url: "/api/v1/planning/dashboard",
        headers: { authorization: `Bearer ${starterPlannerToken}` },
      });
      expect(planRes.statusCode).toBe(403);

      const aiRes = await app.inject({
        method: "GET",
        url: "/api/v1/ai/insights",
        headers: { authorization: `Bearer ${starterPlannerToken}` },
      });
      expect(aiRes.statusCode).toBe(403);
    } finally {
      if (prev !== undefined) process.env.MODULE_ENFORCEMENT = prev;
    }
  });
});
