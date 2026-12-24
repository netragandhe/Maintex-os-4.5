import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { INITIAL_QUALITY_CHECKS, DEVIATIONS_HOLDS } from "../data/mockQuality";
import qualityService from "../services/qualityService";

const QualityContext = createContext();

export function QualityProvider({ children }) {
  const hasAuthToken = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_auth_token") || localStorage.getItem("flowstate_token")));
  const hasTenant = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_tenant_name") || localStorage.getItem("maintenx_tenant_id")));
  const isTenantActive = Boolean(hasTenant || hasAuthToken);

  const [qualityChecks, setQualityChecks] = useState([]);
  const [deviations, setDeviations] = useState([]);

  const [releaseQueue, setReleaseQueue] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const syncWithBackend = useCallback(async () => {
    setIsLoading(true);
    try {
      const [remoteChecks, remoteQueue, remoteHolds] = await Promise.allSettled([
        qualityService.getCCPChecks(),
        qualityService.getReleaseQueue(),
        qualityService.getHolds(),
      ]);

      const checksList = Array.isArray(remoteChecks.value) ? remoteChecks.value : (Array.isArray(remoteChecks.value?.data) ? remoteChecks.value.data : null);
      if (remoteChecks.status === "fulfilled" && checksList !== null) {
        setQualityChecks(checksList);
      }
      const queueList = Array.isArray(remoteQueue.value) ? remoteQueue.value : (Array.isArray(remoteQueue.value?.data) ? remoteQueue.value.data : null);
      if (remoteQueue.status === "fulfilled" && queueList !== null) {
        setReleaseQueue(queueList);
      }
      const holdsList = Array.isArray(remoteHolds.value) ? remoteHolds.value : (Array.isArray(remoteHolds.value?.data) ? remoteHolds.value.data : null);
      if (remoteHolds.status === "fulfilled" && holdsList !== null) {
        setDeviations(holdsList);
      }
    } catch (err) {
      console.warn("Quality backend sync fallback:", err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncWithBackend();
  }, [syncWithBackend]);

  useEffect(() => {
    const handleTenantChanged = () => {
      setQualityChecks([]);
      setDeviations([]);
      setReleaseQueue([]);
      localStorage.removeItem("flowstate_quality_checks");
      localStorage.removeItem("flowstate_deviations");
    };
    window.addEventListener("maintenx:tenant_changed", handleTenantChanged);
    return () => window.removeEventListener("maintenx:tenant_changed", handleTenantChanged);
  }, []);

  useEffect(() => {
    localStorage.removeItem("flowstate_quality_checks");
    localStorage.removeItem("flowstate_deviations");
  }, []);

  // Saves the check first; the reading must come from the user (no placeholder values are sent).
  const addQualityCheck = async (check) => {
    const trimmed = String(check.actualValue ?? param.actual ?? "").trim();
    const actual = check.actualValue !== undefined ? Number(check.actualValue) : (trimmed !== "" && /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : NaN);
    if (!Number.isFinite(actual)) throw new Error("Enter a valid numeric reading for the check.");
    const name = String(check.ccpName || check.parameterName || param.name || check.checkType || "").trim();
    if (name.length < 2) throw new Error("Enter the parameter being checked.");
    const signaturePin = String(check.signaturePin || "").trim();
    if (!/^\d{4,6}$/.test(signaturePin)) throw new Error("Enter your 4-6 digit electronic signature PIN.");
    const spec = String(param.target || "");
    const range = spec.match(/(-?\d+(\.\d+)?)\s*[-–]\s*(-?\d+(\.\d+)?)/);
    const res = await qualityService.submitCCPCheck({
      lineId: check.lineId || undefined,
      batchId: check.batchId || undefined,
      batchNumber: check.batchNumber || undefined,
      specId: check.specId || undefined,
      ccpCode: check.ccpCode || name,
      ccpName: name,
      targetValue: check.targetValue !== undefined ? Number(check.targetValue) : undefined,
      actualValue: actual,
      criticalLimitMin: check.criticalLimitMin !== undefined ? Number(check.criticalLimitMin) : (range ? Number(range[1]) : undefined),
      criticalLimitMax: check.criticalLimitMax !== undefined ? Number(check.criticalLimitMax) : (range ? Number(range[3]) : undefined),
      uom: check.uom || undefined,
      signaturePin,
      notes: check.notes || "",
    });
    const saved = res?.data?.data || res?.data || res || {};
    const newCheck = {
      ...check,
      id: saved.id || check.id,
      status: saved.status || check.status,
      timestamp: new Date().toISOString().replace("T", " ").substring(0, 16)
    };
    setQualityChecks((prev) => [newCheck, ...prev]);
    return newCheck;
  };

  const updateDeviationStatus = (devId, status, correctiveAction) => {
    setDeviations((prev) =>
      prev.map((d) =>
        d.id === devId
          ? { ...d, status, correctiveActionSummary: correctiveAction || d.correctiveActionSummary }
          : d
      )
    );
  };

  // D3: release goes through the server (Quality role + signature PIN). Nothing is shown as released unless it succeeds.
  const releaseBatchQA = async (batchId, signaturePin, comments = "") => {
    if (!batchId) throw new Error("Select a batch to release.");
    if (!signaturePin) throw new Error("Signature PIN is required to release a batch.");
    const res = await qualityService.authorizeRelease({ batchId, disposition: "RELEASED", signaturePin, comments });
    await syncWithBackend?.();
    return res?.data?.data || res?.data || res;
  };

  const placeHold = async (holdData) => {
    const lotNumber = String(holdData?.lotNumber || "").trim();
    const reason = String(holdData?.reason || "").trim();
    if (!lotNumber) throw new Error("Lot number is required to place a hold.");
    if (!reason) throw new Error("A hold reason is required.");
    const res = await qualityService.placeHold({ lotNumber, batchId: holdData.batchId, reason, severity: holdData.severity || "HIGH" });
    const saved = res?.data?.data || res?.data || res || {};
    const newHold = { ...holdData, ...saved, lotNumber, reason, status: saved.status || "Quarantine" };
    setDeviations((prev) => [newHold, ...prev]);
    return newHold;
  };

  return (
    <QualityContext.Provider
      value={{
        qualityChecks,
        addQualityCheck,
        deviations,
        updateDeviationStatus,
        releaseBatchQA,
        placeHold,
        releaseQueue,
        isLoading,
        syncWithBackend
      }}
    >
      {children}
    </QualityContext.Provider>
  );
}

export const useQuality = () => useContext(QualityContext);
