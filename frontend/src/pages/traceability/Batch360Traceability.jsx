import React, { useState, useEffect, useCallback } from "react";
import {
  Boxes,
  AlertTriangle,
  Download,
  PackageCheck,
  Factory,
  ShieldCheck,
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { TraceabilityNodeGraph } from "../../components/charts/TraceabilityNodeGraph";
import { useApp } from "../../context/AppContext";
import traceabilityService from "../../services/traceabilityService";
import warehouseService from "../../services/warehouseService";

const extractApiError = (err, fallback) => {
  const data = err?.response?.data || err?.data;
  return (
    data?.error?.message ||
    data?.message ||
    (typeof data?.error === "string" ? data.error : null) ||
    err?.message ||
    fallback
  );
};

export function Batch360Traceability() {
  const { addToast } = useApp();
  const [batchesList, setBatchesList] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [currentRecord, setCurrentRecord] = useState(null);
  const [activeDirection, setActiveDirection] = useState("forward"); // forward | backward
  const [isLoading, setIsLoading] = useState(false);
  const [recallResult, setRecallResult] = useState(null);

  const loadGenealogy = useCallback(async (batchNumber) => {
    if (!batchNumber) {
      setCurrentRecord(null);
      return;
    }
    setIsLoading(true);
    try {
      const res = await traceabilityService.getGenealogy(batchNumber);
      const data = res?.data?.data || res?.data || res;
      setCurrentRecord(data || null);
    } catch (err) {
      setCurrentRecord(null);
      addToast(extractApiError(err, `Could not load genealogy for ${batchNumber}`), "error");
    } finally {
      setIsLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    let cancelled = false;
    warehouseService.getTraceability()
      .then((res) => {
        if (cancelled) return;
        const data = res?.data?.data || res?.data || res;
        const list = Array.isArray(data?.batches) ? data.batches : [];
        setBatchesList(list);
        if (list.length > 0) {
          const initialBatch = list[0].batchNumber;
          setSelectedBatchId(initialBatch);
          loadGenealogy(initialBatch);
        } else {
          setSelectedBatchId("");
          setCurrentRecord(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBatchesList([]);
          setCurrentRecord(null);
          addToast(extractApiError(err, "Failed to load tenant batches for traceability."), "error");
        }
      });
    return () => { cancelled = true; };
  }, [addToast, loadGenealogy]);

  const handleSimulateRecall = async () => {
    if (!selectedBatchId) return;
    try {
      const res = await traceabilityService.simulateRecall(selectedBatchId, `360 Recall Simulation for ${selectedBatchId}`);
      const data = res?.data?.data || res?.data || res;
      setRecallResult(data || null);
      addToast(`Recall simulation persisted (${data?.recallCode || selectedBatchId}).`, "warning");
    } catch (err) {
      setRecallResult(null);
      addToast(extractApiError(err, "Failed to execute recall simulation."), "error");
    }
  };

  const rawStages = currentRecord?.traceabilityGraph?.forwardTree || [];
  const displayedStages = activeDirection === "backward" ? [...rawStages].reverse() : rawStages;
  const batchMeta = currentRecord?.batch || null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Batch 360° End-to-End Traceability
            </h1>
            <Badge variant="emerald">Live Tenant Chain of Custody</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Forward and backward genealogical trace from supplier raw lots through processing CCPs to customer shipments.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <Button variant="danger" icon={AlertTriangle} onClick={handleSimulateRecall} disabled={!currentRecord}>
            Simulate Mock Recall
          </Button>
          <Button variant="secondary" icon={Download} onClick={() => addToast("Exporting FDA / FSMA 204 Regulatory Traceability Report...")} disabled={!currentRecord}>
            Export Audit Tree
          </Button>
        </div>
      </div>

      {/* Search & Batch Selector Header */}
      <Card style={{ padding: "16px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>Select Batch Identifier:</span>
            <select
              className="form-select"
              style={{ width: "auto", height: "36px", fontSize: "13px", fontFamily: "var(--font-mono)", fontWeight: 700, border: "1px solid var(--border-active)" }}
              value={selectedBatchId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedBatchId(next);
                setRecallResult(null);
                if (next) loadGenealogy(next);
              }}
            >
              {batchesList.length > 0 ? (
                batchesList.map((b) => (
                  <option key={b.id || b.batchNumber} value={b.batchNumber}>
                    {b.batchNumber} {b.skuName ? `(${b.skuName})` : ""}
                  </option>
                ))
              ) : (
                <option value="">No Batches Recorded</option>
              )}
            </select>
          </div>

          <div style={{ display: "flex", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--border-subtle)", padding: "2px" }}>
            <button
              onClick={() => setActiveDirection("forward")}
              style={{
                padding: "6px 14px",
                fontSize: "12px",
                fontWeight: activeDirection === "forward" ? 700 : 500,
                color: activeDirection === "forward" ? "#FFFFFF" : "var(--text-secondary)",
                backgroundColor: activeDirection === "forward" ? "#0284C7" : "transparent",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer"
              }}
            >
              Forward Trace (Supplier → Customer)
            </button>
            <button
              onClick={() => setActiveDirection("backward")}
              style={{
                padding: "6px 14px",
                fontSize: "12px",
                fontWeight: activeDirection === "backward" ? 700 : 500,
                color: activeDirection === "backward" ? "#FFFFFF" : "var(--text-secondary)",
                backgroundColor: activeDirection === "backward" ? "#0284C7" : "transparent",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer"
              }}
            >
              Backward Trace (Recall Root Analysis)
            </button>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <Card style={{ padding: "48px 24px", textAlign: "center" }}>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)" }}>Loading live traceability chain from database...</p>
        </Card>
      ) : !currentRecord || !batchMeta ? (
        <Card style={{ padding: "48px 24px", textAlign: "center" }}>
          <Boxes size={48} style={{ color: "var(--text-muted)", margin: "0 auto 16px" }} />
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)" }}>No Traceability Records Available</h3>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "6px", maxWidth: "480px", margin: "6px auto 0" }}>
            Chain of custody, lot genealogies, and forward/backward node trees will automatically populate as production batches are logged.
          </p>
        </Card>
      ) : (
        <>
          {/* Batch Overview Tickers */}
          <div className="grid-4">
            <StatCard
              title="Product Code"
              value={batchMeta.skuCode || "—"}
              unit=""
              trend={{ value: batchMeta.productName || "—", isPositive: true, text: "SKU" }}
              icon={Boxes}
              colorVariant="blue"
            />
            <StatCard
              title="Production Order"
              value={batchMeta.productionOrder?.orderNumber || "—"}
              unit=""
              trend={{ value: batchMeta.tankNumber || "Processing", isPositive: true, text: "order" }}
              icon={Factory}
              colorVariant="cyan"
            />
            <StatCard
              title="Target Volume"
              value={batchMeta.targetVolume ? Number(batchMeta.targetVolume).toLocaleString() : "0"}
              unit={batchMeta.uom || ""}
              trend={{ value: batchMeta.status || "PLANNED", isPositive: !batchMeta.isQuarantined, text: "status" }}
              icon={PackageCheck}
              colorVariant="emerald"
            />
            <StatCard
              title="Linked Shipments"
              value={String((currentRecord.traceabilityGraph?.shipments || []).length)}
              unit="shipments"
              trend={{ value: batchMeta.isQuarantined ? "On Hold" : "Traceable", isPositive: !batchMeta.isQuarantined, text: "DB live" }}
              icon={ShieldCheck}
              colorVariant={batchMeta.isQuarantined ? "amber" : "emerald"}
            />
          </div>

          {/* Interactive Traceability Tree Graph */}
          <Card>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)" }}>
                  Genealogical Node Network Graph: {selectedBatchId}
                </h3>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  Live database chain linking inputs, production order, quality holds/CCPs, finished goods, and shipments
                </p>
              </div>
              <Badge variant="cyan">{displayedStages.length} Stage Verification Chain</Badge>
            </div>

            <TraceabilityNodeGraph stages={displayedStages} />
          </Card>
        </>
      )}

      {/* Persisted Recall Simulation Result Banner */}
      {recallResult && (
        <Card style={{ backgroundColor: "rgba(239, 68, 68, 0.1)", border: "1px solid #EF4444" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div style={{ padding: "10px", borderRadius: "10px", backgroundColor: "#EF4444", color: "#FFFFFF" }}>
                <AlertTriangle size={22} />
              </div>
              <div>
                <h4 style={{ fontSize: "15px", fontWeight: 700, color: "#991B1B" }}>
                  RECALL SIMULATION LOGGED ({recallResult.recallCode})
                </h4>
                <p style={{ fontSize: "12px", color: "#7F1D1D", marginTop: "2px" }}>
                  Target: {recallResult.targetLotNumber} • Affected Volume: {recallResult.impactSummary?.totalAffectedUnits ?? 0} {recallResult.impactSummary?.uom || ""} • Shipments Impacted: {(recallResult.impactSummary?.customerShipmentsImpacted || []).length}
                </p>
              </div>
            </div>

            <Button variant="secondary" size="sm" onClick={() => setRecallResult(null)}>
              Dismiss
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
