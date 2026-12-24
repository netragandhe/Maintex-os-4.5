import React, { useState, useEffect } from "react";
import { AlertTriangle, Clock, Wrench, FileText, Send, AlertOctagon, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function DowntimeLoss() {
  const { assets = [], breakdowns = [], setBreakdowns, updateAssetStatus, resolveBreakdown } = useCMMS();
  const { addToast } = useApp();

  const [assetId, setAssetId] = useState("");
  const [duration, setDuration] = useState(30);
  const [category, setCategory] = useState("Mechanical Failure");
  const [symptom, setSymptom] = useState("");

  const [isMicroModalOpen, setIsMicroModalOpen] = useState(false);
  const [microMins, setMicroMins] = useState(2);
  const [microReason, setMicroReason] = useState("Infeed Sensor Misalignment");

  // Loading states
  const [loggingDowntime, setLoggingDowntime] = useState(false);
  const [loggingMicroStop, setLoggingMicroStop] = useState(false);

  const activeBreakdowns = breakdowns.filter((b) => !b.endTime && b.status !== "Resolved");

  const handleResolveDowntime = async (b) => {
    try {
      await dashboardService.resolveDowntime(b.id);
      if (resolveBreakdown) {
        await resolveBreakdown(b.id, { notes: "Line resumed and downtime cleared by operator" });
      } else if (setBreakdowns) {
        setBreakdowns((prev) =>
          (prev || []).map((item) =>
            item.id === b.id ? { ...item, status: "Resolved", endTime: new Date().toISOString() } : item
          )
        );
      }
      if (updateAssetStatus && b.assetId) {
        updateAssetStatus(b.assetId, "Running", 10);
      }
      addToast(`Downtime resolved & ${b.assetName || b.assetId} resumed.`, "success");
    } catch (err) {
      addToast(`Failed to resolve downtime: ${err.message}`, "error");
    }
  };

  const handleDeleteDowntime = async (id) => {
    try {
      await dashboardService.deleteDowntimeLog(id);
      if (setBreakdowns) {
        setBreakdowns((prev) => (prev || []).filter((b) => b.id !== id));
      }
      addToast(`Downtime event deleted from PostgreSQL.`, "success");
    } catch (err) {
      addToast(`Failed to delete downtime event: ${err.message}`, "error");
    }
  };

  const refreshDowntimeList = () => {
    dashboardService.getOperatorDowntime()
      .then(data => {
        if (Array.isArray(data) && setBreakdowns) {
          setBreakdowns(data.map(d => ({
            id: d.id,
            assetId: d.assetId,
            assetName: d.assetName,
            failureCategory: d.failureCategory,
            startTime: d.startTime
          })));
        }
      })
      .catch(err => console.warn("[DowntimeLoss] Failed to fetch downtime data:", err.message));
  };

  // Fetch active downtime events from backend on mount
  useEffect(() => {
    refreshDowntimeList();
  }, []);

  useEffect(() => {
    if (!assetId && Array.isArray(assets) && assets.length > 0) {
      setAssetId(assets[0].id);
    }
  }, [assets, assetId]);

const toStr = (val, fallback = "") => {
  if (!val) return fallback;
  if (typeof val === "string") return val;
  if (typeof val === "object") return val.name || val.code || val.id || fallback;
  return String(val);
};

  // ─── Log Downtime Event -> POST /api/v1/dashboards/operator/downtime/log-event
  const handleSubmit = async (e) => {
    e.preventDefault();
    const selectedAsset = (assets && assets.find((a) => a.id === assetId)) || (assets && assets[0]) || { name: "Machinery Station", plant: "Plant 1", department: "Packaging", line: "Line 1" };

    setLoggingDowntime(true);

    try {
      const res = await dashboardService.logOperatorDowntimeEvent({
        assetId,
        category,
        duration: Number(duration),
        symptom
      });

      const newBD = {
        id: res?.id,
        assetId,
        assetName: toStr(selectedAsset.name, "Machinery Station"),
        plant: toStr(selectedAsset.plant, "Plant 1"),
        department: toStr(selectedAsset.department, "Packaging"),
        line: toStr(selectedAsset.line, "Line 1"),
        startTime: new Date().toISOString().replace("T", " ").substring(0, 16),
        endTime: null,
        durationMinutes: Number(duration),
        failureCategory: category,
        symptom: symptom || "Operator reported downtime via terminal console",
        status: "Investigating",
        impact: {
          productionLossUnits: 0,
          downtimeCostUSD: 0
        }
      };

      if (setBreakdowns) {
        setBreakdowns((prev) => [newBD, ...(prev || [])]);
      }

      if (updateAssetStatus) {
        updateAssetStatus(assetId, "Out of Service", -10);
      }

      addToast(res?.message || `Successfully reported downtime for ${selectedAsset.name}. Asset marked as Out of Service.`, "warning");
      setSymptom("");
      refreshDowntimeList();
    } catch (err) {
      addToast(`Failed to report downtime: ${err.message}`, "error");
    } finally {
      setLoggingDowntime(false);
    }
  };

  // ─── Log Micro-Stop -> POST /api/v1/dashboards/operator/downtime/microstop
  const handleMicroStopSubmit = async (e) => {
    e.preventDefault();
    setLoggingMicroStop(true);

    try {
      const res = await dashboardService.logOperatorDowntimeMicroStop({
        microMins: Number(microMins),
        microReason
      });
      addToast(res?.message || `Micro-stop (${microMins} mins) logged: "${microReason}". Added to shift loss logs.`, "warning");
      setIsMicroModalOpen(false);
      refreshDowntimeList();
    } catch (err) {
      addToast(`Failed to log micro-stop: ${err.message}`, "error");
    } finally {
      setLoggingMicroStop(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Downtime & Loss Logger
          </h1>
        </div>

        <Button variant="warning" icon={Plus} onClick={() => setIsMicroModalOpen(true)}>
          Log Micro-Stop (&lt;5 Min)
        </Button>
      </div>

      {/* Active Downtime Alarms Banner */}
      {activeBreakdowns.length > 0 && (
        <Card style={{ borderLeft: "4px solid #EF4444", backgroundColor: "#FFF8F8", border: "1px solid #FED7D7", boxShadow: "0 2px 8px rgba(239, 68, 68, 0.06)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <h3 style={{ fontSize: "13px", fontWeight: 800, color: "#DC2626", display: "flex", alignItems: "center", gap: "6px" }}>
              <AlertTriangle size={16} /> Active Line Downtime Events ({activeBreakdowns.length})
            </h3>
            <span style={{ fontSize: "11px", fontWeight: 700, color: "#DC2626", backgroundColor: "rgba(239, 68, 68, 0.1)", padding: "2px 8px", borderRadius: "12px" }}>
              Action Required
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {activeBreakdowns.map((b) => (
              <div
                key={b.id}
                style={{
                  fontSize: "13px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  backgroundColor: "#FFFFFF",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  border: "1px solid #FEE2E2"
                }}
              >
                <div>
                  <span style={{ color: "var(--text-primary)", fontWeight: 700, display: "block" }}>
                    {b.assetName} <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--text-muted)" }}>({b.assetId})</span>
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Badge variant="danger">{b.failureCategory}</Badge>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", fontFamily: "var(--font-mono)" }}>
                    {b.startTime ? String(b.startTime).replace("T", " ").substring(0, 16) : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleResolveDowntime(b)}
                    title="Resolve Downtime & Resume Line"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "4px 10px",
                      borderRadius: "6px",
                      backgroundColor: "#DCFCE7",
                      color: "#15803D",
                      border: "1px solid #86EFAC",
                      fontSize: "11px",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.2s ease"
                    }}
                  >
                    <CheckCircle2 size={12} /> Resolve &amp; Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDowntime(b.id)}
                    title="Delete / Resolve Downtime Event"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "4px 8px",
                      borderRadius: "6px",
                      backgroundColor: "#FEE2E2",
                      color: "#DC2626",
                      border: "1px solid #FCA5A5",
                      fontSize: "11px",
                      fontWeight: 700,
                      cursor: "pointer",
                      transition: "all 0.2s ease"
                    }}
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Log Downtime Event Card Form */}
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "18px", padding: "24px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "12px" }}>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <Wrench size={16} />
            </div>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Record Unplanned Stop or Defect
              </h3>
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                Specify affected machine station and estimated stop impact
              </span>
            </div>
          </div>

          {/* Grid for selectors */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "16px" }}>
            {/* Select Asset */}
            <div>
              <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Faulty Machine / Station
              </label>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="input-field"
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.id}) - Health {a.health}%
                  </option>
                ))}
              </select>
            </div>

            {/* Downtime Category */}
            <div>
              <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Failure Classification
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="input-field"
              >
                <option value="Mechanical Failure">Mechanical Failure</option>
                <option value="Electrical Failure">Electrical Failure</option>
                <option value="Cleaning/Sanitation">Cleaning / Sanitation</option>
                <option value="Tool Changeover">Tool Changeover</option>
                <option value="Raw Material Shortage">Raw Material Shortage</option>
                <option value="Quality Deviation Hold">Quality Deviation Hold</option>
                <option value="Micro-Stop / Line Jam">Micro-Stop / Line Jam</option>
              </select>
            </div>

            {/* Estimated Duration with Quick Pills */}
            <div>
              <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Estimated Stop Duration (Min)
              </label>
              <div style={{ display: "flex", gap: "6px" }}>
                <input
                  type="number"
                  value={duration}
                  onChange={(e) => setDuration(Math.max(1, parseInt(e.target.value) || 0))}
                  className="input-field"
                  style={{ width: "90px", flexShrink: 0, textAlign: "center", fontWeight: 800, fontFamily: "var(--font-mono)" }}
                  required
                />
                <div style={{ display: "flex", gap: "4px", flex: 1 }}>
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDuration(mins)}
                      style={{
                        flex: 1,
                        padding: "6px 0",
                        fontSize: "11px",
                        fontWeight: 700,
                        borderRadius: "8px",
                        backgroundColor: duration === mins ? "rgba(200, 149, 71, 0.18)" : "var(--bg-card-subtle)",
                        border: duration === mins ? "1px solid #C89547" : "1px solid var(--border-subtle)",
                        color: duration === mins ? "#8C5B23" : "var(--text-secondary)",
                        cursor: "pointer",
                        transition: "all 0.15s ease"
                      }}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Symptom / Description */}
          <div>
            <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
              Observed Symptom & Root Anomaly
            </label>
            <textarea
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              className="input-field"
              style={{ minHeight: "80px" }}
              placeholder="Describe what occurred (e.g. Scrap belt jammed under filler discharge nozzles, pneumatic valve stuck)..."
              required
            />
          </div>
        </Card>

        <Button type="submit" variant="danger" icon={AlertOctagon} disabled={loggingDowntime} style={{ width: "fit-content", padding: "10px 28px", alignSelf: "center" }}>
          {loggingDowntime ? "Logging..." : "Log Downtime Event"}
        </Button>
      </form>

      {/* Log Micro-Stop Modal */}
      <Modal
        isOpen={isMicroModalOpen}
        onClose={() => setIsMicroModalOpen(false)}
        title="Log Micro-Stop Reason (< 5 Min)"
        subtitle="Quick Entry for Minor Jams & Line Stoppages"
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsMicroModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="warning" icon={Send} onClick={handleMicroStopSubmit} disabled={loggingMicroStop}>
              {loggingMicroStop ? "Saving..." : "Save Micro-Stop Log"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleMicroStopSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Stoppage Duration (Minutes)
            </label>
            <input
              type="number"
              value={microMins}
              onChange={(e) => setMicroMins(Number(e.target.value))}
              className="input-field"
              min={1}
              max={5}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Micro-Stop Reason Code
            </label>
            <select
              value={microReason}
              onChange={(e) => setMicroReason(e.target.value)}
              className="input-field"
            >
              <option value="Vacuum Sealer Film Jam">Vacuum Sealer Film Jam</option>
              <option value="Slicer Blade Guard Sensor Fault">Slicer Blade Guard Sensor Fault</option>
              <option value="Smokehouse Damper Jam">Smokehouse Damper Jam</option>
              <option value="Label Web Splicing Adjustment">Label Web Splicing Adjustment</option>
              <option value="Case Packer Infeed Hesitation">Case Packer Infeed Hesitation</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
