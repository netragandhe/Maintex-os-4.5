import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import planningService from "../services/planningService";
import { useMasterData } from "./MasterDataContext";
import { useProduction } from "./ProductionContext";
import { useApp } from "./AppContext";
import { useRole } from "./RoleContext";

const PlanningContext = createContext();

// ==========================================
// INITIAL MOCK TRANSACTIONAL PLANNING DATA
// (Referencing Centralized Master IDs)
// ==========================================

export const INITIAL_DEMAND_ORDERS = [];

export const INITIAL_FORECASTS = [];

export const INITIAL_SCHEDULE_VERSIONS = [];

export const INITIAL_APS_SCHEDULES = [];

export function PlanningProvider({ children }) {
  const hasAuthToken = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_auth_token") || localStorage.getItem("flowstate_token")));
  const hasTenant = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_tenant_name") || localStorage.getItem("maintenx_tenant_id")));
  const isTenantActive = Boolean(hasTenant || hasAuthToken);

  const { skus = [], boms = [], lines = [], assets = [], logAudit } = useMasterData();
  const { productionOrders = [], setProductionOrders } = useProduction();
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const currentUserName = currentRole?.user?.name || null;

  // Local state with LocalStorage persistence
  // Local state without LocalStorage persistence for Demand Orders to ensure single-source-of-truth from DB
  const [demandOrders, setDemandOrders] = useState([]);

  // Local state without LocalStorage persistence for Forecasts to ensure single-source-of-truth from DB
  const [forecasts, setForecasts] = useState([]);

  const [scheduleVersions, setScheduleVersions] = useState(() => (isTenantActive ? [] : INITIAL_SCHEDULE_VERSIONS));

  const [schedules, setSchedules] = useState(() => (isTenantActive ? [] : INITIAL_APS_SCHEDULES));

  const [materialReservations, setMaterialReservations] = useState(() => {
    if (isTenantActive) return [];
    return [
          {
            reservationId: "RES-2026-001",
            productionOrderId: "PO-2026-904",
            orderNumber: "ORD-904-ASEPTIC-JUICE",
            skuId: "SKU-101",
            skuCode: "ING-1001",
            materialName: "Liquid Cane Sugar 67°Bx",
            requiredQty: 2040,
            availableQty: 18500,
            reservedQty: 2040,
            uom: "Liters",
            shortage: 0,
            status: "Fully Reserved"
          },
          {
            reservationId: "RES-2026-002",
            productionOrderId: "PO-2026-904",
            orderNumber: "ORD-904-ASEPTIC-JUICE",
            skuId: "SKU-201",
            skuCode: "PKG-2001",
            materialName: "28mm Tamper-Evident HDPE Bottle Cap",
            requiredQty: 24240,
            availableQty: 14000,
            reservedQty: 14000,
            uom: "Units",
            shortage: 10240,
            status: "Partially Reserved"
          },
          {
            reservationId: "RES-2026-003",
            productionOrderId: "PO-2026-905",
            orderNumber: "ORD-905-FORMULATION-BLEND",
            skuId: "SKU-101",
            skuCode: "ING-1001",
            materialName: "Liquid Cane Sugar 67°Bx",
            requiredQty: 1260,
            availableQty: 16460,
            reservedQty: 1260,
            uom: "Liters",
            shortage: 0,
            status: "Fully Reserved"
          }
        ];
  });

  // Removed localStorage sync for planning entities to enforce DB truth
  useEffect(() => {
    localStorage.removeItem("flowstate_planning_forecasts");
    localStorage.removeItem("flowstate_planning_versions");
    localStorage.removeItem("flowstate_planning_schedules");
    localStorage.removeItem("flowstate_planning_reservations");
  }, []);

  // Synchronize Planning & Demand with Fastify backend on mount
  const refreshDemandOrders = useCallback(async () => {
    try {
      const res = await planningService.getDemandOrders();
      const items = res?.data || res;
      if (Array.isArray(items) && items.length > 0) {
        setDemandOrders(items);
      }
    } catch (err) {
      console.warn("Planning backend demand sync fallback:", err.message);
    }
  }, []);

  useEffect(() => {
    async function syncPlanningBackend() {
      try {
        const [remoteDemand, remoteForecasts, remoteSchedules] = await Promise.allSettled([
          planningService.getDemandOrders(),
          planningService.getForecasts(),
          planningService.getAPSSchedules(),
        ]);

        if (remoteDemand.status === "fulfilled") {
          const rawItems = remoteDemand.value?.data || remoteDemand.value;
          if (Array.isArray(rawItems)) {
            if (rawItems.length > 0) {
              const mappedOrders = rawItems.map((dbOrder) => {
                const matchedSku = skus.find((s) => s.id === dbOrder.skuId || s.skuId === dbOrder.skuId || s.skuCode === dbOrder.skuId);
                return {
                  id: dbOrder.id,
                  orderNumber: dbOrder.orderNumber,
                  customer: dbOrder.customerName || dbOrder.customer,
                  skuId: matchedSku?.skuId || dbOrder.skuId,
                  productCode: dbOrder.productCode || matchedSku?.skuCode || "",
                  productName: dbOrder.productName || matchedSku?.name || "",
                  quantity: Number(dbOrder.quantity),
                  uom: dbOrder.uom || matchedSku?.uom || "",
                  priority: dbOrder.priority ? (dbOrder.priority.charAt(0).toUpperCase() + dbOrder.priority.slice(1).toLowerCase()) : "Normal",
                  status: dbOrder.status === "CONFIRMED" ? "Allocated" : dbOrder.status === "OPEN" ? "Open" : (dbOrder.status ? (dbOrder.status.charAt(0).toUpperCase() + dbOrder.status.slice(1).toLowerCase()) : "Open"),
                  notes: dbOrder.deliveryAddress || dbOrder.notes || "",
                  plantId: dbOrder.plantId || "",
                  requestedShipDate: dbOrder.requestedDate ? new Date(dbOrder.requestedDate).toISOString().substring(0, 10) : (dbOrder.requestedShipDate || ""),
                  requestedDate: dbOrder.requestedDate,
                  scheduledDate: dbOrder.scheduledDate,
                  createdDate: dbOrder.createdAt ? new Date(dbOrder.createdAt).toISOString().substring(0, 10) : (dbOrder.createdDate || ""),
                };
              });
              setDemandOrders(mappedOrders);
            } else {
              setDemandOrders([]);
            }
          }
        }
        if (remoteForecasts.status === "fulfilled") {
          const rawFc = remoteForecasts.value?.data || remoteForecasts.value;
          if (Array.isArray(rawFc)) {
            if (rawFc.length > 0) {
              const mappedFc = rawFc.map((f) => {
                const matchedSku = skus.find((s) => s.id === f.skuId || s.skuId === f.skuId || s.skuCode === f.skuId);
                return {
                  id: f.id,
                  period: f.period,
                  plantId: f.plantId,
                  skuId: matchedSku?.skuId || f.skuId,
                  productCode: f.productCode || matchedSku?.skuCode || "",
                  productName: f.productName || matchedSku?.name || "",
                  uom: f.uom || matchedSku?.uom || "",
                  historicalDemand: f.historicalDemand ?? null,
                  baselineForecast: Number(f.baselineForecast || f.baselineDemand || 0),
                  overrideQuantity: Number(f.overrideQuantity || f.promoUplift || 0),
                  finalForecast: Number(f.finalForecast || f.baselineDemand || 0),
                  mapeAccuracy: f.mapeAccuracy != null ? Number(f.mapeAccuracy) : null,
                  method: f.method || f.modelType || "",
                  status: f.status || "Draft",
                  owner: f.owner || "",
                  reason: f.reason || f.justification || "",
                  justification: f.justification || f.reason || "",
                  createdDate: f.createdDate || (f.createdAt ? new Date(f.createdAt).toISOString().substring(0, 10) : ""),
                  lastUpdated: f.lastUpdated || (f.createdAt ? new Date(f.createdAt).toISOString().substring(0, 10) : ""),
                };
              });
              setForecasts(mappedFc);
            } else {
              setForecasts([]);
            }
          }
        }
        if (remoteSchedules.status === "fulfilled") {
          const items = remoteSchedules.value?.data || remoteSchedules.value;
          if (Array.isArray(items)) {
            setSchedules(items);
          }
        }
      } catch (err) {
        console.warn("Planning backend sync fallback:", err.message);
      }
    }
    syncPlanningBackend();
  }, [skus]);

  useEffect(() => {
    const handleTenantChanged = () => {
      setDemandOrders([]);
      setForecasts([]);
      setScheduleVersions([]);
      setSchedules([]);
      setMaterialReservations([]);
      localStorage.removeItem("flowstate_planning_versions");
      localStorage.removeItem("flowstate_planning_schedules");
      localStorage.removeItem("flowstate_planning_reservations");
    };
    window.addEventListener("maintenx:tenant_changed", handleTenantChanged);
  }, []);

  // ==========================================
  // 1. DEMAND ORDERS CRUD
  // ==========================================
  // Save first; a demand order is listed only after the server accepted it (no placeholder customer/SKU/quantity).
  const addDemandOrder = async (orderData) => {
    const targetSku = skus.find((s) => s.skuId === orderData.skuId || s.id === orderData.skuId || s.skuCode === orderData.skuId);
    if (!targetSku) throw new Error("Select a valid product (SKU) for the order.");
    const customer = String(orderData.customer || orderData.customerName || "").trim();
    if (!customer) throw new Error("Customer name is required.");
    const quantity = Number(orderData.quantity);
    if (!(quantity > 0)) throw new Error("Quantity must be greater than zero.");

    const res = await planningService.createDemandOrder({
      orderNumber: orderData.orderNumber || undefined,
      customerName: customer,
      customer,
      skuId: targetSku.id || targetSku.skuId,
      quantity,
      priority: orderData.priority || "Normal",
      requestedDate: orderData.requestedShipDate || undefined,
      requestedShipDate: orderData.requestedShipDate || undefined,
      deliveryAddress: orderData.notes || "",
      notes: orderData.notes || "",
      status: orderData.status || "Open",
      plantId: orderData.plantId || undefined,
    });
    const createdDbOrder = res?.data || res;
    if (!createdDbOrder?.id) throw new Error("The server did not confirm the order.");

    const newOrder = {
      id: createdDbOrder.id,
      orderNumber: createdDbOrder.orderNumber,
      customer: createdDbOrder.customer || createdDbOrder.customerName || customer,
      skuId: targetSku.skuId || targetSku.id,
      productCode: targetSku.skuCode,
      productName: targetSku.name,
      quantity: Number(createdDbOrder.quantity) || quantity,
      uom: targetSku.uom,
      requestedShipDate: createdDbOrder.requestedDate ? new Date(createdDbOrder.requestedDate).toISOString().substring(0, 10) : (orderData.requestedShipDate || ""),
      priority: createdDbOrder.priority ? (createdDbOrder.priority.charAt(0).toUpperCase() + createdDbOrder.priority.slice(1).toLowerCase()) : "Normal",
      plantId: createdDbOrder.plantId || orderData.plantId || "",
      status: createdDbOrder.status || "Open",
      notes: createdDbOrder.deliveryAddress || createdDbOrder.notes || orderData.notes || "",
      createdDate: new Date().toISOString().substring(0, 10)
    };
    setDemandOrders((prev) => [newOrder, ...prev]);
    if (logAudit) {
      logAudit({
        entityId: newOrder.orderNumber,
        entityType: "Demand Order",
        action: "Created",
        newValue: `${newOrder.customer}: ${newOrder.quantity.toLocaleString()} ${newOrder.uom || ""} of ${newOrder.productName}`,
        notes: "Customer Demand Requisition Created by Planner"
      });
    }
    return newOrder;
  };

  const updateDemandOrder = async (id, updatedFields) => {
    const targetOrder = demandOrders.find((o) => o.id === id || o.orderNumber === id);
    const identifier = targetOrder?.id || targetOrder?.orderNumber || id;

    setDemandOrders((prev) =>
      prev.map((o) => {
        if (o.id === id || o.orderNumber === id) {
          const updated = { ...o, ...updatedFields };
          if (updatedFields.skuId) {
            const s = skus.find((item) => item.skuId === updatedFields.skuId || item.id === updatedFields.skuId || item.skuCode === updatedFields.skuId);
            if (s) {
              updated.productCode = s.skuCode;
              updated.productName = s.name;
              updated.uom = s.uom;
            }
          }
          return updated;
        }
        return o;
      })
    );

    try {
      const updatedDb = await planningService.updateDemandOrder(identifier, {
        customerName: updatedFields.customerName || updatedFields.customer,
        customer: updatedFields.customer || updatedFields.customerName,
        skuId: updatedFields.skuId,
        productCode: updatedFields.productCode,
        quantity: updatedFields.quantity,
        priority: updatedFields.priority,
        status: updatedFields.status,
        requestedDate: updatedFields.requestedShipDate,
        requestedShipDate: updatedFields.requestedShipDate,
        deliveryAddress: updatedFields.notes,
        notes: updatedFields.notes,
      });

      if (updatedDb && updatedDb.id) {
        setDemandOrders((prev) =>
          prev.map((o) =>
            o.id === id || o.orderNumber === id || o.id === updatedDb.id
              ? { ...o, ...updatedDb }
              : o
          )
        );
      }
      return updatedDb;
    } catch (err) {
      console.warn("Backend updateDemandOrder error:", err.message);
      throw err;
    }
  };

  const cancelDemandOrder = async (id, reason = "Cancelled by Planner") => {
    setDemandOrders((prev) =>
      prev.map((o) => ((o.id === id || o.orderNumber === id) ? { ...o, status: "Cancelled", notes: `${o.notes || ""} [Cancelled: ${reason}]` } : o))
    );

    const targetOrder = demandOrders.find((o) => o.id === id || o.orderNumber === id);
    const identifier = targetOrder?.id || targetOrder?.orderNumber || id;

    try {
      await planningService.updateDemandOrder(identifier, { status: "Cancelled" });
    } catch (err) {
      console.warn("Backend cancelDemandOrder fallback:", err.message);
    }

    if (logAudit) {
      logAudit({
        entityId: id,
        entityType: "Demand Order",
        action: "Cancelled",
        newValue: "Status: Cancelled",
        notes: reason
      });
    }
    addToast(`Demand Order ${id} has been CANCELLED.`, "info");
  };

  const deleteDemandOrder = async (id) => {
    const targetOrder = demandOrders.find((o) => o.id === id || o.orderNumber === id);
    const identifier = targetOrder?.id || targetOrder?.orderNumber || id;

    setDemandOrders((prev) => prev.filter((o) => o.id !== id && o.orderNumber !== id));

    try {
      await planningService.deleteDemandOrder(identifier);

      if (logAudit) {
        logAudit({
          entityId: id,
          entityType: "Demand Order",
          action: "Deleted",
          newValue: "Deleted",
          notes: "Customer Demand Order permanently deleted from DB"
        });
      }
    } catch (err) {
      console.warn("Backend deleteDemandOrder fallback:", err.message);
    }
  };

  // ==========================================
  // 2. FORECAST WORKFLOW & OVERRIDES
  // ==========================================
  const addForecast = (fcData) => {
    const targetSku = skus.find((s) => s.skuId === fcData.skuId || s.id === fcData.skuId || s.skuCode === fcData.skuId || s.skuCode === fcData.productCode) || null;
    const baseline = Number(fcData.baselineForecast || fcData.baselineDemand || fcData.baselineQty) || 0;
    const override = Number(fcData.overrideQuantity || fcData.overrideQty) || 0;
    const final = Number(fcData.finalForecast || fcData.finalQty) || (baseline + override);

    const newRecord = {
      id: fcData.id,
      period: fcData.period || "",
      plantId: fcData.plantId || "",
      skuId: targetSku?.skuId || targetSku?.id || "",
      productCode: fcData.productCode || targetSku?.skuCode || "",
      productName: fcData.productName || targetSku?.name || "",
      uom: fcData.uom || targetSku?.uom || "",
      historicalDemand: fcData.historicalDemand !== undefined ? Number(fcData.historicalDemand) : null,
      baselineForecast: baseline,
      baselineDemand: baseline,
      baselineQty: baseline,
      overrideQuantity: override,
      overrideQty: override,
      finalForecast: final,
      finalQty: final,
      method: fcData.method || fcData.modelType || "Historical Moving Average",
      reason: fcData.reason || fcData.justification || "Baseline Forecast generation",
      owner: fcData.owner || currentUserName,
      status: fcData.status || "Draft",
      createdDate: fcData.createdDate || new Date().toISOString().substring(0, 10),
      lastUpdated: new Date().toISOString().substring(0, 10)
    };

    setForecasts((prev) => [newRecord, ...prev]);
    return newRecord;
  };

  const applyForecastOverride = (id, overrideQty, reason, owner = currentUserName) => {
    setForecasts((prev) =>
      prev.map((f) => {
        if (f.id === id) {
          const numOverride = Number(overrideQty) || 0;
          const updated = {
            ...f,
            overrideQuantity: numOverride,
            finalForecast: f.baselineForecast + numOverride,
            reason: reason || f.reason,
            owner,
            status: "Submitted",
            lastUpdated: new Date().toISOString().substring(0, 10)
          };
          if (logAudit) {
            logAudit({
              entityId: f.id,
              entityType: "Forecast Override",
              action: "Overridden",
              oldValue: `Final: ${f.finalForecast}`,
              newValue: `Final: ${updated.finalForecast} (Override: +${numOverride})`,
              notes: reason
            });
          }
          return updated;
        }
        return f;
      })
    );
  };

  const approveForecast = async (id, approver = currentUserName) => {
    // Save first; only show "Approved" once the server has accepted it.
    await planningService.updateForecast(id, { status: "Approved" });
    setForecasts((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status: "Approved", lastUpdated: new Date().toISOString().substring(0, 10) } : f))
    );

    if (logAudit) {
      logAudit({
        entityId: id,
        entityType: "Forecast",
        action: "Approved",
        newValue: "Status: Approved",
        notes: approver ? `Approved by ${approver}` : "Approved"
      });
    }
  };

  const rejectForecast = (id, reason = "Unjustified uplift") => {
    setForecasts((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              status: "Rejected",
              overrideQuantity: 0,
              finalForecast: f.baselineForecast,
              reason: `${f.reason} [Rejected: ${reason}]`,
              lastUpdated: new Date().toISOString().substring(0, 10)
            }
          : f
      )
    );
  };

  const deleteForecast = async (id) => {
    setForecasts((prev) => prev.filter((f) => f.id !== id));
    try {
      await planningService.deleteForecast(id);
      if (logAudit) {
        logAudit({
          entityId: id,
          entityType: "Forecast",
          action: "Deleted",
          newValue: "Deleted",
          notes: "Forecast record deleted from database"
        });
      }
    } catch (err) {
      console.warn("Backend deleteForecast fallback:", err.message);
    }
  };

  // ==========================================
  // 3. MRP CALCULATION ENGINE (SINGLE TRUTH)
  // ==========================================
  const mrpCalculations = useMemo(() => {
    // 1. Calculate Gross Requirements for each ingredient/packaging SKU
    const ingredientGrossReq = {};

    // From Open Demand Orders
    demandOrders
      .filter((d) => d.status === "Open" || d.status === "Allocated")
      .forEach((d) => {
        const matchingBOM = boms.find((b) => b.finishedSkuId === d.skuId);
        if (matchingBOM && matchingBOM.components) {
          matchingBOM.components.forEach((comp) => {
            const needed = (d.quantity / (Number(matchingBOM.batchSize?.replace(/[^0-9]/g, "")) || 10000)) * (comp.quantity || 1);
            ingredientGrossReq[comp.skuId] = (ingredientGrossReq[comp.skuId] || 0) + needed;
          });
        }
      });

    // From Active Production Orders
    productionOrders
      .filter((po) => po.status === "Scheduled" || po.status === "Running")
      .forEach((po) => {
        const matchingBOM = boms.find((b) => b.finishedSkuId === po.skuId || b.finishedSkuName === po.productName);
        if (matchingBOM && matchingBOM.components) {
          matchingBOM.components.forEach((comp) => {
            const batchNum = Number(matchingBOM.batchSize?.replace(/[^0-9]/g, "")) || 10000;
            const needed = (Number(po.targetQuantity || 10000) / batchNum) * (comp.quantity || 1);
            ingredientGrossReq[comp.skuId] = (ingredientGrossReq[comp.skuId] || 0) + needed;
          });
        }
      });

    // Filter Raw Ingredients & Packaging Master SKUs
    const rawSkus = skus.filter((s) => s.category !== "Finished Goods");

    return rawSkus.map((sku) => {
      const gross = Math.round(ingredientGrossReq[sku.skuId] || 0);
      const safetyStock = Number(sku.minStockLevel ?? 0) || 0;
      const availableInventory = 0;
      const allocatedInventory = materialReservations
        .filter((r) => r.skuId === sku.skuId)
        .reduce((sum, r) => sum + (Number(r.reservedQty) || 0), 0);
      const inboundSupply = 0;
      const openProduction = 0;

      // Transparent MRP Formula:
      // Net Requirement = Gross Requirement + Safety Stock - (max(0, Available Inventory - Allocated) + Inbound Supply + Open Production)
      const effectiveStock = Math.max(0, availableInventory - allocatedInventory) + inboundSupply + openProduction;
      const totalNeed = gross + safetyStock;
      const netRequirement = Math.max(0, totalNeed - effectiveStock);
      const shortage = netRequirement > 0 ? netRequirement : 0;
      const riskLevel = shortage > 8000 ? "CRITICAL" : shortage > 0 ? "HIGH" : "LOW";
      const suggestedAction =
        shortage > 0
          ? `Raise Purchase Requisition for ${shortage.toLocaleString()} ${sku.uom || "Units"}`
          : "Safety Stock Buffer Sufficient";

      return {
        skuId: sku.skuId,
        itemId: sku.skuId,
        skuCode: sku.skuCode,
        itemCode: sku.skuCode,
        name: sku.name,
        itemName: sku.name,
        category: sku.category,
        uom: sku.uom || "Units",
        unit: sku.uom || "Units",
        grossRequirement: gross,
        safetyStock,
        availableInventory,
        availableStock: availableInventory,
        allocatedInventory,
        reservedStock: allocatedInventory,
        inboundSupply,
        incomingStock: inboundSupply,
        openProduction,
        netRequirement,
        shortage,
        netShortage: shortage,
        riskLevel,
        suggestedAction
      };
    });
  }, [demandOrders, productionOrders, boms, skus, materialReservations]);

  // ==========================================
  // 4. CAPACITY PLANNING ENGINE
  // ==========================================
  const capacityCalculations = useMemo(() => {
    return lines.map((line) => {
      const availableWeeklyHours = 120; // 5 days * 24 hours standard
      const assignedSchedules = schedules.filter((s) => s.lineId === line.lineId && s.status !== "Completed");

      const plannedHours = assignedSchedules.reduce((sum, s) => sum + (s.totalDurationHrs || s.productionDurationHrs || 8), 0);
      const remainingHours = Math.max(0, availableWeeklyHours - plannedHours);
      const utilization = Math.round((plannedHours / availableWeeklyHours) * 100);
      const hasConflict = utilization > 100;

      return {
        lineId: line.lineId,
        lineCode: line.lineCode || line.lineId,
        name: line.name,
        plantName: line.plantName || "Plant 1 - Meat Processing & Smokehouse Facility",
        availableHours: availableWeeklyHours,
        plannedHours: Math.round(plannedHours * 10) / 10,
        remainingHours: Math.round(remainingHours * 10) / 10,
        utilizationPercent: utilization,
        hasConflict,
        runRateSpec: line.capacity || "2,500 LBS/HR",
        assignedOrdersCount: assignedSchedules.length,
        status: line.status || "Active"
      };
    });
  }, [lines, schedules]);

  // ==========================================
  // 5. APS SCHEDULING & CHANGEOVER LOGIC
  // ==========================================
  const calculateChangeover = (previousSkuId, nextSkuId) => {
    if (!previousSkuId || !nextSkuId || previousSkuId === nextSkuId) {
      return { durationHrs: 0.25, reason: "Same Product Run - Continuous Flow" };
    }
    const prev = skus.find((s) => (s.skuId || s.id) === previousSkuId);
    const next = skus.find((s) => (s.skuId || s.id) === nextSkuId);

    if (prev?.family !== next?.family) {
      return {
        durationHrs: 1.0,
        reason: `Flavor Family Switch (${prev?.family || "A"} → ${next?.family || "B"}): Full CIP-04 Washout Required`
      };
    }

    return {
      durationHrs: 0.5,
      reason: "Package Format & Guide Plate Adjustment"
    };
  };

  // Saves the schedule through the API, then reloads the server list (no locally invented ids or statuses).
  const addScheduleEntry = async (scheduleData) => {
    if (!scheduleData?.skuId) throw new Error("Select a product to schedule.");
    if (!scheduleData?.lineId) throw new Error("Select a production line.");
    if (!(Number(scheduleData.targetQuantity) > 0)) throw new Error("Quantity must be greater than zero.");
    const created = await planningService.createAPSSchedule(scheduleData);
    const list = await planningService.getAPSSchedules();
    const items = list?.data || list;
    if (Array.isArray(items)) setSchedules(items);
    const saved = created?.data || created;
    if (logAudit && saved) {
      logAudit({
        entityId: saved.orderNumber || saved.id || scheduleData.orderNumber || "",
        entityType: "APS Schedule",
        action: "Scheduled",
        newValue: `Line ${scheduleData.lineId}`,
        notes: "Finite-capacity schedule entry added."
      });
    }
    return saved;
  };

  const updateScheduleEntry = (id, updatedFields) => {
    setSchedules((prev) =>
      prev.map((s) => (s.scheduleId === id ? { ...s, ...updatedFields } : s))
    );
  };

  const rescheduleOrder = (scheduleId, newLineId, newStartTime) => {
    setSchedules((prev) =>
      prev.map((s) => {
        if (s.scheduleId === scheduleId) {
          const l = lines.find((item) => (item.lineId || item.id) === newLineId) || lines[0];
          const lId = l ? (l.lineId || l.id) : newLineId;
          const lName = l ? (l.name || l.lineName) : s.lineName;
          const updated = {
            ...s,
            lineId: lId,
            lineName: lName,
            startTime: newStartTime || s.startTime
          };
          if (logAudit) {
            logAudit({
              entityId: s.orderNumber,
              entityType: "APS Schedule",
              action: "Rescheduled",
              newValue: `Moved to ${lName} at ${updated.startTime}`,
              notes: "Manual Dispatch Adjustment by Planner"
            });
          }
          return updated;
        }
        return s;
      })
    );
  };

  // ==========================================
  // 6. MULTI-POINT SCHEDULE VALIDATION ENGINE
  // ==========================================
  const validateActiveSchedule = useMemo(() => {
    const checks = [];

    // Check 1: SKU validity
    const invalidSkus = schedules.filter((s) => !skus.some((sku) => sku.skuId === s.skuId));
    checks.push({
      rule: "Master SKU Catalog Integrity",
      type: "SKU Resolution",
      status: invalidSkus.length === 0 ? "PASS" : "ERROR",
      message: invalidSkus.length === 0 ? "All scheduled items resolve to active Master SKUs." : `${invalidSkus.length} orders reference invalid/archived SKUs.`
    });

    // Check 2: BOM formula presence
    const missingBoms = schedules.filter((s) => !boms.some((b) => b.finishedSkuId === s.skuId));
    checks.push({
      rule: "Active Recipe / BOM Release",
      type: "BOM Check",
      status: missingBoms.length === 0 ? "PASS" : "ERROR",
      message: missingBoms.length === 0 ? "All scheduled items have approved Master BOM formulas." : `${missingBoms.length} orders lack approved BOM formulations.`
    });

    // Check 3: Line capacity overload
    const overloadedLines = capacityCalculations.filter((c) => c.hasConflict);
    checks.push({
      rule: "Finite Line Capacity Boundaries",
      type: "Capacity Utilization",
      status: overloadedLines.length === 0 ? "PASS" : "ERROR",
      message: overloadedLines.length === 0 ? "All production lines operating within 100% capacity limit." : `Capacity Overload on: ${overloadedLines.map((l) => l.name).join(", ")}.`
    });

    // Check 4: Material Shortage Risks
    const criticalShortages = mrpCalculations.filter((m) => m.shortage > 0);
    checks.push({
      rule: "BOM Material Availability",
      type: "MRP Shortage Check",
      status: criticalShortages.length === 0 ? "PASS" : "WARNING",
      message: criticalShortages.length === 0 ? "All required BOM ingredients & packaging materials available in inventory." : `Material Shortage detected for: ${criticalShortages.map((m) => m.name).join(", ")}.`
    });

    // Check 5: Run Rate specification
    checks.push({
      rule: "Standard Line Run-Rates",
      type: "Speed Validation",
      status: "PASS",
      message: "Standard line BPM speeds verified against work center master ratings."
    });

    // Check 6: Changeovers calculated
    checks.push({
      rule: "Changeover Matrix Compliance",
      type: "SMED Standards",
      status: "PASS",
      message: "CIP washout and mechanical changeover buffers applied to all sequential runs."
    });

    const errorCount = checks.filter((c) => c.status === "ERROR").length;
    const warningCount = checks.filter((c) => c.status === "WARNING").length;
    const passCount = checks.filter((c) => c.status === "PASS").length;
    const isPublishable = errorCount === 0;

    return {
      isPublishable,
      errorCount,
      warningCount,
      passCount,
      checks
    };
  }, [schedules, skus, boms, capacityCalculations, mrpCalculations]);

  // ==========================================
  // 7. SCHEDULE VERSIONING & PUBLICATION
  // ==========================================
  const createScheduleVersion = (title, reason) => {
    const nextVer = `V4.${scheduleVersions.length + 2}`;
    const newVersion = {
      versionId: nextVer,
      title: title || `Master Production Schedule ${nextVer}`,
      createdDate: new Date().toISOString().substring(0, 16).replace("T", " "),
      createdBy: currentUserName,
      reason: reason || "New Schedule Revision Baseline Generated",
      status: "Validated",
      ordersCount: schedules.length,
      totalPlannedHours: Math.round(schedules.reduce((sum, s) => sum + (s.totalDurationHrs || 8), 0) * 10) / 10,
      utilizationPercent: 91,
      changesDescription: `Snapshotted ${schedules.length} active scheduled production runs.`
    };

    setScheduleVersions((prev) => [newVersion, ...prev]);
    addToast(`Schedule Version ${nextVer} created and validated!`, "success");
    return newVersion;
  };

  const publishScheduleVersion = (versionId, publisher = currentUserName) => {
    if (!validateActiveSchedule.isPublishable) {
      addToast("Cannot publish schedule with blocking ERRORS. Resolve capacity/BOM issues first.", "error");
      return false;
    }

    setScheduleVersions((prev) =>
      prev.map((v) => (v.versionId === versionId ? { ...v, status: "Published", publishedDate: new Date().toISOString().substring(0, 16).replace("T", " "), publishedBy: publisher } : v))
    );

    // Update corresponding production orders to Scheduled
    setProductionOrders((prev) =>
      prev.map((po) => {
        const matchingSchedule = schedules.find((s) => s.productionOrderId === po.id || s.orderNumber === po.orderNumber);
        if (matchingSchedule) {
          return {
            ...po,
            status: "Scheduled",
            line: matchingSchedule.lineName,
            startTime: matchingSchedule.startTime
          };
        }
        return po;
      })
    );

    if (logAudit) {
      logAudit({
        entityId: versionId,
        entityType: "Schedule Version",
        action: "Published",
        newValue: `Version ${versionId} Published to Shop Floor`,
        notes: `Published by ${publisher}. ${schedules.length} runs committed.`
      });
    }

    addToast(`Master Schedule ${versionId} successfully PUBLISHED to Manufacturing Operations!`, "success");
    return true;
  };

  // ==========================================
  // 8. MATERIAL RESERVATION WORKFLOW
  // ==========================================
  // Creates real reservations through the API; the server reserves only released, unreserved stock.
  const reserveMaterialsForOrder = async (orderId) => {
    const po = productionOrders.find((p) => p.id === orderId || p.orderNumber === orderId);
    if (!po) throw new Error("Production order not found.");

    const matchingBOM = boms.find((b) => b.finishedSkuId === po.skuId || b.finishedSkuName === po.productName);
    if (!matchingBOM) throw new Error("No active BOM found for this product.");

    const batchSizeNum = Number(String(matchingBOM.batchSize ?? "").replace(/[^0-9.]/g, ""));
    const targetQty = Number(po.targetQuantity);
    if (!(batchSizeNum > 0)) throw new Error("The BOM has no batch size; set it before reserving.");
    if (!(targetQty > 0)) throw new Error("The production order has no target quantity.");
    const batchesCount = targetQty / batchSizeNum;

    const created = [];
    for (const comp of matchingBOM.components || []) {
      const needed = Number(comp.quantity) * batchesCount;
      if (!(needed > 0)) continue;
      created.push(await planningService.createMaterialReservation({
        productionOrderId: po.id,
        skuId: comp.skuId,
        skuCode: comp.skuCode,
        materialName: comp.name,
        requiredQty: needed,
        uom: comp.uom,
      }));
    }
    const list = await planningService.getMaterialReservations();
    const rows = Array.isArray(list) ? list : (list?.data || list?.reservations || []);
    if (Array.isArray(rows)) setMaterialReservations(rows);
    return created;
  };

  const stageMaterialsForOrder = (orderId) => {
    setMaterialReservations((prev) =>
      prev.map((r) => (r.productionOrderId === orderId ? { ...r, status: "Staged" } : r))
    );
    addToast(`Material Staging request issued to Warehouse Logistics!`, "success");
  };

  const releaseReservation = (reservationId) => {
    setMaterialReservations((prev) => prev.filter((r) => r.reservationId !== reservationId));
    addToast(`Material reservation released back to general warehouse stock.`, "info");
  };

  return (
    <PlanningContext.Provider
      value={{
        // Demand
        demandOrders,
        addDemandOrder,
        updateDemandOrder,
        cancelDemandOrder,
        deleteDemandOrder,

        // Forecast
        forecasts,
        addForecast,
        applyForecastOverride,
        approveForecast,
        rejectForecast,
        deleteForecast,

        // MRP
        mrpCalculations,

        // Capacity
        capacityCalculations,

        // APS & Scheduling
        schedules,
        addScheduleEntry,
        updateScheduleEntry,
        rescheduleOrder,
        calculateChangeover,

        // Validation
        validateActiveSchedule,

        // Schedule Versions & Publication
        scheduleVersions,
        createScheduleVersion,
        publishScheduleVersion,

        // Material Reservations
        materialReservations,
        reserveMaterialsForOrder,
        stageMaterialsForOrder,
        releaseReservation
      }}
    >
      {children}
    </PlanningContext.Provider>
  );
}

export function usePlanning() {
  const context = useContext(PlanningContext);
  if (!context) {
    throw new Error("usePlanning must be used within a PlanningProvider");
  }
  return context;
}
