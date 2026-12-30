import React, { useState, useEffect } from "react";
import { maintenanceService } from "../../services/maintenanceService";
import { dashboardService } from "../../services/dashboardService";
import {
  Wrench,
  Activity,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Gauge,
  DollarSign,
  RotateCcw,
  Plus,
  ExternalLink,
  ShieldCheck,
  TrendingDown,
  Layers,
  Radio,
  Sliders,
  Package,
  FileSpreadsheet,
  Cpu,
  Zap,
  TrendingUp,
  AlertCircle,
  CalendarCheck,
  LifeBuoy
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { AreaChart } from "../../components/charts/AreaChart";
import { BarChart } from "../../components/charts/BarChart";
import { ParetoChart } from "../../components/charts/ParetoChart";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { useCurrentPlantName } from "../../hooks/useCurrentPlantName";
import { useNavigate } from "react-router-dom";
import { NO_DATA_LABEL, formatPercent, formatMetric } from "../../utils/metricFormat";

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
      <span style={{ color: "#B27E33", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>{eyebrow}</span>
      <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "16px", fontWeight: 800 }}>{title}</h2>
      {description && <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{description}</span>}
    </div>
  );
}

export function MaintenanceDashboard() {
  const { addToast, setIsQuickActionOpen, selectedPlant } = useApp();
  const currentPlantName = useCurrentPlantName();
  const navigate = useNavigate();
  const [loadError, setLoadError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [openExceptions, setOpenExceptions] = React.useState([]);

  const cmms = useCMMS();
  // Reload into CMMS context on every visit, so a WO raised by another role in this session is counted.
  useEffect(() => {
    Promise.allSettled([
      cmms.refreshWorkOrders ? cmms.refreshWorkOrders() : maintenanceService.getWorkOrders(),
      cmms.refreshPMSchedules ? cmms.refreshPMSchedules() : maintenanceService.getPMSchedules(),
      cmms.refreshAssets ? cmms.refreshAssets() : Promise.resolve()
    ]).then((results) => {
      if (results.some((result) => result.status === "rejected")) {
        setLoadError("Some maintenance data could not be loaded. Showing available CMMS data.");
      }
    }).finally(() => setLoading(false));
  }, []);
  const {
    assets = [],
    workOrders = [],
    breakdowns = [],
    pmSchedules = [],
    spareParts = [],
    calibrations = [],
    iotTelemetry = { vibration: 0, temperature: 0, pressure: 0, rpm: 0, status: "Offline", lastUpdated: "—" },
    isLiveTelemetryStreaming = true,
    setIsLiveTelemetryStreaming,
    reliabilityMetrics = {},
    refreshReliability
  } = useCMMS();

  // Fetch CMMS Dashboard Telemetry & Reliability on mount
  useEffect(() => {
    dashboardService.getCommandCenterOverview()
      .then((res) => {
        const payload = res?.data || res;
        const rawExceptions = Array.isArray(payload?.recentExceptions) ? payload.recentExceptions : [];
        setOpenExceptions(rawExceptions);
      })
      .catch(err => {
        console.warn("[MaintenanceDashboard] Telemetry fetch warning:", err.message);
        setLoadError("Live maintenance telemetry could not be loaded. Showing available CMMS data.");
      });
    if (refreshReliability) {
      refreshReliability().catch(() => {});
    }
  }, [refreshReliability]);

  const handleToggleIoT = async () => {
    try {
      await maintenanceService.getReliabilityMetrics();
    } catch (e) {}
    if (setIsLiveTelemetryStreaming) setIsLiveTelemetryStreaming(!isLiveTelemetryStreaming);
    addToast(isLiveTelemetryStreaming ? "Live IoT stream paused." : "Live IoT stream active.", "info");
  };

  // Metrics calculations
  const onlineCount = assets.filter((a) => (a.status || "").toLowerCase() === "operational" || (a.status || "").toLowerCase() === "running").length;
  const offlineCount = assets.filter((a) => {
    const s = (a.status || "").toLowerCase();
    return s === "breakdown" || s === "out of service" || s === "down";
  }).length;
  const degradedCount = assets.filter((a) => (a.status || "").toLowerCase() === "degraded").length;

  const activeWOs = workOrders.filter((w) => {
    const s = (w.status || "").toLowerCase();
    return s !== "closed" && s !== "completed" && s !== "verified";
  });
  const criticalWOs = activeWOs.filter((w) => w.priority?.includes("P1"));
  const activeP1Exceptions = openExceptions.filter(
    (e) =>
      String(e?.severity || "").toUpperCase() === "P1" &&
      String(e?.status || "").toUpperCase() !== "RESOLVED"
  );
  const criticalWoIdSet = new Set(criticalWOs.map((w) => String(w.id || w.dbId || "")));
  const criticalWoNumSet = new Set(criticalWOs.map((w) => String(w.woNumber || "")));
  const unlinkedP1Exceptions = activeP1Exceptions.filter(
    (exc) =>
      (!exc.workOrderId || !criticalWoIdSet.has(String(exc.workOrderId))) &&
      (!exc.workOrderNumber || !criticalWoNumSet.has(String(exc.workOrderNumber)))
  );
  const p1AlarmCount = criticalWOs.length + unlinkedP1Exceptions.length;

  const pmDueCount = pmSchedules.filter((p) => p.status === "Due Today" || p.status === "Upcoming").length;
  const pmOverdueCount = pmSchedules.filter((p) => p.status === "Overdue").length;

  const activeBDs = breakdowns.filter((b) => b.status !== "Resolved" && b.status !== "Closed");
  const totalDowntimeLostCost = breakdowns.reduce((sum, b) => sum + (b.impact?.downtimeCostUSD || 0), 0);

  const calValidCount = calibrations.filter((c) => c.status === "Valid").length;
  const calDueCount = calibrations.filter((c) => c.status === "Due Soon" || c.status === "Overdue").length;

  const lowStockParts = spareParts.filter((p) => p.stock <= p.minStock);

  // Dynamic calculations for PM Compliance
  const totalPms = pmSchedules.length;
  const compliantPms = pmSchedules.filter((p) => p.status !== "Overdue" && p.status !== "Failed").length;
  const dynamicPmCompliance = totalPms > 0 ? ((compliantPms / totalPms) * 100).toFixed(1) : "100.0";

  return (
    <div className="maintenance-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Page Title & Quick Actions */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ color: "#B27E33", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "5px" }}>Maintenance Operations</div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 850, color: "var(--text-primary)", letterSpacing: "-0.5px", lineHeight: 1.15, margin: 0 }}>
              Maintenance Overview
            </h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "8px", color: "var(--text-secondary)", fontSize: "12px" }}>
            <span>{currentPlantName || "Plant not assigned"}</span>
            <span style={{ color: "var(--text-muted)" }}>•</span>
            <span>{iotTelemetry?.lastUpdated ? `Machine data updated ${iotTelemetry.lastUpdated}` : "Current maintenance period"}</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => navigate("/maintenance/work-orders/create")}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            + Create Work Order
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" , flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><AlertTriangle size={15} /><span>{loadError}</span></div>
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>Retry</Button>
        </div>
      )}

      {/* STREAMLINED ESSENTIAL KPI GRID - 2 on mobile, 4 on desktop */}
      <SectionHeading eyebrow="Decision view" title="Maintenance summary" description="Prioritize breakdowns, open work, preventive maintenance and machine availability." />
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        {/* Machine Status */}
        <StatCard
          title="Machine Status"
          value={`${onlineCount} / ${assets.length}`}
          unit="Online"
          icon={Layers}
          colorVariant={offlineCount > 0 ? "rose" : "emerald"}
          onClick={() => navigate("/maintenance/assets")}
        />

        {/* Work Orders */}
        <StatCard
          title="Open Work Orders"
          value={activeWOs.length.toString()}
          unit="Active"
          icon={Wrench}
          colorVariant="amber"
          onClick={() => navigate("/maintenance/work-orders")}
        />

        {/* P1 Critical Alarms (P1 Work Orders + Open P1 Exceptions) */}
        <StatCard
          title="P1 Critical Alarms"
          value={p1AlarmCount.toString()}
          unit={activeP1Exceptions.length > 0 ? `${criticalWOs.length} WO + ${activeP1Exceptions.length} Exc` : "WO + Exceptions"}
          icon={AlertTriangle}
          colorVariant={p1AlarmCount > 0 ? "rose" : "emerald"}
          onClick={() => navigate(activeP1Exceptions.length > 0 ? "/exceptions" : "/maintenance/work-orders")}
        />

        {/* Active Breakdowns */}
        <StatCard
          title="Active Breakdowns"
          value={activeBDs.length.toString()}
          unit="Open"
          icon={AlertOctagon}
          colorVariant={activeBDs.length > 0 ? "rose" : "emerald"}
          onClick={() => navigate("/maintenance/breakdowns")}
        />

        {/* Preventive Maintenance Due */}
        <StatCard
          title="Preventive maintenance due"
          value={pmDueCount.toString()}
          unit="Due / upcoming"
          icon={CalendarCheck}
          colorVariant={pmDueCount > 0 ? "amber" : "emerald"}
          onClick={() => navigate("/maintenance/pm-schedules")}
        />

        {/* Overdue Maintenance */}
        <StatCard
          title="Overdue maintenance"
          value={pmOverdueCount.toString()}
          unit="Schedules"
          icon={Clock}
          colorVariant={pmOverdueCount > 0 ? "rose" : "emerald"}
          onClick={() => navigate("/maintenance/pm-schedules")}
        />

        {/* Preventive Maintenance Compliance */}
        <StatCard
          title="PM compliance"
          value={formatPercent(reliabilityMetrics?.plantOverall?.pmComplianceRate)}
          unit="Completion rate"
          icon={CheckCircle2}
          colorVariant={pmOverdueCount > 0 ? "amber" : "emerald"}
          onClick={() => navigate("/maintenance/pm-schedules")}
        />
      </div>

      {/* Needs Your Action */}
      <Card style={{ padding: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          activeBDs.slice(0, 2).forEach((b) => {
            actions.push({ label: `Breakdown: ${b.assetName || b.assetId || b.id} — ${b.symptom || b.title || "Open"}`, path: b.id ? `/maintenance/breakdowns/${b.id}` : "/maintenance/breakdowns" });
          });
          activeP1Exceptions.slice(0, 3).forEach((exc) => {
            actions.push({
              label: `P1 Exception: ${exc.title || exc.id}${exc.assetOrOrder && exc.assetOrOrder !== "N/A" ? ` — ${exc.assetOrOrder}` : ""}`,
              path: exc.id ? `/exceptions?id=${encodeURIComponent(exc.id)}` : "/exceptions"
            });
          });
          criticalWOs.slice(0, 2).forEach((w) => {
            actions.push({ label: `P1 Work Order: ${w.title || w.woNumber || w.id}`, path: w.id ? `/maintenance/work-orders/${w.id}` : "/maintenance/work-orders" });
          });
          if (pmOverdueCount > 0) {
            actions.push({ label: `${pmOverdueCount} overdue preventive maintenance schedule(s)`, path: "/maintenance/pm-schedules" });
          }
          if (lowStockParts.length > 0) {
            actions.push({ label: `${lowStockParts.length} spare part(s) below minimum stock`, path: "/maintenance/spare-parts" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No overdue maintenance or open breakdowns right now.</div>;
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

      <SectionHeading eyebrow="Critical breakdowns" title="Immediate attention" description="Open failures, P1 exceptions, and high-priority work requiring maintenance response." />
      {activeP1Exceptions.length > 0 && (
        <Card style={{ padding: "14px 16px", borderLeft: "4px solid #DC2626", backgroundColor: "rgba(220, 38, 38, 0.035)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <AlertTriangle size={17} color="#DC2626" />
              <strong style={{ color: "var(--text-primary)", fontSize: "13px" }}>
                {activeP1Exceptions.length} open P1 exception{activeP1Exceptions.length === 1 ? "" : "s"}
              </strong>
            </div>
            <Button variant="outline" size="sm" icon={ExternalLink} onClick={() => navigate("/exceptions")}>View Exceptions</Button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px" }}>
            {activeP1Exceptions.map((exc) => (
              <div
                key={exc.id}
                onClick={() => navigate(exc.id ? `/exceptions?id=${encodeURIComponent(exc.id)}` : "/exceptions")}
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", padding: "7px 9px", borderRadius: "7px", backgroundColor: "#FFFFFF", cursor: "pointer" }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                  <span style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 700 }}>{exc.title || exc.id}</span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {exc.id}{exc.category ? ` • ${exc.category}` : ""}{exc.assetOrOrder && exc.assetOrOrder !== "N/A" ? ` • ${exc.assetOrOrder}` : ""}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Badge variant="rose">{exc.severity || "P1"}</Badge>
                  <span style={{ fontSize: "11px", color: "#B27E33", fontWeight: 700 }}>Open →</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      {activeBDs.length > 0 && (
        <Card style={{ padding: "14px 16px", borderLeft: "4px solid #DC2626", backgroundColor: "rgba(220, 38, 38, 0.035)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <AlertOctagon size={17} color="#DC2626" />
              <strong style={{ color: "var(--text-primary)", fontSize: "13px" }}>{activeBDs.length} active breakdown{activeBDs.length === 1 ? "" : "s"}</strong>
            </div>
            <Button variant="outline" size="sm" icon={ExternalLink} onClick={() => navigate("/maintenance/breakdowns")}>Review Breakdowns</Button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px" }}>
            {activeBDs.slice(0, 3).map((breakdown) => (
              <div key={breakdown.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", padding: "7px 9px", borderRadius: "7px", backgroundColor: "#FFFFFF" }}>
                <span style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 700 }}>{breakdown.title || breakdown.assetName || breakdown.assetId || "Active machine breakdown"}</span>
                <Badge variant={breakdown.priority?.includes("P1") ? "rose" : "amber"}>{breakdown.priority || breakdown.status || "Open"}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* IoT LIVE TELEMETRY TICKER BAR */}
      {assets.length > 0 && (
      <Card style={{ padding: "14px 16px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: "220px", flex: 1 }}>
            <div
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "50%",
                backgroundColor: isLiveTelemetryStreaming ? "#10B981" : "#F59E0B",
                boxShadow: isLiveTelemetryStreaming ? "0 0 10px #10B981" : "none"
              }}
            />
            <div>
              <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                Live Machine Sensors: {assets.find((a) => a.assetCode === iotTelemetry?.assetCode || a.id === iotTelemetry?.assetId)?.name || assets[0]?.name || "Live Plant Machine"} ({iotTelemetry?.assetCode || assets[0]?.id || "STREAM"})
              </span>
              <span style={{ fontSize: "11px", color: "var(--text-muted)", marginLeft: "8px" }}>
                Updated: {iotTelemetry.lastUpdated}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
            <div style={{ fontSize: "12px" }}>
              <span style={{ color: "var(--text-muted)" }}>Vibration: </span>
              <span style={{ fontWeight: 700, color: iotTelemetry.vibration > 3.0 ? "#EF4444" : "#10B981", fontFamily: "var(--font-mono)" }}>
                {iotTelemetry.vibration} mm/s
              </span>
            </div>
            <div style={{ fontSize: "12px" }}>
              <span style={{ color: "var(--text-muted)" }}>Temp: </span>
              <span style={{ fontWeight: 700, color: iotTelemetry.temperature > 70 ? "#EF4444" : "#0284C7", fontFamily: "var(--font-mono)" }}>
                {iotTelemetry.temperature}°C
              </span>
            </div>
            <div style={{ fontSize: "12px" }}>
              <span style={{ color: "var(--text-muted)" }}>Pressure: </span>
              <span style={{ fontWeight: 700, color: "#D97706", fontFamily: "var(--font-mono)" }}>
                {iotTelemetry.pressure} bar
              </span>
            </div>
            <div style={{ fontSize: "12px" }}>
              <span style={{ color: "var(--text-muted)" }}>Speed: </span>
              <span style={{ fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                {iotTelemetry.rpm} RPM
              </span>
            </div>
            <Button variant="ghost" size="sm" icon={ExternalLink} onClick={() => navigate("/machine-iot")}>
              All Sensors
            </Button>
          </div>
        </div>
      </Card>
      )}

      <SectionHeading eyebrow="Machine maintenance status" title="Reliability and breakdown patterns" description="Use existing telemetry and reliability data to prioritize work." />
      {/* MAIN CHARTS: MTBF TREND & BREAKDOWN PARETO - Full 1 Column on Mobile, 2 on Desktop */}
      <div className="grid-2" style={{ width: "100%", minWidth: 0 }}>
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Machine Reliability Trend (MTBF)
            </h3>
            <Badge variant="cyan">
              {reliabilityMetrics?.plantOverall?.mtbfHours ? `Avg: ${reliabilityMetrics.plantOverall.mtbfHours}h` : "Monthly Trend"}
            </Badge>
          </div>

          <AreaChart
            data={(reliabilityMetrics?.monthlyTrend || []).map((m) => ({ label: m.month, value: m.mtbf }))}
            height={220}
            color="#C89547"
            unit="h"
          />
        </Card>

        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Top Breakdown Causes by Downtime
            </h3>
            <Button variant="ghost" size="sm" icon={ExternalLink} onClick={() => navigate("/maintenance/breakdowns")}>
              View Breakdowns
            </Button>
          </div>

          <ParetoChart
            items={reliabilityMetrics?.topFailureModes || []}
            height={220}
          />
        </Card>
      </div>

      <SectionHeading eyebrow="Work order queue" title="Equipment and maintenance work" description="Review machine health and active work orders." />
      {/* DETAILED TABLES: ASSETS REGISTRY & OPEN WORK ORDERS */}
      <div className="grid-2" style={{ width: "100%", minWidth: 0 }}>
        {/* Assets Fleet Status */}
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Equipment Fleet Health
            </h3>
            <Button variant="ghost" size="sm" icon={ExternalLink} onClick={() => navigate("/maintenance/assets")}>
              All Assets ({assets.length})
            </Button>
          </div>

          {/* Table Container with Horizontal Scroll Enabled */}
          <div
            className="data-table-container"
            style={{
              overflowX: "auto",
              WebkitOverflowScrolling: "touch",
              width: "100%",
              maxWidth: "100%",
              display: "block",
              boxSizing: "border-box"
            }}
          >
            <table className="data-table" style={{ width: "100%", minWidth: "520px", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ minWidth: "140px" }}>Asset ID</th>
                  <th style={{ minWidth: "120px" }}>Status</th>
                  <th style={{ minWidth: "80px" }}>Health</th>
                  <th style={{ minWidth: "90px" }}>Vibration</th>
                  <th style={{ minWidth: "90px", textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {assets.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)", fontSize: "12px" }}>
                      No equipment records found. Click Register New Machine to add equipment.
                    </td>
                  </tr>
                ) : (
                  assets.slice(0, 5).map((a) => {
                  const isOp = a.status === "Operational" || a.status === "OPERATIONAL";
                  const isBD = a.status === "Breakdown" || a.status === "OUT OF SERVICE";
                  const badgeVar = isOp ? "emerald" : isBD ? "rose" : "amber";

                  return (
                    <tr key={a.id}>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                          {a.id}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", maxWidth: "130px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {a.name}
                        </div>
                      </td>
                      <td>
                        <Badge variant={badgeVar} dot={isOp || isBD}>
                          {a.status || "—"}
                        </Badge>
                      </td>
                      <td>
                        {a.health != null && Number.isFinite(Number(a.health)) ? (
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 800, color: a.health > 80 ? "#059669" : a.health > 60 ? "#D97706" : "#DC2626" }}>
                            {formatPercent(a.health)}
                          </span>
                        ) : (
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{NO_DATA_LABEL}</span>
                        )}
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: Number(a.vibration) > 3.0 ? "#DC2626" : "var(--text-primary)" }}>
                        {a.vibration != null && Number.isFinite(Number(a.vibration)) ? formatMetric(a.vibration, { suffix: " mm/s" }) : NO_DATA_LABEL}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/maintenance/assets/${a.id}`)}>
                          Asset 360
                        </Button>
                      </td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Open Work Orders Dispatch */}
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Active Work Orders
            </h3>
            <Button variant="ghost" size="sm" icon={ExternalLink} onClick={() => navigate("/maintenance/work-orders")}>
              All Orders ({workOrders.length})
            </Button>
          </div>

          {/* Table Container with Horizontal Scroll Enabled */}
          <div
            className="data-table-container"
            style={{
              overflowX: "auto",
              WebkitOverflowScrolling: "touch",
              width: "100%",
              maxWidth: "100%",
              display: "block",
              boxSizing: "border-box"
            }}
          >
            <table className="data-table" style={{ width: "100%", minWidth: "520px", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={{ minWidth: "140px" }}>Work Order</th>
                  <th style={{ minWidth: "80px" }}>Priority</th>
                  <th style={{ minWidth: "110px" }}>Status</th>
                  <th style={{ minWidth: "100px" }}>Assigned Tech</th>
                  <th style={{ minWidth: "80px", textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {activeWOs.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)", fontSize: "12px" }}>
                      No work orders available.
                    </td>
                  </tr>
                ) : (
                  activeWOs.slice(0, 5).map((wo) => {
                  const isP1 = wo.priority?.includes("P1");
                  const isP2 = wo.priority?.includes("P2");

                  return (
                    <tr key={wo.id} onClick={() => navigate(`/maintenance/work-orders/${wo.id}`)} style={{ cursor: "pointer" }}>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                          {wo.id}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "130px" }}>
                          {wo.title}
                        </div>
                      </td>
                      <td>
                        <Badge variant={isP1 ? "rose" : isP2 ? "amber" : "cyan"}>
                          {wo.priority?.split(" - ")[0] || "—"}
                        </Badge>
                      </td>
                      <td>
                        <Badge variant="slate">{wo.status}</Badge>
                      </td>
                      <td style={{ fontSize: "12px", color: "#0284C7", fontWeight: 600 }}>
                        {wo.assignedTechnician || "Unassigned"}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/maintenance/work-orders/${wo.id}`)}
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
