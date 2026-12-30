import { randomUUID } from "node:crypto";
import { db, pool } from "../../config/database.js";
import { recallEvents } from "../../db/schema/traceability.js";
import { warehouseService } from "../warehouse/warehouse.service.js";
import { requireTenantId, isValidUuid } from "../../shared/utils/tenantContext.js";
import { NotFoundError, ValidationError } from "../../shared/errors/AppError.js";

export class TraceabilityService {
  /**
   * R33: Recursive multi-level graph traversal over lot_genealogies (any depth, upstream & downstream).
   * Never uses LIMIT 1 and strictly scopes every query to tenant_id so unrelated/control lots are excluded.
   */
  private async traverseLotGraph(tenantId: string, seedLotIds: string[]) {
    if (seedLotIds.length === 0) {
      return { upstreamLots: [] as any[], downstreamLots: [] as any[], allLotIds: [] as string[], batchIds: [] as string[], edges: [] as any[] };
    }

    // 1. Recursive upstream traversal (child -> parent -> grandparent...)
    const upRes = await pool.query(
      `WITH RECURSIVE up_chain(lot_id, child_lot_id, batch_id, qty_used, uom, depth, path) AS (
         SELECT lg.parent_lot_id, lg.child_lot_id, lg.batch_id, lg.quantity_used, lg.uom, 1,
                ARRAY[lg.child_lot_id, lg.parent_lot_id]
           FROM public.lot_genealogies lg
          WHERE lg.tenant_id = $1::uuid AND lg.child_lot_id = ANY($2::uuid[])
         UNION ALL
         SELECT lg.parent_lot_id, lg.child_lot_id, lg.batch_id, lg.quantity_used, lg.uom, uc.depth + 1,
                uc.path || lg.parent_lot_id
           FROM public.lot_genealogies lg
           JOIN up_chain uc ON lg.child_lot_id = uc.lot_id
          WHERE lg.tenant_id = $1::uuid
            AND uc.depth < 12
            AND NOT (lg.parent_lot_id = ANY(uc.path))
       )
       SELECT DISTINCT uc.lot_id, uc.child_lot_id, uc.batch_id, uc.qty_used, uc.uom, uc.depth,
              il.lot_number, il.lot_type, il.status, il.supplier_name, il.initial_quantity, il.current_quantity, il.uom AS lot_uom,
              s.sku_code, s.name AS sku_name
         FROM up_chain uc
         JOIN public.inventory_lots il ON il.id = uc.lot_id AND il.tenant_id = $1::uuid
         LEFT JOIN public.skus s ON s.id = il.sku_id
        ORDER BY uc.depth ASC, il.lot_number ASC`,
      [tenantId, seedLotIds]
    );

    // 2. Recursive downstream traversal (parent -> child -> grandchild...)
    const downRes = await pool.query(
      `WITH RECURSIVE down_chain(lot_id, parent_lot_id, batch_id, qty_used, uom, depth, path) AS (
         SELECT lg.child_lot_id, lg.parent_lot_id, lg.batch_id, lg.quantity_used, lg.uom, 1,
                ARRAY[lg.parent_lot_id, lg.child_lot_id]
           FROM public.lot_genealogies lg
          WHERE lg.tenant_id = $1::uuid AND lg.parent_lot_id = ANY($2::uuid[])
         UNION ALL
         SELECT lg.child_lot_id, lg.parent_lot_id, lg.batch_id, lg.quantity_used, lg.uom, dc.depth + 1,
                dc.path || lg.child_lot_id
           FROM public.lot_genealogies lg
           JOIN down_chain dc ON lg.parent_lot_id = dc.lot_id
          WHERE lg.tenant_id = $1::uuid
            AND dc.depth < 12
            AND NOT (lg.child_lot_id = ANY(dc.path))
       )
       SELECT DISTINCT dc.lot_id, dc.parent_lot_id, dc.batch_id, dc.qty_used, dc.uom, dc.depth,
              il.lot_number, il.lot_type, il.status, il.supplier_name, il.initial_quantity, il.current_quantity, il.uom AS lot_uom,
              s.sku_code, s.name AS sku_name
         FROM down_chain dc
         JOIN public.inventory_lots il ON il.id = dc.lot_id AND il.tenant_id = $1::uuid
         LEFT JOIN public.skus s ON s.id = il.sku_id
        ORDER BY dc.depth ASC, il.lot_number ASC`,
      [tenantId, seedLotIds]
    );

    const allLotIdSet = new Set<string>(seedLotIds);
    const batchIdSet = new Set<string>();
    const edges: any[] = [];

    for (const r of upRes.rows) {
      allLotIdSet.add(String(r.lot_id));
      if (r.batch_id) batchIdSet.add(String(r.batch_id));
      edges.push({
        direction: "UPSTREAM",
        parentLotId: r.lot_id,
        childLotId: r.child_lot_id,
        batchId: r.batch_id || null,
        quantityUsed: Number(r.qty_used || 0),
        uom: r.uom || r.lot_uom,
        depth: Number(r.depth),
      });
    }
    for (const r of downRes.rows) {
      allLotIdSet.add(String(r.lot_id));
      if (r.batch_id) batchIdSet.add(String(r.batch_id));
      edges.push({
        direction: "DOWNSTREAM",
        parentLotId: r.parent_lot_id,
        childLotId: r.lot_id,
        batchId: r.batch_id || null,
        quantityUsed: Number(r.qty_used || 0),
        uom: r.uom || r.lot_uom,
        depth: Number(r.depth),
      });
    }

    return {
      upstreamLots: upRes.rows,
      downstreamLots: downRes.rows,
      allLotIds: Array.from(allLotIdSet),
      batchIds: Array.from(batchIdSet),
      edges,
    };
  }

