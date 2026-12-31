import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { INITIAL_INVENTORY_LOTS, WAREHOUSE_ZONES } from "../data/mockInventory";
import warehouseService from "../services/warehouseService";
import apiClient from "../services/apiClient";
import { useRole } from "./RoleContext";

const InventoryContext = createContext();

export function InventoryProvider({ children }) {
  const { currentRole } = useRole() || {};
  const currentUserName = currentRole?.user?.name || null;
  const hasAuthToken = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_auth_token") || localStorage.getItem("flowstate_token")));
  const hasTenant = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_tenant_name") || localStorage.getItem("maintenx_tenant_id")));
  const isTenantActive = Boolean(hasTenant || hasAuthToken);

  const [lots, setLots] = useState(() => (isTenantActive ? [] : INITIAL_INVENTORY_LOTS));

  const [zones, setZones] = useState(WAREHOUSE_ZONES);
  
  const [shipments, setShipments] = useState([]);
  
  const [pickLists, setPickLists] = useState([]);


  const [putAwayHistory, setPutAwayHistory] = useState([]);

  const [isLoading, setIsLoading] = useState(false);

  // Sync state with Fastify warehouse backend on mount
  const syncWithBackend = useCallback(async () => {
    if (!apiClient.getToken()) return;
    setIsLoading(true);
    try {
      const [remoteLots, remoteTx] = await Promise.allSettled([
        warehouseService.getLots(),
        warehouseService.getTransactions(),
      ]);

      const lotsList = Array.isArray(remoteLots.value) ? remoteLots.value : (Array.isArray(remoteLots.value?.data) ? remoteLots.value.data : null);
      if (remoteLots.status === "fulfilled" && lotsList !== null) {
        setLots(lotsList);
      }
      const txList = Array.isArray(remoteTx.value) ? remoteTx.value : (Array.isArray(remoteTx.value?.data) ? remoteTx.value.data : null);
      if (remoteTx.status === "fulfilled" && txList !== null) {
        setPutAwayHistory(txList);
      }
    } catch (err) {
      console.warn("Warehouse backend sync fallback:", err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncWithBackend();
  }, [syncWithBackend]);

  useEffect(() => {
    const handleTenantChanged = () => {
      setLots([]);
      setShipments([]);
      setPickLists([]);
      setPutAwayHistory([]);
      localStorage.removeItem("flowstate_inventory_lots");
    };
    window.addEventListener("maintenx:tenant_changed", handleTenantChanged);
    return () => window.removeEventListener("maintenx:tenant_changed", handleTenantChanged);
  }, []);

  useEffect(() => {
    localStorage.removeItem("flowstate_inventory_lots");
  }, []);

  const addLot = async (newLot) => {
    const lotNumber = newLot.lotNumber;
    if (!lotNumber) throw new Error("Lot number is required.");
    if (!(Number(newLot.quantity) > 0)) throw new Error("Quantity must be greater than zero.");
    const lotWithMeta = {
      ...newLot,
      lotNumber,
      receivedDate: new Date().toISOString().substring(0, 10),
      qaStatus: newLot.qaStatus || "Quarantine",
      status: "STAGED"
    };
    // Persist first; the lot is listed only after the server accepted the receipt.
    {
      await warehouseService.recordStockMovement({
        lotId: newLot.lotId || newLot.id || lotNumber,
        type: "RECEIPT",
        transactionType: "RECEIPT",
        quantity: Number(newLot.quantity),
        uom: newLot.unit || newLot.uom || undefined,
        fromLocation: "INBOUND_RECEIVING",
        toLocation: newLot.location || undefined,
        referenceNumber: lotNumber,
        notes: "Goods Receipt & LPN Ingestion",
      });
    }
    setLots((prev) => [lotWithMeta, ...prev]);
    return lotWithMeta;
  };

  const transferLotLocation = async (lotNumber, newLocation) => {
    const targetLot = lots.find((l) => l.lotNumber === lotNumber || l.lot_number === lotNumber || l.id === lotNumber);
    const realLotId = targetLot?.id;
    const qty = Number(targetLot?.quantity ?? targetLot?.currentQuantity ?? targetLot?.current_quantity);
    if (!targetLot || !realLotId) {
      throw new Error("A valid saved lot ID is required before transferring.");
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error("Transfer quantity must be greater than zero.");
    }
    const cleanTarget = String(newLocation || "").trim();
    if (!cleanTarget) {
      throw new Error("Destination location is required.");
    }

    // Save first; update local state only after the server confirms.
    const res = await warehouseService.recordStockMovement({
      lotId: realLotId,
      transactionType: "TRANSFER",
      quantity: qty,
      uom: targetLot.unit || targetLot.uom || undefined,
      fromLocation: targetLot.location || undefined,
      toLocation: cleanTarget,
      referenceNumber: `TRF-${Date.now()}`,
      notes: "Putaway transfer execution",
    });

    setPutAwayHistory((prev) => [
      {
        lotNumber: targetLot.lotNumber,
        materialName: targetLot.materialName,
        quantity: qty,
        unit: targetLot.unit || targetLot.uom,
        fromLocation: targetLot.location,
        toLocation: cleanTarget,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        operator: currentUserName,
      },
      ...prev,
    ]);

    setZones((prev) =>
      prev.map((z) => {
        if (cleanTarget.toLowerCase().includes("cold") && z.id === "ZONE-COLD-A") {
          return { ...z, occupied: Math.min(z.capacity, z.occupied + (targetLot.palletsCount || 1)) };
        } else if (cleanTarget.toLowerCase().includes("ambient") && z.id === "ZONE-AMB-B") {
          return { ...z, occupied: Math.min(z.capacity, z.occupied + (targetLot.palletsCount || 1)) };
        } else if (cleanTarget.toLowerCase().includes("packaging") && z.id === "ZONE-PKG-C") {
          return { ...z, occupied: Math.min(z.capacity, z.occupied + (targetLot.palletsCount || 1)) };
        }
        return z;
      })
    );

    setLots((prev) =>
      prev.map((lot) =>
        lot.id === realLotId || lot.lotNumber === lotNumber ? { ...lot, location: cleanTarget, status: "PUT-AWAY" } : lot
      )
    );
    return res?.data || res;
  };
  
  const receiveShipment = (id) => {
    setShipments(prev => prev.map(s => s.id === id ? { ...s, status: "RECEIVED" } : s));
  };
  
  const startPickList = (id) => {
    setPickLists(prev => prev.map(p => p.id === id ? { ...p, status: "IN_PROGRESS" } : p));
  };
  
  const completePickList = (id) => {
    setPickLists(prev => prev.map(p => p.id === id ? { ...p, status: "STAGED_FOR_ISSUE" } : p));
  };

  const removeLot = async (lotIdOrNumber) => {
    await warehouseService.deleteLot(lotIdOrNumber);
    setLots((prev) => prev.filter((l) => (
      l.id !== lotIdOrNumber && 
      l.lotNumber !== lotIdOrNumber && 
      l.lot_number !== lotIdOrNumber
    )));
  };

  return (
    <InventoryContext.Provider
      value={{
        lots,
        setLots,
        zones,
        shipments,
        receiveShipment,
        pickLists,
        startPickList,
        completePickList,
        addLot,
        removeLot,
        transferLotLocation,
        putAwayHistory,
        isLoading,
        syncWithBackend
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}

export const useInventory = () => useContext(InventoryContext);
