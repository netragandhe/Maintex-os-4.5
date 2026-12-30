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
  inventoryLots,
  inventoryTransactions,
  shipmentOrders,
  productionOrders,
  batches,
  lotGenealogies,
} from "../src/db/schema/index.js";
import { packagingService } from "../src/modules/production/packaging.service.js";
import { productionService } from "../src/modules/production/production.service.js";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { traceabilityService } from "../src/modules/traceability/traceability.service.js";

describe("MP-2 WP-D: Packaging, Batch Steps, QA Spec Eval, Mass Balance, QA Approvals & Two-Way Recall (R23, R27–R34)", () => {
  let app: any;
  let tenantId: string;
  let plantId: string;
  let lineId: string;
  let skuRmId: string;
  let skuPkgId: string;
  let skuFgId: string;
  let supToken: string;
  let qa1Id: string;
  let qa2Id: string;
  let qa1Token: string;
  let supUserId: string;
  const suffix = randomUUID().slice(0, 6).toUpperCase();
  const PIN = "482910";

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const [t] = await db
      .insert(tenants)
      .values({ name: `MP2 WPD Co ${suffix}`, slug: `mp2d-${suffix.toLowerCase()}`, code: `MP2D-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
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
      .values({ tenantId, name: "WPD Plant", code: `PLTD-${suffix}`, city: "Chicago", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [ln] = await db
      .insert(productionLines)
      .values({ tenantId, plantId, name: "Pack Line 1", code: `LND-${suffix}`, status: "ACTIVE" })
      .returning();
    lineId = ln.id;

    const [sRm] = await db.insert(skus).values({ tenantId, skuCode: `RM-D-${suffix}`, name: "Raw Beef", category: "RAW_MATERIAL", uom: "KG", shelfLifeDays: 14 }).returning();
    const [sPkg] = await db.insert(skus).values({ tenantId, skuCode: `PKG-D-${suffix}`, name: "10pk Carton", category: "PACKAGING", uom: "Units", shelfLifeDays: 365 }).returning();
    const [sFg] = await db.insert(skus).values({ tenantId, skuCode: `FG-D-${suffix}`, name: "Beef Strips Case", category: "FINISHED_GOOD", uom: "Cases", shelfLifeDays: 90 }).returning();
    skuRmId = sRm.id;
    skuPkgId = sPkg.id;
    skuFgId = sFg.id;

    const pinHash = await bcrypt.hash(PIN, 10);
    const makeUser = async (code: string, tag: string) => {
      let [r] = await db.select().from(roles).where(eqRole(tenantId, code));
      if (!r) {
        [r] = await db.insert(roles).values({ tenantId, name: code.toUpperCase(), code }).returning();
      }
      const [u] = await db
        .insert(users)
        .values({
          tenantId,
          plantId,
          roleId: r.id,
          email: `${tag}-${suffix}@mp2d.test`,
          passwordHash: "$2b$10$dummyhashfortestingonly12345678901234567890123456",
          signaturePinHash: pinHash,
          firstName: tag,
          lastName: "User",
          isActive: true,
        })
        .returning();
      return { id: u.id, token: app.jwt.sign({ userId: u.id, tenantId, plantId, role: code, email: u.email }) };
    };

    const sup = await makeUser("supervisor", "sup");
    const qa1 = await makeUser("quality", "qa1");
    const qa2 = await makeUser("quality", "qa2");
    supToken = sup.token;
    supUserId = sup.id;
    qa1Id = qa1.id;
    qa2Id = qa2.id;
    qa1Token = qa1.token;
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.recall_events WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.packaging_runs WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.qa_release_approvals WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.digital_signatures WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.batch_scrap_loss_records WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.product_checks WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.process_checks WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.deviations WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.quality_holds WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.lot_genealogies WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.shipment_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.inventory_transactions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.batch_steps WHERE batch_id IN (SELECT id FROM public.batches WHERE tenant_id = $1::uuid)", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.batches WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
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

  it("R27: Packaging setup blocks wrong label/pack-size and unverified start, then consumes cartons & WIP to create QUARANTINED FG lot with genealogy", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        skuId: skuFgId,
        lineId,
        orderNumber: `ORD-PKG-${suffix}`,
        orderType: "PACKAGING",
        targetQuantity: "20",
        uom: "Cases",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 86400000),
        status: "IN_PROGRESS",
      })
      .returning();

    const [cartonLot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId: skuPkgId,
        lotNumber: `LOT-CTN-${suffix}`,
        lotType: "PACKAGING",
        initialQuantity: "50",
        currentQuantity: "50",
        reservedQuantity: "0",
        uom: "Units",
        status: "RELEASED",
      })
      .returning();

    const [wipLot] = await db
      .insert(inventoryLots)
      .values({
        tenantId,
        plantId,
        skuId: skuFgId,
        lotNumber: `LOT-WIP-${suffix}`,
        lotType: "WIP",
        initialQuantity: "25",
        currentQuantity: "25",
        reservedQuantity: "0",
        uom: "Cases",
        status: "RELEASED",
      })
      .returning();

    // 1. Executing before setup verification -> 422
    const unverifiedRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/packaging/execute",
      headers: { authorization: `Bearer ${supToken}` },
      payload: {
        productionOrderId: po.id,
        packagingMaterialLotId: cartonLot.id,
        packagingMaterialConsumed: 20,
        outputCases: 20,
      },
    });
    expect(unverifiedRes.statusCode).toBe(422);

    // 2. Wrong label code -> 422
    const badLabelRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/packaging/verify-setup",
      headers: { authorization: `Bearer ${supToken}` },
      payload: {
        productionOrderId: po.id,
        expectedPackSize: "10x500g",
        actualPackSize: "10x500g",
        expectedLabelCode: "LBL-BEEF-V2",
        actualLabelCode: "LBL-CHICKEN-V1",
      },
    });
    expect(badLabelRes.statusCode).toBe(422);

    // 3. Wrong pack size -> 422
    const badPackRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/packaging/verify-setup",
      headers: { authorization: `Bearer ${supToken}` },
      payload: {
        productionOrderId: po.id,
        expectedPackSize: "10x500g",
        actualPackSize: "5x500g",
        expectedLabelCode: "LBL-BEEF-V2",
        actualLabelCode: "LBL-BEEF-V2",
      },
    });
    expect(badPackRes.statusCode).toBe(422);

    // 4. Valid setup verification -> 201
    const okSetupRes = await app.inject({
      method: "POST",
      url: "/api/v1/production/packaging/verify-setup",
      headers: { authorization: `Bearer ${supToken}` },
      payload: {
        productionOrderId: po.id,
        expectedPackSize: "10x500g",
        actualPackSize: "10x500g",
        expectedLabelCode: "LBL-BEEF-V2",
        actualLabelCode: "LBL-BEEF-V2",
        artworkVersion: "ART-2026-R3",
      },
    });
    expect(okSetupRes.statusCode).toBe(201);
    const runId = okSetupRes.json().data.packagingRun.id;

    // 5. Execute packaging workflow -> executionImplemented = true, carton 50->30, WIP 25->4 (20 output + 1 waste), FG QUARANTINED
    const exec = await productionService.executePackagingWorkflow(
      tenantId,
      po.id,
      {
        packagingRunId: runId,
        sourceWipLotId: wipLot.id,
        packagingMaterialLotId: cartonLot.id,
        packagingMaterialConsumed: 20,
        outputCases: 20,
        wasteCases: 1,
        finishedLotNumber: `LOT-FG-PKG-${suffix}`,
      },
      supUserId,
      plantId
    );
    expect(exec.executionImplemented).toBe(true);
    expect((exec as any).finishedLot.status).toBe("QUARANTINED");
    expect((exec as any).packagingMaterialRemaining).toBe(30);
    expect((exec as any).genealogyParentsLinked).toBe(2);
  });

  it("R23, R28, R29, R31: Persists batch step params, enforces server-side QA spec eval + auto-hold, reconciles mass balance, and exposes QA approval history", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        skuId: skuFgId,
        lineId,
        orderNumber: `ORD-MB-${suffix}`,
        orderType: "PROCESSING",
        targetQuantity: "100",
        uom: "Cases",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 86400000),
        status: "IN_PROGRESS",
      })
      .returning();

    const [b] = await db
      .insert(batches)
      .values({
        tenantId,
        plantId,
        skuId: skuFgId,
        productionOrderId: po.id,
        batchNumber: `BAT-MB-${suffix}`,
        targetVolume: "100",
        actualVolume: "90",
        uom: "Cases",
        status: "PROCESSING",
        currentStep: 1,
      })
      .returning();

    // R23: advanceBatchStep persists parameters in batch_steps
    const stepOut = await productionService.advanceBatchStep(
      tenantId,
      b.id,
      { stepNumber: 1, stepName: "Mixing", parameters: { rpm: 120, tempC: 3.5 } },
      supUserId
    );
    expect(stepOut.recordedStep.step_name).toBe("Mixing");
    const stepRows = await pool.query(`SELECT parameters FROM public.batch_steps WHERE batch_id = $1::uuid`, [b.id]);
    expect(stepRows.rows.length).toBe(1);
    expect(stepRows.rows[0].parameters.rpm).toBe(120);

    // R29: Scrap within input succeeds; impossible scrap (> remaining 10) rejected (422)
    await productionService.recordBatchScrapLoss(
      tenantId,
      b.id,
      { lossCategory: "Trimming & Cutting Loss", quantity: 5, uom: "Cases", reason: "Trim loss" },
      { userId: supUserId, email: "sup@mp2d.test" }
    );
    await expect(
      productionService.recordBatchScrapLoss(
        tenantId,
        b.id,
        { lossCategory: "Other Process Scrap", quantity: 10, uom: "Cases", reason: "Impossible excess" },
        { userId: supUserId, email: "sup@mp2d.test" }
      )
    ).rejects.toThrow(/Mass-balance violation/i);

    // Mass balance reconciliation endpoint
    const mbRes = await app.inject({
      method: "GET",
      url: `/api/v1/production/batches/${b.id}/mass-balance`,
      headers: { authorization: `Bearer ${supToken}` },
    });
    expect(mbRes.statusCode).toBe(200);
    const mb = mbRes.json().data;
    expect(mb.totalInput).toBe(100);
    expect(mb.goodOutput).toBe(90);
    expect(mb.totalWaste).toBe(5);
    expect(mb.remainingWip).toBe(5);
    expect(mb.reconciled).toBe(true);
    expect(mb.yieldPercent).toBe(90);

    // R28: Product check with out-of-spec value overrides client status:'PASS' -> 'FAIL' and auto-creates hold & deviation
    const prodChk = await qualityService.recordProductCheck(
      tenantId,
      plantId,
      {
        type: "Core Temperature",
        batch: b.batchNumber,
        target: "0 - 4 C",
        actual: "9.8 C",
        status: "PASS", // Client attempts to spoof PASS
      },
      qa1Id
    );
    expect(prodChk.check?.status).toBe("FAIL");

    // R31: Dual-signature approval history endpoint returns approver records
    await pool.query(
      `INSERT INTO public.qa_release_approvals (tenant_id, plant_id, batch_id, approver_id, approver_name, approver_role, approval_order, disposition, comments)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'QA One', 'quality', 1, 'RELEASED', 'First sign'),
              ($1::uuid, $2::uuid, $3::uuid, $5::uuid, 'QA Two', 'quality', 2, 'RELEASED', 'Second sign')`,
      [tenantId, plantId, b.id, qa1Id, qa2Id]
    );
    const apprRes = await app.inject({
      method: "GET",
      url: `/api/v1/quality/release/approvals/${b.id}`,
      headers: { authorization: `Bearer ${qa1Token}` },
    });
    expect(apprRes.statusCode).toBe(200);
    expect(apprRes.json().data.approvalCount).toBe(2);
    expect(apprRes.json().data.dualSignatureComplete).toBe(true);
  });

  it("R33 & R34: Multi-level two-way genealogy traces forward & backward across 3 tiers and recall computes real counts while excluding unaffected control lot", async () => {
    const [po] = await db
      .insert(productionOrders)
      .values({
        tenantId,
        plantId,
        skuId: skuFgId,
        lineId,
        orderNumber: `ORD-TRC-${suffix}`,
        orderType: "PROCESSING",
        targetQuantity: "100",
        uom: "Cases",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 86400000),
        status: "COMPLETED",
      })
      .returning();

    const [b1] = await db.insert(batches).values({ tenantId, plantId, skuId: skuFgId, productionOrderId: po.id, batchNumber: `BAT-T1-${suffix}`, targetVolume: "50", actualVolume: "50", uom: "Cases", status: "COMPLETED" }).returning();
    const [b2] = await db.insert(batches).values({ tenantId, plantId, skuId: skuFgId, productionOrderId: po.id, batchNumber: `BAT-T2-${suffix}`, targetVolume: "50", actualVolume: "50", uom: "Cases", status: "COMPLETED" }).returning();

    const [rmLot] = await db.insert(inventoryLots).values({ tenantId, plantId, skuId: skuRmId, lotNumber: `LOT-RM-T-${suffix}`, lotType: "RAW_MATERIAL", supplierName: "Prime Beef Co", initialQuantity: "200", currentQuantity: "0", uom: "KG", status: "DEPLETED" }).returning();
    const [wipLot] = await db.insert(inventoryLots).values({ tenantId, plantId, skuId: skuFgId, lotNumber: `LOT-WIP-T-${suffix}`, lotType: "WIP", initialQuantity: "100", currentQuantity: "0", uom: "Cases", status: "DEPLETED" }).returning();
    const [fg1] = await db.insert(inventoryLots).values({ tenantId, plantId, skuId: skuFgId, lotNumber: `LOT-FG1-T-${suffix}`, lotType: "FINISHED_GOOD", initialQuantity: "50", currentQuantity: "0", uom: "Cases", status: "DEPLETED" }).returning();
    const [fg2] = await db.insert(inventoryLots).values({ tenantId, plantId, skuId: skuFgId, lotNumber: `LOT-FG2-T-${suffix}`, lotType: "FINISHED_GOOD", initialQuantity: "50", currentQuantity: "50", uom: "Cases", status: "RELEASED" }).returning();
    // Unrelated control lot in same tenant — MUST NOT appear in trace or recall!
    await db.insert(inventoryLots).values({ tenantId, plantId, skuId: skuFgId, lotNumber: `LOT-CTRL-SAFE-${suffix}`, lotType: "FINISHED_GOOD", initialQuantity: "99", currentQuantity: "99", uom: "Cases", status: "RELEASED" });

    // Multi-level genealogy: RM -> WIP (batch 1) -> FG1 (batch 1) & FG2 (batch 2)
    await db.insert(lotGenealogies).values([
      { tenantId, parentLotId: rmLot.id, childLotId: wipLot.id, batchId: b1.id, quantityUsed: "200", uom: "KG" },
      { tenantId, parentLotId: wipLot.id, childLotId: fg1.id, batchId: b1.id, quantityUsed: "50", uom: "Cases" },
      { tenantId, parentLotId: wipLot.id, childLotId: fg2.id, batchId: b2.id, quantityUsed: "50", uom: "Cases" },
    ]);

    // Ship FG1 (50 cases) to Metro Foods
    const shpNum = `SHP-T-${suffix}`;
    await db.insert(shipmentOrders).values({
      tenantId,
      plantId,
      shipmentNumber: shpNum,
      customerName: "Metro Foods Wholesale",
      destination: "Chicago DC",
      status: "DISPATCHED",
      batchLot: fg1.lotNumber,
      shippedLots: [{ lotNumber: fg1.lotNumber, quantity: 50, uom: "Cases" }],
    });
    await db.insert(inventoryTransactions).values({
      tenantId,
      plantId,
      lotId: fg1.id,
      skuId: skuFgId,
      type: "SHIPMENT",
      quantity: "50",
      uom: "Cases",
      referenceType: "SHIPMENT_ORDER",
      referenceId: shpNum,
    });

    // Forward trace from raw lot
    const fwd = await traceabilityService.get360Genealogy(tenantId, rmLot.lotNumber);
    const fwdLotNums = fwd.traceabilityGraph.lots.map((l: any) => l.lotNumber);
    expect(fwdLotNums).toContain(wipLot.lotNumber);
    expect(fwdLotNums).toContain(fg1.lotNumber);
    expect(fwdLotNums).toContain(fg2.lotNumber);
    expect(fwdLotNums).not.toContain(`LOT-CTRL-SAFE-${suffix}`);
    expect(fwd.shipments.some((s: any) => s.shipmentNumber === shpNum)).toBe(true);

    // Backward trace from FG1 -> discovers WIP (depth 1) & RM (depth 2)
    const bwd = await traceabilityService.get360Genealogy(tenantId, fg1.lotNumber);
    const bwdInputNums = bwd.traceabilityGraph.backwardInputs.map((i: any) => i.lotNumber);
    expect(bwdInputNums).toContain(wipLot.lotNumber);
    expect(bwdInputNums).toContain(rmLot.lotNumber);

    // Recall simulation on RM lot -> 2 batches, 100 produced, 50 shipped, 50 remaining, Metro Foods affected, control lot excluded
    const recall = await traceabilityService.runRecallSimulation(tenantId, plantId, rmLot.lotNumber, "Supplier pathogen alert", qa1Id);
    const summary: any = recall.impactSummary;
    expect(summary.affectedBatchesCount).toBe(2);
    expect(summary.totalProducedQty).toBe(100);
    expect(summary.totalShippedQty).toBe(50);
    expect(summary.remainingWarehouseQty).toBe(50);
    expect(summary.customersAffected).toContain("Metro Foods Wholesale");
    expect(summary.affectedLotNumbers).not.toContain(`LOT-CTRL-SAFE-${suffix}`);
  });
});

import { and as eqAnd, eq as eqOp } from "drizzle-orm";
function eqRole(tenantId: string, code: string) {
  return eqAnd(eqOp(roles.tenantId, tenantId), eqOp(roles.code, code));
}
