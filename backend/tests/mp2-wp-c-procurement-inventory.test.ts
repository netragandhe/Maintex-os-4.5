import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  roles,
  users,
  subscriptions,
  skus,
  warehouses,
  locationBins,
  purchaseRequisitions,
  inventoryLots,
  productionOrders,
  lotGenealogies,
  auditLogs,
} from "../src/db/schema/index.js";
import { eq, and } from "drizzle-orm";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";
import { warehouseWorkflowsService } from "../src/modules/warehouse/warehouseWorkflows.service.js";

describe("MP-2 WP-C: Procurement & Inventory Workflows (R12, R13, R14, R15, R16, R22, R26)", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = crypto.randomUUID().slice(0, 8);
  const PIN = "4829";
  let tenantId = "";
  let plantId = "";
  let skuRawId = "";
  let skuCartonId = "";
  let whId = "";
  let binSrcId = "";
  let binDstId = "";
  let qaUserId = "";
  let supUserId = "";
  let whUserId = "";
  let plannerToken = "";
  let qaToken = "";

  beforeAll(async () => {
    app = await buildApp();
    const pinHash = await bcrypt.hash(PIN, 10);

    const [t] = await db
      .insert(tenants)
      .values({ name: `MP2 WPC Co ${suffix}`, slug: `mp2-wpc-${suffix}`, code: `WPC-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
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

    const [p] = await db
      .insert(plants)
      .values({ tenantId, code: `PLT-WPC-${suffix}`, name: "WPC Plant", city: "Chicago", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [sRaw] = await db
      .insert(skus)
      .values({ tenantId, skuCode: `RM-WPC-${suffix}`, name: "Beef Trim", category: "RAW_MATERIAL", uom: "KG", shelfLifeDays: 14 })
      .returning();
    const [sCarton] = await db
      .insert(skus)
      .values({ tenantId, skuCode: `PKG-WPC-${suffix}`, name: "Shipping Carton", category: "PACKAGING", uom: "Units", shelfLifeDays: 365 })
      .returning();
    skuRawId = sRaw.id;
    skuCartonId = sCarton.id;

    const [wh] = await db.insert(warehouses).values({ tenantId, plantId, code: `WH-WPC-${suffix}`, name: "Main WH" }).returning();
    whId = wh.id;
    const [b1] = await db.insert(locationBins).values({ warehouseId: whId, binCode: `BIN-SRC-${suffix}`, zone: "A", maxCapacity: 100 }).returning();
    const [b2] = await db.insert(locationBins).values({ warehouseId: whId, binCode: `BIN-DST-${suffix}`, zone: "B", maxCapacity: 40 }).returning();
    binSrcId = b1.id;
    binDstId = b2.id;

    const makeUser = async (code: string) => {
      const [r] = await db.insert(roles).values({ tenantId, name: code, code }).returning();
      const [u] = await db
        .insert(users)
        .values({
          tenantId,
          plantId,
          roleId: r.id,
          email: `${code}.wpc.${suffix}@test.local`,
          passwordHash: "x",
          digitalSignaturePinHash: pinHash,
          firstName: code,
          lastName: "T",
          status: "ACTIVE",
        })
        .returning();
      return { id: u.id, token: app.jwt.sign({ userId: u.id, tenantId, plantId, role: code, email: u.email }) };
    };
    const pl = await makeUser("planner");
    const qa = await makeUser("quality");
    const sup = await makeUser("supervisor");
    const whu = await makeUser("warehouse");
    plannerToken = pl.token;
    qaToken = qa.token;
    qaUserId = qa.id;
    supUserId = sup.id;
    whUserId = whu.id;
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.lot_genealogies WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.goods_receipts WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.ncrs WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.quality_holds WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.inventory_transactions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.purchase_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.purchase_requisitions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.location_bins WHERE warehouse_id = $1::uuid", [whId]).catch(() => {});
      await pool.query("DELETE FROM public.warehouses WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("R12 & R13 & R14: Converts PR->PO once (blocks duplicate), receives 10 + 20 against 30 (rejects excess), and supports QA supplier return", async () => {
    const [pr] = await db
      .insert(purchaseRequisitions)
      .values({
        tenantId,
        plantId,
        reqNumber: `PR-WPC-${suffix}`,
        skuId: skuCartonId,
        skuCode: `PKG-WPC-${suffix}`,
        materialName: "Shipping Carton",
        quantity: "30",
        uom: "Units",
        status: "APPROVED",
      })
      .returning();

    // 1. Convert PR -> PO
    const convRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${pr.id}`,
      headers: { authorization: `Bearer ${plannerToken}` },
      payload: { supplierName: "BoxCo Packaging", unitPrice: 2.5 },
    });
    expect(convRes.statusCode).toBe(201);
    const poNumber = convRes.json().data.poNumber;

    // 2. Duplicate conversion rejected (409)
    const dupRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${pr.id}`,
      headers: { authorization: `Bearer ${plannerToken}` },
      payload: { supplierName: "BoxCo Packaging" },
    });
    expect(dupRes.statusCode).toBe(409);

    // 3. Partial receipt #1: receive 10 against 30 -> outstanding = 20
    const r1: any = await warehouseService.receiveFromPurchaseOrder(tenantId, plantId, {
      poNumber,
      lineIndex: 0,
      receivingQuantity: 10,
      lotNumber: `LOT-PO-10-${suffix}`,
    });
    expect(r1.lot.status).toBe("QUARANTINED");

    let poCheck = await pool.query(`SELECT status, lines FROM public.purchase_orders WHERE po_number = $1 AND tenant_id = $2::uuid`, [poNumber, tenantId]);
    expect(poCheck.rows[0].status).toBe("Partially Received");
    expect(poCheck.rows[0].lines[0].outstandingQty).toBe(20);

    // 4. Excess receipt rejected (25 > 20 outstanding)
    await expect(
      warehouseService.receiveFromPurchaseOrder(tenantId, plantId, {
        poNumber,
        lineIndex: 0,
        receivingQuantity: 25,
        lotNumber: `LOT-PO-EXCESS-${suffix}`,
      })
    ).rejects.toThrow(/exceeds outstanding quantity/i);

    // 5. Partial receipt #2: receive 20 -> outstanding = 0, status = Received
    await warehouseService.receiveFromPurchaseOrder(tenantId, plantId, {
      poNumber,
      lineIndex: 0,
      receivingQuantity: 20,
      lotNumber: `LOT-PO-20-${suffix}`,
    });
    poCheck = await pool.query(`SELECT status, lines FROM public.purchase_orders WHERE po_number = $1 AND tenant_id = $2::uuid`, [poNumber, tenantId]);
    expect(poCheck.rows[0].status).toBe("Received");
    expect(poCheck.rows[0].lines[0].outstandingQty).toBe(0);

    // 6. R14: QA returns failed incoming lot to supplier with PIN
    const supRet = await warehouseWorkflowsService.supplierReturnLot(
      tenantId,
      plantId,
      { lotNumber: `LOT-PO-10-${suffix}`, reason: "Damaged cartons at dock", signaturePin: PIN },
      qaUserId,
      "quality"
    );
    expect(supRet.status).toBe("RETURNED_TO_SUPPLIER");
    expect(supRet.returnedQuantity).toBe(10);
  });

  it("R15 & R16: Atomic barcode transfer checks capacity/duplicates/genealogy; cycle count requires reason, supervisor role & audit trail", async () => {
    const lotNum = `LOT-BAR-${suffix}`;
    await db.insert(inventoryLots).values({
      tenantId,
      plantId,
      skuId: skuRawId,
      lotNumber: lotNum,
      lotType: "RAW_MATERIAL",
      initialQuantity: "50",
      currentQuantity: "50",
      reservedQuantity: "0",
      uom: "KG",
      locationBinId: binSrcId,
      status: "RELEASED",
      expiryDate: new Date(Date.now() + 10 * 86400000),
    });

    // Capacity exceeded (dst max = 40, try moving 45 -> blocked!)
    await expect(
      warehouseWorkflowsService.executeBarcodeTransfer(tenantId, {
        barcode: lotNum,
        sourceBinCode: `BIN-SRC-${suffix}`,
        destinationBinCode: `BIN-DST-${suffix}`,
        quantity: 45,
      })
    ).rejects.toThrow(/capacity exceeded/i);

    // Partial barcode transfer of 20 KG -> creates child lot + lot_genealogies link
    const scanId = `SCAN-${suffix}`;
    const xfer = await warehouseWorkflowsService.executeBarcodeTransfer(tenantId, {
      barcode: lotNum,
      sourceBinCode: `BIN-SRC-${suffix}`,
      destinationBinCode: `BIN-DST-${suffix}`,
      quantity: 20,
      scanId,
    });
    expect(xfer.isPartialTransfer).toBe(true);
    expect(xfer.quantityTransferred).toBe(20);

    // Duplicate scanId rejected (409)
    await expect(
      warehouseWorkflowsService.executeBarcodeTransfer(tenantId, {
        barcode: lotNum,
        sourceBinCode: `BIN-SRC-${suffix}`,
        destinationBinCode: `BIN-DST-${suffix}`,
        quantity: 5,
        scanId,
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    // R16 Cycle Count: warehouse role CANNOT self-approve adjustment (403); missing reason rejected (400)
    await expect(
      warehouseService.recordOpsCycleCount(tenantId, { lotNumber: lotNum, physicalActualCount: 28, applyAdjustment: true }, whUserId, "warehouse")
    ).rejects.toThrow(/reason is required/i);

    await expect(
      warehouseService.recordOpsCycleCount(tenantId, { lotNumber: lotNum, physicalActualCount: 28, applyAdjustment: true, reason: "Trim evaporation" }, whUserId, "warehouse")
    ).rejects.toMatchObject({ statusCode: 403 });

    // Supervisor approves adjustment -> stock updated 30 -> 28 and audit_logs written!
    const cc = await warehouseService.recordOpsCycleCount(
      tenantId,
      { lotNumber: lotNum, physicalActualCount: 28, applyAdjustment: true, reason: "Trim evaporation", approvedBy: "Supervisor" },
      supUserId,
      "supervisor"
    );
    expect(cc.systemCount).toBe(30);
    expect(cc.actualCount).toBe(28);
    expect(cc.variance).toBe(-2);

    const audits = await db.select().from(auditLogs).where(and(eq(auditLogs.tenantId, tenantId), eq(auditLogs.entityId, lotNum)));
    expect(audits.some((a) => a.action === "CYCLE_COUNT_ADJUSTED")).toBe(true);
  });

  it("R22 & R26: Issues raw material, returns unused balance with reconciliation, and splits/combines lots with genealogy", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        orderNumber: `PO-WPC-${suffix}`,
        skuId: skuRawId,
        targetQuantity: "50",
        uom: "KG",
        status: "IN_PROGRESS",
        orderType: "PROCESSING",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      })
      .returning();

    const rawLotNum = `LOT-RM-RET-${suffix}`;
    await db.insert(inventoryLots).values({
      tenantId,
      plantId,
      skuId: skuRawId,
      lotNumber: rawLotNum,
      lotType: "RAW_MATERIAL",
      initialQuantity: "100",
      currentQuantity: "100",
      reservedQuantity: "0",
      uom: "KG",
      status: "RELEASED",
      expiryDate: new Date(Date.now() + 10 * 86400000),
    });

    // Issue 40 KG
    await warehouseService.issueRawMaterialToProcessing(tenantId, plantId, supUserId, {
      lotNumber: rawLotNum,
      batchNumber: po.orderNumber,
      quantity: 40,
    });

    // Return 15 KG unused -> net consumed = 25 KG, current balance = 75 KG
    const ret = await warehouseWorkflowsService.returnUnusedRawMaterial(tenantId, plantId, supUserId, {
      lotNumber: rawLotNum,
      batchNumber: po.orderNumber,
      quantity: 15,
      reason: "Unused trim returned to cooler",
    });
    expect(ret.newBalance).toBe(75);
    expect(ret.netConsumed).toBe(25);

    const recon = await warehouseWorkflowsService.reconcileLotConsumption(tenantId, rawLotNum);
    expect(recon.totalIssued).toBe(40);
    expect(recon.totalReturned).toBe(15);
    expect(recon.netConsumed).toBe(25);

    // R26 Split 75 -> two child lots (25 + 25, parent remaining = 25) and combine both children into 1 lot (50)
    const split = await warehouseWorkflowsService.splitLot(tenantId, {
      parentLotNumber: rawLotNum,
      splits: [
        { quantity: 25, lotNumber: `LOT-SPL-A-${suffix}` },
        { quantity: 25, lotNumber: `LOT-SPL-B-${suffix}` },
      ],
    });
    expect(split.parentRemainingQuantity).toBe(25);
    expect(split.children.length).toBe(2);

    const combined = await warehouseWorkflowsService.combineLots(tenantId, {
      sources: [
        { lotNumber: `LOT-SPL-A-${suffix}`, quantity: 25 },
        { lotNumber: `LOT-SPL-B-${suffix}`, quantity: 25 },
      ],
      newLotNumber: `LOT-CMB-${suffix}`,
    });
    expect(combined.totalQuantity).toBe(50);
    expect(combined.parentsLinked).toBe(2);

    const gens = await db.select().from(lotGenealogies).where(eq(lotGenealogies.tenantId, tenantId));
    expect(gens.length).toBeGreaterThanOrEqual(4); // 2 split + 2 combine links
  });
});
