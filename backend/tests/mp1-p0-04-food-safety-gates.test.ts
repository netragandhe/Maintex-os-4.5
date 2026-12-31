import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  roles,
  users,
  productionLines,
  skus,
  qualitySpecs,
  productionOrders,
  batches,
  inventoryLots,
  inventoryTransactions,
  warehouses,
  locationBins,
  shipmentOrders,
  qualityHolds,
  deviations,
  qaReleases,
  qaReleaseApprovals,
  warehousePallets,
  routings,
  routingSteps,
} from "../src/db/schema/index.js";
import { eq, and } from "drizzle-orm";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { productionService } from "../src/modules/production/production.service.js";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";

describe("MP-1 P0-04: Food-Safety and Production Gates (R21, R24, R25, R30, R31, R32)", () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const PIN = "4829";
  let tenantId = "";
  let plantId = "";
  let lineId = "";
  let skuId = "";
  let qa1Id = "";
  let qa2Id = "";
  let opId = "";
  let whId = "";
  let binAId = "";
  let binBId = "";

  beforeAll(async () => {
    const pwHash = await bcrypt.hash("TestPass123!", 10);
    const pinHash = await bcrypt.hash(PIN, 10);

    const [t] = await db
      .insert(tenants)
      .values({ name: `MP1 FoodSafety Co ${suffix}`, slug: `mp1-fs-${suffix}`, code: `FS-${suffix}`, status: "ACTIVE" })
      .returning();
    tenantId = t.id;

    const [p] = await db
      .insert(plants)
      .values({ tenantId, code: `PLT-FS-${suffix}`, name: "FS Plant", city: "Dallas", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [line] = await db
      .insert(productionLines)
      .values({ tenantId, plantId, code: `LIN-FS-${suffix}`, name: `FS Line ${suffix}`, status: "ACTIVE" })
      .returning();
    lineId = line.id;

    const [sku] = await db
      .insert(skus)
      .values({
        tenantId,
        skuCode: `SKU-FS-${suffix}`,
        name: "Smoked Beef Strips",
        category: "FINISHED_GOOD",
        uom: "Packs",
        shelfLifeDays: 30,
      })
      .returning();
    skuId = sku.id;

    await db.insert(qualitySpecs).values({
      tenantId,
      specId: `CCP-FS-${suffix}`,
      skuId,
      parameter: "Core Temp",
      parameterName: "Core Temp",
      min: "72",
      max: "85",
      minTolerance: "72",
      maxTolerance: "85",
      targetValue: "78",
      uom: "C",
      criticality: "CCP",
      isCcp: true,
    });

    const [qaRole] = await db.insert(roles).values({ tenantId, name: "quality", code: "quality" }).returning();
    const [opRole] = await db.insert(roles).values({ tenantId, name: "operator", code: "operator" }).returning();

    const [u1] = await db
      .insert(users)
      .values({
        tenantId,
        plantId,
        roleId: qaRole.id,
        email: `qa1.${suffix}@fs.test`,
        passwordHash: pwHash,
        digitalSignaturePinHash: pinHash,
        firstName: "QA",
        lastName: "One",
        status: "ACTIVE",
      })
      .returning();
    qa1Id = u1.id;

    const [u2] = await db
      .insert(users)
      .values({
        tenantId,
        plantId,
        roleId: qaRole.id,
        email: `qa2.${suffix}@fs.test`,
        passwordHash: pwHash,
        digitalSignaturePinHash: pinHash,
        firstName: "QA",
        lastName: "Two",
        status: "ACTIVE",
      })
      .returning();
    qa2Id = u2.id;

    const [uOp] = await db
      .insert(users)
      .values({
        tenantId,
        plantId,
        roleId: opRole.id,
        email: `op.${suffix}@fs.test`,
        passwordHash: pwHash,
        digitalSignaturePinHash: pinHash,
        firstName: "Floor",
        lastName: "Operator",
        status: "ACTIVE",
      })
      .returning();
    opId = uOp.id;

    const [wh] = await db
      .insert(warehouses)
      .values({ tenantId, plantId, code: `WH-FS-${suffix}`, name: "Main Cold Room" })
      .returning();
    whId = wh.id;

    const [bA] = await db
      .insert(locationBins)
      .values({ warehouseId: whId, binCode: `BIN-A-${suffix}`, zone: "CHILL" })
      .returning();
    binAId = bA.id;

    const [bB] = await db
      .insert(locationBins)
      .values({ warehouseId: whId, binCode: `BIN-B-${suffix}`, zone: "DISPATCH" })
      .returning();
    binBId = bB.id;
  }, 20000);

  afterAll(async () => {
    if (!tenantId) return;
    await pool.query("DELETE FROM public.qa_release_approvals WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.qa_releases WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.processing_batch_steps WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.line_readiness WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.preop_checks WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.ccp_checks WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.deviations WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.quality_holds WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.digital_signatures WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.inventory_transactions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.warehouse_pallets WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.shipment_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.batches WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.location_bins WHERE warehouse_id = $1::uuid", [whId]).catch(() => {});
    await pool.query("DELETE FROM public.warehouses WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.production_lines WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.quality_specs WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
    await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
  });

  it("R21: Failed Pre-Op blocks starting production on the line until an authorized PASS Pre-Op clears it", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        lineId,
        orderNumber: `PO-R21-${suffix}`,
        skuId,
        targetQuantity: "50",
        uom: "Packs",
        status: "RELEASED",
        orderType: "PROCESSING",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      })
      .returning();

    // 1. Submit FAILED Pre-Op checklist
    const failPreOp = await qualityService.submitPreOpChecklist(
      tenantId,
      plantId,
      {
        line: `FS Line ${suffix}`,
        signaturePin: PIN,
        items: [
          { name: "ATP Swab", passed: false },
          { name: "Visual Cleanliness", passed: true },
        ],
      },
      qa1Id
    );
    expect(failPreOp.status).toBe("FAIL");

    // 2. Starting production order MUST be blocked (422 BusinessRuleError)
    await expect(
      productionService.updateOrderStatus(tenantId, po.id, "IN_PROGRESS", { userId: opId })
    ).rejects.toThrow(/Sanitation clearance blocked/i);

    // 3. Submit PASS Pre-Op clearance
    const passPreOp = await qualityService.submitPreOpChecklist(
      tenantId,
      plantId,
      {
        line: `FS Line ${suffix}`,
        signaturePin: PIN,
        items: [
          { name: "ATP Swab", passed: true },
          { name: "Visual Cleanliness", passed: true },
        ],
      },
      qa1Id
    );
    expect(passPreOp.status).toBe("PASS");

    // 4. Now starting production order succeeds!
    const started = await productionService.updateOrderStatus(tenantId, po.id, "IN_PROGRESS", { userId: opId });
    expect(started.status).toBe("IN_PROGRESS");
  });

  it("R24: Blocks skipping mandatory routing steps and blocks completing order with incomplete steps", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        lineId,
        orderNumber: `PO-R24-${suffix}`,
        skuId,
        targetQuantity: "40",
        uom: "Packs",
        status: "IN_PROGRESS",
        orderType: "PROCESSING",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      })
      .returning();

    const [batch] = await db
      .insert(batches)
      .values({
        tenantId,
        plantId,
        productionOrderId: po.id,
        skuId,
        batchNumber: `BAT-R24-${suffix}`,
        targetVolume: "40",
        actualVolume: "40",
        uom: "Packs",
        status: "PROCESSING",
      })
      .returning();

    // Every batch step must point to a real routing step (routing_step_id is NOT NULL)
    const [routing] = await db
      .insert(routings)
      .values({ tenantId, plantId, skuId, lineId, routingCode: `RTG-R24-${suffix}` })
      .returning();
    const [routingStep1, routingStep2] = await db
      .insert(routingSteps)
      .values([
        { routingId: routing.id, sequence: 1, operationCode: "OP-10", operationName: "Blending" },
        { routingId: routing.id, sequence: 2, operationCode: "OP-20", operationName: "Thermal Kill" },
      ])
      .returning();

    const step1Id = crypto.randomUUID();
    const step2Id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO public.processing_batch_steps
         (id, tenant_id, plant_id, processing_batch_id, routing_step_id, step_name, sequence, status)
       VALUES
         ($1::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'Blending', 1, 'PENDING'),
         ($2::uuid, $3::uuid, $4::uuid, $5::uuid, $7::uuid, 'Thermal Kill', 2, 'PENDING')`,
      [step1Id, step2Id, tenantId, plantId, batch.id, routingStep1.id, routingStep2.id]
    );

    // Attempting to start Step 2 before Step 1 is COMPLETED -> blocked!
    await expect(
      productionService.startBatchStepProcessingTime(tenantId, batch.id, step2Id, {}, { userId: opId, role: "operator" })
    ).rejects.toThrow(/Cannot skip mandatory routing step/i);

    // Attempting to mark order COMPLETED while routing steps are PENDING -> blocked!
    await expect(
      productionService.updateOrderStatus(tenantId, po.id, "COMPLETED", { userId: opId })
    ).rejects.toThrow(/mandatory routing step/i);

    // Complete both steps -> now order completion succeeds!
    await pool.query(
      `UPDATE public.processing_batch_steps SET status = 'COMPLETED' WHERE processing_batch_id = $1::uuid`,
      [batch.id]
    );
    const done = await productionService.updateOrderStatus(tenantId, po.id, "COMPLETED", { userId: opId });
    expect(done.status).toBe("COMPLETED");
  });

  it("R25: Blocks transferring, packing, or consuming a held/quarantined WIP lot", async () => {
    const wipLotNumber = `LOT-WIP-HOLD-${suffix}`;
    const [wipLot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId,
        lotNumber: wipLotNumber,
        lotType: "WIP_SEMI_FINISHED",
        initialQuantity: "100",
        currentQuantity: "100",
        reservedQuantity: "0",
        uom: "KG",
        locationBinId: binAId,
        status: "RELEASED",
      })
      .returning();

    // Place an active QA hold on the WIP lot
    await db.insert(qualityHolds).values({
      tenantId,
      plantId,
      holdId: `HLD-WIP-${suffix}`,
      batch: wipLotNumber,
      lotNumber: wipLotNumber,
      reason: "Microbiology pending",
      severity: "HIGH",
      status: "ACTIVE_HOLD",
      holdBy: qa1Id,
    });

    // 1. Transferring held WIP lot -> blocked (409)
    await expect(
      warehouseService.executeInventoryTransfer(tenantId, {
        lotId: wipLot.id,
        destinationBinId: binBId,
        quantity: 20,
      })
    ).rejects.toThrow(/active quality hold/i);

    // 2. Packing held WIP lot into finished goods -> blocked (409)
    await expect(
      warehouseService.createPackagingFinishedGoods(tenantId, plantId, opId, {
        sku: `SKU-FS-${suffix}`,
        quantity: "20 Packs",
        storageLocation: "BIN-B",
        wipLotNumber,
        parentQuantityUsed: 20,
      })
    ).rejects.toThrow(/active quality hold/i);
  });

  it("R30: Persists deviation owner/disposition/rootCause and never lifts active holds on cancel/delete", async () => {
    const holdCode = `HLD-R30-${suffix}`;
    await db.insert(qualityHolds).values({
      tenantId,
      plantId,
      holdId: holdCode,
      batch: `BAT-R30-${suffix}`,
      lotNumber: `LOT-R30-${suffix}`,
      reason: "Metal detector reject",
      severity: "CRITICAL",
      status: "ACTIVE_HOLD",
      holdBy: qa1Id,
    });

    const dev: any = await qualityService.reportDeviation(
      tenantId,
      plantId,
      {
        title: "Metal Detector Excursion",
        description: "Test piece triggered reject",
        severity: "CRITICAL",
        holdId: holdCode,
        owner: "QA One",
        disposition: "HOLD_FOR_INSPECTION",
      },
      qa1Id
    );
    expect(dev.owner).toBe("QA One");
    expect(dev.disposition).toBe("HOLD_FOR_INSPECTION");

    // Cancelling deviation must NOT lift active quality hold
    const cancelled = await qualityService.updateDeviationStatus(tenantId, dev.dbId, "CANCELLED", "Logged in error", {
      disposition: "NO_ACTION",
    });
    expect(cancelled.activeHoldRetained).toBe(true);
    expect(cancelled.data.rootCause).toBe("Logged in error");

    const [holdStillActive] = await db
      .select()
      .from(qualityHolds)
      .where(and(eq(qualityHolds.tenantId, tenantId), eq(qualityHolds.holdId, holdCode)));
    expect(holdStillActive.status).toBe("ACTIVE_HOLD");

    // Deleting deviation linked to an active hold must be rejected (409)
    await expect(qualityService.deleteDeviation(tenantId, dev.dbId)).rejects.toThrow(/still active/i);
  });

  it("R31: Enforces two distinct authorized QA signers for batch release", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        lineId,
        orderNumber: `PO-R31-${suffix}`,
        skuId,
        targetQuantity: "60",
        uom: "Packs",
        status: "COMPLETED",
        orderType: "PROCESSING",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      })
      .returning();

    const [batch] = await db
      .insert(batches)
      .values({
        tenantId,
        plantId,
        productionOrderId: po.id,
        skuId,
        batchNumber: `BAT-R31-${suffix}`,
        targetVolume: "60",
        actualVolume: "60",
        uom: "Packs",
        status: "QA Pending",
      })
      .returning();

    // Record passing CCP check
    await qualityService.recordCcpCheck(
      tenantId,
      plantId,
      {
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        ccpCode: `CCP-FS-${suffix}`,
        actualValue: 78,
        signaturePin: PIN,
      },
      qa1Id
    );

    // 1. First QA signer -> PENDING_SECOND_APPROVAL (not yet RELEASED, no qa_releases row)
    const first: any = await qualityService.authorizeBatchRelease(
      tenantId,
      plantId,
      { batchId: batch.id, disposition: "RELEASED", signaturePin: PIN, comments: "First review OK" },
      qa1Id,
      "127.0.0.1",
      "quality"
    );
    expect(first.status).toBe("PENDING_SECOND_APPROVAL");
    expect(first.approvalsCount).toBe(1);

    const [afterFirst] = await db.select().from(batches).where(eq(batches.id, batch.id));
    expect(afterFirst.status).toBe("PENDING_SECOND_APPROVAL");

    // Task 4 (R31): Approval history reflects 1st signature & pending 2nd signer
    const historyAfterFirst: any = await qualityService.getBatchReleaseApprovals(tenantId, batch.id);
    expect(historyAfterFirst.batchStatus).toBe("PENDING_SECOND_APPROVAL");
    expect(historyAfterFirst.approvalCount).toBe(1);
    expect(historyAfterFirst.dualSignatureComplete).toBe(false);
    expect(historyAfterFirst.requiresSecondSigner).toBe(true);
    expect(historyAfterFirst.approvals).toHaveLength(1);
    expect(historyAfterFirst.approvals[0]).toMatchObject({
      approver_id: qa1Id,
      approver_name: "QA One",
      approver_role: "quality",
      approval_order: 1,
      disposition: "RELEASED",
    });
    expect(historyAfterFirst.approvals[0].approved_at).toBeTruthy();

    // 2. Same QA signer cannot sign second approval -> 409 ConflictError
    await expect(
      qualityService.authorizeBatchRelease(
        tenantId,
        plantId,
        { batchId: batch.id, disposition: "RELEASED", signaturePin: PIN, comments: "Self second sign" },
        qa1Id,
        "127.0.0.1",
        "quality"
      )
    ).rejects.toMatchObject({ statusCode: 409 });

    // 3. Non-QA role cannot sign second approval -> 403
    await expect(
      qualityService.authorizeBatchRelease(
        tenantId,
        plantId,
        { batchId: batch.id, disposition: "RELEASED", signaturePin: PIN, comments: "Operator sign" },
        opId,
        "127.0.0.1",
        "operator"
      )
    ).rejects.toMatchObject({ statusCode: 403 });

    // 4. Second distinct QA signer completes release -> RELEASED + 2 approval rows + FG lot
    const second: any = await qualityService.authorizeBatchRelease(
      tenantId,
      plantId,
      { batchId: batch.id, disposition: "RELEASED", signaturePin: PIN, comments: "Second independent sign-off" },
      qa2Id,
      "127.0.0.1",
      "quality"
    );
    expect(second.firstApprovedBy).toBe(qa1Id);
    expect(second.secondApprovedBy).toBe(qa2Id);

    const [afterSecond] = await db.select().from(batches).where(eq(batches.id, batch.id));
    expect(afterSecond.status).toBe("RELEASED");

    const historyAfterSecond: any = await qualityService.getBatchReleaseApprovals(tenantId, batch.id);
    expect(historyAfterSecond.batchStatus).toBe("RELEASED");
    expect(historyAfterSecond.approvalCount).toBe(2);
    expect(historyAfterSecond.dualSignatureComplete).toBe(true);
    expect(historyAfterSecond.requiresSecondSigner).toBe(false);
    expect(historyAfterSecond.approvals).toHaveLength(2);
    expect(historyAfterSecond.approvals[0].approver_id).toBe(qa1Id);
    expect(historyAfterSecond.approvals[1].approver_id).toBe(qa2Id);
    expect(historyAfterSecond.approvals[1].approver_name).toBe("QA Two");
    expect(historyAfterSecond.approvals[1].approver_role).toBe("quality");
    expect(historyAfterSecond.approvals[1].approved_at).toBeTruthy();

    const approvals = await db
      .select()
      .from(qaReleaseApprovals)
      .where(and(eq(qaReleaseApprovals.tenantId, tenantId), eq(qaReleaseApprovals.batchId, batch.id)));
    expect(approvals.length).toBe(2);
    expect(new Set(approvals.map((a) => a.approverId)).size).toBe(2);
  });

  it("R32: Pallet dispatch posts exactly 1 stock movement per shipped pallet and blocks duplicate pallet scans", async () => {
    const fgLotNum = `LOT-FG-PAL-${suffix}`;
    const [fgLot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId,
        lotNumber: fgLotNum,
        lotType: "FINISHED_GOOD",
        initialQuantity: "90",
        currentQuantity: "90",
        reservedQuantity: "0",
        uom: "Cases",
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 20 * 86400000),
      })
      .returning();

    const [shipment] = await db
      .insert(shipmentOrders)
      .values({
        tenantId,
        plantId,
        shipmentNumber: `SHP-PAL-${suffix}`,
        customerName: "Retail Hub",
        productName: "Smoked Beef Strips",
        quantity: "90 Cases",
        status: "Picked",
        shippedLots: [{ lotId: fgLot.id, lotNumber: fgLotNum, pickedQuantity: 90 }],
      })
      .returning();

    // Pack 3 distinct pallets (30 Cases each)
    await warehouseService.executeShipmentPack(
      tenantId,
      {
        shipmentId: shipment.id,
        packages: [
          { palletNo: `PAL-01-${suffix}`, lotId: fgLot.id, quantity: 30 },
          { palletNo: `PAL-02-${suffix}`, lotId: fgLot.id, quantity: 30 },
          { palletNo: `PAL-03-${suffix}`, lotId: fgLot.id, quantity: 30 },
        ],
      },
      opId
    );

    // Duplicate pallet scan on same shipment -> rejected (409 or over-pack)
    await expect(
      warehouseService.executeShipmentPack(
        tenantId,
        {
          shipmentId: shipment.id,
          packages: [{ palletNo: `PAL-01-${suffix}`, lotId: fgLot.id, quantity: 10 }],
        },
        opId
      )
    ).rejects.toThrow(/Over-pack|Duplicate pallet/i);

    // Also test duplicate pallet load on warehouse_pallets -> 409
    const palCode = `PLT-CARR-${suffix}`;
    await db.insert(warehousePallets).values({
      tenantId,
      plantId,
      palletCode: palCode,
      lotIds: [fgLot.id],
      status: "Staged",
    });
    await warehouseService.loadPalletContainer(tenantId, { id: palCode }, opId);
    await expect(warehouseService.loadPalletContainer(tenantId, { id: palCode }, opId)).rejects.toMatchObject({
      statusCode: 409,
    });

    // Dispatch shipment -> exactly 3 SHIPMENT inventory_transactions (1 per pallet) and lot depleted to 0
    await warehouseService.dispatchShipmentOrder(tenantId, shipment.id);

    const txs = await db
      .select()
      .from(inventoryTransactions)
      .where(and(eq(inventoryTransactions.tenantId, tenantId), eq(inventoryTransactions.lotId, fgLot.id), eq(inventoryTransactions.type, "SHIPMENT")));
    expect(txs.length).toBe(3);
    expect(txs.reduce((sum, tx) => sum + Number(tx.quantity), 0)).toBe(90);

    const [afterLot] = await db.select().from(inventoryLots).where(eq(inventoryLots.id, fgLot.id));
    expect(Number(afterLot.currentQuantity)).toBe(0);
    expect(afterLot.status).toBe("DEPLETED");
  });
});
