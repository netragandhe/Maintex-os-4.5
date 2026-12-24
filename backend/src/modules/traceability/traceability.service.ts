import { randomUUID } from "node:crypto";
import { db } from "../../config/database.js";
import { recallEvents } from "../../db/schema/traceability.js";
import { warehouseService } from "../warehouse/warehouse.service.js";
import { requireTenantId } from "../../shared/utils/tenantContext.js";
import { NotFoundError, ValidationError } from "../../shared/errors/AppError.js";

export class TraceabilityService {
  async get360Genealogy(tenantId: string, lotNumber: string) {
    const resolvedTenantId = requireTenantId(tenantId);
    const trimmed = String(lotNumber || "").trim();
    if (!trimmed) {
      throw new ValidationError("Lot or batch number is required for traceability lookup.");
    }

    const trace = await warehouseService.getTraceability(resolvedTenantId, trimmed);
    if (trace.notFound || !trace.activeLot) {
      throw new NotFoundError("Lot / Batch", `No traceability record found for "${trimmed}" in your organization.`);
    }

    const active = trace.activeLot;
    const primaryBatch = Array.isArray(active.batches) ? active.batches[0] : undefined;
    const batchStatus = primaryBatch?.status || active.qaStatus || "PLANNED";
    const ccpStatus = primaryBatch?.ccpStatus || active.qaCert || "Pending CCP Check";
    const pallets = Array.isArray(primaryBatch?.pallets) ? primaryBatch.pallets : [];
    const shipments = Array.isArray(active.forwardTrace?.shipments) ? active.forwardTrace.shipments : [];
    const finishedGoodsLots = Array.isArray(active.forwardTrace?.finishedGoodsLots) ? active.forwardTrace.finishedGoodsLots : [];
    const backwardInputs = Array.isArray(active.backwardInputs) ? active.backwardInputs : [];
    const chainLots = Array.isArray(active.lots) ? active.lots : [];
    const holdsCount = Number(active.backwardTrace?.holdsCount || 0);
    const numericQty = Number.parseFloat(String(active.quantity || "0")) || 0;
    const uom = active.productionOrder?.uom || String(active.quantity || "").replace(/^[\d.,\s]+/, "").trim() || null;

    const forwardTree = [
      {
        stage: 1,
        title: "Raw Material & Input Lots",
        status: backwardInputs.length > 0 ? "VERIFIED" : "NONE",
        nodes: backwardInputs.map((inp: any, idx: number) => ({
          id: `INP-${idx + 1}`,
          label: inp.lotNumber || inp.material || "Input Lot",
          sublabel: `${inp.material || "Material"} · ${inp.supplier || "Supplier"}`,
          status: inp.status || "VERIFIED",
          location: "Receiving / Raw Inventory",
        })),
      },
      {
        stage: 2,
        title: "Production Order & Batch",
        status: active.isQuarantined ? "HOLD" : batchStatus,
        nodes: [
          {
            id: String(active.id || active.lotNumber),
            label: active.lotNumber,
            sublabel: [
              active.productionOrder?.orderNumber ? `Order: ${active.productionOrder.orderNumber}` : null,
              active.materialName || active.materialCode || null,
              active.quantity || null,
            ].filter(Boolean).join(" · "),
            status: batchStatus,
            location: active.tankNumber || active.currentLocation || "Processing",
          },
        ],
      },
      {
        stage: 3,
        title: "Quality & CCP Verification",
        status: active.isQuarantined ? "HOLD" : ccpStatus,
        nodes: [
          {
            id: `QA-${active.lotNumber}`,
            label: ccpStatus,
            sublabel: active.isQuarantined
              ? active.qaStatus
              : `${holdsCount} hold record(s) · ${active.backwardTrace?.qaChecksCount || 0} CCP check(s)`,
            status: active.isQuarantined ? "HOLD" : "VERIFIED",
            location: "Quality Assurance",
          },
        ],
      },
      {
        stage: 4,
        title: "Finished Goods & Customer Shipments",
        status: pallets.length > 0 || finishedGoodsLots.length > 0 || shipments.length > 0 ? "VERIFIED" : "PENDING",
        nodes: [
          ...pallets.map((p: any, idx: number) => ({
            id: `FG-${idx + 1}`,
            label: p.lpn || p.palletId || `FG-${idx + 1}`,
            sublabel: `${p.cases ?? ""} · ${p.dest || "Warehouse Staging"}`.trim(),
            status: active.isQuarantined ? "HOLD" : "AVAILABLE",
            location: p.dest || "Finished Goods",
          })),
          ...shipments.map((sh: any, idx: number) => ({
            id: `SHP-${idx + 1}`,
            label: sh.shipmentNumber || `Shipment-${idx + 1}`,
            sublabel: `${sh.customer || "Customer"} · ${sh.status || ""}`.trim(),
            status: sh.status || "DISPATCHED",
            location: sh.destination || "Outbound",
          })),
        ],
      },
    ];

    return {
      centerLot: active.lotNumber,
      lotNumber: active.lotNumber,
      queryType: trimmed.toUpperCase().startsWith("LOT-RM") ? "BACKWARD_FORWARD_EXPLOSION" : "FORWARD_DISPOSITION",
      productionOrder: active.productionOrder || null,
      customerOrder: active.customerOrder || null,
      shipments,
      batch: {
        id: active.id,
        batchNumber: active.lotNumber,
        skuCode: active.materialCode || null,
        productName: active.materialName || null,
        status: batchStatus,
        targetVolume: numericQty,
        uom,
        tankNumber: active.tankNumber || null,
        productionOrder: active.productionOrder || null,
        customerOrder: active.customerOrder || null,
        isQuarantined: Boolean(active.isQuarantined),
      },
      traceabilityGraph: {
        forwardTree,
        backwardInputs,
        forwardOutputs: pallets,
        finishedGoodsLots,
        lots: chainLots,
        transactions: active.transactions || [],
        shipments,
        holdsCount,
      },
      auditTimestamp: new Date().toISOString(),
    };
  }

