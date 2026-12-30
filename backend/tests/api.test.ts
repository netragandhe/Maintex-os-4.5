import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";
import { calculateOEE } from "../src/shared/engines/oeeEngine.js";
import { calculateNetRequirements } from "../src/shared/engines/mrpEngine.js";
import { calculateReliability } from "../src/shared/engines/mtbfEngine.js";
import { calculateExponentialSmoothingForecast } from "../src/shared/engines/forecastEngine.js";
import { pool } from "../src/config/database.js";
import { traceabilityService } from "../src/modules/traceability/traceability.service.js";

describe("PlanForge Backend Engine & API Test Suite", () => {
  it("should initialize Fastify app and pass /health check", async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload);
    expect(body.status).toBe("ok");
    expect(body.service).toBe("PlanForge Backend");
  });

  it("rejects unauthenticated access to Admin, Master Admin, and Master Data APIs", async () => {
    const app = await buildApp();
    const responses = await Promise.all([
      app.inject({ method: "GET", url: "/api/v1/admin/dashboard" }),
      app.inject({ method: "GET", url: "/api/v1/master/dashboard" }),
      app.inject({ method: "POST", url: "/api/v1/master-data/plants", payload: { name: "Unauthorized" } }),
    ]);

    expect(responses.map((response) => response.statusCode)).toEqual([401, 401, 401]);
  });

  it("rejects malformed and expired bearer tokens at the real API boundary", async () => {
    const app = await buildApp();
    const expired = app.jwt.sign({
      userId: "00000000-0000-4000-8000-000000000001",
      tenantId: "00000000-0000-4000-8000-000000000002",
      role: "admin",
      exp: Math.floor(Date.now() / 1000) - 60,
    });

    const responses = await Promise.all([
      app.inject({
        method: "GET",
        url: "/api/v1/admin/dashboard",
        headers: { authorization: "Bearer definitely-not-a-jwt" },
      }),
      app.inject({
        method: "GET",
        url: "/api/v1/admin/dashboard",
        headers: { authorization: `Bearer ${expired}` },
      }),
    ]);

    expect(responses.map((response) => response.statusCode)).toEqual([401, 401]);
    await app.close();
  });

  it("should calculate OEE accurately (Availability × Performance × Quality)", () => {
    const result = calculateOEE({
      plannedProductionMinutes: 480,
      downtimeMinutes: 38,
      idealCycleTimeSeconds: 1.05,
      totalUnitsProduced: 24000,
      goodUnitsProduced: 23800,
    });

    expect(result.availabilityPercent).toBeGreaterThan(90);
    expect(result.performancePercent).toBeGreaterThan(90);
    expect(result.qualityPercent).toBe(99.2);
    expect(result.overallOEEPercent).toBeGreaterThan(85);
  });

  it("should calculate MRP Net Requirements & Shortages correctly", () => {
    const result = calculateNetRequirements({
      demand: 12000,
      availableStock: 4000,
      reservedStock: 1000,
      scheduledReceipts: 2000,
      safetyStock: 1500,
    });

    expect(result.hasShortage).toBe(true);
    expect(result.netRequirement).toBe(8500);
  });

  it("should calculate MTBF and Reliability Availability", () => {
    const result = calculateReliability({
      totalOperatingHours: 720,
      breakdownCount: 3,
      totalRepairHours: 5.4,
    });

    expect(result.mtbfHours).toBe(240);
    expect(result.mttrHours).toBe(1.8);
    expect(result.availabilityPercent).toBeGreaterThan(99);
  });

  it("should calculate Statistical Forecast with Promo Uplift", () => {
    const result = calculateExponentialSmoothingForecast({
      historicalDemand: [10000, 12000, 11500, 13000, 12500],
      alpha: 0.3,
      promoUpliftPercent: 10,
    });

    expect(result.baselineForecast).toBeGreaterThan(11000);
    expect(result.promoUpliftUnits).toBeGreaterThan(1000);
    expect(result.finalForecast).toBe(result.baselineForecast + result.promoUpliftUnits);
    expect(result.mapeAccuracy).not.toBeNull();
    expect(result.mapeAccuracy!).toBeGreaterThanOrEqual(0);
    expect(result.mapeAccuracy!).toBeLessThan(100);
  });

  it("should generate 360° Supplier-to-Customer Genealogy from real database rows, scoped to the tenant", async () => {
    const tenantId = randomUUID();
    const otherTenantId = randomUUID();
    const plantId = randomUUID();
    const rawSkuId = randomUUID();
    const fgSkuId = randomUUID();
    const orderId = randomUUID();
    const batchId = randomUUID();
    const rawLotId = randomUUID();
    const fgLotId = randomUUID();
    const tag = tenantId.slice(0, 8).toUpperCase();
    const batchNumber = `BAT-GEN-${tag}-X`;
    const rawLot = `LOT-RM-GEN-${tag}-X`;
    const fgLot = `LOT-FG-GEN-${tag}-X`;

    try {
      await pool.query(
        `INSERT INTO public.tenants (id, name, slug, status) VALUES ($1, 'Genealogy Tenant', $3, 'ACTIVE'), ($2, 'Genealogy Other Tenant', $4, 'ACTIVE')`,
        [tenantId, otherTenantId, `gen-${tenantId}`, `gen-${otherTenantId}`]
      );
      await pool.query(
        `INSERT INTO public.plants (id, tenant_id, code, name, city, timezone, is_active) VALUES ($1, $2, $3, 'Genealogy Plant', 'Chicago', 'America/Chicago', true)`,
        [plantId, tenantId, `GEN-${tag}`]
      );
      await pool.query(
        `INSERT INTO public.skus (id, tenant_id, plant_id, sku_code, name, category, uom, is_active) VALUES
           ($1, $3, $4, $5, 'Genealogy Raw Beef', 'RAW_MATERIAL', 'kg', true),
           ($2, $3, $4, $6, 'Genealogy Beef Strips', 'FINISHED_GOODS', 'Packs', true)`,
        [rawSkuId, fgSkuId, tenantId, plantId, `GEN-RM-${tag}`, `GEN-FG-${tag}`]
      );
      await pool.query(
        `INSERT INTO public.production_orders (id, tenant_id, plant_id, order_number, sku_id, target_quantity, produced_quantity, uom, status, order_type, planned_start, planned_end)
         VALUES ($1, $2, $3, $4, $5, 100, 100, 'Packs', 'RELEASED', 'PROCESSING', NOW() - INTERVAL '1 day', NOW())`,
        [orderId, tenantId, plantId, `PO-GEN-${tag}`, fgSkuId]
      );
      await pool.query(
        `INSERT INTO public.batches (id, tenant_id, plant_id, production_order_id, batch_number, sku_id, recipe_version, target_volume, actual_volume, uom, tank_number, status, current_step, progress_percent)
         VALUES ($1, $2, $3, $4, $5, $6, 'v1.0', 100, 100, 'Packs', 'Line 1', 'Released', 4, 100)`,
        [batchId, tenantId, plantId, orderId, batchNumber, fgSkuId]
      );
      await pool.query(
        `INSERT INTO public.inventory_lots (id, tenant_id, plant_id, lot_number, lot_type, sku_id, supplier_name, initial_quantity, current_quantity, uom, status) VALUES
           ($1, $3, $4, $5, 'RAW_MATERIAL', $7, 'Genealogy Farms Co', 50, 0, 'kg', 'RELEASED'),
           ($2, $3, $4, $6, 'FINISHED_GOOD', $8, NULL, 100, 100, 'Packs', 'RELEASED')`,
        [rawLotId, fgLotId, tenantId, plantId, rawLot, fgLot, rawSkuId, fgSkuId]
      );
      await pool.query(
        `INSERT INTO public.lot_genealogies (tenant_id, parent_lot_id, child_lot_id, batch_id, quantity_used, uom) VALUES ($1, $2, $3, $4, 50, 'kg')`,
        [tenantId, rawLotId, fgLotId, batchId]
      );
      await pool.query(
        `INSERT INTO public.finished_goods (tenant_id, plant_id, sku, product_name, finished_lot, batch_number, quantity, storage_location, qa_status, shipment_status)
         VALUES ($1, $2, $3, 'Genealogy Beef Strips', $4, $5, 100, 'FG-01', 'Released', 'Pending')`,
        [tenantId, plantId, `GEN-FG-${tag}`, fgLot, batchNumber]
      );

      // Searching the supplier's raw lot must lead to the batch, its order and its finished lot.
      const tree: any = await traceabilityService.get360Genealogy(tenantId, rawLot);
      expect(tree.batch.batchNumber).toBe(batchNumber);
      expect(tree.productionOrder.orderNumber).toBe(`PO-GEN-${tag}`);
      const input = tree.traceabilityGraph.backwardInputs.find((i: any) => i.lotNumber === rawLot);
      expect(input).toBeDefined();
      expect(input.supplier).toBe("Genealogy Farms Co");
      expect(tree.traceabilityGraph.finishedGoodsLots.map((l: any) => l.lotNumber)).toContain(fgLot);
      expect(tree.traceabilityGraph.forwardTree.map((s: any) => s.stage)).toEqual([1, 2, 3, 4]);

      // Another tenant must not see it.
      await expect(traceabilityService.get360Genealogy(otherTenantId, rawLot)).rejects.toThrow(/No traceability record found|not found/i);
    } finally {
      for (const table of ["finished_goods", "lot_genealogies", "inventory_lots", "batches", "production_orders", "skus", "plants"]) {
        await pool.query(`DELETE FROM public.${table} WHERE tenant_id = $1`, [tenantId]);
      }
      await pool.query(`DELETE FROM public.tenants WHERE id = ANY($1::uuid[])`, [[tenantId, otherTenantId]]);
    }
  });
});
