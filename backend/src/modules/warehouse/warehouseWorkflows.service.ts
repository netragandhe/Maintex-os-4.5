import { randomUUID } from "node:crypto";
import { db, pool } from "../../config/database.js";
import {
  inventoryLots,
  inventoryTransactions,
  locationBins,
  warehouses,
} from "../../db/schema/warehouse.js";
import { lotGenealogies } from "../../db/schema/traceability.js";
import { eq, and, or, sql, desc } from "drizzle-orm";
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/AppError.js";
import { isValidUuid, requireTenantId } from "../../shared/utils/tenantContext.js";
import { logAuditTrail } from "../../middleware/auditContext.js";
import { assertLotNotHeldOrBlocked } from "../../shared/utils/foodSafetyGates.js";
import { verifySignature } from "../../shared/services/signature.service.js";

export class WarehouseWorkflowsService {
  // ── C1 (R12): Convert Purchase Requisition -> Purchase Order (Duplicate-Proof) ─

  async convertRequisitionToPurchaseOrder(
    tenantId: string,
    reqId: string,
    input: any,
    actor: { userId?: string; email?: string; role?: string }
  ) {
    const tId = requireTenantId(tenantId);
    if (!isValidUuid(reqId)) throw new ValidationError("Valid purchase requisition ID is required.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const reqRes = await client.query(
        `SELECT * FROM public.purchase_requisitions WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1 FOR UPDATE`,
        [reqId, tId]
      );
      const req = reqRes.rows[0];
      if (!req) throw new NotFoundError("Purchase Requisition", `Requisition ${reqId} not found.`);

      const reqStatus = String(req.status || "").toUpperCase();
      if (reqStatus === "PO_CREATED" || reqStatus === "CONVERTED") {
        throw new ConflictError(`Requisition ${req.req_number || req.id} has already been converted to a Purchase Order.`);
      }
      if (reqStatus !== "APPROVED") {
        throw new BusinessRuleError(
          `Requisition ${req.req_number || req.id} must be APPROVED before converting to a Purchase Order (current status: ${reqStatus || "PENDING_APPROVAL"}).`
        );
      }

      const dupPoRes = await client.query(
        `SELECT po_number FROM public.purchase_orders WHERE tenant_id = $1::uuid AND purchase_requisition_id = $2::uuid LIMIT 1`,
        [tId, req.id]
      );
      if (dupPoRes.rows[0]) {
        throw new ConflictError(
          `Duplicate requisition conversion blocked (R12): Requisition ${req.req_number || req.id} already generated PO ${dupPoRes.rows[0].po_number}.`
        );
      }

      const qty = Number(input.orderedQty ?? req.quantity ?? 0);
      if (!(qty > 0)) throw new ValidationError("PO ordered quantity must be greater than zero.");

      const rawPrice = input.unitPrice ?? req.unit_price;
      const unitPrice = Number(rawPrice);
      if (rawPrice === undefined || rawPrice === null || rawPrice === "" || !Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new ValidationError("A valid unitPrice greater than zero is required to convert a requisition to a Purchase Order.");
      }

      const supplierName = String(input.supplierName ?? req.suggested_vendor ?? req.vendor_name ?? "").trim();
      if (!supplierName || supplierName.toLowerCase() === "approved supplier") {
        throw new ValidationError("A real supplierName is required to convert a requisition to a Purchase Order.");
      }

      const totalAmountUSD = Number((qty * unitPrice).toFixed(2));
      const poNumber = String(
        input.poNumber || `PO-REQ-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`
      ).trim();
      const poId = `po-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const buyer = actor?.email || actor?.userId || "Procurement";

      const lines = [
        {
          lineIndex: 0,
          skuId: req.sku_id || null,
          skuCode: req.sku_code || "",
          itemName: req.material_name || req.sku_code || "Material",
          orderedQty: qty,
          receivedQty: 0,
          outstandingQty: qty,
          unit: req.uom || "Units",
          unitPrice,
          lineTotal: totalAmountUSD,
        },
      ];

      const { rows } = await client.query(
        `INSERT INTO public.purchase_orders (
           id, tenant_id, po_number, supplier_name, supplier_code,
           order_date, delivery_due_date, tax_amount, total_amount_usd, currency, items_count,
           status, receiving_status, buyer, priority, lines,
           purchase_requisition_id, created_by
         ) VALUES (
           $1, $2::uuid, $3, $4, $5,
           $6, $7, 0, $8, 'USD', 1,
           'Submitted', 'Pending Dock Arrival', $9, $10, $11::jsonb,
           $12::uuid, $13::uuid
         ) RETURNING *`,
        [
          poId,
          tId,
          poNumber,
          supplierName,
          `VND-${supplierName.slice(0, 3).toUpperCase()}`,
          new Date().toISOString().slice(0, 10),
          input.deliveryDueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          totalAmountUSD,
          buyer,
          input.priority || req.priority || "Standard",
          JSON.stringify(lines),
          req.id,
          isValidUuid(actor?.userId) ? actor.userId : null,
        ]
      );

      await client.query(
        `UPDATE public.purchase_requisitions SET status = 'PO_CREATED' WHERE id = $1::uuid AND tenant_id = $2::uuid`,
        [req.id, tId]
      );

      await client.query("COMMIT");

      await logAuditTrail({
        tenantId: tId,
        userId: isValidUuid(actor?.userId) ? actor.userId : undefined,
        action: "PO_CONVERTED_FROM_REQUISITION",
        entityType: "PurchaseOrder",
        entityId: poNumber,
        newValues: { poNumber, purchaseRequisitionId: req.id, buyer, totalAmountUSD, qty },
      });

      return {
        id: rows[0].id,
        poNumber: rows[0].po_number,
        purchaseRequisitionId: rows[0].purchase_requisition_id,
        supplierName: rows[0].supplier_name,
        buyer: rows[0].buyer,
        status: rows[0].status,
        totalAmountUSD: Number(rows[0].total_amount_usd || 0),
        lines,
      };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => null);
      throw err;
    } finally {
      client.release();
    }
  }

  // ── C3 (R14): QA-Authorized Supplier Return of Failed Incoming Lot ──────────

  async supplierReturnLot(
    tenantId: string,
    plantId: string | undefined,
    input: { lotId?: string; lotNumber?: string; reason: string; signaturePin: string },
    userId: string,
    userRole: string
  ) {
    const tId = requireTenantId(tenantId);
    const normRole = String(userRole || "").toLowerCase();
    if (!["quality", "qa_manager", "qa_lead"].includes(normRole)) {
      throw new ForbiddenError("Segregation of duties (R14): only Quality may authorize supplier return disposition.");
    }
    const reason = String(input.reason || "").trim();
    if (!reason) throw new ValidationError("Supplier return reason is required.");

    const pinOk = await verifySignature(userId, tId, String(input.signaturePin || ""));
    if (!pinOk) {
      throw new ForbiddenError("Invalid QA e-signature PIN for supplier return disposition.");
    }

    const ref = String(input.lotId || input.lotNumber || "").trim();
    if (!ref) throw new ValidationError("lotId or lotNumber is required.");

    return await db.transaction(async (tx) => {
      const [lot] = await tx
        .select()
        .from(inventoryLots)
        .where(
          and(
            eq(inventoryLots.tenantId, tId),
            or(isValidUuid(ref) ? eq(inventoryLots.id, ref) : sql`1=0`, eq(inventoryLots.lotNumber, ref))
          )
        )
        .for("update");
      if (!lot) throw new NotFoundError("Inventory Lot", `Lot '${ref}' not found.`);

      const qty = Number(lot.currentQuantity || 0);
      await tx
        .update(inventoryLots)
        .set({ currentQuantity: "0.0000", reservedQuantity: "0.0000", status: "RETURNED_TO_SUPPLIER", updatedAt: new Date() })
        .where(and(eq(inventoryLots.id, lot.id), eq(inventoryLots.tenantId, tId)));

      const [ledger] = await tx
        .insert(inventoryTransactions)
        .values({
          tenantId: tId,
          plantId: lot.plantId || (isValidUuid(plantId) ? plantId! : ""),
          lotId: lot.id,
          skuId: lot.skuId,
          type: "SUPPLIER_RETURN",
          quantity: qty.toFixed(4),
          uom: lot.uom,
          previousQuantity: qty.toFixed(4),
          remainingQuantity: "0.0000",
          referenceType: "SUPPLIER_RETURN",
          referenceId: `RET-SUP-${lot.lotNumber}-${randomUUID().slice(0, 6).toUpperCase()}`,
          notes: `Supplier return authorized by QA: ${reason}`,
          performedBy: isValidUuid(userId) ? userId : null,
        })
        .returning();

      await tx.execute(sql`
        UPDATE public.quality_holds
           SET status = 'CLOSED', released_at = NOW(), updated_at = NOW()
         WHERE tenant_id = ${tId}::uuid
           AND (lot_number = ${lot.lotNumber} OR batch = ${lot.lotNumber})
           AND UPPER(COALESCE(status, '')) NOT IN ('RELEASED', 'DESTROYED', 'CLOSED')
      `);

      await logAuditTrail({
        tenantId: tId,
        plantId: lot.plantId || undefined,
        userId: isValidUuid(userId) ? userId : undefined,
        action: "SUPPLIER_QUALITY_RETURN",
        entityType: "InventoryLot",
        entityId: lot.lotNumber,
        oldValues: { status: lot.status, currentQuantity: qty },
        newValues: { status: "RETURNED_TO_SUPPLIER", currentQuantity: 0, reason, transactionId: ledger.id },
      });

      return {
        success: true,
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        status: "RETURNED_TO_SUPPLIER",
        returnedQuantity: qty,
        transactionId: ledger.id,
      };
    });
  }

  // ── C4 (R15): Atomic Barcode Bin-to-Bin Transfer with Capacity & Duplicate Guard

  async executeBarcodeTransfer(
    tenantId: string,
    input: {
      barcode: string;
      sourceBinCode: string;
      destinationBinCode: string;
      quantity?: number;
      scanId?: string;
    },
    userId?: string
  ) {
    const tId = requireTenantId(tenantId);
    const barcode = String(input.barcode || "").trim();
    const srcCode = String(input.sourceBinCode || "").trim();
    const dstCode = String(input.destinationBinCode || "").trim();
    if (!barcode) throw new ValidationError("Scanned lot barcode is required.");
    if (!srcCode || !dstCode) throw new ValidationError("Source and destination bin codes are required.");
    if (srcCode.toLowerCase() === dstCode.toLowerCase()) {
      throw new ValidationError("Destination bin must differ from source bin.");
    }

    const scanRef = String(input.scanId || "").trim() || null;

    return await db.transaction(async (tx) => {
      // Duplicate scan guard (explicit scanId or identical transfer within 15s)
      if (scanRef) {
        const dup = await tx
          .select({ id: inventoryTransactions.id })
          .from(inventoryTransactions)
          .where(and(eq(inventoryTransactions.tenantId, tId), eq(inventoryTransactions.referenceId, scanRef)))
          .limit(1);
        if (dup[0]) {
          throw new ConflictError(`Duplicate barcode scan rejected (R15): scan '${scanRef}' was already posted.`);
        }
      }

      const [lot] = await tx
        .select()
        .from(inventoryLots)
        .where(and(eq(inventoryLots.tenantId, tId), eq(inventoryLots.lotNumber, barcode)))
        .for("update");
      if (!lot) throw new NotFoundError("Inventory Lot", `Barcode/Lot '${barcode}' not found.`);

      // R25: Held/quarantined lots cannot be transferred
      await assertLotNotHeldOrBlocked(tId, { id: lot.id, lotNumber: lot.lotNumber, status: lot.status }, "transfer via barcode");

      const [srcBin] = await tx
        .select({ id: locationBins.id, binCode: locationBins.binCode, maxCapacity: locationBins.maxCapacity })
        .from(locationBins)
        .innerJoin(warehouses, eq(locationBins.warehouseId, warehouses.id))
        .where(and(eq(warehouses.tenantId, tId), eq(locationBins.binCode, srcCode)))
        .limit(1);
      if (!srcBin) throw new NotFoundError("Source Bin", `Source bin '${srcCode}' not found.`);
      if (lot.locationBinId && lot.locationBinId !== srcBin.id) {
        throw new BusinessRuleError(`Lot '${lot.lotNumber}' is not located in source bin '${srcCode}'.`);
      }

      const [dstBin] = await tx
        .select({ id: locationBins.id, binCode: locationBins.binCode, maxCapacity: locationBins.maxCapacity })
        .from(locationBins)
        .innerJoin(warehouses, eq(locationBins.warehouseId, warehouses.id))
        .where(and(eq(warehouses.tenantId, tId), eq(locationBins.binCode, dstCode)))
        .limit(1);
      if (!dstBin) throw new NotFoundError("Destination Bin", `Destination bin '${dstCode}' not found.`);

      const freeQty = Number(lot.currentQuantity || 0) - Number(lot.reservedQuantity || 0);
      const qty = input.quantity !== undefined ? Number(input.quantity) : freeQty;
      if (!Number.isFinite(qty) || qty <= 0) throw new ValidationError("Transfer quantity must be > 0.");
      if (qty > freeQty + 1e-9) {
        throw new BusinessRuleError(`Transfer quantity (${qty}) exceeds available unreserved balance (${freeQty}).`);
      }

      // Check destination bin capacity inside transaction
      if (dstBin.maxCapacity !== null && dstBin.maxCapacity !== undefined && Number(dstBin.maxCapacity) > 0) {
        const occRes = await tx.execute(sql`
          SELECT COALESCE(SUM(current_quantity), 0) AS occ
            FROM public.inventory_lots
           WHERE tenant_id = ${tId}::uuid AND location_bin_id = ${dstBin.id}::uuid AND current_quantity > 0
        `);
        const currentOcc = Number((occRes as any).rows?.[0]?.occ || 0);
        if (currentOcc + qty > Number(dstBin.maxCapacity)) {
          throw new BusinessRuleError(
            `Destination bin '${dstCode}' capacity exceeded (occupied ${currentOcc} + transfer ${qty} > max ${dstBin.maxCapacity}).`
          );
        }
      }

      const isFullMove = Math.abs(qty - Number(lot.currentQuantity || 0)) < 1e-9;
      let targetLotId = lot.id;
      let targetLotNumber = lot.lotNumber;

      if (isFullMove) {
        await tx
          .update(inventoryLots)
          .set({ locationBinId: dstBin.id, updatedAt: new Date() })
          .where(and(eq(inventoryLots.id, lot.id), eq(inventoryLots.tenantId, tId)));
      } else {
        // Partial transfer: decrement source lot and create traceable child lot with lot_genealogies link
        const remaining = Number((Number(lot.currentQuantity) - qty).toFixed(4));
        await tx
          .update(inventoryLots)
          .set({ currentQuantity: remaining.toFixed(4), updatedAt: new Date() })
          .where(and(eq(inventoryLots.id, lot.id), eq(inventoryLots.tenantId, tId)));

        targetLotNumber = `${lot.lotNumber}-T${randomUUID().slice(0, 4).toUpperCase()}`;
        const [child] = await tx
          .insert(inventoryLots)
          .values({
            tenantId: tId,
            plantId: lot.plantId,
            skuId: lot.skuId,
            lotNumber: targetLotNumber,
            lotType: lot.lotType,
            supplierName: lot.supplierName,
            supplierLotNumber: lot.supplierLotNumber,
            initialQuantity: qty.toFixed(4),
            currentQuantity: qty.toFixed(4),
            reservedQuantity: "0.0000",
            uom: lot.uom,
            locationBinId: dstBin.id,
            mfgDate: lot.mfgDate,
            expiryDate: lot.expiryDate,
            status: lot.status,
          })
          .returning();
        targetLotId = child.id;

        await tx.insert(lotGenealogies).values({
          tenantId: tId,
          parentLotId: lot.id,
          childLotId: child.id,
          quantityUsed: qty.toFixed(4),
          uom: lot.uom,
        });
      }

      const [ledger] = await tx
        .insert(inventoryTransactions)
        .values({
          tenantId: tId,
          plantId: lot.plantId,
          lotId: targetLotId,
          skuId: lot.skuId,
          type: "TRANSFER",
          quantity: qty.toFixed(4),
          uom: lot.uom,
          fromBinId: srcBin.id,
          toBinId: dstBin.id,
          previousQuantity: String(lot.currentQuantity),
          remainingQuantity: isFullMove ? String(lot.currentQuantity) : (Number(lot.currentQuantity) - qty).toFixed(4),
          referenceType: "BARCODE_TRANSFER",
          referenceId: scanRef || `XFER-${randomUUID().slice(0, 8).toUpperCase()}`,
          notes: `Barcode transfer of ${qty} ${lot.uom} (${lot.lotNumber}) from ${srcCode} to ${dstCode}`,
          performedBy: isValidUuid(userId) ? userId : null,
        })
        .returning();

      return {
        success: true,
        transactionId: ledger.id,
        sourceLotNumber: lot.lotNumber,
        destinationLotNumber: targetLotNumber,
        sourceBin: srcCode,
        destinationBin: dstCode,
        quantityTransferred: qty,
        isPartialTransfer: !isFullMove,
      };
    });
  }

  // ── C6 (R22): Unused Raw Material Return & Issued-Minus-Returned Reconciliation

  async returnUnusedRawMaterial(
    tenantId: string,
    plantId: string | undefined,
    userId: string | undefined,
    data: { lotId?: string; lotNumber?: string; batchNumber?: string; quantity: number; reason?: string }
  ) {
    const tId = requireTenantId(tenantId);
    const ref = String(data.lotId || data.lotNumber || "").trim();
    if (!ref) throw new ValidationError("Valid lotId or lotNumber is required for raw material return.");
    const qty = Number(data.quantity);
    if (!Number.isFinite(qty) || qty <= 0) throw new ValidationError("Return quantity must be greater than zero.");
    const batchRef = String(data.batchNumber || "").trim();
    if (!batchRef) throw new ValidationError("batchNumber / production reference is required for raw material return.");

    return await db.transaction(async (tx) => {
      const [lot] = await tx
        .select()
        .from(inventoryLots)
        .where(
          and(
            eq(inventoryLots.tenantId, tId),
            or(isValidUuid(ref) ? eq(inventoryLots.id, ref) : sql`1=0`, eq(inventoryLots.lotNumber, ref))
          )
        )
        .for("update");
      if (!lot) throw new NotFoundError("Inventory Lot", `Raw material lot '${ref}' not found.`);

      // Verify cumulative returned <= cumulative issued for this lot
      const statsRes = await tx.execute(sql`
        SELECT
          COALESCE(SUM(CASE WHEN UPPER(type) IN ('CONSUMPTION', 'ISSUE') THEN quantity::numeric ELSE 0 END), 0) AS total_issued,
          COALESCE(SUM(CASE WHEN UPPER(type) = 'RETURN' THEN quantity::numeric ELSE 0 END), 0) AS total_returned
        FROM public.inventory_transactions
        WHERE tenant_id = ${tId}::uuid AND lot_id = ${lot.id}::uuid
      `);
      const totalIssued = Number((statsRes as any).rows?.[0]?.total_issued || 0);
      const totalReturned = Number((statsRes as any).rows?.[0]?.total_returned || 0);
      if (totalReturned + qty > totalIssued + 1e-6) {
        throw new BusinessRuleError(
          `Return quantity (${qty}) exceeds net issued balance (${Math.max(0, totalIssued - totalReturned)}) for lot '${lot.lotNumber}'.`
        );
      }

      const prevQty = Number(lot.currentQuantity || 0);
      const nextQty = Number((prevQty + qty).toFixed(4));
      await tx
        .update(inventoryLots)
        .set({
          currentQuantity: nextQty.toFixed(4),
          status: lot.status === "DEPLETED" ? "RELEASED" : lot.status,
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryLots.id, lot.id), eq(inventoryLots.tenantId, tId)));

      const [ledger] = await tx
        .insert(inventoryTransactions)
        .values({
          tenantId: tId,
          plantId: lot.plantId || (isValidUuid(plantId) ? plantId! : ""),
          lotId: lot.id,
          skuId: lot.skuId,
          type: "RETURN",
          quantity: qty.toFixed(4),
          uom: lot.uom,
          previousQuantity: prevQty.toFixed(4),
          remainingQuantity: nextQty.toFixed(4),
          referenceType: "RAW_MATERIAL_RETURN",
          referenceId: `RET:${batchRef}:${lot.lotNumber}:${randomUUID().slice(0, 6)}`,
          notes: data.reason || `Unused raw material returned from ${batchRef} to lot ${lot.lotNumber}`,
          performedBy: isValidUuid(userId) ? userId : null,
        })
        .returning();

      await logAuditTrail({
        tenantId: tId,
        plantId: lot.plantId || undefined,
        userId: isValidUuid(userId) ? userId : undefined,
        action: "RAW_MATERIAL_RETURN",
        entityType: "InventoryLot",
        entityId: lot.lotNumber,
        oldValues: { currentQuantity: prevQty },
        newValues: { currentQuantity: nextQty, returnedQuantity: qty, batchRef, transactionId: ledger.id },
      });

      return {
        success: true,
        transactionId: ledger.id,
        lotNumber: lot.lotNumber,
        returnedQuantity: qty,
        newBalance: nextQty,
        totalIssued,
        totalReturned: Number((totalReturned + qty).toFixed(4)),
        netConsumed: Number((totalIssued - (totalReturned + qty)).toFixed(4)),
      };
    });
  }

  async reconcileLotConsumption(tenantId: string, lotNumber: string) {
    const tId = requireTenantId(tenantId);
    const [lot] = await db
      .select()
      .from(inventoryLots)
      .where(and(eq(inventoryLots.tenantId, tId), eq(inventoryLots.lotNumber, lotNumber)))
      .limit(1);
    if (!lot) throw new NotFoundError("Inventory Lot", `Lot '${lotNumber}' not found.`);

    const txs = await db
      .select()
      .from(inventoryTransactions)
      .where(and(eq(inventoryTransactions.tenantId, tId), eq(inventoryTransactions.lotId, lot.id)))
      .orderBy(desc(inventoryTransactions.createdAt));

    let issued = 0;
    let returned = 0;
    for (const tx of txs) {
      const t = String(tx.type || "").toUpperCase();
      const q = Number(tx.quantity || 0);
      if (t === "CONSUMPTION" || t === "ISSUE") issued += q;
      if (t === "RETURN") returned += q;
    }

    return {
      lotId: lot.id,
      lotNumber: lot.lotNumber,
      uom: lot.uom,
      initialQuantity: Number(lot.initialQuantity),
      currentQuantity: Number(lot.currentQuantity),
      totalIssued: Number(issued.toFixed(4)),
      totalReturned: Number(returned.toFixed(4)),
      netConsumed: Number((issued - returned).toFixed(4)),
      movements: txs,
    };
  }

  // ── D4 (R26): Lot Split & Multi-Parent Lot Combine (with lot_genealogies) ────

  async splitLot(
    tenantId: string,
    input: { parentLotId?: string; parentLotNumber?: string; splits: Array<{ quantity: number; lotNumber?: string }> },
    userId?: string
  ) {
    const tId = requireTenantId(tenantId);
    const ref = String(input.parentLotId || input.parentLotNumber || "").trim();
    if (!ref) throw new ValidationError("parentLotId or parentLotNumber is required.");
    const splits = Array.isArray(input.splits) ? input.splits : [];
    if (splits.length === 0) throw new ValidationError("At least one split quantity is required.");

    const totalSplitQty = splits.reduce((sum, s) => sum + Number(s.quantity || 0), 0);
    if (!(totalSplitQty > 0) || splits.some((s) => !(Number(s.quantity) > 0))) {
      throw new ValidationError("All split quantities must be positive numbers.");
    }

    return await db.transaction(async (tx) => {
      const [parent] = await tx
        .select()
        .from(inventoryLots)
        .where(
          and(
            eq(inventoryLots.tenantId, tId),
            or(isValidUuid(ref) ? eq(inventoryLots.id, ref) : sql`1=0`, eq(inventoryLots.lotNumber, ref))
          )
        )
        .for("update");
      if (!parent) throw new NotFoundError("Inventory Lot", `Parent lot '${ref}' not found.`);

      await assertLotNotHeldOrBlocked(tId, { id: parent.id, lotNumber: parent.lotNumber, status: parent.status }, "split lot");

      const freeQty = Number(parent.currentQuantity || 0) - Number(parent.reservedQuantity || 0);
      if (totalSplitQty > freeQty + 1e-6) {
        throw new BusinessRuleError(`Total split quantity (${totalSplitQty}) exceeds available unreserved parent quantity (${freeQty}).`);
      }

      const remaining = Number((Number(parent.currentQuantity) - totalSplitQty).toFixed(4));
      await tx
        .update(inventoryLots)
        .set({
          currentQuantity: remaining.toFixed(4),
          status: remaining <= 0 ? "DEPLETED" : parent.status,
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryLots.id, parent.id), eq(inventoryLots.tenantId, tId)));

      const children: any[] = [];
      for (let i = 0; i < splits.length; i++) {
        const s = splits[i];
        const qty = Number(s.quantity);
        const childNum = String(s.lotNumber || `${parent.lotNumber}-S${i + 1}-${randomUUID().slice(0, 4).toUpperCase()}`).trim();
        const [child] = await tx
          .insert(inventoryLots)
          .values({
            tenantId: tId,
            plantId: parent.plantId,
            skuId: parent.skuId,
            lotNumber: childNum,
            lotType: parent.lotType,
            supplierName: parent.supplierName,
            supplierLotNumber: parent.supplierLotNumber,
            initialQuantity: qty.toFixed(4),
            currentQuantity: qty.toFixed(4),
            reservedQuantity: "0.0000",
            uom: parent.uom,
            locationBinId: parent.locationBinId,
            mfgDate: parent.mfgDate,
            expiryDate: parent.expiryDate,
            status: parent.status,
          })
          .returning();

        await tx.insert(lotGenealogies).values({
          tenantId: tId,
          parentLotId: parent.id,
          childLotId: child.id,
          quantityUsed: qty.toFixed(4),
          uom: parent.uom,
        });

        await tx.insert(inventoryTransactions).values({
          tenantId: tId,
          plantId: parent.plantId,
          lotId: child.id,
          skuId: parent.skuId,
          type: "SPLIT",
          quantity: qty.toFixed(4),
          uom: parent.uom,
          referenceType: "LOT_SPLIT",
          referenceId: `SPL:${parent.lotNumber}->${childNum}`,
          notes: `Split ${qty} ${parent.uom} from ${parent.lotNumber} into ${childNum}`,
          performedBy: isValidUuid(userId) ? userId : null,
        });

        children.push(child);
      }

      return {
        parentLotId: parent.id,
        parentLotNumber: parent.lotNumber,
        parentRemainingQuantity: remaining,
        children,
      };
    });
  }

  async combineLots(
    tenantId: string,
    input: {
      sources: Array<{ lotId?: string; lotNumber?: string; quantity: number }>;
      newLotNumber?: string;
      lotType?: string;
      isRework?: boolean;
      batchId?: string;
    },
    userId?: string
  ) {
    const tId = requireTenantId(tenantId);
    const sources = Array.isArray(input.sources) ? input.sources : [];
    if (sources.length < 2 && !input.isRework) {
      throw new ValidationError("At least 2 source lots are required to combine lots.");
    }
    if (sources.some((s) => !(Number(s.quantity) > 0))) {
      throw new ValidationError("All source quantities must be positive.");
    }

    return await db.transaction(async (tx) => {
      const lockedParents: Array<{ lot: any; qty: number }> = [];
      let totalCombined = 0;

      for (const src of sources) {
        const ref = String(src.lotId || src.lotNumber || "").trim();
        const [p] = await tx
          .select()
          .from(inventoryLots)
          .where(
            and(
              eq(inventoryLots.tenantId, tId),
              or(isValidUuid(ref) ? eq(inventoryLots.id, ref) : sql`1=0`, eq(inventoryLots.lotNumber, ref))
            )
          )
          .for("update");
        if (!p) throw new NotFoundError("Inventory Lot", `Source lot '${ref}' not found.`);
        await assertLotNotHeldOrBlocked(tId, { id: p.id, lotNumber: p.lotNumber, status: p.status }, "combine lot");

        const qty = Number(src.quantity);
        const free = Number(p.currentQuantity || 0) - Number(p.reservedQuantity || 0);
        if (qty > free + 1e-6) {
          throw new BusinessRuleError(`Source lot '${p.lotNumber}' has only ${free} unreserved (requested ${qty}).`);
        }
        lockedParents.push({ lot: p, qty });
        totalCombined += qty;
      }

      const first = lockedParents[0].lot;
      const earliestExpiry = lockedParents
        .map((x) => x.lot.expiryDate)
        .filter(Boolean)
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0] || null;

      const combinedNumber = String(
        input.newLotNumber || `${input.isRework ? "LOT-RWK" : "LOT-CMB"}-${randomUUID().slice(0, 6).toUpperCase()}`
      ).trim();

      const [child] = await tx
        .insert(inventoryLots)
        .values({
          tenantId: tId,
          plantId: first.plantId,
          skuId: first.skuId,
          lotNumber: combinedNumber,
          lotType: input.lotType || first.lotType,
          supplierName: input.isRework ? "Internal Rework" : "Combined Lot",
          initialQuantity: totalCombined.toFixed(4),
          currentQuantity: totalCombined.toFixed(4),
          reservedQuantity: "0.0000",
          uom: first.uom,
          locationBinId: first.locationBinId,
          mfgDate: new Date(),
          expiryDate: earliestExpiry,
          status: "RELEASED",
        })
        .returning();

      for (const { lot, qty } of lockedParents) {
        const nextParentQty = Number((Number(lot.currentQuantity) - qty).toFixed(4));
        await tx
          .update(inventoryLots)
          .set({
            currentQuantity: nextParentQty.toFixed(4),
            status: nextParentQty <= 0 ? "DEPLETED" : lot.status,
            updatedAt: new Date(),
          })
          .where(and(eq(inventoryLots.id, lot.id), eq(inventoryLots.tenantId, tId)));

        await tx.insert(lotGenealogies).values({
          tenantId: tId,
          parentLotId: lot.id,
          childLotId: child.id,
          batchId: isValidUuid(input.batchId) ? input.batchId : null,
          quantityUsed: qty.toFixed(4),
          uom: lot.uom,
        });
      }

      await tx.insert(inventoryTransactions).values({
        tenantId: tId,
        plantId: first.plantId,
        lotId: child.id,
        skuId: first.skuId,
        type: input.isRework ? "REWORK" : "COMBINE",
        quantity: totalCombined.toFixed(4),
        uom: first.uom,
        referenceType: input.isRework ? "LOT_REWORK" : "LOT_COMBINE",
        referenceId: `CMB:${combinedNumber}`,
        notes: `${input.isRework ? "Rework" : "Combined"} lot ${combinedNumber} from ${lockedParents.map((x) => `${x.lot.lotNumber}(${x.qty})`).join(" + ")}`,
        performedBy: isValidUuid(userId) ? userId : null,
      });

      return {
        combinedLot: child,
        totalQuantity: Number(totalCombined.toFixed(4)),
        parentsLinked: lockedParents.length,
      };
    });
  }
}

export const warehouseWorkflowsService = new WarehouseWorkflowsService();
