import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, skus, productionOrders, inventoryLots, rawMaterialReservations } from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";
import { planningService } from "../src/modules/planning/planning.service.js";
import { packagingService } from "../src/modules/production/packaging.service.js";

describe("Reservations spread over several lots", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantId = "";
  let plantId = "";
  let fgSkuId = "";
  let orderA = "";
  let orderB = "";

  const newSku = async (code: string, category: string) =>
    (await db.insert(skus).values({ tenantId, skuCode: `${code}-${suffix}`, name: code, category, uom: "Units" }).returning())[0].id;
  const newOrder = async (code: string) =>
    (
      await db
        .insert(productionOrders)
        .values({
          tenantId, plantId, orderNumber: `${code}-${suffix}`, skuId: fgSkuId, targetQuantity: "80", uom: "Cases",
          status: "IN_PROGRESS", orderType: "PACKAGING", plannedStart: new Date(), plannedEnd: new Date(Date.now() + 3600000),
        })
        .returning()
    )[0].id;
  // Earliest expiry is used first, so lots are reserved in the order given
  const newLots = async (skuId: string, name: string, quantities: number[]) => {
    const ids: string[] = [];
    for (const [i, q] of quantities.entries()) {
      const [lot] = await db
        .insert(inventoryLots)
        .values({
          tenantId, plantId, skuId, lotNumber: `${name}-${i}-${suffix}`, lotType: "PACKAGING", initialQuantity: String(q),
          currentQuantity: String(q), reservedQuantity: "0", uom: "Units", status: "RELEASED",
          expiryDate: new Date(Date.now() + (i + 10) * 86400000),
        })
        .returning();
      ids.push(lot.id);
    }
    return ids;
  };
  const lotState = async (id: string) => {
    const [l] = await db.select().from(inventoryLots).where(eq(inventoryLots.id, id));
    return { current: Number(l.currentQuantity), reserved: Number(l.reservedQuantity) };
  };
  const reserve = (orderId: string, skuId: string, qty: number) =>
    planningService.createMaterialReservation(tenantId, { plantId, productionOrderId: orderId, skuId, requiredQty: qty, uom: "Units" });
  const pack = async (orderId: string, lotId: string, qty: number) => {
    const setup = await packagingService.verifyPackagingSetup(tenantId, plantId, {
      productionOrderId: orderId, expectedPackSize: "10x250g", actualPackSize: "10x250g", expectedLabelCode: "L1", actualLabelCode: "L1",
    });
    return packagingService.executePackagingRun(tenantId, plantId, {
      packagingRunId: setup.packagingRun.id, productionOrderId: orderId, packagingMaterialLotId: lotId,
      packagingMaterialConsumed: qty, outputCases: qty,
    });
  };

  beforeAll(async () => {
    [{ id: tenantId }] = await db
      .insert(tenants)
      .values({ name: `Lot Alloc Co ${suffix}`, slug: `lot-alloc-${suffix}`, code: `LA-${suffix}`, status: "ACTIVE" })
      .returning();
    [{ id: plantId }] = await db
      .insert(plants)
      .values({ tenantId, code: `PLT-LA-${suffix}`, name: "Lot Alloc Plant", city: "Austin", status: "ACTIVE" })
      .returning();
    fgSkuId = await newSku("FG", "FINISHED_GOODS");
    orderA = await newOrder("PO-A");
    orderB = await newOrder("PO-B");
  }, 20000);

  afterAll(async () => {
    if (!tenantId) return;
    for (const t of ["packaging_runs", "lot_genealogies", "inventory_transactions", "raw_material_reservations", "inventory_lots", "production_orders", "skus"]) {
      await pool.query(`DELETE FROM public.${t} WHERE tenant_id = $1::uuid`, [tenantId]);
    }
  });

  it("release frees each lot by its own share and leaves another order's reservation alone", async () => {
    const skuId = await newSku("CTN-REL", "PACKAGING");
    const lots = await newLots(skuId, "REL", [50, 10, 30]);
    const a = await reserve(orderA, skuId, 80);
    await reserve(orderB, skuId, 10);
    expect(await Promise.all(lots.map(lotState))).toEqual([
      { current: 50, reserved: 50 }, { current: 10, reserved: 10 }, { current: 30, reserved: 30 },
    ]);

    await planningService.releaseMaterialReservation(tenantId, a.id);
    expect((await Promise.all(lots.map(lotState))).map((l) => l.reserved)).toEqual([0, 0, 10]);
    await expect(planningService.releaseMaterialReservation(tenantId, a.id)).rejects.toMatchObject({ statusCode: 409 });
    expect((await lotState(lots[2])).reserved).toBe(10);
  });

  it("two releases at the same moment free the stock only once", async () => {
    const skuId = await newSku("CTN-RACE", "PACKAGING");
    const [lot] = await newLots(skuId, "RACE", [20]);
    const a = await reserve(orderA, skuId, 10);
    await reserve(orderB, skuId, 10);
    const results = await Promise.allSettled([1, 2].map(() => planningService.releaseMaterialReservation(tenantId, a.id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await lotState(lot)).reserved).toBe(10);
  });

  it("packing uses the order's own reserved cartons, blocks other orders, and release returns only what is left", async () => {
    const skuId = await newSku("CTN-PACK", "PACKAGING");
    const lots = await newLots(skuId, "PACK", [50, 30]);
    const a = await reserve(orderA, skuId, 80);

    await expect(pack(orderB, lots[0], 10)).rejects.toThrow(/Insufficient packaging material/);

    await pack(orderA, lots[0], 10);
    expect(await lotState(lots[0])).toEqual({ current: 40, reserved: 40 });
    const [row] = await db.select().from(rawMaterialReservations).where(eq(rawMaterialReservations.id, a.id));
    expect(Number(row.remainingReservationQuantity)).toBe(70);

    await planningService.releaseMaterialReservation(tenantId, a.id);
    expect(await Promise.all(lots.map(lotState))).toEqual([{ current: 40, reserved: 0 }, { current: 30, reserved: 0 }]);
  });

  it("marks the reservation consumed when all of it is packed", async () => {
    const skuId = await newSku("CTN-ALL", "PACKAGING");
    const lots = await newLots(skuId, "ALL", [10, 10]);
    const a = await reserve(orderA, skuId, 20);
    await pack(orderA, lots[0], 10);
    await pack(orderA, lots[1], 10);
    const [row] = await db.select().from(rawMaterialReservations).where(eq(rawMaterialReservations.id, a.id));
    expect(row.status).toBe("CONSUMED");
    expect(await Promise.all(lots.map(lotState))).toEqual([{ current: 0, reserved: 0 }, { current: 0, reserved: 0 }]);
  });
});
