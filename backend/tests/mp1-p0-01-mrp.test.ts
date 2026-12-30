import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  skus,
  boms,
  bomItems,
  customerOrders,
  productionOrders,
  forecasts,
  inventoryLots,
  rawMaterialReservations,
  purchaseRequisitions,
} from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";
import { planningService } from "../src/modules/planning/planning.service.js";

const TENANT_ID = "00000000-0000-4000-8000-00000000e101";
const PLANT_ID = "00000000-0000-4000-8000-00000000e102";
const SKU_FG_ID = "00000000-0000-4000-8000-00000000e111";
const SKU_RM_ID = "00000000-0000-4000-8000-00000000e112";
const BOM_ID = "00000000-0000-4000-8000-00000000e121";
const PO_PROD_ID = "00000000-0000-4000-8000-00000000e131";

describe("MP-1 P0-01: MRP Gross Requirement, UOM, Yield, Supply & Persisted Expedite", () => {
  beforeAll(async () => {
    await db
      .insert(tenants)
      .values({ id: TENANT_ID, name: "MP1 MRP Test Co", slug: "mp1-mrp-test-e101", status: "ACTIVE" })
      .onConflictDoNothing();
    await db
      .insert(plants)
      .values({ id: PLANT_ID, tenantId: TENANT_ID, code: "MRP-PLT-01", name: "MRP Test Plant", city: "Chicago" })
      .onConflictDoNothing();

    await db
      .insert(skus)
      .values([
        {
          id: SKU_FG_ID,
          tenantId: TENANT_ID,
          plantId: PLANT_ID,
          skuCode: "MP1-FG-BEEF-01",
          name: "MP1 Smoked Beef Pack",
          category: "FINISHED_GOODS",
          uom: "Packs",
          minStockLevel: "500",
        },
        {
          id: SKU_RM_ID,
          tenantId: TENANT_ID,
          plantId: PLANT_ID,
          skuCode: "MP1-RM-BEEF-01",
          name: "MP1 Beef Trim 80/20",
          category: "RAW_MATERIAL",
          uom: "kg",
          minStockLevel: "5",
        },
      ])
      .onConflictDoNothing();

    // BOM specifies component in GRAMS (30,000 g = 30 kg per 100 Packs), 2% scrap, 98% yield
    await db
      .insert(boms)
      .values({
        id: BOM_ID,
        tenantId: TENANT_ID,
        skuId: SKU_FG_ID,
        bomNumber: "BOM-MP1-001",
        name: "MP1 Beef BOM",
        version: "1.0",
        status: "ACTIVE",
        approvalStatus: "Approved",
        isDefault: true,
        batchSize: "100.00",
        batchUom: "Packs",
        yieldPercent: "98.00",
      })
      .onConflictDoNothing();

    await pool.query(`DELETE FROM public.bom_items WHERE bom_id = $1::uuid`, [BOM_ID]);
    await db.insert(bomItems).values({
      bomId: BOM_ID,
      componentSkuId: SKU_RM_ID,
      componentName: "MP1 Beef Trim 80/20",
      skuCode: "MP1-RM-BEEF-01",
      quantity: "30000.0000", // 30,000 g -> converts to 30 kg via unitConverter
      uom: "g",
      scrapPercentage: "2.00",
      sequence: 1,
      stage: "PROCESSING",
    });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM public.mrp_expedite_requests WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.mrp_requirements WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.purchase_orders WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.purchase_requisitions WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.raw_material_reservations WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.forecasts WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.production_orders WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.customer_orders WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.bom_items WHERE bom_id = $1::uuid`, [BOM_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.boms WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.skus WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.plants WHERE tenant_id = $1::uuid`, [TENANT_ID]).catch(() => {});
    await pool.query(`DELETE FROM public.tenants WHERE id = $1::uuid`, [TENANT_ID]).catch(() => {});
  });

  it("explodes BOM with g->kg conversion & yield, avoids CO+PO double-counting, excludes expired lots, counts open POs & reservations", async () => {
    // 1. Customer order = 100 Packs; duplicate reference rejected with 409
    const coNum = `CO-MP1-${Date.now()}`;
    await planningService.createCustomerOrder(TENANT_ID, PLANT_ID, {
      orderNumber: coNum,
      customerName: "Audit Grocery",
      skuId: SKU_FG_ID,
      quantity: 100,
      uom: "Packs",
      requestedDate: "2027-01-08",
      priority: "NORMAL",
    } as any);

    await expect(
      planningService.createCustomerOrder(TENANT_ID, PLANT_ID, {
        orderNumber: coNum,
        customerName: "Audit Grocery",
        skuId: SKU_FG_ID,
        quantity: 100,
        uom: "Packs",
        requestedDate: "2027-01-08",
        priority: "NORMAL",
      } as any)
    ).rejects.toMatchObject({ statusCode: 409 });

    // 2. Active Production Order for the same 100 Packs (must NOT double-count to 200 Packs)
    await db
      .insert(productionOrders)
      .values({
        id: PO_PROD_ID,
        tenantId: TENANT_ID,
        plantId: PLANT_ID,
        orderNumber: `PO-MP1-${Date.now()}`,
        skuId: SKU_FG_ID,
        targetQuantity: "100",
        producedQuantity: "0",
        uom: "Packs",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
        status: "SCHEDULED",
      })
      .onConflictDoNothing();

    // 3. Active Forecast = 80 Packs (fully consumed by 100-Pack customer order -> effective demand stays 100)
    await db.insert(forecasts).values({
      tenantId: TENANT_ID,
      plantId: PLANT_ID,
      skuId: SKU_FG_ID,
      period: "2027-W02",
      baselineDemand: "80.00",
      finalForecast: "80.00",
      uom: "Packs",
      status: "Submitted",
    });

    // 4. Inventory lots:
    //    - 20 kg RELEASED valid (future expiry), 4 kg reserved -> 16 kg unreserved available
    //    - 50 kg RELEASED EXPIRED (past expiry) -> MUST BE EXCLUDED!
    //    - 30 kg QUARANTINED -> MUST BE EXCLUDED!
    await db.insert(inventoryLots).values([
      {
        tenantId: TENANT_ID,
        plantId: PLANT_ID,
        skuId: SKU_RM_ID,
        lotNumber: `LOT-MP1-VALID-${Date.now()}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "20.0000",
        currentQuantity: "20.0000",
        reservedQuantity: "4.0000",
        uom: "kg",
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 30 * 86400000),
      },
      {
        tenantId: TENANT_ID,
        plantId: PLANT_ID,
        skuId: SKU_RM_ID,
        lotNumber: `LOT-MP1-EXPIRED-${Date.now()}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "50.0000",
        currentQuantity: "50.0000",
        reservedQuantity: "0.0000",
        uom: "kg",
        status: "RELEASED",
        expiryDate: new Date(Date.now() - 2 * 86400000),
      },
      {
        tenantId: TENANT_ID,
        plantId: PLANT_ID,
        skuId: SKU_RM_ID,
        lotNumber: `LOT-MP1-QUAR-${Date.now()}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "30.0000",
        currentQuantity: "30.0000",
        reservedQuantity: "0.0000",
        uom: "kg",
        status: "QUARANTINED",
        expiryDate: new Date(Date.now() + 30 * 86400000),
      },
    ]);

    // 5. Open Purchase Order: ordered 15 kg, received 5 kg -> 10 kg open incoming
    await pool.query(
      `INSERT INTO public.purchase_orders (id, tenant_id, po_number, supplier_name, order_date, delivery_due_date, status, receiving_status, lines)
       VALUES ($1, $2::uuid, $3, 'Test Ranch', CURRENT_DATE, CURRENT_DATE + 5, 'Approved', 'Partially Received', $4::jsonb)`,
      [
        crypto.randomUUID(),
        TENANT_ID,
        `PUR-MP1-${Date.now()}`,
        JSON.stringify([{ skuId: SKU_RM_ID, skuCode: "MP1-RM-BEEF-01", orderedQty: 15, receivedQty: 5, uom: "kg" }]),
      ]
    );

    // 6. Converted PR (PO_CREATED) for 15 kg MUST NOT double-count with open PO
    await db.insert(purchaseRequisitions).values({
      tenantId: TENANT_ID,
      plantId: PLANT_ID,
      reqNumber: `PR-MP1-CONV-${Date.now()}`,
      skuId: SKU_RM_ID,
      quantity: "15.0000",
      uom: "kg",
      status: "PO_CREATED",
    });

    // Run MRP twice and verify deterministic, exact reconciliation
    const run1 = await planningService.generateMrpBaselineRequirements(TENANT_ID, PLANT_ID);
    const run2 = await planningService.generateMrpBaselineRequirements(TENANT_ID, PLANT_ID);

    // Parent finished good with active BOM must NOT pollute raw-material requirements
    expect(run1.some((r: any) => r.skuCode === "MP1-FG-BEEF-01")).toBe(false);

    const beef = run1.find((r: any) => r.skuCode === "MP1-RM-BEEF-01");
    expect(beef).toBeTruthy();

    // Expected gross = (100 / 100) * 30000 g * 0.001 (g->kg) * 1.02 (scrap) / 0.98 (yield) = 31.2245 -> 31.22 kg
    expect(beef!.grossRequirement).toBeCloseTo(31.22, 2);
    // Available = 20 kg (expired 50 kg and quarantined 30 kg excluded)
    expect(beef!.availableStock).toBeCloseTo(20, 2);
    // Reserved = 4 kg
    expect(beef!.reservedStock).toBeCloseTo(4, 2);
    // Incoming = 10 kg (open PO 15 - 5; PO_CREATED PR excluded)
    expect(beef!.scheduledReceipts).toBeCloseTo(10, 2);
    // Safety = 5 kg
    // Total required = 31.22 + 5 = 36.22; Effective supply = (20 - 4) + 10 = 26 -> Net shortage = 10.22 kg
    expect(beef!.netShortage).toBeCloseTo(10.22, 2);

    // Repeated calculation consistency
    const beef2 = run2.find((r: any) => r.skuCode === "MP1-RM-BEEF-01");
    expect(beef2!.grossRequirement).toBe(beef!.grossRequirement);
    expect(beef2!.netShortage).toBe(beef!.netShortage);
  });

  it("persists expedited shortage decisions in PostgreSQL (no in-memory-only state)", async () => {
    const exp = await planningService.expediteMaterialShortage(TENANT_ID, PLANT_ID, {
      skuId: SKU_RM_ID,
      skuCode: "MP1-RM-BEEF-01",
      name: "MP1 Beef Trim 80/20",
      expediteMode: "Air Freight",
      leadTimeReductionHours: 72,
      vendorName: "Test Ranch",
    } as any);
    expect(exp.success).toBe(true);
    expect(exp.trackingId).toMatch(/^EXP-TRK-/);

    const stored = await planningService.listExpeditedShortages(TENANT_ID, PLANT_ID);
    expect(stored[SKU_RM_ID]).toBeTruthy();
    expect(stored[SKU_RM_ID].trackingId).toBe(exp.trackingId);
    expect(stored[SKU_RM_ID].leadTimeReductionHours).toBe(72);

    const dbRow = await pool.query(
      `SELECT tracking_id, expedite_mode FROM public.mrp_expedite_requests WHERE tenant_id = $1::uuid AND sku_key = $2`,
      [TENANT_ID, SKU_RM_ID]
    );
    expect(dbRow.rows.length).toBe(1);
    expect(dbRow.rows[0].tracking_id).toBe(exp.trackingId);
  });
});
