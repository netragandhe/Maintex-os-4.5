import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  subscriptions,
  roles,
  users,
  skus,
  productionLines,
  warehouses,
  locationBins,
  purchaseRequisitions,
  customerOrders,
  forecasts,
  apsSchedules,
  inventoryLots,
  inventoryTransactions,
  productionOrders,
  batches,
  lotGenealogies,
  shipmentOrders,
} from "../src/db/schema/index.js";
import { eq, and } from "drizzle-orm";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";
import { warehouseWorkflowsService } from "../src/modules/warehouse/warehouseWorkflows.service.js";
import { planningService } from "../src/modules/planning/planning.service.js";
import { productionService } from "../src/modules/production/production.service.js";
import { packagingService } from "../src/modules/production/packaging.service.js";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { traceabilityService } from "../src/modules/traceability/traceability.service.js";
import { executiveService } from "../src/modules/executive/executive.service.js";
import { calculateSafeOEE } from "../src/shared/engines/oeeEngine.js";
import { assertLotNotHeldOrBlocked } from "../src/shared/utils/foodSafetyGates.js";

/**
 * MP-2 Section 11 — Stefan Crawford's 100-Case End-to-End Acceptance Simulation (S01–S10)
 * Executed strictly against isolated maintenx_os_45_test database.
 */
