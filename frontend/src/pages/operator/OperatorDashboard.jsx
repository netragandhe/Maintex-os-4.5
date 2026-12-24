import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Play,
  Pause,
  Square,
  AlertOctagon,
  CheckCircle2,
  TrendingUp,
  Package,
  FileText,
  QrCode,
  AlertTriangle,
  Cpu,
  Send
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { useProduction } from "../../context/ProductionContext";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function OperatorDashboard() {
  const navigate = useNavigate();
  const { productionOrders, updateOrderStatus } = useProduction();
  const { assets } = useCMMS();
  const { addToast } = useApp();

  const [isMicroStopModalOpen, setIsMicroStopModalOpen] = useState(false);
  const [stopReason, setStopReason] = useState("Infeed Sensor Misalignment");
  const [stopMins, setStopMins] = useState(3);
  const [isPauseModalOpen, setIsPauseModalOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState("Machine Jam / Adjustment");
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [startAssetId, setStartAssetId] = useState("");
  const [startPin, setStartPin] = useState("");

  // Button loading states
  const [loggingMicroStop, setLoggingMicroStop] = useState(false);
  const [changingJobStatus, setChangingJobStatus] = useState(false);
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const data = await dashboardService.getOperatorDashboard();
      if (data) setDashboardData(data);
      setLoadError("");
    } catch (err) {
      console.warn("[OperatorDashboard] Failed to fetch telemetry:", err.message);
      setLoadError(err?.response?.data?.message || err?.message || "Failed to load operator dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Active running order from live API state
  const activeOrder = dashboardData?.activeOrder || productionOrders.find((o) => o.status === "Running") || productionOrders[0] || {
    id: "",
    orderNumber: "No Active Order",
    productCode: "—",
    productName: "No Running Job",
    status: "Idle",
    producedQuantity: 0,
    targetQuantity: 0,
    scrapQuantity: 0,
    currentSpeedBPM: 0,
    targetSpeedBPM: 0,
    activeBatchId: "—",
    unit: "Units"
  };

  const activeBatch = dashboardData?.batchFormulation || {
    batchId: activeOrder.activeBatchId || "—",
    currentStep: "No active batch step",
    progressPercent: 0
  };

  const scadaTelemetry = dashboardData?.scadaTelemetry || {
    hbTarget: 0,
    actualAttainment: 0,
    vibration: 0,
    temperature: 0
  };

  const qualityMaterial = dashboardData?.qualityMaterial || {
    brix: "—",
    ph: "—",
    lotId: "—"
  };

  const activeMachine = assets.find((a) => a.id === "FM-001") || assets[0] || {
    vibration: scadaTelemetry.vibration || 0,
    temperature: scadaTelemetry.temperature || 0
  };

  const target = activeOrder.targetQuantity || 0;
  const actual = activeOrder.producedQuantity || 0;
  const scrap = activeOrder.scrapQuantity || 0;
  const remaining = Math.max(0, target - actual);
  const progressPercent = activeBatch.progressPercent || (target > 0 ? Math.round((actual / target) * 100) : 0);
  const operatorSummary = dashboardData?.operatorSummary || {
    nextOrder: null,
    todayDowntimeMins: 0,
    sopAcknowledged: false,
    pendingMaterialCount: 0,
  };

  // ─── Update Job Status -> PATCH /api/v1/dashboards/operator/jobs/:jobId/status
  const handleJobAction = async (newStatus, reasonText) => {
    setChangingJobStatus(true);
    try {
      const res = await dashboardService.updateJobStatus(activeOrder.id, {
        status: newStatus,
        reason: reasonText,
      });
      updateOrderStatus(activeOrder.id, newStatus);
      addToast(
        res?.message ||
          `Job ${activeOrder.orderNumber} is now ${newStatus}${reasonText ? ` (${reasonText})` : ""}.`,
        "info"
      );
      await fetchDashboardData();
    } catch (err) {
      addToast(`Could not update job status: ${err.message}`, "error");
    } finally {
      setChangingJobStatus(false);
    }
  };

  const handleConfirmPause = async (e) => {
    e.preventDefault();
    await handleJobAction("Paused", pauseReason);
    setIsPauseModalOpen(false);
  };

  const handleOpenStartModal = () => {
    const firstAsset = Array.isArray(activeOrder.lineAssets) && activeOrder.lineAssets.length > 0
      ? activeOrder.lineAssets[0].label
      : "";
    setStartAssetId(firstAsset);
    setStartPin("");
    setIsStartModalOpen(true);
  };

  const handleConfirmStartJob = async (e) => {
    e.preventDefault();
    if (!activeOrder?.id) return;
    if (!startPin || startPin.trim().length < 4) {
      addToast("Please enter at least a 4-digit Operator PIN.", "error");
      return;
    }
    setChangingJobStatus(true);
    try {
      const res = await dashboardService.startOperatorJob(activeOrder.id, {
        assetId: startAssetId || undefined,
        operatorPin: startPin.trim(),
      });
      updateOrderStatus(activeOrder.id, "Running");
      addToast(res?.message || `Job ${activeOrder.orderNumber} started.`, "success");
      setIsStartModalOpen(false);
      await fetchDashboardData();
    } catch (err) {
      addToast(`Failed to start job: ${err.message}`, "error");
    } finally {
      setChangingJobStatus(false);
    }
  };

  // ─── Log Micro-Stop -> POST /api/v1/dashboards/operator/microstop
  const handleMicroStopSubmit = async (e) => {
    e.preventDefault();
    setLoggingMicroStop(true);

    try {
      const res = await dashboardService.logOperatorMicroStop({
        durationMins: Number(stopMins),
        reason: stopReason
      });
      addToast(res?.message || `Micro-stop of ${stopMins} mins logged. Reason: ${stopReason}. Sent to Line Lead Hourly Output log.`, "warning");
      setIsMicroStopModalOpen(false);
      await fetchDashboardData();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to log micro-stop.", "error");
    } finally {
      setLoggingMicroStop(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Header Banner */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Activity size={20} color="#34D399" />
            <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Dashboard
            </h1>
          </div>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", margin: "4px 0 0 0" }}>
            View your active job, log production output, and report line issues.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="warning" icon={AlertTriangle} onClick={() => setIsMicroStopModalOpen(true)}>
            Log Micro-Stop (&lt;5 min)
          </Button>

          <Button variant="secondary" icon={QrCode} onClick={() => navigate("/operator/barcode-scan")}>
            Quick Scan
          </Button>

          <Button variant="danger" icon={AlertOctagon} onClick={() => navigate("/operator/report-issue")}>
            Report Issue
          </Button>
        </div>
      </div>

      {loading && <Badge variant="cyan">Loading live telemetry...</Badge>}
      {loadError && (
        <div role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(239, 68, 68, 0.08)", color: "#B91C1C", fontSize: "12px" , flexWrap: "wrap" }}>
          <span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={fetchDashboardData}>Retry</Button>
        </div>
      )}

      {/* Top Clickable KPI Cards (max 6) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "12px" }}>
        <div onClick={() => navigate("/operator/production-entry")} style={{ cursor: "pointer" }}>
          <StatCard title="Produced Today" value={Number(actual).toLocaleString()} description={`Target: ${Number(target).toLocaleString()}`} icon={TrendingUp} color="#10B981" />
        </div>
        <div onClick={() => navigate("/operator/my-jobs")} style={{ cursor: "pointer" }}>
          <StatCard title="Remaining Units" value={Number(remaining).toLocaleString()} description={activeOrder.orderNumber} icon={Cpu} color="#38BDF8" />
        </div>
        <div onClick={() => navigate("/operator/downtime-loss")} style={{ cursor: "pointer" }}>
          <StatCard title="Today's Downtime" value={`${operatorSummary.todayDowntimeMins || 0} min`} description="View downtime log" icon={AlertTriangle} color="#F59E0B" />
        </div>
        <div onClick={() => navigate("/operator/material-request")} style={{ cursor: "pointer" }}>
          <StatCard title="Material Requests" value={operatorSummary.pendingMaterialCount || 0} description="Pending requests" icon={Package} color="#8B5CF6" />
        </div>
      </div>

      {/* Needs Your Action */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "16px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          if (!activeOrder.id) {
            actions.push({ label: "No active job running — select a job to start", path: "/operator/my-jobs" });
          }
          if (!operatorSummary.sopAcknowledged) {
            actions.push({ label: "Review & acknowledge work instructions for this shift", path: "/operator/work-instructions" });
          }
          if ((operatorSummary.pendingMaterialCount || 0) > 0) {
            actions.push({ label: `${operatorSummary.pendingMaterialCount} material request(s) pending`, path: "/operator/material-request" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No pending actions right now.</div>;
          }
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {actions.map((a, idx) => (
                <div
                  key={idx}
                  onClick={() => navigate(a.path)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid var(--border-subtle)", cursor: "pointer", fontSize: "13px", fontWeight: 600, color: "var(--text-primary)" , flexWrap: "wrap", gap: "10px" }}
                >
                  <span>{a.label}</span>
                  <span style={{ fontSize: "12px", color: "#B27E33", fontWeight: 700 }}>Open →</span>
                </div>
              ))}
            </div>
          );
        })()}
      </Card>

      {/* Current Job Status Summary Card with Control Action Bar */}
      <div className="grid-3">
        <Card style={{ borderLeft: "3px solid #38BDF8", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" , flexWrap: "wrap" }}>
            <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
              Current Job &amp; Order
            </span>
            <Badge variant={activeOrder.status === "Running" ? "emerald" : (activeOrder.status === "Completed" ? "slate" : "amber")}>
              {activeOrder.status} • {activeOrder.currentSpeedBPM ?? 0}/{activeOrder.targetSpeedBPM ?? 0} BPM
            </Badge>
          </div>
          <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "15px", margin: "6px 0 2px 0" }}>
            {activeOrder.orderNumber}
          </div>
          <span style={{ fontSize: "12px", color: "#0284C7", fontWeight: 600 }}>
            SKU: {activeOrder.productCode} • {activeOrder.productName}
          </span>

          {/* Job Control Bar */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px", borderTop: "1px solid var(--border-subtle)", paddingTop: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>Sanitation Check (QA):</span>
              <Badge variant="emerald">{activeOrder.qaSanitationStatus || "APPROVED & CLEARED"}</Badge>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {!activeOrder.id && (
                <Button variant="secondary" size="sm" onClick={() => navigate("/operator/my-jobs")}>
                  Open My Jobs →
                </Button>
              )}
              {activeOrder.id && activeOrder.status !== "Running" && activeOrder.status !== "Completed" && (
                <Button variant="success" size="sm" icon={Play} onClick={handleOpenStartModal} disabled={changingJobStatus}>
                  {changingJobStatus ? "Updating..." : "Start Job"}
                </Button>
              )}
              {activeOrder.id && activeOrder.status === "Running" && (
                <Button variant="warning" size="sm" icon={Pause} onClick={() => setIsPauseModalOpen(true)} disabled={changingJobStatus}>
                  {changingJobStatus ? "Updating..." : "Pause"}
                </Button>
              )}
              {activeOrder.id && activeOrder.status !== "Completed" && (
                <Button
                  variant={target > 0 && remaining === 0 ? "success" : "danger"}
                  size="sm"
                  icon={target > 0 && remaining === 0 ? CheckCircle2 : Square}
                  onClick={() => handleJobAction("Completed")}
                  disabled={changingJobStatus}
                >
                  {changingJobStatus ? "Updating..." : (target > 0 && remaining === 0 ? "Target Reached — Complete Job" : "Finish Job")}
                </Button>
              )}
              {activeOrder.id && activeOrder.status === "Completed" && (
                <>
                  <Badge variant="emerald">Order Completed</Badge>
                  <Button variant="secondary" size="sm" onClick={() => navigate("/operator/my-jobs")}>
                    Open My Jobs →
                  </Button>
                </>
              )}
            </div>
          </div>
        </Card>

        <Card style={{ borderLeft: "3px solid #10B981", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "10px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
              Today&apos;s Output &amp; Scrap
            </span>
            {target > 0 && remaining === 0 ? (
              <Badge variant="emerald">100% Target Reached</Badge>
            ) : (
              <span style={{ fontSize: "11px", fontWeight: 700, color: "#0284C7", fontFamily: "var(--font-mono)" }}>
                {activeBatch?.batchId || activeOrder.activeBatchId}
              </span>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "8px", textAlign: "center", padding: "8px 0" }}>
            <div style={{ backgroundColor: "rgba(16, 185, 129, 0.08)", borderRadius: "8px", padding: "8px 4px" }}>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 700 }}>PRODUCED</div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "#059669", fontFamily: "var(--font-mono)" }}>
                {Number(actual).toLocaleString()}
              </div>
            </div>
            <div style={{ backgroundColor: "rgba(2, 132, 199, 0.08)", borderRadius: "8px", padding: "8px 4px" }}>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 700 }}>REMAINING</div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "#0284C7", fontFamily: "var(--font-mono)" }}>
                {Number(remaining).toLocaleString()}
              </div>
            </div>
            <div style={{ backgroundColor: scrap > 0 ? "rgba(220, 38, 38, 0.08)" : "var(--bg-card-subtle)", borderRadius: "8px", padding: "8px 4px" }}>
              <div style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 700 }}>SCRAP</div>
              <div style={{ fontSize: "16px", fontWeight: 800, color: scrap > 0 ? "#DC2626" : "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                {Number(scrap).toLocaleString()}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", color: "var(--text-secondary)" , flexWrap: "wrap", gap: "10px" }}>
            <span>Unit: <strong>{activeOrder.unit || "Units"}</strong></span>
            <button
              type="button"
              onClick={() => navigate(`/operator/production-entry?orderNumber=${encodeURIComponent(activeOrder.orderNumber || "")}`)}
              style={{ background: "none", border: "none", color: "#0284C7", fontWeight: 700, cursor: "pointer", padding: 0, fontSize: "11px" }}
            >
              + Log Output →
            </button>
          </div>
        </Card>

        <Card style={{ borderLeft: "3px solid #F59E0B", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "10px" }}>
          <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
            Reminders &amp; Next Job
          </span>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>SOP Sign-off:</span>
              {!activeOrder.id ? (
                <Badge variant="slate">No Active Job</Badge>
              ) : operatorSummary.sopAcknowledged ? (
                <Badge variant="emerald">SOP Cleared</Badge>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate(`/operator/work-instructions?orderNumber=${encodeURIComponent(activeOrder.orderNumber || "")}`)}
                  style={{ background: "rgba(245, 158, 11, 0.14)", color: "#B45309", border: "1px solid rgba(245, 158, 11, 0.35)", borderRadius: "6px", padding: "2px 8px", fontSize: "11px", fontWeight: 700, cursor: "pointer" }}
                >
                  SOP Pending →
                </button>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Today&apos;s Downtime:</span>
              <strong style={{ color: operatorSummary.todayDowntimeMins > 0 ? "#D97706" : "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                {operatorSummary.todayDowntimeMins} mins
              </strong>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Material Requests:</span>
              <strong style={{ color: operatorSummary.pendingMaterialCount > 0 ? "#0284C7" : "var(--text-primary)" }}>
                {operatorSummary.pendingMaterialCount > 0 ? `${operatorSummary.pendingMaterialCount} Pending` : "All Clear"}
              </strong>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "8px", fontSize: "11px", color: "var(--text-secondary)" }}>
            <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>Next in Queue: </span>
            <strong style={{ color: "var(--text-primary)" }}>
              {operatorSummary.nextOrder ? `${operatorSummary.nextOrder.orderNumber} (${operatorSummary.nextOrder.productName})` : "No pending jobs"}
            </strong>
          </div>
        </Card>
      </div>

      {/* Quick Actions Bar — Easy 1-Click Operator Workflow */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "14px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)" }}>
            Quick Actions (Next Steps):
          </span>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Button variant="secondary" size="sm" icon={FileText} onClick={() => navigate(`/operator/work-instructions?orderNumber=${encodeURIComponent(activeOrder.orderNumber || "")}`)}>
              1. View SOP
            </Button>
            <Button variant="primary" size="sm" icon={TrendingUp} onClick={() => navigate(`/operator/production-entry?orderNumber=${encodeURIComponent(activeOrder.orderNumber || "")}`)}>
              2. Log Production Output
            </Button>
            <Button variant="success" size="sm" icon={CheckCircle2} onClick={() => navigate("/operator/quality-checks")}>
              3. Hourly Quality Check
            </Button>
            <Button variant="outline" size="sm" icon={Package} onClick={() => navigate("/operator/material-request")}>
              4. Request Material
            </Button>
          </div>
        </div>
      </Card>

      {/* Target vs Actual Progress Ticker */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" , flexWrap: "wrap", gap: "10px" }}>
          <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)" }}>
            Today&apos;s Production Progress (Produced vs Target)
          </span>
          <Badge variant="cyan">{progressPercent}% Achieved</Badge>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ width: "100%", height: "14px", backgroundColor: "#E2E8F0", borderRadius: "7px", overflow: "hidden" }}>
            <div
              style={{
                width: `${Math.min(100, progressPercent)}%`,
                height: "100%",
                background: "linear-gradient(90deg, #0284C7, #10B981)",
                borderRadius: "7px"
              }}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", fontSize: "12px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
            <span>Produced: {Number(actual).toLocaleString()} / {Number(target).toLocaleString()} {activeOrder.unit || "Units"}</span>
            <span>Remaining: {Math.max(0, target - actual).toLocaleString()} {activeOrder.unit || "Units"}</span>
          </div>
        </div>
      </Card>

      {/* Operational Details Grid */}
      <div className="grid-2">
        {/* HB Speed and Machine Telemetry */}
        <Card style={{ display: "flex", flexDirection: "column", gap: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "6px" }}>
            <Cpu size={16} color="#0284C7" /> Hourly Production &amp; Machine Status
          </h3>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Hourly Target:</span>
              <span style={{ fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                {Number(scadaTelemetry.hbTarget).toLocaleString()} {activeOrder.unit || "Units"}/hr
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Produced This Hour:</span>
              <span style={{ fontWeight: 700, fontFamily: "var(--font-mono)", color: "#059669" }}>
                {Number(scadaTelemetry.actualAttainment).toLocaleString()} {activeOrder.unit || "Units"}/hr
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Machine Vibration:</span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontWeight: 600, color: (scadaTelemetry.vibration || activeMachine.vibration) > 3.0 ? "#DC2626" : "var(--text-primary)" }}>
                  {scadaTelemetry.vibration || activeMachine.vibration} mm/s
                </span>
                <Badge variant={(scadaTelemetry.vibration || activeMachine.vibration) > 3.0 ? "danger" : "emerald"}>
                  {(scadaTelemetry.vibration || activeMachine.vibration) > 3.0 ? "High Alert" : "Normal"}
                </Badge>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)" }}>Machine Temperature:</span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                  {scadaTelemetry.temperature || activeMachine.temperature}°C
                </span>
                <Badge variant={(scadaTelemetry.temperature || activeMachine.temperature) > 80 ? "amber" : "emerald"}>
                  {(scadaTelemetry.temperature || activeMachine.temperature) > 80 ? "High" : "Normal"}
                </Badge>
              </div>
            </div>
          </div>
        </Card>

        {/* Quality Check and Materials Summary */}
        <Card style={{ display: "flex", flexDirection: "column", gap: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "6px" }}>
            <CheckCircle2 size={16} color="#10B981" /> Quality &amp; Material Check
          </h3>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{qualityMaterial.ccp1Label || "Quality Check 1"}:</span>
              <Badge variant={String(qualityMaterial.brix).includes("FAIL") ? "danger" : (qualityMaterial.brix === "No reading" || qualityMaterial.brix === "—" ? "slate" : "emerald")}>
                {qualityMaterial.brix}
              </Badge>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{qualityMaterial.ccp2Label || "Quality Check 2"}:</span>
              <Badge variant={String(qualityMaterial.ph).includes("FAIL") ? "danger" : (qualityMaterial.ph === "No reading" || qualityMaterial.ph === "—" ? "slate" : "emerald")}>
                {qualityMaterial.ph}
              </Badge>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Raw Material Lot / Batch:</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "#0284C7", fontWeight: 600 }}>
                {qualityMaterial.lotId}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Pause Reason Modal */}
      <Modal
        isOpen={isPauseModalOpen}
        onClose={() => setIsPauseModalOpen(false)}
        title="Pause Line — Select Reason"
        subtitle={`Order: ${activeOrder.orderNumber}`}
        maxWidth="440px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsPauseModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="warning" icon={Pause} onClick={handleConfirmPause} disabled={changingJobStatus}>
              {changingJobStatus ? "Pausing..." : "Confirm Pause"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmPause} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
            Why are you pausing the line?
          </label>
          <select
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            className="input-field"
          >
            <option value="Machine Jam / Adjustment">Machine Jam / Adjustment</option>
            <option value="Material Shortage">Material Shortage</option>
            <option value="Tea / Shift Break">Tea / Shift Break</option>
            <option value="Changeover / Cleaning">Changeover / Cleaning</option>
            <option value="Quality Hold">Quality Hold</option>
          </select>
        </form>
      </Modal>

      {/* Start Job Modal (Machine + PIN, same as My Jobs) */}
      <Modal
        isOpen={isStartModalOpen}
        onClose={() => setIsStartModalOpen(false)}
        title="Start Production Job"
        subtitle={`Order: ${activeOrder.orderNumber}`}
        maxWidth="460px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsStartModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="success" icon={Play} onClick={handleConfirmStartJob} disabled={changingJobStatus}>
              {changingJobStatus ? "Starting..." : "Confirm & Start"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmStartJob} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Assigned Machine Asset
            </label>
            <select
              value={startAssetId}
              onChange={(e) => setStartAssetId(e.target.value)}
              className="input-field"
            >
              {Array.isArray(activeOrder.lineAssets) && activeOrder.lineAssets.length > 0 ? (
                activeOrder.lineAssets.map((asset) => (
                  <option key={asset.id} value={asset.label}>
                    {asset.label}
                  </option>
                ))
              ) : (
                <option value="">No machine assets linked to this line</option>
              )}
            </select>
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Operator Digital PIN
            </label>
            <input
              type="password"
              value={startPin}
              onChange={(e) => setStartPin(e.target.value)}
              className="input-field"
              placeholder="Enter at least 4-digit PIN"
              minLength={4}
              required
            />
          </div>
        </form>
      </Modal>

      {/* Log Micro-Stop Modal */}
      <Modal
        isOpen={isMicroStopModalOpen}
        onClose={() => setIsMicroStopModalOpen(false)}
        title="Quick Log Micro-Stop (< 5 Minutes)"
        subtitle="Record Minor Line Jam / Sensor Stoppage"
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsMicroStopModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Send} onClick={handleMicroStopSubmit} disabled={loggingMicroStop}>
              {loggingMicroStop ? "Logging..." : "Log Micro-Stop"}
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
              value={stopMins}
              onChange={(e) => setStopMins(e.target.value)}
              className="input-field"
              min={1}
              max={5}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Micro-Stop Root Cause Reason
            </label>
            <select
              value={stopReason}
              onChange={(e) => setStopReason(e.target.value)}
              className="input-field"
            >
              <option value="Infeed Sensor Misalignment">Infeed Sensor Misalignment</option>
              <option value="Vacuum Sealer Film Jam">Vacuum Sealer Film Jam</option>
              <option value="Slicer Infeed Misalignment">Slicer Infeed Misalignment</option>
              <option value="Label Applicator Tension Adjust">Label Applicator Tension Adjust</option>
              <option value="Minor Conveyor Speed Surge">Minor Conveyor Speed Surge</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
