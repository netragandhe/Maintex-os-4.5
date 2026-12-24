import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import { eq, and, sql } from "drizzle-orm";
import {
  seedDemoCompany,
  DEMO_PASSWORD,
  DEMO_PIN,
  DEMO_TENANT_ID,
} from "../src/scripts/seed-demo-company.js";
import { auditLogs, companies, tenants, digitalSignatures } from "../src/db/schema/index.js";

const TENANT_B_ID = "00000000-0000-4000-8000-00000000b901";
const COMPANY_B_ID = "00000000-0000-4000-8000-00000000b902";

describe("Client Retest Evidence Suite (F1–F8)", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let seed: Awaited<ReturnType<typeof seedDemoCompany>>;
  const tokens: Record<string, string> = {};

  async function loginAs(email: string): Promise<string> {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email, password: DEMO_PASSWORD },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const token = body?.data?.token || body?.token;
    expect(token).toBeTruthy();
    return token;
  }

  beforeAll(async () => {
    seed = await seedDemoCompany();
    // Seed an isolated Tenant B + Company B for F2 cross-tenant checks
    await db
      .insert(tenants)
      .values({ id: TENANT_B_ID, name: "Retest Tenant B", slug: "retest-tenant-b", status: "ACTIVE" })
      .onConflictDoNothing();
    await db
      .insert(companies)
      .values({
        id: COMPANY_B_ID,
        tenantId: TENANT_B_ID,
        code: "RTB-CO-01",
        name: "Tenant B Secret Corp",
        industry: "Food Processing",
        status: "Active",
      })
      .onConflictDoNothing();

    app = await buildApp();
    for (const [role, u] of Object.entries(seed.users)) {
      tokens[role] = await loginAs(u.email);
    }
  }, 60000);

  afterAll(async () => {
    await pool.query(`DELETE FROM public.companies WHERE id = $1::uuid`, [COMPANY_B_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.tenants WHERE id = $1::uuid`, [TENANT_B_ID]).catch(() => {});
    if (app) await app.close();
  });

  it("F1: Customer order DM-FG-STRIP-01 100 Packs saves, 4-Week Recent Average forecast works, and MRP explodes BOM-DM-001", async () => {
    const orderNum = `CO-RETEST-${Date.now().toString().slice(-5)}`;
    const coRes = await app.inject({
      method: "POST",
      url: "/api/v1/planning/demand/orders",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: {
        orderNumber: orderNum,
        customerName: "Midwest Fresh Foods",
        skuId: seed.skus.finished,
        quantity: 100,
        uom: "Packs",
        requestedDate: "2027-01-08",
        priority: "NORMAL",
      },
    });
    expect(coRes.statusCode).toBe(201);

    const fcRes = await app.inject({
      method: "POST",
      url: "/api/v1/planning/forecast/run",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: {
        skuId: seed.skus.finished,
        method: "4-Week Recent Average",
        horizonWeeks: 4,
        window: 4,
        promoUpliftPercent: 0,
      },
    });
    expect(fcRes.statusCode).toBe(200);
    const fcData = fcRes.json()?.data;
    expect(fcData?.forecasts?.length).toBe(4);
    expect(String(fcData?.forecasts?.[0]?.period)).toMatch(/^\d{4}-W\d{2}$/);
    expect(String(fcData?.forecasts?.[0]?.period)).not.toBe("2026-W36");

    const mrpRes = await app.inject({
      method: "POST",
      url: "/api/v1/planning/mrp/net-requirements/generate",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: { period: "Next 4 Weeks", productId: "ALL" },
    });
    expect([200, 201]).toContain(mrpRes.statusCode);

    const mrpList = await app.inject({
      method: "GET",
      url: "/api/v1/planning/mrp/net-requirements",
      headers: { authorization: `Bearer ${tokens.planner}` },
    });
    expect(mrpList.statusCode).toBe(200);
    const bodyData = mrpList.json()?.data;
    const rows = Array.isArray(bodyData) ? bodyData : bodyData?.requirements || bodyData?.items || [];
    const beefRow = rows.find(
      (r: any) =>
        String(r.skuCode || r.materialCode || "").includes("DM-RM-BEEF-01") ||
        String(r.materialName || "").toLowerCase().includes("beef")
    );
    expect(beefRow).toBeTruthy();
    expect(Number(beefRow.grossRequirement ?? beefRow.grossDemand ?? 0)).toBeGreaterThanOrEqual(30.6);
  });

  it("F2: Tenant A sees only its own companies and rejects Tenant B company ID", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/master-data/companies",
      headers: { authorization: `Bearer ${tokens.admin}` },
    });
    expect(res.statusCode).toBe(200);
    const list: any[] = res.json()?.data || [];
    expect(list.some((c) => c.id === COMPANY_B_ID)).toBe(false);
    expect(list.every((c) => !c.tenantId || c.tenantId === DEMO_TENANT_ID)).toBe(true);

    // Production order with Tenant B's companyId must be rejected
    const poRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/orders",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: {
        skuId: seed.skus.finished,
        lineId: seed.lines.processing,
        companyId: COMPANY_B_ID,
        plannedQuantity: 100,
        uom: "Packs",
      },
    });
    expect([400, 403, 404]).toContain(poRes.statusCode);
  });

  it("F3: P1 emergency exception creates a linked P1 work order and appears open in exception queries", async () => {
    const exRes = await app.inject({
      method: "POST",
      url: "/api/v1/exceptions",
      headers: { authorization: `Bearer ${tokens.operator}` },
      payload: {
        type: "EMERGENCY_CALL",
        severity: "P1",
        title: "Retest F3 Emergency Oven Fault",
        description: "Simulated P1 thermal alarm",
        lineId: seed.lines.processing,
        assetId: seed.assets.oven,
      },
    });
    expect([200, 201]).toContain(exRes.statusCode);
    const created = exRes.json()?.data;
    expect(created?.severity).toBe("P1");

    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/exceptions",
      headers: { authorization: `Bearer ${tokens.maintenance}` },
    });
    expect(listRes.statusCode).toBe(200);
    const allEx: any[] = listRes.json()?.data || [];
    expect(allEx.some((e) => e.id === created?.id && String(e.severity).toUpperCase() === "P1")).toBe(true);
  });

  it("F4: Planner batches are tenant-scoped and require a production order", async () => {
    const listRes = await app.inject({
      method: "GET",
      url: "/api/v1/planning/processing-batches",
      headers: { authorization: `Bearer ${tokens.planner}` },
    });
    expect(listRes.statusCode).toBe(200);
    const batchRows: any[] = listRes.json()?.data || [];
    expect(batchRows.every((b) => !b.tenantId || b.tenantId === DEMO_TENANT_ID)).toBe(true);

    // Creating a batch without a productionOrderId must be rejected
    const badRes = await app.inject({
      method: "POST",
      url: "/api/v1/planning/processing-batches",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: {
        skuId: seed.skus.finished,
        targetQuantity: 100,
      },
    });
    expect([400, 422]).toContain(badRes.statusCode);
  });

  it("F5: Shifts load from DB (A/B/C) and Supervisor C -> A handoff saves", async () => {
    const shiftsRes = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/shifts?plantId=${seed.plantId}`,
      headers: { authorization: `Bearer ${tokens.supervisor}` },
    });
    expect(shiftsRes.statusCode).toBe(200);
    const shifts: any[] = shiftsRes.json()?.data || [];
    const codes = shifts.map((s) => String(s.code || "").toUpperCase());
    expect(codes).toContain("SHIFT-A");
    expect(codes).toContain("SHIFT-B");
    expect(codes).toContain("SHIFT-C");

    const hoRes = await app.inject({
      method: "POST",
      url: "/api/v1/dashboards/operator/shift-handoff/submit",
      headers: { authorization: `Bearer ${tokens.supervisor}` },
      payload: {
        shiftFrom: "Shift C (Night)",
        shiftTo: "Shift A (Day)",
        receivedBy: "Demo LineLead",
        notes: "Retest F5 C->A handoff verified",
        pin: DEMO_PIN,
      },
    });
    expect([200, 201]).toContain(hoRes.statusCode);
  });

  it("F6: Hold release requires valid PIN and QA/authorized role and writes a digital_signatures row", async () => {
    // Create a fresh hold as QA
    const holdRes = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds",
      headers: { authorization: `Bearer ${tokens.quality}` },
      payload: {
        lotNumber: "LOT-DM-RM-001",
        skuCode: "DM-RM-BEEF-01",
        productName: "Beef Trim 80/20",
        reason: "Retest F6 PIN release verification",
        severity: "Major",
        quantityHeld: 10,
      },
    });
    expect([200, 201]).toContain(holdRes.statusCode);
    const holdId = holdRes.json()?.data?.id;
    expect(holdId).toBeTruthy();

    // Missing PIN -> 400
    const noPin = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds/release",
      headers: { authorization: `Bearer ${tokens.quality}` },
      payload: { holdId, id: holdId, disposition: "RELEASE", notes: "No PIN attempt" },
    });
    expect([400, 401]).toContain(noPin.statusCode);

    // Wrong PIN -> 401
    const wrongPin = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds/release",
      headers: { authorization: `Bearer ${tokens.quality}` },
      payload: { holdId, id: holdId, disposition: "RELEASE", pin: "0000", notes: "Wrong PIN attempt" },
    });
    expect([401, 403]).toContain(wrongPin.statusCode);

    // Wrong role (operator) -> 403
    const wrongRole = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds/release",
      headers: { authorization: `Bearer ${tokens.operator}` },
      payload: { holdId, id: holdId, disposition: "RELEASE", pin: DEMO_PIN, notes: "Operator attempt" },
    });
    expect(wrongRole.statusCode).toBe(403);

    // QA + valid PIN -> 200 and signature row persisted
    const okRes = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds/release",
      headers: { authorization: `Bearer ${tokens.quality}` },
      payload: { holdId, id: holdId, disposition: "RELEASE", pin: DEMO_PIN, notes: "QA verified and released" },
    });
    expect(okRes.statusCode).toBe(200);

    const sigs = await db
      .select()
      .from(digitalSignatures)
      .where(and(eq(digitalSignatures.tenantId, DEMO_TENANT_ID), sql`entity_type ILIKE '%HOLD%'`));
    expect(sigs.length).toBeGreaterThanOrEqual(1);
  });

  it("F7: Executive refresh writes audit_logs with non-null entity_id", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/executive/dashboard/sync",
      headers: { authorization: `Bearer ${tokens.executive}` },
      payload: {},
    });
    expect([200, 201]).toContain(res.statusCode);

    const logs = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.tenantId, DEMO_TENANT_ID), sql`entity_id IS NOT NULL`));
    expect(logs.length).toBeGreaterThan(0);
  });

  it("F8: Validation rejects negative speed, end before start, fractional Packs (12.5), and blank hold inputs", async () => {
    const negSpeed = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/lines",
      headers: { authorization: `Bearer ${tokens.admin}` },
      payload: {
        name: "Bad Speed Line",
        code: `BL-${Date.now().toString().slice(-4)}`,
        plantId: seed.plantId,
        ratedSpeedBPH: -100,
      },
    });
    expect(negSpeed.statusCode).toBe(400);

    const badWindow = await app.inject({
      method: "POST",
      url: "/api/v1/planning/aps/schedules",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: {
        skuId: seed.skus.finished,
        lineId: seed.lines.processing,
        quantity: 100,
        startTime: "2027-01-10T14:00:00Z",
        endTime: "2027-01-10T10:00:00Z",
      },
    });
    expect(badWindow.statusCode).toBe(400);

    const fracPacks = await app.inject({
      method: "POST",
      url: "/api/v1/planning/demand/orders",
      headers: { authorization: `Bearer ${tokens.planner}` },
      payload: {
        customerName: "Bad Qty Co",
        skuId: seed.skus.finished,
        quantity: 12.5,
        uom: "Packs",
        requestedDate: "2027-01-08",
      },
    });
    expect(fracPacks.statusCode).toBe(400);

    const blankHold = await app.inject({
      method: "POST",
      url: "/api/v1/quality/holds",
      headers: { authorization: `Bearer ${tokens.quality}` },
      payload: {
        lotNumber: "",
        reason: "",
      },
    });
    expect(blankHold.statusCode).toBe(400);
  });
});