  async runRecallSimulation(tenantId: string, plantId: string, lotNumber: string, reason: string, userId: string) {
    const resolvedTenantId = requireTenantId(tenantId);
    const trimmed = String(lotNumber || "").trim();
    if (!trimmed) {
      throw new ValidationError("Lot or batch number is required for recall simulation.");
    }

    const trace = await warehouseService.getTraceability(resolvedTenantId, trimmed);
    if (trace.notFound || !trace.activeLot) {
      throw new NotFoundError("Lot / Batch", `No traceability record found for "${trimmed}" in your organization.`);
    }

    const active = trace.activeLot;
    const recallCode = `REC-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const affectedLots = (active.lots || []).map((l: any) => l.lotNumber).filter(Boolean);
    const affectedFinishedLots = Array.isArray(active.forwardTrace?.finishedGoodsLots)
      ? active.forwardTrace.finishedGoodsLots
      : [];
    const shipments = Array.isArray(active.forwardTrace?.shipments) ? active.forwardTrace.shipments : [];
    const customerShipmentsImpacted = shipments.map((sh: any) => ({
      customer: sh.customer || "Unknown Customer",
      shipment: sh.shipmentNumber || sh.id,
      status: sh.status || "UNKNOWN",
    }));
    const customersAffected = Array.from(
      new Set([
        ...(Array.isArray(active.forwardTrace?.customers) ? active.forwardTrace.customers : []),
        ...shipments.map((sh: any) => sh.customer).filter(Boolean),
      ])
    );
    const totalAffectedUnits = Number.parseFloat(String(active.quantity || "0")) || 0;
    const uom = active.productionOrder?.uom || String(active.quantity || "").replace(/^[\d.,\s]+/, "").trim() || null;

    const impactSummary = {
      affectedLot: active.lotNumber,
      affectedBatchId: active.id || null,
      productionOrderNumber: active.productionOrder?.orderNumber || null,
      affectedBatchesCount: 1,
      affectedLots,
      affectedFinishedLots,
      totalAffectedUnits,
      uom,
      customersAffected,
      customerShipmentsImpacted,
      quarantineImmediateAction: "Traceability scope computed strictly from live tenant database records.",
    };

    const [recall] = await db
      .insert(recallEvents)
      .values({
        tenantId: resolvedTenantId,
        plantId,
        recallCode,
        initiatedBy: userId,
        targetLotNumber: active.lotNumber,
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
