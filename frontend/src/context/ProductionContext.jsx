import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import productionService from "../services/productionService";
import apiClient from "../services/apiClient";

const ProductionContext = createContext();

const SHIFT_HANDOFF_ALLOWED_ROLES = new Set([
  "operator",
  "line_lead",
  "supervisor",
  "plant_manager",
  "admin",
  "company_admin",
  "master_admin",
  "super_admin",
  "system_admin",
]);

function getCurrentUserRole() {
  try {
    const token = apiClient.getToken();
    if (!token || !token.includes(".")) return "";
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return String(payload?.role || payload?.roleCode || "").toLowerCase();
  } catch {
    return "";
  }
}

export function ProductionProvider({ children }) {
  const [productionOrders, setProductionOrders] = useState([]);
  const [batches, setBatches] = useState([]);
  const [shiftHandoffs, setShiftHandoffs] = useState([]);
  const [machines, setMachines] = useState([]);
  const [downtimeEvents, setDowntimeEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  // Sync state with backend on mount
  const syncWithBackend = useCallback(async () => {
    if (!apiClient.getToken()) return;
    setIsLoading(true);
    try {
      const role = getCurrentUserRole();
      const canReadHandoffs = SHIFT_HANDOFF_ALLOWED_ROLES.has(role);

      const [remoteOrders, remoteBatches, remoteMachines, remoteDowntime, remoteHandoffs] = await Promise.allSettled([
        productionService.getOrders(),
        productionService.getBatches(),
        productionService.getMachines(),
        productionService.getDowntime(),
        canReadHandoffs ? productionService.getShiftHandoffs() : Promise.resolve([]),
      ]);

      const extract = (res) => {
        if (res.status !== "fulfilled") return null;
        const val = res.value;
        if (Array.isArray(val)) return val;
        if (Array.isArray(val?.data)) return val.data;
        if (Array.isArray(val?.data?.data)) return val.data.data;
        return null;
      };

      const ordersList = extract(remoteOrders);
      if (ordersList !== null) setProductionOrders(ordersList);

      const batchesList = extract(remoteBatches);
      if (batchesList !== null) setBatches(batchesList);

      const machinesList = extract(remoteMachines);
      if (machinesList !== null) setMachines(machinesList);

      const downtimeList = extract(remoteDowntime);
      if (downtimeList !== null) setDowntimeEvents(downtimeList);

      const handoffsList = extract(remoteHandoffs);
      if (handoffsList !== null) setShiftHandoffs(handoffsList);
    } catch (err) {
      console.warn("Production backend sync fallback:", err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncWithBackend();
  }, [syncWithBackend]);

  useEffect(() => {
    const handleTenantChanged = () => {
      setProductionOrders([]);
      setBatches([]);
      setShiftHandoffs([]);
      localStorage.removeItem("flowstate_production_orders");
      localStorage.removeItem("flowstate_batches");
    };
    window.addEventListener("maintenx:tenant_changed", handleTenantChanged);
    return () => window.removeEventListener("maintenx:tenant_changed", handleTenantChanged);
  }, []);

  useEffect(() => {
    localStorage.removeItem("flowstate_production_orders");
    localStorage.removeItem("flowstate_batches");
  }, []);

  const updateOrderStatus = async (orderId, status) => {
    const res = await productionService.updateOrderStatus(orderId, status);
    const updated = res?.data || res;
    setProductionOrders((prev) =>
      prev.map((o) => (o.id === orderId || o.orderNumber === orderId ? { ...o, ...(updated && typeof updated === "object" ? updated : {}), status } : o))
    );
    return updated;
  };

  const deleteProductionOrder = async (orderId) => {
    await productionService.deleteOrder(orderId);
    setProductionOrders((prev) =>
      prev.filter((o) => o.id !== orderId && o.orderNumber !== orderId)
    );
    return true;
  };

  const updateOrderQuantity = async (orderId, producedQuantity, scrapQuantity = 0) => {
    const res = await productionService.recordOperatorEntry({
      orderId,
      goodUnitsIncrement: Number(producedQuantity) || 0,
      scrapUnitsIncrement: Number(scrapQuantity) || 0
    });
    setProductionOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, producedQuantity: Number(producedQuantity) || 0, scrapQuantity: Number(scrapQuantity) || 0 } : o))
    );
    return res?.data || res;
  };

  const createProductionOrder = async (orderData) => {
    const created = await productionService.createOrder(orderData);
    const actualOrder = created?.order || created?.data || created;
    if (!actualOrder?.id) {
      throw new Error("The server did not confirm the production order.");
    }

    try {
      const remote = await productionService.getOrders();
      const list = Array.isArray(remote) ? remote : (Array.isArray(remote?.data) ? remote.data : (Array.isArray(remote?.data?.data) ? remote.data.data : null));
      if (Array.isArray(list)) {
        setProductionOrders(list);
        return actualOrder;
      }
    } catch (syncErr) {
      console.warn("Backend orders resync failed:", syncErr.message);
    }

    setProductionOrders((prev) => [actualOrder, ...prev.filter((o) => o.id !== actualOrder.id)]);
    return actualOrder;
  };

  const updateProductionOrder = async (orderId, orderData) => {
    try {
      const res = await productionService.updateOrder(orderId, orderData);
      const updated = res?.data || res;
      setProductionOrders((prev) =>
        prev.map((o) => (o.id === orderId || o.orderNumber === orderId ? { ...o, ...updated } : o))
      );
      return updated;
    } catch (err) {
      console.warn("Failed to update order on backend:", err.message);
      throw err;
    }
  };

  const advanceBatchStep = async (batchId, nextStepName, progress, stepNumber = 1, stepPayload = {}) => {
    const res = await productionService.advanceBatchStep(batchId, {
      stepNumber: Number(stepNumber) || 1,
      status: "COMPLETED",
      operatorNotes: `Advanced to ${nextStepName}`,
      ...stepPayload,
    });
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? { ...b, currentStep: nextStepName, progressPercent: progress }
          : b
      )
    );
    return res?.data || res;
  };

  const recordOperatorEntry = async (entryData) => {
    return await productionService.recordOperatorEntry(entryData);
  };

  const logDowntime = async (downtimeData) => {
    return await productionService.logDowntime(downtimeData);
  };

  const updateMachineStatus = async (machineId, newStatus) => {
    const res = await productionService.updateMachineStatus(machineId, newStatus);
    setMachines((prev) =>
      prev.map((m) => (m.id === machineId || m.machineCode === machineId ? { ...m, status: newStatus } : m))
    );
    return res?.data || res;
  };

  // Saved first; the handoff is listed only after the server accepted it.
  const addShiftHandoff = async (handoff) => {
    if (!String(handoff?.notes || "").trim()) throw new Error("Handoff notes are required.");
    const res = await productionService.createShiftHandoff(handoff);
    const saved = res?.data?.data || res?.data || res;
    if (!saved?.id) throw new Error("The server did not confirm the shift handoff.");
    const newH = { ...handoff, ...saved, timestamp: new Date().toISOString().replace("T", " ").substring(0, 16) };
    setShiftHandoffs((prev) => [newH, ...prev]);
    return newH;
  };

  return (
    <ProductionContext.Provider
      value={{
        productionOrders,
        setProductionOrders,
        updateOrderStatus,
        deleteProductionOrder,
        updateOrderQuantity,
        createProductionOrder,
        updateProductionOrder,
        batches,
        advanceBatchStep,
        recordOperatorEntry,
        logDowntime,
        shiftHandoffs,
        addShiftHandoff,
        machines,
        setMachines,
        updateMachineStatus,
        downtimeEvents,
        setDowntimeEvents,
        isLoading,
        syncWithBackend
      }}
    >
      {children}
    </ProductionContext.Provider>
  );
}

export const useProduction = () => useContext(ProductionContext);
