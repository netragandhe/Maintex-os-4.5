import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, subscriptions, roles, users, assets } from "../src/db/schema/index.js";
import { adminService } from "../src/modules/admin/admin.service.js";
import { machineDataService } from "../src/modules/iot/services/machineData.service.js";

describe("MP-2 WP-F: Data Migration Reconciliation, Simulated Telemetry Dedup/Stale/Catchup & Observability (R44, R49/R50 Sim, R53)", () => {
  let app: any;
  let tenantId: string;
  let plantId: string;
  let adminToken: string;
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const assetCode = `MCH-F-${suffix}`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const [t] = await db
      .insert(tenants)
      .values({ name: `MP2 WPF Co ${suffix}`, slug: `mp2f-${suffix.toLowerCase()}`, code: `MP2F-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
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

    const [p] = await db.insert(plants).values({ tenantId, name: "WPF Plant", code: `PLTF-${suffix}`, city: "Chicago", status: "ACTIVE" }).returning();
    plantId = p.id;

    await db.insert(assets).values({ tenantId, plantId, assetCode, name: "Simulated Packager F1", status: "OPERATIONAL" });

    const [r] = await db.insert(roles).values({ tenantId, name: "admin", code: "admin" }).returning();
    const [u] = await db.insert(users).values({
      tenantId,
      plantId,
      roleId: r.id,
      email: `admin-${suffix}@mp2f.test`,
      passwordHash: "$2b$10$dummyhashfortestingonly12345678901234567890123456",
      firstName: "Admin",
      lastName: "WPF",
      isActive: true,
    }).returning();
    adminToken = app.jwt.sign({ userId: u.id, tenantId, plantId, role: "admin", email: u.email });
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.machine_telemetry WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.data_migration_batches WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.assets WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("R44: Data migration computes real imported/rejected counts, detects duplicates & invalid records, and removes hardcoded 99.4% / 1420", async () => {
    const res = await adminService.executeMigrationBatch(tenantId, {
      target: "Item & SKU Master Tables",
      connector: "CSV Import",
      records: [
        { skuCode: `MIG-1-${suffix}`, name: "Valid Strip A", category: "FINISHED_GOOD", uom: "Cases", stdCost: "10.00" },
        { skuCode: `MIG-2-${suffix}`, name: "Valid Strip B", category: "FINISHED_GOOD", uom: "Cases", stdCost: "12.50" },
        { skuCode: `MIG-1-${suffix}`, name: "Duplicate Strip A", category: "FINISHED_GOOD", uom: "Cases", stdCost: "10.00" }, // duplicate
        { skuCode: "", name: "Missing Code" }, // invalid
        { skuCode: `MIG-3-${suffix}`, name: "Bad Cost", stdCost: "-5" }, // invalid negative cost
      ],
    });

    expect(res.totalCount).toBe(5);
    expect(res.importedCount).toBe(2);
    expect(res.rejectedCount).toBe(3);
    expect(res.conformity).toBe("40.0%");
    expect(res.status).toBe("Completed With Rejections");
    expect(res.rejectedRecords.length).toBe(3);
  });

  it("R49/R50 (Simulated): Persists event_id/sequence_number/unit, rejects duplicate event_id (409), flags stale data, and replays missed catch-up events", async () => {
    // 1. Missing assetCode rejected (no fake FM-001 fallback)
    await expect(machineDataService.ingest({ protocol: "OPC_UA", value: 42 }, tenantId, plantId)).rejects.toThrow(/assetCode is required/i);

    // 2. Ingest event seq 101 with old timestamp (stale > 60s)
    const oldTs = new Date(Date.now() - 120_000).toISOString();
    const ev1 = await machineDataService.ingest(
      {
        eventId: `EVT-101-${suffix}`,
        sequenceNumber: 101,
        unit: "cases/min",
        assetCode,
        source: "SIMULATOR",
        timestamp: oldTs,
        speed: 45,
        vibration: 1.2,
        temperature: 4.0,
        pressure: 2.1,
      },
      tenantId,
      plantId
    );
    expect(ev1.eventId).toBe(`EVT-101-${suffix}`);
    expect(ev1.sequenceNumber).toBe(101);
    expect(ev1.unit).toBe("cases/min");

    // Verify stale detection on latest telemetry
    const latestStale: any = machineDataService.getLatestTelemetry(assetCode, tenantId);
    expect(latestStale.isStale).toBe(true);
    expect(latestStale.staleAgeSeconds).toBeGreaterThanOrEqual(60);

    // 3. Duplicate eventId rejected (409 ConflictError)
    await expect(
      machineDataService.ingest(
        {
          eventId: `EVT-101-${suffix}`,
          sequenceNumber: 101,
          assetCode,
          source: "SIMULATOR",
          speed: 45,
          vibration: 1.2,
        },
        tenantId,
        plantId
      )
    ).rejects.toThrow(/Duplicate telemetry event_id/i);

    // 4. Ingest fresh event seq 102 -> isStale = false, catch-up after seq 101 returns seq 102!
    await machineDataService.ingest(
      {
        eventId: `EVT-102-${suffix}`,
        sequenceNumber: 102,
        unit: "cases/min",
        assetCode,
        source: "SIMULATOR",
        timestamp: new Date().toISOString(),
        speed: 48,
        vibration: 1.4,
        temperature: 3.8,
        pressure: 2.2,
      },
      tenantId,
      plantId
    );
    const latestFresh: any = machineDataService.getLatestTelemetry(assetCode, tenantId);
    expect(latestFresh.isStale).toBe(false);

    const missed = await machineDataService.getCatchupEvents(tenantId, 101, assetCode);
    expect(missed.length).toBe(1);
    expect(missed[0].event_id).toBe(`EVT-102-${suffix}`);
  });

  it("R53: /health verifies live DB connectivity & latency; /admin/observability/metrics & system-reports return real metrics (no Math.sin)", async () => {
    const healthRes = await app.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    const health = healthRes.json();
    expect(health.status).toBe("ok");
    expect(health.database.connected).toBe(true);
    expect(typeof health.database.latencyMs).toBe("number");
    expect(health.observability.totalRequests).toBeGreaterThanOrEqual(0);

    const metricsRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/observability/metrics",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(metricsRes.statusCode).toBe(200);
    const m = metricsRes.json().data;
    expect(m.database.connected).toBe(true);
    expect(m.totalRequests).toBeGreaterThanOrEqual(1);
    expect(typeof m.latencyMs.p95).toBe("number");

    const sysRep = await adminService.getSystemReports(tenantId);
    expect(sysRep.uptimeStatus).toBe("Server uptime since last restart");
    expect(Array.isArray(sysRep.resourceUtilization)).toBe(true);
    expect(sysRep.resourceUtilization.length).toBe(0);
  });
});
