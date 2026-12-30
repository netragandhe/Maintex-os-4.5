import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  skus,
  productionOrders,
  inventoryLots,
  rawMaterialReservations,
} from "../src/db/schema/index.js";
import { eq, and } from "drizzle-orm";
import { planningService } from "../src/modules/planning/planning.service.js";

describe("MP-1 P0-05: Concurrent Material Reservation Safety & DB Constraints (R51)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantId = "";
  let plantId = "";
  let skuId = "";
  let orderAId = "";
  let orderBId = "";

  beforeAll(async () => {
    const [t] = await db
      .insert(tenants)
      .values({ name: `MP1 Concurrency Co ${suffix}`, slug: `mp1-conc-${suffix}`, code: `CONC-${suffix}`, status: "ACTIVE" })
      .returning();
    tenantId = t.id;

    const [p] = await db
      .insert(plants)
      .values({ tenantId, code: `PLT-CONC-${suffix}`, name: "Concurrency Plant", city: "Austin", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [sku] = await db
      .insert(skus)
      .values({
        tenantId,
        skuCode: `RM-CONC-${suffix}`,
        name: "Rare Spice Mix",
        category: "RAW_MATERIAL",
        uom: "KG",
      })
      .returning();
    skuId = sku.id;

    const [o1] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        orderNumber: `PO-CONC-A-${suffix}`,
        skuId,
        targetQuantity: "10",
        uom: "KG",
        status: "RELEASED",
        orderType: "PROCESSING",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      })
      .returning();
    orderAId = o1.id;

    const [o2] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        orderNumber: `PO-CONC-B-${suffix}`,
        skuId,
        targetQuantity: "10",
        uom: "KG",
        status: "RELEASED",
        orderType: "PROCESSING",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      })
      .returning();
    orderBId = o2.id;
  }, 20000);

  afterAll(async () => {
    if (!tenantId) return;
    await pool.query("DELETE FROM public.raw_material_reservations WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid", [tenantId]).catch(() => {});
  });

  it("allows exactly 1 of 2 concurrent reservation requests for the final 1 unit (1 succeeds, 1 gets 409 Conflict)", async () => {
    const [lot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId,
        lotNumber: `LOT-LAST-1-${suffix}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "1.0000",
        currentQuantity: "1.0000",
        reservedQuantity: "0.0000",
        uom: "KG",
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 10 * 86400000),
      })
      .returning();

    const [r1, r2] = await Promise.allSettled([
      planningService.createMaterialReservation(tenantId, {
        plantId,
        productionOrderId: orderAId,
        skuId,
        lotId: lot.id,
        quantity: 1,
        uom: "KG",
      }),
      planningService.createMaterialReservation(tenantId, {
        plantId,
        productionOrderId: orderBId,
        skuId,
        lotId: lot.id,
        quantity: 1,
        uom: "KG",
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected") as PromiseRejectedResult[];

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect(rejected[0].reason?.statusCode).toBe(409);

    const [afterLot] = await db.select().from(inventoryLots).where(eq(inventoryLots.id, lot.id));
    expect(Number(afterLot.currentQuantity)).toBe(1);
    expect(Number(afterLot.reservedQuantity)).toBe(1);
    expect(Number(afterLot.reservedQuantity)).toBeLessThanOrEqual(Number(afterLot.currentQuantity));

    const reservations = await db
      .select()
      .from(rawMaterialReservations)
      .where(and(eq(rawMaterialReservations.tenantId, tenantId), eq(rawMaterialReservations.lotId, lot.id)));
    expect(reservations.length).toBe(1);
  });

  it("handles 5 parallel requests competing for 2 units cleanly (exactly 2 succeed, 3 get 409) and supports idempotency replay", async () => {
    const [lot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId,
        lotNumber: `LOT-5WAY-${suffix}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "2.0000",
        currentQuantity: "2.0000",
        reservedQuantity: "0.0000",
        uom: "KG",
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 15 * 86400000),
      })
      .returning();

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, idx) =>
        planningService.createMaterialReservation(tenantId, {
          plantId,
          productionOrderId: idx % 2 === 0 ? orderAId : orderBId,
          skuId,
          lotId: lot.id,
          quantity: 1,
          uom: "KG",
        })
      )
    );

    const ok = results.filter((r) => r.status === "fulfilled");
    const fail = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok.length).toBe(2);
    expect(fail.length).toBe(3);
    for (const f of fail) {
      expect(f.reason?.statusCode).toBe(409);
    }

    const [afterLot] = await db.select().from(inventoryLots).where(eq(inventoryLots.id, lot.id));
    expect(Number(afterLot.reservedQuantity)).toBe(2);
    expect(Number(afterLot.currentQuantity)).toBe(2);

    // Idempotent retry test on a fresh lot
    const [idemLot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId,
        lotNumber: `LOT-IDEM-${suffix}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "10.0000",
        currentQuantity: "10.0000",
        reservedQuantity: "0.0000",
        uom: "KG",
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 20 * 86400000),
      })
      .returning();

    const idemKey = `IDEM-RES-${suffix}`;
    const first = await planningService.createMaterialReservation(tenantId, {
      plantId,
      productionOrderId: orderAId,
      skuId,
      lotId: idemLot.id,
      quantity: 4,
      idempotencyKey: idemKey,
    });
    const replay = await planningService.createMaterialReservation(tenantId, {
      plantId,
      productionOrderId: orderAId,
      skuId,
      lotId: idemLot.id,
      quantity: 4,
      idempotencyKey: idemKey,
    });
    expect(replay.id).toBe(first.id);
    const [afterIdemLot] = await db.select().from(inventoryLots).where(eq(inventoryLots.id, idemLot.id));
    expect(Number(afterIdemLot.reservedQuantity)).toBe(4); // Not 8!
  });

  it("enforces database CHECK constraints preventing negative stock or over-reservation", async () => {
    const [lot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId,
        lotNumber: `LOT-CHK-${suffix}`,
        lotType: "RAW_MATERIAL",
        initialQuantity: "5.0000",
        currentQuantity: "5.0000",
        reservedQuantity: "0.0000",
        uom: "KG",
        status: "RELEASED",
      })
      .returning();

    // Direct SQL attempt to over-reserve (reserved > current) -> rejected by DB CHECK
    await expect(
      pool.query(`UPDATE public.inventory_lots SET reserved_quantity = 6 WHERE id = $1::uuid`, [lot.id])
    ).rejects.toThrow(/chk_inventory_lots_reserved_lte_current/i);

    // Direct SQL attempt to set negative stock -> rejected by DB CHECK
    await expect(
      pool.query(`UPDATE public.inventory_lots SET current_quantity = -1 WHERE id = $1::uuid`, [lot.id])
    ).rejects.toThrow(/chk_inventory_lots_non_negative_qty/i);
  });
});