  async get360Genealogy(tenantId: string, lotNumber: string) {
    const resolvedTenantId = requireTenantId(tenantId);
    const trimmed = String(lotNumber || "").trim();
    if (!trimmed) {
      throw new ValidationError("Lot or batch number is required for traceability lookup.");
    }

    // 1. Resolve direct inventory lot and/or batch match in this tenant
    const directLotRes = await pool.query(
      `SELECT il.*, s.sku_code, s.name AS sku_name
         FROM public.inventory_lots il
         LEFT JOIN public.skus s ON s.id = il.sku_id
        WHERE il.tenant_id = $1::uuid
          AND (LOWER(il.lot_number) = LOWER($2) OR il.id::text = $2)
        LIMIT 1`,
      [resolvedTenantId, trimmed]
    );
    const directLot = directLotRes.rows[0] || null;

    const directBatchRes = await pool.query(
      `SELECT b.*, po.order_number AS production_order_number, po.uom AS order_uom
         FROM public.batches b
         LEFT JOIN public.production_orders po ON po.id = b.production_order_id
        WHERE b.tenant_id = $1::uuid
          AND (LOWER(b.batch_number) = LOWER($2) OR b.id::text = $2)
        LIMIT 1`,
      [resolvedTenantId, trimmed]
    );
    const directBatch = directBatchRes.rows[0] || null;

    // Gather seed lot IDs (direct lot + lots linked to direct batch via lot_genealogies or matching lot_number)
    const seedLotIds = new Set<string>();
    if (directLot) seedLotIds.add(String(directLot.id));
    if (directBatch) {
      const batchLotsRes = await pool.query(
        `SELECT parent_lot_id, child_lot_id
           FROM public.lot_genealogies
          WHERE tenant_id = $1::uuid AND batch_id = $2::uuid`,
        [resolvedTenantId, directBatch.id]
      );
      for (const row of batchLotsRes.rows) {
        if (row.parent_lot_id) seedLotIds.add(String(row.parent_lot_id));
        if (row.child_lot_id) seedLotIds.add(String(row.child_lot_id));
      }
    }

    // Also pull legacy warehouseService trace for backward compatibility
    const legacyTrace = await warehouseService.getTraceability(resolvedTenantId, trimmed).catch(() => ({ notFound: true, activeLot: null }));

    if (!directLot && !directBatch && (legacyTrace.notFound || !legacyTrace.activeLot)) {
      throw new NotFoundError("Lot / Batch", `No traceability record found for "${trimmed}" in your organization.`);
    }

    // 2. Recursive multi-level graph traversal
    const graph = await this.traverseLotGraph(resolvedTenantId, Array.from(seedLotIds));

    // Fetch full details of every lot in the connected graph
    const graphLotsRes = graph.allLotIds.length > 0
      ? await pool.query(
          `SELECT il.id, il.lot_number, il.lot_type, il.status, il.supplier_name,
                  il.initial_quantity, il.current_quantity, il.reserved_quantity, il.uom,
                  s.sku_code, s.name AS sku_name
             FROM public.inventory_lots il
             LEFT JOIN public.skus s ON s.id = il.sku_id
            WHERE il.tenant_id = $1::uuid AND il.id = ANY($2::uuid[])`,
          [resolvedTenantId, graph.allLotIds]
        )
      : { rows: [] };
    const graphLots = graphLotsRes.rows;

    // Fetch all inventory transactions (including SHIPMENT) for connected lots
    const graphTxRes = graph.allLotIds.length > 0
      ? await pool.query(
          `SELECT id, lot_id, type, quantity, uom, reference_type, reference_id, notes, created_at
             FROM public.inventory_transactions
            WHERE tenant_id = $1::uuid AND lot_id = ANY($2::uuid[])
            ORDER BY created_at ASC`,
          [resolvedTenantId, graph.allLotIds]
        )
      : { rows: [] };
    const graphTxs = graphTxRes.rows;

    // Fetch connected batches (direct batch + batches referenced on genealogy edges)
    const connectedBatchIds = new Set<string>(graph.batchIds);
    if (directBatch) connectedBatchIds.add(String(directBatch.id));

    const connectedBatchesRes = connectedBatchIds.size > 0
      ? await pool.query(
          `SELECT b.id, b.batch_number, b.status, b.target_volume, b.actual_volume, b.uom,
                  po.id AS production_order_id, po.order_number AS production_order_number
             FROM public.batches b
             LEFT JOIN public.production_orders po ON po.id = b.production_order_id
            WHERE b.tenant_id = $1::uuid AND b.id = ANY($2::uuid[])`,
          [resolvedTenantId, Array.from(connectedBatchIds)]
        )
      : { rows: [] };

    // Fetch shipments linked to any SHIPMENT transaction reference_id or lot number
    const shipmentRefs = Array.from(
      new Set(
        graphTxs
          .filter((tx: any) => String(tx.type || "").toUpperCase() === "SHIPMENT")
          .map((tx: any) => String(tx.reference_id || "").trim())
          .filter(Boolean)
      )
    );
    const connectedLotNumbers = graphLots.map((l: any) => String(l.lot_number));
    let connectedShipments: any[] = [];
    if (shipmentRefs.length > 0 || connectedLotNumbers.length > 0) {
      const shpRes = await pool.query(
        `SELECT id, shipment_number, customer_name, destination, status, dispatch_date, shipped_lots, batch_lot
           FROM public.shipment_orders
          WHERE tenant_id = $1::uuid
            AND (
              shipment_number = ANY($2::text[])
              OR id::text = ANY($2::text[])
              OR batch_lot = ANY($3::text[])
              OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(COALESCE(shipped_lots, '[]'::jsonb)) elem
                WHERE elem->>'lotNumber' = ANY($3::text[]) OR elem->>'lot_number' = ANY($3::text[]) OR elem #>> '{}' = ANY($3::text[])
              )
            )`,
        [resolvedTenantId, shipmentRefs, connectedLotNumbers]
      );
      connectedShipments = shpRes.rows.map((s: any) => ({
        id: s.id,
        shipmentNumber: s.shipment_number,
        customer: s.customer_name || "Customer",
        destination: s.destination || "",
        status: s.status || "DISPATCHED",
        dispatchedAt: s.dispatch_date || null,
      }));
    }

    const active = legacyTrace.activeLot;
    const mergedShipmentsMap = new Map<string, any>();
    for (const sh of [...connectedShipments, ...((active?.forwardTrace?.shipments) || [])]) {
      const key = String(sh.shipmentNumber || sh.id);
      if (!mergedShipmentsMap.has(key)) mergedShipmentsMap.set(key, sh);
    }
    const shipments = Array.from(mergedShipmentsMap.values());

    // Build structured backward inputs & forward outputs
    const upstreamMap = new Map<string, any>();
    for (const u of graph.upstreamLots) {
      if (!upstreamMap.has(u.lot_number)) {
        upstreamMap.set(u.lot_number, {
          lotId: u.lot_id,
          lotNumber: u.lot_number,
          lotType: u.lot_type,
          material: u.sku_name || u.sku_code || u.lot_number,
          supplier: u.supplier_name || "Internal",
          quantityUsed: Number(u.qty_used || 0),
          uom: u.uom || u.lot_uom,
          depth: Number(u.depth),
          status: u.status,
        });
      }
    }
    for (const legacyInp of (active?.backwardInputs || [])) {
      if (legacyInp.lotNumber && !upstreamMap.has(legacyInp.lotNumber)) {
        upstreamMap.set(legacyInp.lotNumber, legacyInp);
      }
    }
    const backwardInputs = Array.from(upstreamMap.values());

    const downstreamMap = new Map<string, any>();
    for (const d of graph.downstreamLots) {
      if (!downstreamMap.has(d.lot_number)) {
        downstreamMap.set(d.lot_number, {
          lotId: d.lot_id,
          lotNumber: d.lot_number,
          lotType: d.lot_type,
          skuCode: d.sku_code || null,
          material: d.sku_name || d.sku_code || d.lot_number,
          initialQuantity: Number(d.initial_quantity || 0),
          currentQuantity: Number(d.current_quantity || 0),
          uom: d.lot_uom || d.uom,
          depth: Number(d.depth),
          status: d.status,
        });
      }
    }
    const downstreamLots = Array.from(downstreamMap.values());

    const centerLabel = directLot?.lot_number || directBatch?.batch_number || active?.lotNumber || trimmed;
    const primaryBatch = connectedBatchesRes.rows[0] || (Array.isArray(active?.batches) ? active.batches[0] : null);
    const finishedGoodsLots = graphLots
      .filter((l: any) => String(l.lot_type || "").toUpperCase().includes("FINISHED") || String(l.lot_type || "").toUpperCase() === "FG")
      .map((l: any) => ({
        lotId: l.id,
        lotNumber: l.lot_number,
        initialQuantity: Number(l.initial_quantity || 0),
        currentQuantity: Number(l.current_quantity || 0),
        status: l.status,
        uom: l.uom,
      }));

    const forwardTree = [
      {
        stage: 1,
        title: "Upstream Raw Material & Component Lots",
        status: backwardInputs.length > 0 ? "VERIFIED" : "NONE",
        nodes: backwardInputs.map((inp: any, idx: number) => ({
          id: inp.lotId || `INP-${idx + 1}`,
          label: inp.lotNumber || inp.material || "Input Lot",
          sublabel: `${inp.material || "Material"} · ${inp.supplier || "Supplier"} (depth ${inp.depth || 1})`,
          status: inp.status || "VERIFIED",
          location: "Receiving / Upstream",
        })),
      },
      {
        stage: 2,
        title: "Center Lot / Production Batches",
        status: directLot?.status || primaryBatch?.status || active?.qaStatus || "ACTIVE",
        nodes: [
          {
            id: String(directLot?.id || directBatch?.id || active?.id || centerLabel),
            label: centerLabel,
            sublabel: [
              primaryBatch?.production_order_number ? `Order: ${primaryBatch.production_order_number}` : null,
              directLot?.sku_name || active?.materialName || null,
              directLot ? `${Number(directLot.current_quantity)}/${Number(directLot.initial_quantity)} ${directLot.uom}` : null,
            ].filter(Boolean).join(" · "),
            status: directLot?.status || primaryBatch?.status || "ACTIVE",
            location: "Processing / Packaging",
          },
        ],
      },
      {
        stage: 3,
        title: "Downstream WIP / Finished Goods Lots",
        status: downstreamLots.length > 0 ? "VERIFIED" : "NONE",
        nodes: downstreamLots.map((d: any) => ({
          id: d.lotId,
          label: d.lotNumber,
          sublabel: `${d.material} · ${d.currentQuantity}/${d.initialQuantity} ${d.uom || ""} (depth ${d.depth})`,
          status: d.status,
          location: d.lotType || "Finished Goods",
        })),
      },
      {
        stage: 4,
        title: "Customer Shipments",
        status: shipments.length > 0 ? "DISPATCHED" : "IN_WAREHOUSE",
        nodes: shipments.map((sh: any, idx: number) => ({
          id: sh.id || `SHP-${idx + 1}`,
          label: sh.shipmentNumber || `Shipment-${idx + 1}`,
          sublabel: `${sh.customer || "Customer"} · ${sh.status || ""}`.trim(),
          status: sh.status || "DISPATCHED",
          location: sh.destination || "Outbound",
        })),
      },
    ];

    return {
      centerLot: centerLabel,
      lotNumber: centerLabel,
      queryType: "TWO_WAY_MULTI_LEVEL_GENEALOGY",
      productionOrder: active?.productionOrder || (primaryBatch?.production_order_number ? { id: primaryBatch.production_order_id, orderNumber: primaryBatch.production_order_number } : null),
      customerOrder: active?.customerOrder || null,
      shipments,
      batch: primaryBatch
        ? {
            id: primaryBatch.id,
            batchNumber: primaryBatch.batch_number || primaryBatch.batchNumber || centerLabel,
            status: primaryBatch.status,
            targetVolume: Number(primaryBatch.target_volume || 0),
            actualVolume: Number(primaryBatch.actual_volume || 0),
            uom: primaryBatch.uom || null,
          }
        : null,
      batches: connectedBatchesRes.rows,
      traceabilityGraph: {
        forwardTree,
        backwardInputs,
        downstreamLots,
        finishedGoodsLots,
        lots: graphLots.map((l: any) => ({
          id: l.id,
          lotNumber: l.lot_number,
          lotType: l.lot_type,
          status: l.status,
          initialQuantity: Number(l.initial_quantity || 0),
          currentQuantity: Number(l.current_quantity || 0),
          uom: l.uom,
          supplierName: l.supplier_name,
        })),
        edges: graph.edges,
        transactions: graphTxs,
        shipments,
        holdsCount: Number(active?.backwardTrace?.holdsCount || 0),
      },
      auditTimestamp: new Date().toISOString(),
    };
  }

