import { randomUUID } from "node:crypto";
import { db, pool } from "../../config/database.js";
import { inventoryLots, inventoryTransactions, rawMaterialReservations } from "../../db/schema/warehouse.js";
import { lotGenealogies } from "../../db/schema/traceability.js";
import { eq, and, or, sql, asc, notInArray } from "drizzle-orm";
import {
  BusinessRuleError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/AppError.js";
import { isValidUuid, requireTenantId } from "../../shared/utils/tenantContext.js";
import { allocatedOnLot, parseLotAllocations, takeFromLot, totalAllocated, type LotAllocation } from "../../shared/utils/reservationAllocations.js";
import { assertLotNotHeldOrBlocked } from "../../shared/utils/foodSafetyGates.js";
import { logAuditTrail } from "../../middleware/auditContext.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

interface OwnLotReservation {
  held: number;
  rows: { id: string; allocations: LotAllocation[] }[];
}

/** Finds (and locks) what this order itself has reserved on a lot. The lot must already be locked. */
async function lockOwnReservationOnLot(
  tx: Tx,
  tenantId: string,
  orderId: string,
  lot: { id: string; skuId: string; reservedQuantity: string | null }
): Promise<OwnLotReservation> {
  const reservations = await tx
    .select()
    .from(rawMaterialReservations)
    .where(
      and(
        eq(rawMaterialReservations.tenantId, tenantId),
        eq(rawMaterialReservations.processingOrderId, orderId),
        eq(rawMaterialReservations.skuId, lot.skuId),
        notInArray(rawMaterialReservations.status, ["RELEASED", "CONSUMED"])
      )
    )
    .orderBy(asc(rawMaterialReservations.createdAt), asc(rawMaterialReservations.id))
    .for("update");
  const rows = reservations
    .map((r) => ({ id: r.id, allocations: parseLotAllocations(r.lotAllocations) || [] }))
    .filter((r) => allocatedOnLot(r.allocations, lot.id) > 0);
  const held = rows.reduce((sum, r) => sum + allocatedOnLot(r.allocations, lot.id), 0);
  return { held: Math.min(held, Number(lot.reservedQuantity || 0)), rows };
}

/** Uses up the order's own reservation first. Returns how much of `quantity` came from it. */
async function consumeOwnReservation(
  tx: Tx,
  tenantId: string,
  lotId: string,
  own: OwnLotReservation,
  quantity: number
): Promise<number> {
  let left = Math.min(own.held, quantity);
  let used = 0;
  for (const row of own.rows) {
    if (left <= 1e-9) break;
    const { allocations, taken } = takeFromLot(row.allocations, lotId, left);
    left -= taken;
    used += taken;
    await tx
      .update(rawMaterialReservations)
      .set({
        lotAllocations: allocations,
        remainingReservationQuantity: sql`GREATEST(0, ${rawMaterialReservations.remainingReservationQuantity} - ${taken}::numeric)`,
        ...(totalAllocated(allocations) <= 0 ? { status: "CONSUMED" } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(rawMaterialReservations.id, row.id), eq(rawMaterialReservations.tenantId, tenantId)));
  }
  return used;
}

export interface VerifyPackagingSetupInput {
  productionOrderId: string;
  skuId?: string;
  lineId?: string;
  packagingConfigId?: string;
  expectedPackSize: string;
  actualPackSize: string;
  expectedLabelCode: string;
  actualLabelCode: string;
  artworkVersion?: string;
  notes?: string;
}

export interface ExecutePackagingRunInput {
  packagingRunId?: string;
  productionOrderId: string;
  sourceWipLotId?: string;
  sourceWipLotNumber?: string;
  sourceWipConsumed?: number;
  packagingMaterialLotId?: string;
  packagingMaterialLotNumber?: string;
  packagingMaterialConsumed: number;
  outputCases: number;
  wasteCases?: number;
  outputUom?: string;
  finishedLotNumber?: string;
  batchId?: string;
  expiryDate?: string;
  notes?: string;
}

export class PackagingService {
  /**
   * R27: Verify Packaging Setup (Pack Size, Label Code & Artwork Version).
   * Blocks packaging start with 422 if actual pack size or label code does not match expected.
   */
  async verifyPackagingSetup(
    tenantId: string,
    plantId: string | undefined,
    input: VerifyPackagingSetupInput,
    userId?: string
  ) {
    const tId = requireTenantId(tenantId);
    const orderRef = String(input.productionOrderId || "").trim();
    if (!orderRef) throw new ValidationError("productionOrderId is required for packaging setup verification.");

    const expectedPackSize = String(input.expectedPackSize || "").trim();
    const actualPackSize = String(input.actualPackSize || "").trim();
    const expectedLabelCode = String(input.expectedLabelCode || "").trim();
    const actualLabelCode = String(input.actualLabelCode || "").trim();

    if (!expectedPackSize || !actualPackSize) {
      throw new ValidationError("Both expectedPackSize and actualPackSize are required for packaging verification.");
    }
    if (!expectedLabelCode || !actualLabelCode) {
      throw new ValidationError("Both expectedLabelCode and actualLabelCode are required for packaging verification.");
    }

    const orderRes = await pool.query(
      `SELECT id, order_number, sku_id, plant_id, line_id, order_type, status
         FROM public.production_orders
        WHERE tenant_id = $1::uuid AND (id::text = $2 OR order_number = $2)
        LIMIT 1`,
      [tId, orderRef]
    );
    const order = orderRes.rows[0];
    if (!order) {
      throw new NotFoundError("Production Order", `Production order '${orderRef}' not found.`);
    }

    if (actualPackSize.toLowerCase() !== expectedPackSize.toLowerCase()) {
      throw new BusinessRuleError(
        `Packaging setup blocked (R27): pack size mismatch — expected '${expectedPackSize}' but scanned/entered '${actualPackSize}'.`
      );
    }

    if (actualLabelCode.toLowerCase() !== expectedLabelCode.toLowerCase()) {
      throw new BusinessRuleError(
        `Packaging setup blocked (R27): label code mismatch — expected '${expectedLabelCode}' but scanned/entered '${actualLabelCode}'.`
      );
    }

    const resolvedPlantId = order.plant_id || (isValidUuid(plantId) ? plantId : null);
    if (!resolvedPlantId) throw new ValidationError("Valid plantId is required for packaging setup.");
    const resolvedSkuId = isValidUuid(input.skuId) ? input.skuId : order.sku_id;
    if (!resolvedSkuId) throw new ValidationError("Valid skuId is required for packaging setup.");
    const resolvedLineId = isValidUuid(input.lineId) ? input.lineId : order.line_id || null;

    const { rows } = await pool.query(
      `INSERT INTO public.packaging_runs (
         tenant_id, plant_id, production_order_id, line_id, sku_id, packaging_config_id,
         expected_pack_size, actual_pack_size, expected_label_code, actual_label_code,
         artwork_version, setup_verified, setup_verified_by, setup_verified_at,
         status, notes, created_by
       ) VALUES (
         $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
         $7, $8, $9, $10,
         $11, true, $12::uuid, NOW(),
         'SETUP_VERIFIED', $13, $12::uuid
       ) RETURNING *`,
      [
        tId,
        resolvedPlantId,
        order.id,
        resolvedLineId,
        resolvedSkuId,
        isValidUuid(input.packagingConfigId) ? input.packagingConfigId : null,
        expectedPackSize,
        actualPackSize,
        expectedLabelCode,
        actualLabelCode,
        input.artworkVersion || null,
        isValidUuid(userId) ? userId : null,
        input.notes || null,
      ]
    );

    await logAuditTrail({
      tenantId: tId,
      plantId: resolvedPlantId,
      userId: isValidUuid(userId) ? userId : undefined,
      action: "PACKAGING_SETUP_VERIFIED",
      entityType: "PackagingRun",
      entityId: rows[0].id,
      newValues: {
        productionOrderId: order.id,
        orderNumber: order.order_number,
        expectedPackSize,
        actualPackSize,
        expectedLabelCode,
        actualLabelCode,
        artworkVersion: input.artworkVersion || null,
      },
    });

    return {
      success: true,
      setupVerified: true,
      packagingRun: rows[0],
    };
  }

  /**
   * R27: Execute Packaging Run — requires verified setup, consumes packaging material (& optional WIP lot),
   * creates a QUARANTINED Finished Goods lot pending QA release, and writes multi-parent lot_genealogies.
   */
  async executePackagingRun(
    tenantId: string,
    plantId: string | undefined,
    input: ExecutePackagingRunInput,
    userId?: string
  ) {
    const tId = requireTenantId(tenantId);
    const orderRef = String(input.productionOrderId || "").trim();
    if (!orderRef) throw new ValidationError("productionOrderId is required.");

    const outputCases = Number(input.outputCases);
    const wasteCases = Number(input.wasteCases || 0);
    const pkgConsumed = Number(input.packagingMaterialConsumed);
    if (!Number.isFinite(outputCases) || outputCases <= 0) {
      throw new ValidationError("outputCases must be greater than zero.");
    }
    if (!Number.isFinite(wasteCases) || wasteCases < 0) {
      throw new ValidationError("wasteCases cannot be negative.");
    }
    if (!Number.isFinite(pkgConsumed) || pkgConsumed <= 0) {
      throw new ValidationError("packagingMaterialConsumed must be greater than zero.");
    }

    const pkgRef = String(input.packagingMaterialLotId || input.packagingMaterialLotNumber || "").trim();
    if (!pkgRef) {
      throw new ValidationError("packagingMaterialLotId or packagingMaterialLotNumber is required.");
    }

    const orderRes = await pool.query(
      `SELECT id, order_number, sku_id, plant_id, line_id
         FROM public.production_orders
        WHERE tenant_id = $1::uuid AND (id::text = $2 OR order_number = $2)
        LIMIT 1`,
      [tId, orderRef]
    );
    const order = orderRes.rows[0];
    if (!order) throw new NotFoundError("Production Order", `Production order '${orderRef}' not found.`);

    // Require verified packaging setup (R27 gate)
    const runRes = input.packagingRunId && isValidUuid(input.packagingRunId)
      ? await pool.query(
          `SELECT * FROM public.packaging_runs
            WHERE id = $1::uuid AND tenant_id = $2::uuid AND production_order_id = $3::uuid
            LIMIT 1`,
          [input.packagingRunId, tId, order.id]
        )
      : await pool.query(
          `SELECT * FROM public.packaging_runs
            WHERE tenant_id = $1::uuid AND production_order_id = $2::uuid AND setup_verified = true
            ORDER BY created_at DESC
            LIMIT 1`,
          [tId, order.id]
        );

    const run = runRes.rows[0];
    if (!run || !run.setup_verified) {
      throw new BusinessRuleError(
        `Packaging execution blocked (R27): verified packaging setup (label code & pack size check) is required before packaging order '${order.order_number}'.`
      );
    }

    return await db.transaction(async (tx) => {
      // Lock & validate packaging material lot (e.g., cartons)
      const [pkgLot] = await tx
        .select()
        .from(inventoryLots)
        .where(
          and(
            eq(inventoryLots.tenantId, tId),
            or(isValidUuid(pkgRef) ? eq(inventoryLots.id, pkgRef) : sql`1=0`, eq(inventoryLots.lotNumber, pkgRef))
          )
        )
        .for("update");
      if (!pkgLot) throw new NotFoundError("Packaging Material Lot", `Packaging lot '${pkgRef}' not found.`);

      await assertLotNotHeldOrBlocked(tId, { id: pkgLot.id, lotNumber: pkgLot.lotNumber, status: pkgLot.status }, "consume in packaging");

      // Stock this order reserved on the lot is available to it; stock reserved by other orders is not.
      const ownPkg = await lockOwnReservationOnLot(tx, tId, order.id, pkgLot);
      const pkgFree = Number(pkgLot.currentQuantity || 0) - Number(pkgLot.reservedQuantity || 0) + ownPkg.held;
      if (pkgConsumed > pkgFree + 1e-6) {
        throw new BusinessRuleError(
          `Insufficient packaging material in lot '${pkgLot.lotNumber}': requested ${pkgConsumed}, available ${pkgFree}.`
        );
      }

      // Optional source WIP lot lock & validation
      const wipRef = String(input.sourceWipLotId || input.sourceWipLotNumber || "").trim();
      let wipLot: any = null;
      let ownWip: OwnLotReservation = { held: 0, rows: [] };
      const wipConsumed = Number(input.sourceWipConsumed ?? (outputCases + wasteCases));
      if (wipRef) {
        const [foundWip] = await tx
          .select()
          .from(inventoryLots)
          .where(
            and(
              eq(inventoryLots.tenantId, tId),
              or(isValidUuid(wipRef) ? eq(inventoryLots.id, wipRef) : sql`1=0`, eq(inventoryLots.lotNumber, wipRef))
            )
          )
          .for("update");
        if (!foundWip) throw new NotFoundError("Source WIP Lot", `Source WIP lot '${wipRef}' not found.`);
        await assertLotNotHeldOrBlocked(tId, { id: foundWip.id, lotNumber: foundWip.lotNumber, status: foundWip.status }, "package into finished goods");
        ownWip = await lockOwnReservationOnLot(tx, tId, order.id, foundWip);
        const wipFree = Number(foundWip.currentQuantity || 0) - Number(foundWip.reservedQuantity || 0) + ownWip.held;
        if (wipConsumed > wipFree + 1e-6) {
          throw new BusinessRuleError(
            `Insufficient WIP quantity in lot '${foundWip.lotNumber}': requested ${wipConsumed}, available ${wipFree}.`
          );
        }
        wipLot = foundWip;
      }

      const resolvedPlantId = order.plant_id || pkgLot.plantId || (isValidUuid(plantId) ? plantId! : "");

      // 1. Deduct packaging material lot
      const nextPkgQty = Number((Number(pkgLot.currentQuantity) - pkgConsumed).toFixed(4));
      const pkgFromReservation = await consumeOwnReservation(tx, tId, pkgLot.id, ownPkg, pkgConsumed);
      await tx
        .update(inventoryLots)
        .set({
          currentQuantity: nextPkgQty.toFixed(4),
          reservedQuantity: Math.max(0, Number(pkgLot.reservedQuantity || 0) - pkgFromReservation).toFixed(4),
          status: nextPkgQty <= 0 ? "DEPLETED" : pkgLot.status,
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryLots.id, pkgLot.id), eq(inventoryLots.tenantId, tId)));

      await tx.insert(inventoryTransactions).values({
        tenantId: tId,
        plantId: resolvedPlantId,
        lotId: pkgLot.id,
        skuId: pkgLot.skuId,
        type: "CONSUMPTION",
        quantity: pkgConsumed.toFixed(4),
        uom: pkgLot.uom,
        previousQuantity: String(pkgLot.currentQuantity),
        remainingQuantity: nextPkgQty.toFixed(4),
        referenceType: "PACKAGING_RUN",
        referenceId: `PKG:${run.id}:MAT`,
        notes: `Consumed ${pkgConsumed} ${pkgLot.uom} packaging material for order ${order.order_number}`,
        performedBy: isValidUuid(userId) ? userId : null,
      });

      // 2. Deduct source WIP lot if provided
      if (wipLot) {
        const nextWipQty = Number((Number(wipLot.currentQuantity) - wipConsumed).toFixed(4));
        const wipFromReservation = await consumeOwnReservation(tx, tId, wipLot.id, ownWip, wipConsumed);
        await tx
          .update(inventoryLots)
          .set({
            currentQuantity: nextWipQty.toFixed(4),
            reservedQuantity: Math.max(0, Number(wipLot.reservedQuantity || 0) - wipFromReservation).toFixed(4),
            status: nextWipQty <= 0 ? "DEPLETED" : wipLot.status,
            updatedAt: new Date(),
          })
          .where(and(eq(inventoryLots.id, wipLot.id), eq(inventoryLots.tenantId, tId)));

        await tx.insert(inventoryTransactions).values({
          tenantId: tId,
          plantId: resolvedPlantId,
          lotId: wipLot.id,
          skuId: wipLot.skuId,
          type: "CONSUMPTION",
          quantity: wipConsumed.toFixed(4),
          uom: wipLot.uom,
          previousQuantity: String(wipLot.currentQuantity),
          remainingQuantity: nextWipQty.toFixed(4),
          referenceType: "PACKAGING_RUN",
          referenceId: `PKG:${run.id}:WIP`,
          notes: `Packaged ${wipConsumed} ${wipLot.uom} from WIP lot ${wipLot.lotNumber} for order ${order.order_number}`,
          performedBy: isValidUuid(userId) ? userId : null,
        });
      }

      // 3. Create Finished Goods lot (QUARANTINED pending QA release)
      const fgLotNumber = String(
        input.finishedLotNumber || `LOT-FG-${order.order_number}-${randomUUID().slice(0, 4).toUpperCase()}`
      ).trim();
      const outputUom = String(input.outputUom || "Cases").trim();

      const [fgLot] = await tx
        .insert(inventoryLots)
        .values({
          tenantId: tId,
          plantId: resolvedPlantId,
          skuId: order.sku_id,
          lotNumber: fgLotNumber,
          lotType: "FINISHED_GOOD",
          supplierName: "Internal Packaging",
          initialQuantity: outputCases.toFixed(4),
          currentQuantity: outputCases.toFixed(4),
          reservedQuantity: "0.0000",
          uom: outputUom,
          mfgDate: new Date(),
          expiryDate: input.expiryDate ? new Date(input.expiryDate) : new Date(Date.now() + 90 * 86400000),
          status: "QUARANTINED",
        })
        .returning();

      await tx.insert(inventoryTransactions).values({
        tenantId: tId,
        plantId: resolvedPlantId,
        lotId: fgLot.id,
        skuId: order.sku_id,
        type: "PRODUCTION_OUTPUT",
        quantity: outputCases.toFixed(4),
        uom: outputUom,
        previousQuantity: "0.0000",
        remainingQuantity: outputCases.toFixed(4),
        referenceType: "PACKAGING_RUN",
        referenceId: `PKG:${run.id}:FG`,
        notes: `Packaged ${outputCases} ${outputUom} FG lot ${fgLotNumber} (waste: ${wasteCases})`,
        performedBy: isValidUuid(userId) ? userId : null,
      });

      // 4. Write multi-parent lot_genealogies (packaging lot + WIP lot -> FG lot)
      await tx.insert(lotGenealogies).values({
        tenantId: tId,
        parentLotId: pkgLot.id,
        childLotId: fgLot.id,
        batchId: isValidUuid(input.batchId) ? input.batchId : null,
        quantityUsed: pkgConsumed.toFixed(4),
        uom: pkgLot.uom,
      });

      if (wipLot) {
        await tx.insert(lotGenealogies).values({
          tenantId: tId,
          parentLotId: wipLot.id,
          childLotId: fgLot.id,
          batchId: isValidUuid(input.batchId) ? input.batchId : null,
          quantityUsed: wipConsumed.toFixed(4),
          uom: wipLot.uom,
        });
      }

      // 5. Update packaging_runs record
      await tx.execute(sql`
        UPDATE public.packaging_runs
           SET source_wip_lot_id = ${wipLot ? wipLot.id : null}::uuid,
               packaging_material_lot_id = ${pkgLot.id}::uuid,
               packaging_material_consumed = ${pkgConsumed.toFixed(4)}::numeric,
               output_cases = ${outputCases.toFixed(4)}::numeric,
               waste_cases = ${wasteCases.toFixed(4)}::numeric,
               finished_lot_id = ${fgLot.id}::uuid,
               finished_lot_number = ${fgLotNumber},
               status = 'COMPLETED',
               notes = COALESCE(${input.notes || null}, notes),
               updated_at = NOW()
         WHERE id = ${run.id}::uuid AND tenant_id = ${tId}::uuid
      `);

      await logAuditTrail({
        tenantId: tId,
        plantId: resolvedPlantId,
        userId: isValidUuid(userId) ? userId : undefined,
        action: "PACKAGING_RUN_EXECUTED",
        entityType: "PackagingRun",
        entityId: run.id,
        newValues: {
          orderNumber: order.order_number,
          finishedLotNumber: fgLotNumber,
          outputCases,
          wasteCases,
          packagingLotNumber: pkgLot.lotNumber,
          packagingMaterialConsumed: pkgConsumed,
          sourceWipLotNumber: wipLot?.lotNumber || null,
        },
      });

      return {
        success: true,
        executionImplemented: true,
        packagingRunId: run.id,
        orderId: order.id,
        orderNumber: order.order_number,
        finishedLot: fgLot,
        packagingMaterialRemaining: nextPkgQty,
        outputCases,
        wasteCases,
        genealogyParentsLinked: wipLot ? 2 : 1,
      };
    });
  }

  async listPackagingRuns(tenantId: string, productionOrderId?: string) {
    const tId = requireTenantId(tenantId);
    const { rows } = productionOrderId && isValidUuid(productionOrderId)
      ? await pool.query(
          `SELECT * FROM public.packaging_runs
            WHERE tenant_id = $1::uuid AND production_order_id = $2::uuid
            ORDER BY created_at DESC`,
          [tId, productionOrderId]
        )
      : await pool.query(
          `SELECT * FROM public.packaging_runs
            WHERE tenant_id = $1::uuid
            ORDER BY created_at DESC LIMIT 100`,
          [tId]
        );
    return rows;
  }
}

export const packagingService = new PackagingService();
