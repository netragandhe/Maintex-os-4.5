import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { INITIAL_INVENTORY_LOTS, WAREHOUSE_ZONES } from "../data/mockInventory";
import warehouseService from "../services/warehouseService";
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
    const targetLot = lots.find(l => l.lotNumber === lotNumber);
    if (targetLot) {
      setPutAwayHistory((prev) => [
        {
          lotNumber: targetLot.lotNumber,
          materialName: targetLot.materialName,
          quantity: targetLot.quantity,
          unit: targetLot.unit,
          fromLocation: targetLot.location,
          toLocation: newLocation,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          operator: currentUserName
        },
        ...prev
      ]);

      // Update zone capacity dynamically
      setZones((prev) =>
        prev.map((z) => {
          if (newLocation.toLowerCase().includes("cold") && z.id === "ZONE-COLD-A") {
            return { ...z, occupied: Math.min(z.capacity, z.occupied + (targetLot.palletsCount || 1)) };
          } else if (newLocation.toLowerCase().includes("ambient") && z.id === "ZONE-AMB-B") {
            return { ...z, occupied: Math.min(z.capacity, z.occupied + (targetLot.palletsCount || 1)) };
          } else if (newLocation.toLowerCase().includes("packaging") && z.id === "ZONE-PKG-C") {
            return { ...z, occupied: Math.min(z.capacity, z.occupied + (targetLot.palletsCount || 1)) };
          }
          return z;
        })
      );

      // Persist transfer to PostgreSQL backend
      try {
        await warehouseService.recordStockMovement({
          lotId: targetLot.id || "00000000-0000-0000-0000-000000000001",
          transactionType: "TRANSFER",
          quantity: Number(targetLot.quantity) || 100,
          uom: targetLot.unit || "kg",
          fromLocation: targetLot.location || "STAGING",
          toLocation: newLocation,
          referenceNumber: `TRF-${Date.now()}`,
          notes: "Putaway transfer execution",
        });
      } catch (err) {
        console.warn("Transferred lot offline:", err.message);
      }
    }

    setLots((prev) =>
      prev.map((lot) =>
        lot.lotNumber === lotNumber ? { ...lot, location: newLocation, status: "PUT-AWAY" } : lot
      )
    );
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
    try {
      await warehouseService.deleteLot(lotIdOrNumber);
    } catch (err) {
      console.warn("deleteLot backend error:", err);
    }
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
