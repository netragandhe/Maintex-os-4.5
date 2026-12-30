import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import exceptionService from "../services/exceptionService";
import { useRole } from "./RoleContext";

const ExceptionContext = createContext();

export function ExceptionProvider({ children }) {
  const { authReady, isAuthenticated, currentRole } = useRole() || {};
  const [exceptions, setExceptions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const tenantId = currentRole?.user?.tenantId || currentRole?.user?.tenant?.id || "";
  const userId = currentRole?.user?.id || "";
  const roleId = currentRole?.id || "";
  const plantId = currentRole?.user?.plantId || "";

  const mapException = useCallback((e) => ({
    id: e.id,
    title: e.title,
    severity: e.severity,
    category: e.category,
    stage: e.stage || (e.title?.toLowerCase().includes("smokehouse") || e.title?.toLowerCase().includes("mixer") ? "PROCESSING" : "PACKAGING"),
    assetOrOrder: e.assetOrOrder || e.asset_or_order || "N/A",
    description: e.impactDescription || e.impact_description || e.description || e.title,
    impact: e.impactDescription || e.impact_description || e.description || e.title,
    owner: e.owner || "Unassigned",
    escalationLevel: e.escalationLevel || e.escalation_level || "Level 1 (Shift Supervisor)",
    status: e.status || "Active",
    resolutionNotes: e.resolutionNotes || e.resolution_notes || "",
    resolvedAt: e.resolvedAt || e.resolved_at || null,
    workOrderId: e.workOrderId || e.work_order_id || null,
    workOrderNumber: e.workOrderNumber || e.work_order_number || null,
    workOrderStatus: e.workOrderStatus || e.work_order_status || null,
    createdAt: e.createdAt || e.created_at || new Date().toISOString(),
    discoveredAt: e.createdAt ? new Date(e.createdAt).toISOString().replace("T", " ").substring(0, 16) : "Just now"
  }), []);

  const refreshExceptions = useCallback(async () => {
    if (!authReady) return;
    if (!isAuthenticated) {
      setExceptions([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const params = plantId ? { plantId } : {};
      const res = await exceptionService.getExceptions(params);
      const list = res?.data?.data || res?.data || res;
      if (Array.isArray(list)) {
        setExceptions(list.map(mapException));
      } else {
        setExceptions([]);
      }
    } catch (err) {
      console.warn("Could not load backend exceptions:", err.message);
      setLoadError(err?.response?.data?.message || err?.message || "Status unavailable");
    } finally {
      setIsLoading(false);
    }
  }, [authReady, isAuthenticated, tenantId, userId, roleId, plantId, mapException]);

  // Sync with live backend exceptions after login and whenever tenant/role/user/plant changes
  useEffect(() => {
    // Purge any stale mock storage
    localStorage.removeItem("flowstate_exceptions");
    refreshExceptions();
  }, [refreshExceptions]);

  const addException = async (exc) => {
    try {
      const res = await exceptionService.createException({
        title: exc.title,
        severity: exc.severity,
        category: exc.category,
        stage: exc.stage || "PACKAGING",
        assetOrOrder: exc.assetOrOrder,
        impactDescription: exc.impactDescription || exc.description || exc.title,
        owner: exc.owner || "Unassigned",
        escalationLevel: exc.escalationLevel || "Level 1 (Shift Supervisor)"
      });
      const created = res?.data || res;
      const nowIso = new Date().toISOString();
      const newExc = {
        id: created.id,
        title: created.title,
        severity: created.severity,
        category: created.category,
        stage: created.stage || exc.stage || "PACKAGING",
        assetOrOrder: created.assetOrOrder || exc.assetOrOrder || "N/A",
        description: created.impactDescription || exc.impactDescription || "",
        impact: created.impactDescription || exc.impactDescription || "",
        owner: created.owner || exc.owner || "Unassigned",
        escalationLevel: created.escalationLevel || exc.escalationLevel || "Level 1 (Shift Supervisor)",
        status: created.status || "Active",
        resolutionNotes: "",
        resolvedAt: null,
        createdAt: created.createdAt || nowIso,
        discoveredAt: nowIso.replace("T", " ").substring(0, 16)
      };
      setExceptions((prev) => [newExc, ...prev]);
      return newExc;
    } catch (err) {
      console.error("Failed to create exception in database:", err.message);
      throw err;
    }
  };

  const updateExceptionStatus = async (excId, status, resolutionNotes = "") => {
    const previous = exceptions;
    const nowResolved = String(status).toLowerCase() === "resolved" ? new Date().toISOString() : null;
    setExceptions((prev) =>
      prev.map((e) =>
        e.id === excId
          ? {
              ...e,
              status,
              resolutionNotes: resolutionNotes || e.resolutionNotes,
              resolvedAt: nowResolved || e.resolvedAt
            }
          : e
      )
    );

    try {
      if (String(status).toLowerCase() === "resolved") {
        const res = await exceptionService.resolveException(excId, { resolutionNotes });
        const resolvedAt = res?.data?.resolvedAt || res?.resolvedAt;
        if (resolvedAt) {
          setExceptions((prev) =>
            prev.map((e) =>
              e.id === excId ? { ...e, resolvedAt } : e
            )
          );
        }
      }
    } catch (err) {
      setExceptions(previous);
      throw err;
    }
  };

  const assignException = async (excId, owner, escalationLevel) => {
    const previous = exceptions;
    setExceptions((prev) =>
      prev.map((e) =>
        e.id === excId
          ? {
              ...e,
              owner,
              escalationLevel: escalationLevel || e.escalationLevel,
              status: "In Review"
            }
          : e
      )
    );

    try {
      await exceptionService.assignException(excId, { owner, escalationLevel });
    } catch (err) {
      setExceptions(previous);
      throw err;
    }
  };

  return (
    <ExceptionContext.Provider
      value={{
        exceptions,
        setExceptions,
        isLoading,
        loadError,
        refreshExceptions,
        addException,
        updateExceptionStatus,
        assignException
      }}
    >
      {children}
    </ExceptionContext.Provider>
  );
}

export const useExceptions = () => useContext(ExceptionContext);
export const useException = () => useContext(ExceptionContext);