  /**
   * R34: Real Multi-Level Recall Simulation (Forward & Backward).
   * Computes exact affected batches count, affected lot numbers (excluding unaffected control lots),
   * totalProducedQty, totalShippedQty, remainingWarehouseQty, and affected customers.
   */
  async runRecallSimulation(tenantId: string, plantId: string, lotNumber: string, reason: string, userId: string) {
    const resolvedTenantId = requireTenantId(tenantId);
    const trimmed = String(lotNumber || "").trim();
    if (!trimmed) {
      throw new ValidationError("Lot or batch number is required for recall simulation.");
    }

    const genealogy = await this.get360Genealogy(resolvedTenantId, trimmed);
    const graphLots: any[] = genealogy.traceabilityGraph.lots || [];
    const graphTxs: any[] = genealogy.traceabilityGraph.transactions || [];
    const shipments: any[] = genealogy.shipments || [];
    const batches: any[] = genealogy.batches || [];

    const recallCode = `REC-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const affectedLotNumbers = Array.from(new Set(graphLots.map((l: any) => l.lotNumber).filter(Boolean)));
    const affectedFinishedLots = graphLots
      .filter((l: any) => String(l.lotType || "").toUpperCase().includes("FINISHED") || String(l.lotType || "").toUpperCase() === "FG")
      .map((l: any) => l.lotNumber);

    // Compute real quantities from output/FG lots (or center lot if no downstream FG lots exist)
    const targetQtyLots = affectedFinishedLots.length > 0
      ? graphLots.filter((l: any) => affectedFinishedLots.includes(l.lotNumber))
      : graphLots.filter((l: any) => l.lotNumber === genealogy.centerLot);

    const totalProducedQty = Number(
      targetQtyLots.reduce((sum: number, l: any) => sum + Number(l.initialQuantity || 0), 0).toFixed(4)
    );
    const remainingWarehouseQty = Number(
      targetQtyLots.reduce((sum: number, l: any) => sum + Number(l.currentQuantity || 0), 0).toFixed(4)
    );
    const targetLotIds = new Set(targetQtyLots.map((l: any) => String(l.id)));
    const totalShippedQty = Number(
      graphTxs
        .filter((tx: any) => String(tx.type || "").toUpperCase() === "SHIPMENT" && (targetLotIds.size === 0 || targetLotIds.has(String(tx.lot_id))))
        .reduce((sum: number, tx: any) => sum + Number(tx.quantity || 0), 0)
        .toFixed(4)
    );

    const customerShipmentsImpacted = shipments.map((sh: any) => ({
      customer: sh.customer || "Customer",
      shipment: sh.shipmentNumber || sh.id,
      status: sh.status || "DISPATCHED",
    }));
    const customersAffected = Array.from(new Set(shipments.map((sh: any) => sh.customer).filter(Boolean)));

    const affectedBatchesCount = batches.length;
    const uom = targetQtyLots[0]?.uom || genealogy.batch?.uom || null;

    const impactSummary = {
      affectedLot: genealogy.centerLot,
      affectedBatchId: genealogy.batch?.id || null,
      productionOrderNumber: genealogy.productionOrder?.orderNumber || null,
      affectedBatchesCount,
      affectedBatchNumbers: batches.map((b: any) => b.batch_number).filter(Boolean),
      affectedLots: affectedLotNumbers,
      affectedLotNumbers,
      affectedFinishedLots,
      totalProducedQty,
      totalShippedQty,
      remainingWarehouseQty,
      totalAffectedUnits: totalProducedQty,
      uom,
      customersAffected,
      customerShipmentsImpacted,
      quarantineImmediateAction: "Multi-level forward and backward traceability scope computed from live tenant lot_genealogies and shipment records.",
    };

    const resolvedPlantId = isValidUuid(plantId) ? plantId : null;
    const [recall] = await db
      .insert(recallEvents)
      .values({
        tenantId: resolvedTenantId,
        plantId: resolvedPlantId || "",
        recallCode,
        initiatedBy: isValidUuid(userId) ? userId : resolvedTenantId,
        targetLotNumber: genealogy.centerLot,
        reason: String(reason || "").trim() || "Digital Recall Simulation",
        scope: "FULL_CHAIN_FORWARD_AND_BACKWARD",
        impactSummary,
        status: "SIMULATION_COMPLETED",
      })
      .returning();

    return recall;
  }
}

export const traceabilityService = new TraceabilityService();
