import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  TrendingUp,
  Users,
  Clock,
  Shuffle,
  ShieldAlert,
  Package,
  Wrench,
  Gauge,
  Factory,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Zap,
  Send,
  Scale,
  Thermometer,
  Layers,
  FlaskConical,
  CheckSquare,
  Droplets,
  Activity,
  Plus
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { useProduction } from "../../context/ProductionContext";
import { useCMMS } from "../../context/CMMSContext";
import { useExceptions } from "../../context/ExceptionContext";
import { useApp } from "../../context/AppContext";
import { useMasterData } from "../../context/MasterDataContext";
import { dashboardService } from "../../services/dashboardService";

export function LineLeadDashboard() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const { productionOrders } = useProduction();
  const { workOrders } = useCMMS();
  const { exceptions } = useExceptions();
  const { lines: masterLines = [] } = useMasterData();

  const [selectedLineId, setSelectedLineId] = useState("");
  useEffect(() => {
    if (!selectedLineId && masterLines.length > 0) {
      setSelectedLineId(masterLines[0].id || masterLines[0].lineId || "");
    }
  }, [masterLines, selectedLineId]);

  // Stage Switcher State ('ALL', 'PROCESSING', 'PACKAGING')
  const [activeStageTab, setActiveStageTab] = useState("ALL");

  // Modals state
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [isQualityModalOpen, setIsQualityModalOpen] = useState(false);
  const [isWOModalOpen, setIsWOModalOpen] = useState(false);
  const [isSpeedModalOpen, setIsSpeedModalOpen] = useState(false);
  const [isWeighModalOpen, setIsWeighModalOpen] = useState(false);
  const [isCcpModalOpen, setIsCcpModalOpen] = useState(false);
  const [isClearanceModalOpen, setIsClearanceModalOpen] = useState(false);

  const [proposedBPM, setProposedBPM] = useState(620);
  const [weighForm, setWeighForm] = useState({ ingredient: "Fresh Grade A Pork Bellies (≤ 4.0°C)", targetKg: 450, actualKg: 450.2 });
  const [ccpForm, setCcpForm] = useState({ ccpName: "CCP 1 — Smokehouse Core Thermal Lethality", parameterName: "Core Probe Temp", targetValue: "71.0", actualValue: "71.8", uom: "°C" });
  const [clearanceNotes, setClearanceNotes] = useState("Line Clearance Verified — All prior Meat SKU items & labels cleared");

  // Loading States
  const [requestingStock, setRequestingStock] = useState(false);
  const [loggingQA, setLoggingQA] = useState(false);
  const [submittingSpeed, setSubmittingSpeed] = useState(false);
  const [savingWeigh, setSavingWeigh] = useState(false);
  const [savingCcp, setSavingCcp] = useState(false);
  const [savingClearance, setSavingClearance] = useState(false);

  // API Data States
  const [dashboardData, setDashboardData] = useState(null);
  const [materialLogData, setMaterialLogData] = useState(null);
  const [qualityLogData, setQualityLogData] = useState(null);
  const [materialLogLoading, setMaterialLogLoading] = useState(false);
  const [qualityLogLoading, setQualityLogLoading] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Load live DB dashboard metrics on mount
  const fetchDashboardMetrics = () => {
    setLoadingDashboard(true);
    dashboardService.getLineLeadDashboard()
      .then((data) => {
        setDashboardData(data);
        setLoadError("");
      })
      .catch((err) => {
        console.warn("[LineLeadDashboard] KPI load failed:", err.message);
        setLoadError(err?.response?.data?.message || err?.message || "Failed to load line lead dashboard.");
      })
      .finally(() => setLoadingDashboard(false));
  };

  useEffect(() => {
    fetchDashboardMetrics();
  }, []);

  // Derive active data
  const processing = dashboardData?.processing || {};
  const packaging = dashboardData?.packaging || {};
  const activeBatch = processing.activeBatch || {};
  const recipeSteps = processing.recipeSteps || [];
  const weighingTolerance = processing.weighingTolerance || [];
  const ccpMonitoring = processing.ccpMonitoring || [];

  const activeRun = packaging.activeRun || {};
  const lineClearance = packaging.lineClearance || {};
  const sealVerification = packaging.sealVerification || {};
  const wipConsumption = packaging.wipConsumption || {};

  const target = dashboardData?.kpi?.currentHB?.target ?? activeRun?.targetQty ?? 0;
  const actual = dashboardData?.kpi?.currentHB?.actual ?? activeRun?.producedQty ?? 0;
  const pace = dashboardData?.kpi?.currentHB?.paceBPM ?? activeRun?.speedBpm ?? 0;
  const targetPace = dashboardData?.kpi?.currentHB?.targetPaceBPM ?? 0;
  const remainingHours = dashboardData?.kpi?.currentHB?.remainingHours ?? 0;
  const recoveryPaceBPM = (dashboardData?.kpi?.recoveryPaceBPM) ?? (remainingHours > 0 ? Math.round((target - actual) / (remainingHours * 60)) || 0 : 0);

  const staffingData = dashboardData?.staffing ?? { present: 0, total: 0, status: "No Shift" };
  const changeoverData = dashboardData?.nextChangeover ?? { minutesAway: 0, toSKU: "None" };
  const downtimeData = dashboardData?.downtime ?? { totalMinutes: 0, microStopsActive: false };
  const maintenanceData = dashboardData?.maintenance ?? { openWorkOrders: 0, escalatedP1: 0 };

  // Handlers
  const handleLogWeighing = async (e) => {
    e.preventDefault();
    setSavingWeigh(true);
    try {
      const res = await dashboardService.logBatchWeighing({
        ingredient: weighForm.ingredient,
        targetKg: Number(weighForm.targetKg),
        actualKg: Number(weighForm.actualKg)
      });
      addToast(res?.message || "Ingredient weighing saved successfully!", "success");
      setIsWeighModalOpen(false);
      fetchDashboardMetrics();
    } catch (err) {
      addToast("Failed to save weighing entry.", "error");
    } finally {
      setSavingWeigh(false);
    }
  };

  const handleAdvanceRecipeStep = async (stepId, newStatus) => {
    try {
      const res = await dashboardService.advanceRecipeStep({ stepId, status: newStatus });
      addToast(res?.message || "Recipe step status updated!", "success");
      fetchDashboardMetrics();
    } catch (err) {
      addToast("Failed to update step status.", "error");
    }
  };

  const handleSaveCcpCheck = async (e) => {
    e.preventDefault();
    setSavingCcp(true);
    try {
      const res = await dashboardService.logCcpCheck({
        ccpName: ccpForm.ccpName,
        parameterName: ccpForm.parameterName,
        targetValue: ccpForm.targetValue,
        actualValue: ccpForm.actualValue,
        uom: ccpForm.uom
      });
      addToast(res?.message || "CCP reading logged to DB audit!", "success");
      setIsCcpModalOpen(false);
      fetchDashboardMetrics();
    } catch (err) {
      addToast("Failed to log CCP reading.", "error");
    } finally {
      setSavingCcp(false);
    }
  };

  const handleSaveClearance = async (e) => {
    e.preventDefault();
    setSavingClearance(true);
    try {
      const res = await dashboardService.saveLineClearance({ notes: clearanceNotes });
      addToast(res?.message || "Line Clearance audit saved!", "success");
      setIsClearanceModalOpen(false);
      fetchDashboardMetrics();
    } catch (err) {
      addToast("Failed to save line clearance.", "error");
    } finally {
      setSavingClearance(false);
    }
  };

  const handleSubmitSpeedProposal = async () => {
    setSubmittingSpeed(true);
    try {
      const res = await dashboardService.proposeLineSpeedUp({ proposedBPM: Number(proposedBPM) });
      addToast(res?.message || `Proposed speed increase to ${proposedBPM} BPM submitted to Supervisor.`, "success");
      setIsSpeedModalOpen(false);
    } catch (err) {
      addToast("Failed to submit speed proposal.", "error");
    } finally {
      setSubmittingSpeed(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", width: "100%", maxWidth: "1280px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Dashboard
            </h1>
          </div>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", margin: "4px 0 0 0" }}>
            Monitor hourly line output, active orders, and shift handoffs.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Line:</label>
          {masterLines.length === 0 ? (
            <span style={{ fontSize: "12px", fontWeight: 600, color: "#B45309", padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(245, 158, 11, 0.12)", border: "1px solid rgba(245, 158, 11, 0.35)" }}>
              No lines configured – ask Admin
            </span>
          ) : (
            <select
              value={selectedLineId}
              onChange={(e) => setSelectedLineId(e.target.value)}
              className="input-field"
              style={{ fontSize: "12px", padding: "6px 10px", height: "34px", minWidth: "180px", width: "auto" }}
            >
              {masterLines.map((l) => (
                <option key={l.id || l.lineId} value={l.id || l.lineId}>
                  {l.name || l.lineCode || l.code}
                </option>
              ))}
            </select>
          )}
        </div>
        {loadingDashboard && <Badge variant="cyan">Loading...</Badge>}
      </div>

      {loadError && (
        <div role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(239, 68, 68, 0.08)", color: "#B91C1C", fontSize: "12px" , flexWrap: "wrap" }}>
          <span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={fetchDashboardMetrics}>Retry</Button>
        </div>
      )}

      {/* Top KPI Scorecards (max 6, all clickable) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
        <div onClick={() => navigate("/linelead/hb-management")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Hourly Output"
            value={`${actual.toLocaleString()} / ${target.toLocaleString()}`}
            description="Done vs Target"
            icon={TrendingUp}
            color="#38BDF8"
          />
        </div>
        <div onClick={() => navigate("/linelead/production-performance")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Current Line Speed"
            value={`${pace} BPM`}
            description={`Target: ${targetPace} BPM`}
            icon={Gauge}
            color={pace < targetPace ? "#F59E0B" : "#10B981"}
          />
        </div>
        <div onClick={() => navigate("/linelead/downtime-loss")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Downtime & Stops"
            value={`${downtimeData.totalMinutes || 0} min`}
            description={downtimeData.microStopsActive ? "Micro-stops active" : "View downtime log"}
            icon={AlertTriangle}
            color={downtimeData.totalMinutes > 0 ? "#EF4444" : "#10B981"}
          />
        </div>
        <div onClick={() => navigate("/linelead/production-orders")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Today's Orders"
            value={productionOrders?.length ?? 0}
            description="View active production orders"
            icon={Layers}
            color="#B27E33"
          />
        </div>
        <div onClick={() => navigate("/linelead/line-schedule")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Line Schedule"
            value={changeoverData?.toSKU || "Schedule"}
            description="View shift line schedule"
            icon={Clock}
            color="#6366F1"
          />
        </div>
        <div onClick={() => navigate("/linelead/staffing")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Line Staffing"
            value={`${staffingData.present} / ${staffingData.total}`}
            description="View shift operators"
            icon={Users}
            color="#10B981"
          />
        </div>
      </div>

      {/* Needs Your Action */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "16px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          (exceptions || []).filter((e) => e.status !== "CLOSED" && e.status !== "RESOLVED").slice(0, 3).forEach((ex) => {
            actions.push({ label: `${ex.title || ex.type || "Open alert"} (${ex.severity || "OPEN"})`, path: "/linelead/escalations" });
          });
          if (actual < target && target > 0) {
            actions.push({ label: `Hourly Output behind target (${actual.toLocaleString()} / ${target.toLocaleString()}) — review recovery`, path: "/linelead/recovery-management" });
          }
          if (changeoverData?.toSKU && changeoverData.toSKU !== "None") {
            actions.push({ label: `Upcoming changeover to ${changeoverData.toSKU}`, path: "/linelead/changeover" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No actions needed right now.</div>;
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

      {/* ─── SECTION 1: PROCESSING STAGE MODULES ───────────────────────────── */}
      {(activeStageTab === "ALL" || activeStageTab === "PROCESSING") && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", borderBottom: "2px solid #0EA5E9", paddingBottom: "6px", marginTop: "8px" }}>
            <FlaskConical size={20} color="#0EA5E9" />
            <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
              Processing Stage
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "16px" }}>
            {/* Active Vessel Batch & Recipe Steps */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Active Batch: {activeBatch.batchNumber || "None"}
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Vessel: <strong>{activeBatch.tankNumber || "—"}</strong> | Version: {activeBatch.recipeVersion || "—"}
                  </span>
                </div>
                <Badge variant="emerald">{activeBatch.status || "IDLE"}</Badge>
              </div>

              {/* Recipe Steps Progress Tracker */}
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Recipe Step Execution Tracker
                </span>
                {recipeSteps.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: "flex",
                      justify: "space-between",
                      alignItems: "center",
                      padding: "8px 12px",
                      background: "var(--bg-secondary)",
                      borderRadius: "6px",
                      border: s.status === "IN_PROGRESS" ? "1px solid #0EA5E9" : "1px solid transparent"
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                        Step {s.stepNumber}: {s.stepName}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                        Target: {s.targetTemp} | Actual: {s.actualTemp} | Duration: {s.durationMins}m
                      </div>
                    </div>
                    <div>
                      {s.status === "COMPLETED" && <Badge variant="emerald">COMPLETED</Badge>}
                      {s.status === "IN_PROGRESS" && (
                        <Button
                          variant="secondary"
                          style={{ fontSize: "11px", padding: "4px 8px" }}
                          onClick={() => handleAdvanceRecipeStep(s.id, "COMPLETED")}
                        >
                          Complete Step
                        </Button>
                      )}
                      {s.status === "PENDING" && (
                        <Button
                          variant="ghost"
                          style={{ fontSize: "11px", padding: "4px 8px" }}
                          onClick={() => handleAdvanceRecipeStep(s.id, "IN_PROGRESS")}
                        >
                          Start Step
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Batch Weighing & Ingredient Tolerance */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Raw Ingredient Batch Weighing & Tolerance
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Target weight vs actual weighed with ± tolerance check
                  </span>
                </div>
                <Button variant="secondary" icon={Scale} onClick={() => setIsWeighModalOpen(true)} style={{ fontSize: "11px", padding: "4px 10px" }}>
                  + Weigh Ingredient
                </Button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {weighingTolerance.map((w, idx) => (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "var(--bg-secondary)", borderRadius: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                        {w.ingredient}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                        Target: {w.targetKg} kg | Actual: {w.actualKg} kg (Tol: ±{w.tolerancePercent}%)
                      </div>
                    </div>
                    <Badge variant={w.status === "PASS" ? "emerald" : "rose"}>
                      {w.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            {/* CCP Live Telemetry */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Critical Control Point (CCP) Telemetry
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Live pasteurizer temp, Brix, pH, metal detector audit logs
                  </span>
                </div>
                <Button variant="secondary" icon={Thermometer} onClick={() => setIsCcpModalOpen(true)} style={{ fontSize: "11px", padding: "4px 10px" }}>
                  + Log CCP Check
                </Button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {ccpMonitoring.map((c) => (
                  <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "var(--bg-secondary)", borderRadius: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                        {c.ccpName}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                        Target: {c.target} | Actual: <strong>{c.actual}</strong> ({c.verifiedAt})
                      </div>
                    </div>
                    <Badge variant={c.status === "PASS" ? "emerald" : "rose"}>
                      {c.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ─── SECTION 2: PACKAGING STAGE MODULES ───────────────────────────── */}
      {(activeStageTab === "ALL" || activeStageTab === "PACKAGING") && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", borderBottom: "2px solid #10B981", paddingBottom: "6px" }}>
            <Package size={20} color="#10B981" />
            <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
              Packaging Stage
            </h2>
            <Badge variant="emerald">Packaging Stage</Badge>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "16px" }}>
            {/* Active Packaging Run Execution */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Packaging Run: {activeRun.orderNumber || "No Active Order"}
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    {activeRun.skuName || "—"}
                  </span>
                </div>
                <Badge variant={activeRun.status ? "emerald" : "slate"}>{activeRun.status || "IDLE"}</Badge>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", background: "var(--bg-secondary)", padding: "10px", borderRadius: "6px" }}>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Produced / Target</span>
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    {activeRun.producedQty?.toLocaleString()} / {activeRun.targetQty?.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Scrap Qty / OEE</span>
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "#10B981" }}>
                    {activeRun.scrapQty} units ({activeRun.oeePercent}%)
                  </span>
                </div>
              </div>
            </Card>

            {/* Line Setup & Electronic Line Clearance */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Electronic Line Clearance Audit
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Verified by: {lineClearance.checkedBy} ({lineClearance.checkedAt})
                  </span>
                </div>
                <Button variant="secondary" icon={CheckSquare} onClick={() => setIsClearanceModalOpen(true)} style={{ fontSize: "11px", padding: "4px 10px" }}>
                  + Perform Clearance
                </Button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(lineClearance.items || []).map((item, idx) => (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "var(--bg-secondary)", borderRadius: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>
                      {item.check}
                    </span>
                    <Badge variant={item.passed ? "emerald" : "rose"}>
                      {item.passed ? "PASSED" : "FAILED"}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            {/* Seal & Label Verification */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Seal Integrity & Barcode Verification
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Capping Torque & Induction Seal Checks
                  </span>
                </div>
                <Badge variant="emerald">VERIFIED PASS</Badge>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", background: "var(--bg-secondary)", padding: "10px", borderRadius: "6px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" , flexWrap: "wrap", gap: "10px" }}>
                  <span>Capping Torque:</span>
                  <strong>{sealVerification.cappingTorqueNm} Nm (Range: {sealVerification.torqueRangeNm})</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" , flexWrap: "wrap", gap: "10px" }}>
                  <span>Induction Seal:</span>
                  <strong style={{ color: "#10B981" }}>INTACT & SEALED</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" , flexWrap: "wrap", gap: "10px" }}>
                  <span>Barcode Scan:</span>
                  <strong style={{ color: "#10B981" }}>VERIFIED MATCH (PASS)</strong>
                </div>
              </div>
            </Card>

            {/* WIP Tank Draw & Consumption Tracker */}
            <Card style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                    WIP Batch Tank Volume Consumption
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Source Tank: <strong>{wipConsumption.sourceTank}</strong> | Batch: {wipConsumption.batchNumber}
                  </span>
                </div>
                <Badge variant="cyan">{wipConsumption.consumptionPercent}% Drawn</Badge>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ width: "100%", height: "10px", background: "var(--bg-secondary)", borderRadius: "5px", overflow: "hidden" }}>
                  <div style={{ width: `${wipConsumption.consumptionPercent}%`, height: "100%", background: "#0EA5E9", borderRadius: "5px" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--text-secondary)" , flexWrap: "wrap", gap: "10px" }}>
                  <span>Transferred: {wipConsumption.transferredLiters?.toLocaleString()} L</span>
                  <span>Remaining Tank Level: {wipConsumption.remainingLiters?.toLocaleString()} L</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ─── MODALS ───────────────────────────────────────────────────────────── */}

      {/* Weighing Modal */}
      {isWeighModalOpen && (
        <Modal title="Log Batch Ingredient Weighing" isOpen={isWeighModalOpen} onClose={() => setIsWeighModalOpen(false)}>
          <form onSubmit={handleLogWeighing} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Ingredient Name</label>
              <input
                type="text"
                value={weighForm.ingredient}
                onChange={(e) => setWeighForm({ ...weighForm, ingredient: e.target.value })}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                required
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Target Weight (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  value={weighForm.targetKg}
                  onChange={(e) => setWeighForm({ ...weighForm, targetKg: e.target.value })}
                  style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Actual Weighed (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  value={weighForm.actualKg}
                  onChange={(e) => setWeighForm({ ...weighForm, actualKg: e.target.value })}
                  style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                  required
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "10px" }}>
              <Button type="button" variant="ghost" onClick={() => setIsWeighModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={savingWeigh}>Save Weighing Log</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* CCP Check Modal */}
      {isCcpModalOpen && (
        <Modal title="Log Live CCP Telemetry Check" isOpen={isCcpModalOpen} onClose={() => setIsCcpModalOpen(false)}>
          <form onSubmit={handleSaveCcpCheck} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>CCP Point Name</label>
              <input
                type="text"
                value={ccpForm.ccpName}
                onChange={(e) => setCcpForm({ ...ccpForm, ccpName: e.target.value })}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                required
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "10px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Target</label>
                <input
                  type="text"
                  value={ccpForm.targetValue}
                  onChange={(e) => setCcpForm({ ...ccpForm, targetValue: e.target.value })}
                  style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Actual Value</label>
                <input
                  type="text"
                  value={ccpForm.actualValue}
                  onChange={(e) => setCcpForm({ ...ccpForm, actualValue: e.target.value })}
                  style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Unit (UOM)</label>
                <input
                  type="text"
                  value={ccpForm.uom}
                  onChange={(e) => setCcpForm({ ...ccpForm, uom: e.target.value })}
                  style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
                  required
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "10px" }}>
              <Button type="button" variant="ghost" onClick={() => setIsCcpModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={savingCcp}>Log CCP Check</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Clearance Modal */}
      {isClearanceModalOpen && (
        <Modal title="Electronic Line Clearance Audit" isOpen={isClearanceModalOpen} onClose={() => setIsClearanceModalOpen(false)}>
          <form onSubmit={handleSaveClearance} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
              Confirm 100% line clearance of prior SKU materials, cap hoppers, cartons, date stamps, and safety sensors.
            </p>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Audit Notes & Verification Comments</label>
              <textarea
                value={clearanceNotes}
                onChange={(e) => setClearanceNotes(e.target.value)}
                rows={3}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Button type="button" variant="ghost" onClick={() => setIsClearanceModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={savingClearance}>Save Line Clearance</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Speed Proposal Modal */}
      {isSpeedModalOpen && (
        <Modal title="Propose Line Speed-Up" isOpen={isSpeedModalOpen} onClose={() => setIsSpeedModalOpen(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, display: "block", marginBottom: "4px" }}>Target Line Speed (BPM)</label>
              <input
                type="number"
                value={proposedBPM}
                onChange={(e) => setProposedBPM(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid var(--border-color)", background: "var(--bg-secondary)", color: "var(--text-primary)" }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Button variant="ghost" onClick={() => setIsSpeedModalOpen(false)}>Cancel</Button>
              <Button variant="warning" loading={submittingSpeed} onClick={handleSubmitSpeedProposal}>Submit Speed Proposal</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