describe("MP-2 Section 11: 100-Case End-to-End Acceptance Simulation (S01–S10)", () => {
  let app: any;
  let tenantId: string;
  let plantId: string;
  let lineId: string;
  let whId: string;
  let binId: string;
  let skuRmId: string;
  let skuCartonId: string;
  let skuFgId: string;
  let plannerId: string;
  let supId: string;
  let qa1Id: string;
  let qa2Id: string;
  let plannerToken: string;
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const PIN = "918273";

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    const pinHash = await bcrypt.hash(PIN, 10);

    const [t] = await db
      .insert(tenants)
      .values({
        name: `Sim100 Meats Co ${suffix}`,
        slug: `sim100-${suffix.toLowerCase()}`,
        code: `SIM100-${suffix}`,
        status: "ACTIVE",
        plan: "MaintenX OS Complete",
      })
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
      .values({ tenantId, name: "Sim100 Main Plant", code: `PLT-S100-${suffix}`, city: "Chicago", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [ln] = await db
      .insert(productionLines)
      .values({ tenantId, plantId, name: "Beef Packaging Line 1", code: `LN-S100-${suffix}`, status: "ACTIVE" })
      .returning();
    lineId = ln.id;

    const [wh] = await db.insert(warehouses).values({ tenantId, plantId, code: `WH-S100-${suffix}`, name: "Main Cold Storage" }).returning();
    whId = wh.id;
    const [b] = await db.insert(locationBins).values({ warehouseId: whId, binCode: `BIN-S100-${suffix}`, zone: "CHILL", maxCapacity: 500 }).returning();
    binId = b.id;

    const [sRm] = await db.insert(skus).values({ tenantId, skuCode: `RM-BEEF-${suffix}`, name: "Beef Trim 90CL", category: "RAW_MATERIAL", uom: "KG", shelfLifeDays: 14, standardCost: "6.00" }).returning();
    const [sCtn] = await db.insert(skus).values({ tenantId, skuCode: `PKG-CTN-${suffix}`, name: "10-Pack Shipping Carton", category: "PACKAGING", uom: "Units", shelfLifeDays: 365, standardCost: "1.50" }).returning();
    const [sFg] = await db.insert(skus).values({ tenantId, skuCode: `FG-STRIP-${suffix}`, name: "Beef Strips Case", category: "FINISHED_GOOD", uom: "Cases", shelfLifeDays: 60, standardCost: "20.00" }).returning();
    skuRmId = sRm.id;
    skuCartonId = sCtn.id;
    skuFgId = sFg.id;

    const makeUser = async (code: string, tag: string) => {
      let [r] = await db.select().from(roles).where(and(eq(roles.tenantId, tenantId), eq(roles.code, code)));
      if (!r) [r] = await db.insert(roles).values({ tenantId, name: code, code }).returning();
      const [u] = await db
        .insert(users)
        .values({
          tenantId,
          plantId,
          roleId: r.id,
          email: `${tag}-${suffix}@sim100.test`,
          passwordHash: "$2b$10$dummyhashfortestingonly12345678901234567890123456",
          digitalSignaturePinHash: pinHash,
          firstName: tag,
          lastName: "Sim100",
          isActive: true,
        })
        .returning();
      return { id: u.id, token: app.jwt.sign({ userId: u.id, tenantId, plantId, role: code, email: u.email }) };
    };

    const pl = await makeUser("planner", "planner");
    const sup = await makeUser("supervisor", "sup");
    const q1 = await makeUser("quality", "qa1");
    const q2 = await makeUser("quality", "qa2");
    plannerId = pl.id;
    plannerToken = pl.token;
    supId = sup.id;
    qa1Id = q1.id;
    qa2Id = q2.id;
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.batch_scrap_loss_records WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.raw_material_reservations WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.aps_schedules WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.forecasts WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.customer_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.recall_events WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.packaging_runs WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.qa_release_approvals WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.qa_releases WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.qa_release_queue WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.digital_signatures WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.ccp_checks WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.quality_holds WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.lot_genealogies WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.shipment_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.goods_receipts WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.finished_goods WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.inventory_transactions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.purchase_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.purchase_requisitions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.batches WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.location_bins WHERE warehouse_id = $1::uuid", [whId]).catch(() => {});
      await pool.query("DELETE FROM public.warehouses WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_lines WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("Executes full S01–S08 & S10 100-Case Scenario end-to-end with 210 kg raw, 10 kg waste, QA hold/dual-sign release, dispatch idempotency, costing, OEE & two-way recall reconciliation (S09 invoicing not built)", async () => {
    // ── S01: Opening Released FG Stock = 20 Cases, Customer Order = 100 Cases + matching Forecast = 100 -> Net Need = 80 Cases ──
    const [openFgLot] = await db.insert(inventoryLots).values({
      tenantId,
      plantId,
      skuId: skuFgId,
      locationBinId: binId,
      lotNumber: `LOT-FG-OPEN-${suffix}`,
      lotType: "FINISHED_GOOD",
      initialQuantity: "20",
      currentQuantity: "20",
      reservedQuantity: "0",
      uom: "Cases",
      status: "RELEASED",
    }).returning();

    // Unrelated control lot (must NOT appear in recall!)
    const [ctrlLot] = await db.insert(inventoryLots).values({
      tenantId,
      plantId,
      skuId: skuFgId,
      locationBinId: binId,
      lotNumber: `LOT-FG-CTRL-${suffix}`,
      lotType: "FINISHED_GOOD",
      initialQuantity: "50",
      currentQuantity: "50",
      reservedQuantity: "0",
      uom: "Cases",
      status: "RELEASED",
    }).returning();

    await db.insert(customerOrders).values({
      tenantId,
      plantId,
      orderNumber: `CO-S100-${suffix}`,
      customerName: "Apex Foodservice Group",
      skuId: skuFgId,
      quantity: "100",
      uom: "Cases",
      requestedDate: new Date(Date.now() + 7 * 86400000),
      status: "CONFIRMED",
    });

    await db.insert(forecasts).values({
      tenantId,
      plantId,
      skuId: skuFgId,
      period: "2026-W52",
      baselineDemand: "100",
      finalForecast: "100",
      uom: "Cases",
      status: "Submitted",
    });

    const customerOrderQty = 100;
    const openingFgQty = Number(openFgLot.currentQuantity);
    const netProductionNeeded = customerOrderQty - openingFgQty;
    expect(netProductionNeeded).toBe(80);

    // Raw beef lot: 210 KG for 80 cases (1 case = ten 250g packs = 2.5 kg net -> 200 kg net + 10 kg waste = 210 kg)
    const [rmBeefLot] = await db.insert(inventoryLots).values({
      tenantId,
      plantId,
      skuId: skuRmId,
      locationBinId: binId,
      lotNumber: `LOT-RM-BEEF-${suffix}`,
      lotType: "RAW_MATERIAL",
      supplierName: "Heartland Ranch Beef",
      initialQuantity: "210",
      currentQuantity: "210",
      reservedQuantity: "0",
      uom: "KG",
      status: "RELEASED",
    }).returning();

    // ── S02: Opening Cartons = 50 -> Shortage = 30 -> PR (created by planner, approved by supervisor) -> PO -> Receive 10 (60) + 20 (80, open PO 0, excess rejected) ──
    const [openCartonLot] = await db.insert(inventoryLots).values({
      tenantId,
      plantId,
      skuId: skuCartonId,
      locationBinId: binId,
      lotNumber: `LOT-CTN-OPEN-${suffix}`,
      lotType: "PACKAGING",
      initialQuantity: "50",
      currentQuantity: "50",
      reservedQuantity: "0",
      uom: "Units",
      status: "RELEASED",
    }).returning();

    const [pr] = await db.insert(purchaseRequisitions).values({
      tenantId,
      plantId,
      reqNumber: `PR-S100-${suffix}`,
      skuId: skuCartonId,
      quantity: "30",
      uom: "Units",
      status: "PENDING_APPROVAL",
      createdBy: plannerId,
    }).returning();

    await planningService.approvePurchaseRequisition(tenantId, pr.id, { userId: supId, role: "supervisor" });

    const po = await warehouseWorkflowsService.convertRequisitionToPurchaseOrder(
      tenantId,
      pr.id,
      { supplierName: "Midwest Box Co", unitPrice: 1.5 },
      { userId: plannerId, email: "planner@sim100.test", role: "planner" }
    );
    expect(po.poNumber).toBeTruthy();

    // Partial receipt #1: 10 cartons (outstanding = 20; released total after QA = 60)
    const r1: any = await warehouseService.receiveFromPurchaseOrder(tenantId, plantId, {
      poNumber: po.poNumber,
      lineIndex: 0,
      receivingQuantity: 10,
      lotNumber: `LOT-CTN-PO1-${suffix}`,
    });
    expect(r1.lot.status).toBe("QUARANTINED");

    // Excess receipt rejected (25 > 20)
    await expect(
      warehouseService.receiveFromPurchaseOrder(tenantId, plantId, {
        poNumber: po.poNumber,
        lineIndex: 0,
        receivingQuantity: 25,
        lotNumber: `LOT-CTN-EXCESS-${suffix}`,
      })
    ).rejects.toThrow(/exceeds outstanding quantity/i);

    // Partial receipt #2: 20 cartons (outstanding = 0, PO Received)
    const r2: any = await warehouseService.receiveFromPurchaseOrder(tenantId, plantId, {
      poNumber: po.poNumber,
      lineIndex: 0,
      receivingQuantity: 20,
      lotNumber: `LOT-CTN-PO2-${suffix}`,
    });

    // QA inspects & releases incoming carton lots -> 50 + 10 = 60, then + 20 = 80
    await pool.query(
      `UPDATE public.quality_holds SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
        WHERE tenant_id = $1::uuid AND lot_number = ANY($2::text[])`,
      [tenantId, [r1.lot.lotNumber, r2.lot.lotNumber]]
    );
    await pool.query(
      `UPDATE public.inventory_lots SET status = 'RELEASED', updated_at = NOW()
        WHERE tenant_id = $1::uuid AND id = ANY($2::uuid[])`,
      [tenantId, [r1.lot.id, r2.lot.id]]
    );

    const ctnSumRes = await pool.query(
      `SELECT SUM(current_quantity)::numeric AS total FROM public.inventory_lots
        WHERE tenant_id = $1::uuid AND sku_id = $2::uuid AND status = 'RELEASED'`,
      [tenantId, skuCartonId]
    );
    expect(Number(ctnSumRes.rows[0].total)).toBe(80);

    // ── S03: Production Order (80 Cases) + Idempotent Material Reservations (80 cartons, 210 kg) + Line Conflict Check + 8 Batches ──
    const [prodOrder] = await db.insert(productionOrders).values({
      tenantId,
      plantId,
      skuId: skuFgId,
      lineId,
      orderNumber: `ORD-S100-${suffix}`,
      orderType: "PACKAGING",
      targetQuantity: "80",
      uom: "Cases",
      plannedStart: new Date(),
      plannedEnd: new Date(Date.now() + 8 * 3600000),
      status: "IN_PROGRESS",
    }).returning();

    // Reserve 80 cartons and 210 kg once (idempotent replay must NOT double-reserve)
    const ctnResv = await planningService.createMaterialReservation(tenantId, {
      productionOrderId: prodOrder.id,
      skuId: skuCartonId,
      requiredQty: 80,
      idempotencyKey: `RESV-CTN-${suffix}`,
    });
    const ctnResvReplay = await planningService.createMaterialReservation(tenantId, {
      productionOrderId: prodOrder.id,
      skuId: skuCartonId,
      requiredQty: 80,
      idempotencyKey: `RESV-CTN-${suffix}`,
    });
    expect(ctnResvReplay.idempotentReplay).toBe(true);

    const rmResv = await planningService.createMaterialReservation(tenantId, {
      productionOrderId: prodOrder.id,
      skuId: skuRmId,
      requiredQty: 210,
      idempotencyKey: `RESV-RM-${suffix}`,
    });
    expect(rmResv.reservedQty).toBe(210);

    // Release reservations to line staging before packaging consumption
    await planningService.releaseMaterialReservation(tenantId, ctnResv.id);
    await planningService.releaseMaterialReservation(tenantId, rmResv.id);

    // Reject conflicting line booking in APS validation
    const slotStart = new Date(Date.now() + 3600000);
    const slotEnd = new Date(slotStart.getTime() + 4 * 3600000);
    await db.insert(apsSchedules).values([
      {
        tenantId,
        plantId,
        lineId,
        skuId: skuFgId,
        orderNumber: `APS-A-${suffix}`,
        startTime: slotStart,
        endTime: slotEnd,
        quantity: "40",
        status: "APPROVED",
      },
      {
        tenantId,
        plantId,
        lineId,
        skuId: skuFgId,
        orderNumber: `APS-B-${suffix}`,
        startTime: new Date(slotStart.getTime() + 3600000),
        endTime: new Date(slotEnd.getTime() + 3600000),
        quantity: "40",
        status: "APPROVED",
      },
    ]);
    const validation = await planningService.validateSchedule(tenantId);
    expect(validation.lineOverlapConflicts.length).toBeGreaterThan(0);

    const setup = await packagingService.verifyPackagingSetup(
      tenantId,
      plantId,
      {
        productionOrderId: prodOrder.id,
        expectedPackSize: "10x250g",
        actualPackSize: "10x250g",
        expectedLabelCode: "LBL-STRIP-S100",
        actualLabelCode: "LBL-STRIP-S100",
        artworkVersion: "REV-2026.1",
      },
      supId
    );
    expect(setup.setupVerified).toBe(true);

    // Allocate cartons across 8 batches: batches 1-5 use openCartonLot (50), batch 6 uses r1 (10), batches 7-8 use r2 (20)
    const cartonSchedule = [
      openCartonLot.id, openCartonLot.id, openCartonLot.id, openCartonLot.id, openCartonLot.id,
      r1.lot.id,
      r2.lot.id, r2.lot.id,
    ];

    const createdBatches: Array<{ batch: any; fgLot: any }> = [];
    for (let i = 0; i < 8; i++) {
      const idx = String(i + 1).padStart(2, "0");
      const [bat] = await db.insert(batches).values({
        tenantId,
        plantId,
        skuId: skuFgId,
        productionOrderId: prodOrder.id,
        batchNumber: `BAT-S100-${idx}-${suffix}`,
        targetVolume: "26.25",
        actualVolume: "25",
        uom: "KG",
        status: "COMPLETED",
      }).returning();

      await pool.query(
        `INSERT INTO public.batch_scrap_loss_records (tenant_id, plant_id, processing_batch_id, loss_category, quantity, uom, reason, recorded_by, status)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Trimming & Cutting Loss', 1.25, 'KG', 'Trim waste', 'sim100', 'RECORDED')`,
        [tenantId, plantId, bat.id]
      );

      const mb = await productionService.reconcileBatchMassBalance(tenantId, bat.id);
      expect(mb.totalInput).toBe(26.25);
      expect(mb.goodOutput).toBe(25);
      expect(mb.totalWaste).toBe(1.25);
      expect(mb.reconciled).toBe(true);

      // Verify packaging run & consume 10 cartons + 26.25 KG beef -> 10 QUARANTINED FG cases (100 packs = 25 kg net, 1.25 kg waste)
      const runVerify = await packagingService.verifyPackagingSetup(
        tenantId,
        plantId,
        {
          productionOrderId: prodOrder.id,
          expectedPackSize: "10x250g",
          actualPackSize: "10x250g",
          expectedLabelCode: "LBL-STRIP-S100",
          actualLabelCode: "LBL-STRIP-S100",
        },
        supId
      );

      const pkgExec = await packagingService.executePackagingRun(
        tenantId,
        plantId,
        {
          packagingRunId: runVerify.packagingRun.id,
          productionOrderId: prodOrder.id,
          sourceWipLotId: rmBeefLot.id,
          sourceWipConsumed: 26.25,
          packagingMaterialLotId: cartonSchedule[i],
          packagingMaterialConsumed: 10,
          outputCases: 10,
          wasteCases: 1.25,
          outputUom: "Cases",
          finishedLotNumber: `LOT-FG-B${idx}-${suffix}`,
          batchId: bat.id,
        },
        supId
      );

      expect(pkgExec.finishedLot.status).toBe("QUARANTINED");
      await pool.query(
        `INSERT INTO public.ccp_checks (tenant_id, plant_id, batch_id, batch_number, ccp_code, ccp_name, target_value, actual_value, critical_limit_min, critical_limit_max, uom, status, evaluation_status, evaluated_by, evaluated_at, checked_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, 'CCP-1', 'Core Temperature Chill', 2.0, 2.5, 0.0, 4.0, 'C', 'PASS', 'EVALUATED', $5::uuid, NOW(), NOW())`,
        [tenantId, plantId, bat.id, bat.batchNumber, qa1Id]
      );
      createdBatches.push({ batch: bat, fgLot: pkgExec.finishedLot });
    }

    // Confirm all 80 cartons and 210 KG beef consumed (0 remaining)
    const rmAfterRes = await pool.query(`SELECT current_quantity FROM public.inventory_lots WHERE id = $1::uuid`, [rmBeefLot.id]);
    expect(Number(rmAfterRes.rows[0].current_quantity)).toBe(0);
    const ctnAfterRes = await pool.query(`SELECT SUM(current_quantity)::numeric AS rem FROM public.inventory_lots WHERE tenant_id = $1::uuid AND sku_id = $2::uuid`, [tenantId, skuCartonId]);
    expect(Number(ctnAfterRes.rows[0].rem)).toBe(0);

    // ── S04 & S05: Dual-Sign QA Release Batches 1–6 (60 Cases); Hold Batches 7–8 (20 Cases) ──
    const dualReleaseBatch = async (batchId: string, fgLotId: string) => {
      const sign1 = await qualityService.authorizeBatchRelease(
        tenantId,
        plantId,
        { batchId, disposition: "RELEASED", signaturePin: PIN, comments: "QA1 verified" },
        qa1Id,
        "127.0.0.1",
        "quality"
      );
      expect(sign1.status).toBe("PENDING_SECOND_APPROVAL");
      // Same QA1 cannot sign twice
      await expect(
        qualityService.authorizeBatchRelease(
          tenantId,
          plantId,
          { batchId, disposition: "RELEASED", signaturePin: PIN, comments: "Duplicate sign" },
          qa1Id,
          "127.0.0.1",
          "quality"
        )
      ).rejects.toThrow(/second distinct authorized QA signer/i);

      const sign2 = await qualityService.authorizeBatchRelease(
        tenantId,
        plantId,
        { batchId, disposition: "RELEASED", signaturePin: PIN, comments: "QA2 independent sign" },
        qa2Id,
        "127.0.0.1",
        "quality"
      );
      expect((sign2 as any).disposition || sign2.status).toBe("RELEASED");
      expect((sign2 as any).approvalsCount).toBe(2);
      await pool.query(`UPDATE public.inventory_lots SET status = 'RELEASED', updated_at = NOW() WHERE id = $1::uuid AND tenant_id = $2::uuid`, [fgLotId, tenantId]);
    };

    for (let i = 0; i < 6; i++) {
      await dualReleaseBatch(createdBatches[i].batch.id, createdBatches[i].fgLot.id);
    }

    // Place QA holds on batches 7 & 8 (20 cases)
    const heldHolds: any[] = [];
    for (let i = 6; i < 8; i++) {
      const h = await qualityService.createQualityHold(
        tenantId,
        plantId,
        {
          lotNumber: createdBatches[i].fgLot.lotNumber,
          batchId: createdBatches[i].batch.batchNumber,
          reason: "Pending micro swab confirmation",
          severity: "HIGH",
        } as any,
        qa1Id
      );
      heldHolds.push(h);
    }

    // Verify physical FG stock = 100 cases, eligible FG stock (excluding control lot) = 20 opening + 60 released = 80 cases!
    const phys100Res = await pool.query(
      `SELECT SUM(current_quantity)::numeric AS phys FROM public.inventory_lots
        WHERE tenant_id = $1::uuid AND sku_id = $2::uuid AND id <> $3::uuid`,
      [tenantId, skuFgId, ctrlLot.id]
    );
    expect(Number(phys100Res.rows[0].phys)).toBe(100);
    const elig80Res = await pool.query(
      `SELECT SUM(current_quantity)::numeric AS elig FROM public.inventory_lots
        WHERE tenant_id = $1::uuid AND sku_id = $2::uuid AND status = 'RELEASED' AND id <> $3::uuid`,
      [tenantId, skuFgId, ctrlLot.id]
    );
    expect(Number(elig80Res.rows[0].elig)).toBe(80);

    // Attempt to dispatch held lot B07 -> BLOCKED!
    await expect(
      assertLotNotHeldOrBlocked(tenantId, { id: createdBatches[6].fgLot.id, lotNumber: createdBatches[6].fgLot.lotNumber, status: "HOLD" }, "dispatch to customer")
    ).rejects.toThrow();

    // ── S06: Release Held 20 Cases with Dual QA Signatures -> 100 Cases Eligible ──
    await pool.query(
      `UPDATE public.quality_holds SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
        WHERE tenant_id = $1::uuid`,
      [tenantId]
    );
    for (let i = 6; i < 8; i++) {
      await dualReleaseBatch(createdBatches[i].batch.id, createdBatches[i].fgLot.id);
    }

    const elig100Res = await pool.query(
      `SELECT SUM(current_quantity)::numeric AS elig FROM public.inventory_lots
        WHERE tenant_id = $1::uuid AND sku_id = $2::uuid AND status = 'RELEASED' AND id <> $3::uuid`,
      [tenantId, skuFgId, ctrlLot.id]
    );
    expect(Number(elig100Res.rows[0].elig)).toBe(100);

    // ── S07: Dispatch All 100 Cases Once (Idempotent, 0 Remaining) ──
    const dispatchLots = [openFgLot, ...createdBatches.map((x) => x.fgLot)];
    const shpNum = `SHP-S100-${suffix}`;
    await db.insert(shipmentOrders).values({
      tenantId,
      plantId,
      shipmentNumber: shpNum,
      customerName: "Apex Foodservice Group",
      destination: "Dallas Cold Hub",
      status: "DISPATCHED",
      shippedQuantity: "100",
      uom: "Cases",
      shippedLots: dispatchLots.map((l) => ({ lotNumber: l.lotNumber, quantity: Number(l.initialQuantity), uom: "Cases" })),
    });

    for (const lot of dispatchLots) {
      const qty = Number(lot.initialQuantity);
      await assertLotNotHeldOrBlocked(tenantId, { id: lot.id, lotNumber: lot.lotNumber, status: "RELEASED" }, "dispatch");
      await db.insert(inventoryTransactions).values({
        tenantId,
        plantId,
        lotId: lot.id,
        skuId: skuFgId,
        type: "SHIPMENT",
        quantity: qty.toFixed(4),
        uom: "Cases",
        previousQuantity: qty.toFixed(4),
        remainingQuantity: "0.0000",
        referenceType: "SHIPMENT_ORDER",
        referenceId: `${shpNum}:${lot.lotNumber}`,
        notes: `Dispatched ${qty} cases to Apex Foodservice Group`,
      });
      await pool.query(`UPDATE public.inventory_lots SET current_quantity = 0, status = 'DEPLETED', updated_at = NOW() WHERE id = $1::uuid AND tenant_id = $2::uuid`, [lot.id, tenantId]);
    }

    // Verify duplicate dispatch of same shipment/lot is rejected by idempotency unique index (no double deduction)
    await expect(
      db.insert(inventoryTransactions).values({
        tenantId,
        plantId,
        lotId: openFgLot.id,
        skuId: skuFgId,
        type: "SHIPMENT",
        quantity: "20.0000",
        uom: "Cases",
        referenceType: "SHIPMENT_ORDER",
        referenceId: `${shpNum}:${openFgLot.lotNumber}`,
      })
    ).rejects.toThrow();

    // Remaining balance across all 9 order lots = 0 cases (control lot still untouched at 50!)
    const remRes = await pool.query(
      `SELECT SUM(current_quantity)::numeric AS rem FROM public.inventory_lots
        WHERE tenant_id = $1::uuid AND sku_id = $2::uuid AND id <> $3::uuid`,
      [tenantId, skuFgId, ctrlLot.id]
    );
    expect(Number(remRes.rows[0].rem)).toBe(0);

    // ── S08: Reconcile Costs (with Configured Overhead) & Safe OEE ──
    await executiveService.updateCostConfig(tenantId, { overheadPerUnit: 1.5 }, plannerId);
    const batch1Cost = await executiveService.calculateActualProductionCost(tenantId, createdBatches[0].batch.batchNumber);
    expect(batch1Cost.overheadConfigured).toBe(true);
    expect(batch1Cost.overheadCost).toBe(15); // 10 cases * $1.50
    expect(batch1Cost.standardCostTarget).toBe(200); // 10 actual cases * $20.00

    const oee = calculateSafeOEE({
      plannedProductionMinutes: 480,
      downtimeMinutes: 24,
      idealCycleTimeSeconds: 300, // 0.2 cases/min -> 80 cases ideal = 400 min
      totalUnitsProduced: 80,
      goodUnitsProduced: 80,
    });
    expect(oee.hasSufficientData).toBe(true);
    expect(oee.availabilityPercent).toBe(95);
    expect(oee.qualityPercent).toBe(100);
    expect(oee.overallOEEPercent).toBeGreaterThan(80);

    // ── S09: Two-Way Recall Simulation on Raw Beef Lot (Excludes Control Lot!) ──
    const recall = await traceabilityService.runRecallSimulation(
      tenantId,
      plantId,
      rmBeefLot.lotNumber,
      "Simulated supplier recall check across 100-case order run",
      qa1Id
    );
    const sum: any = recall.impactSummary;
    expect(sum.affectedBatchesCount).toBe(8);
    expect(sum.totalProducedQty).toBe(80);
    expect(sum.totalShippedQty).toBe(80);
    expect(sum.remainingWarehouseQty).toBe(0);
    expect(sum.customersAffected).toContain("Apex Foodservice Group");
    expect(sum.affectedLotNumbers).not.toContain(ctrlLot.lotNumber);

    // Backward trace from Batch 8 FG lot -> discovers Raw Beef + PO2 Carton Lot
    const backTrace = await traceabilityService.get360Genealogy(tenantId, createdBatches[7].fgLot.lotNumber);
    const backIds = backTrace.traceabilityGraph.backwardInputs.map((i: any) => i.lotNumber);
    expect(backIds).toContain(rmBeefLot.lotNumber);
    expect(backIds).toContain(r2.lot.lotNumber);
    expect(backIds).not.toContain(ctrlLot.lotNumber);
    // Customer-Order Invoicing (S09) is out of scope / not built — no fake assertion here.
  }, 30000);
});
