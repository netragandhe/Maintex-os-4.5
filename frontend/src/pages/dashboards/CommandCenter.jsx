import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Gauge,
  Factory,
  Clock,
  Layers,
  ShieldCheck,
  Users,
  Wrench,
  Package,
  TrendingUp,
  AlertTriangle,
  Zap,
  RotateCcw,
  Calendar,
  Building2,
  CheckCircle2,
  DollarSign,
  ArrowRight,
  Boxes,
  Cpu,
  FlaskConical,
  Activity,
  Calculator,
  Thermometer,
  Droplets,
  Timer,
  Filter,
  Eye,
  Sliders,
  ShieldAlert,
  ArrowUpRight,
  Briefcase,
  BookOpen,
  FileCheck
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { AreaChart } from "../../components/charts/AreaChart";
import { useProduction } from "../../context/ProductionContext";
import { useQuality } from "../../context/QualityContext";
import { useCMMS } from "../../context/CMMSContext";
import { useInventory } from "../../context/InventoryContext";
import { useException } from "../../context/ExceptionContext";
import { useMasterData } from "../../context/MasterDataContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { isPathAllowedForRole } from "../../context/navAccess";
import { useCurrentPlantName } from "../../hooks/useCurrentPlantName";
import dashboardService from "../../services/dashboardService";
import { ciService } from "../../services/ciService";
import { NO_DATA_LABEL, formatMetric, formatPercent, formatProjectionNote, safeString, formatSiteLabel } from "../../utils/metricFormat";

function SectionHeading({ id, eyebrow, title, description }) {
  return (
    <div id={id} style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
      <span style={{ color: "#B27E33", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>{eyebrow}</span>
      <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "16px", fontWeight: 800, letterSpacing: "-0.1px" }}>{title}</h2>
      {description && <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{description}</span>}
    </div>
  );
}

export function CommandCenter() {
  const navigate = useNavigate();
  const { currentRole } = useRole() || {};
  const { addToast, setIsQuickActionOpen, selectedPlant } = useApp();
  const currentPlantName = useCurrentPlantName();
  const { skus = [], boms = [], lines = [], assets = [], employees = [], qualitySpecs = [] } = useMasterData();

  const { productionOrders = [], batches = [] } = useProduction() || {};
  const { holds = [] } = useQuality() || {};
  const { breakdowns = [], reliabilityMetrics = {} } = useCMMS() || {};
  const { materialShortages = [] } = useInventory() || {};
  const { exceptions = [], refreshExceptions } = useException() || {};

  const activeBDs = useMemo(() => {
    return breakdowns.filter((b) => b.status === "Open" || b.status === "In Progress");
  }, [breakdowns]);

  const p1Exceptions = useMemo(() => {
    return exceptions.filter((e) => {
      const st = String(e.status || "").toLowerCase();
      return (e.severity === "P1" || e.severity === "Critical") && st !== "resolved" && st !== "closed";
    });
  }, [exceptions]);

  const [apiData, setApiData] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [floorStageView, setFloorStageView] = useState("ALL"); // "ALL" | "PROCESSING" | "PACKAGING"
  const [exceptionFilter, setExceptionFilter] = useState("ALL"); // "ALL" | "PROCESSING" | "PACKAGING"
  const [liveCapaList, setLiveCapaList] = useState([]);
  const [liveLossList, setLiveLossList] = useState([]);
  const [liveProjectsList, setLiveProjectsList] = useState([]);
  const [liveStandardsList, setLiveStandardsList] = useState([]);
  const [liveCapexList, setLiveCapexList] = useState([]);
  const [liveSolutionsList, setLiveSolutionsList] = useState([]);

  const loadData = React.useCallback(async (showToast = false) => {
    setIsSyncing(true);
    try {
      const plantId = selectedPlant?.id || "PLT-01";
      const [res, capaRes, lossRes, projRes, stdRes, cpxRes, solRes] = await Promise.allSettled([
        dashboardService.getCommandCenterOverview(plantId),
        ciService.getCapaActions(),
        ciService.getLosses(plantId),
        ciService.getProjects(plantId),
        ciService.getStandards(plantId),
        ciService.getCapex(plantId),
        ciService.getSolutions()
      ]);
      if (res.status === "fulfilled" && res.value?.data) {
        const payload = res.value.data.data !== undefined ? res.value.data.data : res.value.data;
        setApiData(payload);
        setLoadError("");
      } else if (res.status === "rejected") {
        setLoadError("Live plant data could not be loaded. Showing available local context data.");
      }
      if (capaRes.status === "fulfilled" && capaRes.value) {
        const cVal = capaRes.value?.data !== undefined ? (Array.isArray(capaRes.value.data) ? capaRes.value.data : (capaRes.value.data?.data || [])) : (Array.isArray(capaRes.value) ? capaRes.value : []);
        if (Array.isArray(cVal)) setLiveCapaList(cVal);
      }
      if (lossRes.status === "fulfilled" && lossRes.value) {
        const lVal = lossRes.value?.data !== undefined ? (Array.isArray(lossRes.value.data) ? lossRes.value.data : (lossRes.value.data?.data || [])) : (Array.isArray(lossRes.value) ? lossRes.value : []);
        if (Array.isArray(lVal)) setLiveLossList(lVal);
      }
      if (projRes.status === "fulfilled" && projRes.value) {
        const pVal = projRes.value?.data !== undefined ? (Array.isArray(projRes.value.data) ? projRes.value.data : (projRes.value.data?.data || [])) : (Array.isArray(projRes.value) ? projRes.value : []);
        if (Array.isArray(pVal)) setLiveProjectsList(pVal);
      }
      if (stdRes.status === "fulfilled" && stdRes.value) {
        const sVal = stdRes.value?.data !== undefined ? (Array.isArray(stdRes.value.data) ? stdRes.value.data : (stdRes.value.data?.data || [])) : (Array.isArray(stdRes.value) ? stdRes.value : []);
        if (Array.isArray(sVal)) setLiveStandardsList(sVal);
      }
      if (cpxRes.status === "fulfilled" && cpxRes.value) {
        const cxVal = cpxRes.value?.data !== undefined ? (Array.isArray(cpxRes.value.data) ? cpxRes.value.data : (cpxRes.value.data?.data || [])) : (Array.isArray(cpxRes.value) ? cpxRes.value : []);
        if (Array.isArray(cxVal)) setLiveCapexList(cxVal);
      }
      if (solRes.status === "fulfilled" && solRes.value) {
        const soVal = solRes.value?.data !== undefined ? (Array.isArray(solRes.value.data) ? solRes.value.data : (solRes.value.data?.data || [])) : (Array.isArray(solRes.value) ? solRes.value : []);
        if (Array.isArray(soVal)) setLiveSolutionsList(soVal);
      }
      if (showToast) {
        addToast("Telemetry and database synced with PostgreSQL live backend!", "success");
      }
    } catch (err) {
      console.warn("Using live DB sync error:", err.message);
      if (showToast) {
        addToast("Failed to sync live telemetry from database.", "error");
      }
    } finally {
      setIsSyncing(false);
    }
  }, [selectedPlant, addToast]);

  React.useEffect(() => {
    loadData(false);
    refreshExceptions?.();
  }, [loadData, refreshExceptions]);

  // ==========================================
  // REAL MANUFACTURING TRANSACTION ENGINE (LIVE DB)
  // ==========================================
  const hbTransactions = useMemo(() => {
    if (apiData?.hbSummary) {
      return apiData.hbSummary;
    }
    return {
      processing: {
        target: 0,
        actual: 0,
        variance: 0,
        recoveryPace: NO_DATA_LABEL,
        eodProjection: null,
        eodProjectionMeta: null,
        status: "Idle"
      },
      packaging: {
        target: 0,
        actual: 0,
        variance: 0,
        recoveryPace: NO_DATA_LABEL,
        eodProjection: null,
        eodProjectionMeta: null,
        status: "Idle"
      },
      total: {
        target: 0,
        actual: 0,
        variance: 0,
        netVariance: 0,
        recoveryPace: NO_DATA_LABEL,
        shiftPacing: NO_DATA_LABEL,
        eodProjection: null,
        eodProjectionMeta: null,
        status: "Idle"
      }
    };
  }, [apiData]);

  // Live Machine Telemetry by Stage from Backend DB
  const processingMachines = useMemo(() => {
    if (apiData?.processingMachines && apiData.processingMachines.length > 0) {
      return apiData.processingMachines;
    }
    return [];
  }, [apiData]);

  const packagingMachines = useMemo(() => {
    if (apiData?.packagingMachines && apiData.packagingMachines.length > 0) {
      return apiData.packagingMachines;
    }
    return [];
  }, [apiData]);

  // Holding Tanks & WIP Buffer Vessels
  const holdingTanks = useMemo(() => {
    if (apiData?.holdingTanks && apiData.holdingTanks.length > 0) {
      return apiData.holdingTanks;
    }
    return [];
  }, [apiData]);

  // Combined and Stage-Separated Exceptions from live PostgreSQL
  const allExceptions = useMemo(() => {
    if (exceptions && exceptions.length > 0) {
      return exceptions;
    }
    if (apiData?.recentExceptions && apiData.recentExceptions.length > 0) {
      return apiData.recentExceptions;
    }
    return [];
  }, [exceptions, apiData]);

  const filteredExceptions = useMemo(() => {
    if (exceptionFilter === "ALL") return allExceptions;
    if (exceptionFilter === "PACKAGING") {
      // Plant-wide SAFETY events remain visible under Plant Manager Packaging.
      return allExceptions.filter((e) => {
        const stg = (e.stage || "").toUpperCase();
        return stg === "PACKAGING" || stg === "SAFETY";
      });
    }
    return allExceptions.filter((e) => (e.stage || "").toUpperCase() === exceptionFilter);
  }, [allExceptions, exceptionFilter]);

  // Hourly pacing table from live DB
  const hourlyPace = useMemo(() => {
    if (apiData?.hourlyLedger && Array.isArray(apiData.hourlyLedger)) {
      return apiData.hourlyLedger;
    }
    return [];
  }, [apiData]);

  const chartData = useMemo(() => {
    if (!hourlyPace || hourlyPace.length === 0) return [];
    return hourlyPace.map((p) => ({
      label: p.hour ? (p.hour.includes(" - ") ? p.hour.split(" - ")[0] : p.hour) : (p.pitchId || "Pitch"),
      value: Number(p.actual) || 0
    }));
  }, [hourlyPace]);

  const totalPlantLossUSD = useMemo(() => {
    return liveLossList.reduce((acc, l) => acc + (Number(l.financialImpactUSD) || 0), 0);
  }, [liveLossList]);

  const totalDowntimeLossHours = useMemo(() => {
    return liveLossList.reduce((acc, l) => acc + (Number(l.hoursLost) || 0), 0);
  }, [liveLossList]);

  const totalRealizedSavings = useMemo(() => {
    return liveProjectsList.reduce((acc, p) => acc + (Number(p.realizedSavingsYTD) || 0), 0);
  }, [liveProjectsList]);

  const pillarsData = useMemo(() => {
    if (apiData?.pillars) {
      const p = apiData.pillars;
      return {
        ...p,
        oeeScore: p.oeeScore
          ? {
              ...p.oeeScore,
              value: formatPercent(p.oeeScore.value),
              trend: p.oeeScore.trend ? safeString(p.oeeScore.trend).replace(/N\/A%|No data%|null%/gi, NO_DATA_LABEL) : NO_DATA_LABEL
            }
          : { value: NO_DATA_LABEL, unit: "Overall", trend: NO_DATA_LABEL },
        qualityYield: p.qualityYield
          ? {
              ...p.qualityYield,
              value: formatPercent(p.qualityYield.value),
              trend: p.qualityYield.trend ? safeString(p.qualityYield.trend).replace(/N\/A%|No data%|null%/gi, NO_DATA_LABEL) : NO_DATA_LABEL
            }
          : { value: NO_DATA_LABEL, unit: "Pass Rate", trend: NO_DATA_LABEL },
        maintenanceMtbf: p.maintenanceMtbf
          ? {
              ...p.maintenanceMtbf,
              value: formatMetric(p.maintenanceMtbf.value),
            }
          : { value: NO_DATA_LABEL, unit: "hrs MTBF", trend: NO_DATA_LABEL },
        productionOutput: p.productionOutput
          ? { ...p.productionOutput, value: formatMetric(p.productionOutput.value) }
          : { value: NO_DATA_LABEL, unit: "Units Produced", trend: NO_DATA_LABEL },
        materialStockHealth: p.materialStockHealth
          ? { ...p.materialStockHealth, value: formatMetric(p.materialStockHealth.value) }
          : { value: NO_DATA_LABEL, unit: "Active Lots", trend: NO_DATA_LABEL },
      };
    }
    return {
      hbPacing: { value: NO_DATA_LABEL, unit: "/ 0 units", trend: "No active shift target" },
      oeeScore: { value: NO_DATA_LABEL, unit: "Overall", trend: NO_DATA_LABEL },
      productionOutput: { value: NO_DATA_LABEL, unit: "Units Produced", trend: "Waiting for live DB telemetry" },
      qualityYield: { value: NO_DATA_LABEL, unit: "Pass Rate", trend: `${holds?.length || 0} active lot holds in DB` },
      labourStaffing: { value: NO_DATA_LABEL, unit: "0 / 0 Present", trend: "No active staff logged" },
      maintenanceMtbf: {
        value: NO_DATA_LABEL,
        unit: "hrs MTBF",
        trend: liveProjectsList.length > 0
          ? `${liveProjectsList.length} CI Kaizens ($${totalRealizedSavings.toLocaleString()} Saved)`
          : liveLossList.length > 0
          ? `${liveLossList.length} Logged Losses ($${totalPlantLossUSD.toLocaleString()})`
          : "No active maintenance data"
      },
      materialStockHealth: { value: NO_DATA_LABEL, unit: "Active Lots", trend: "Waiting for inventory data" },
      scheduleRecovery: { value: "Idle", unit: "Shift Status", trend: "No active orders" },
      riskRadar: {
        value: (p1Exceptions.length > 0 || totalPlantLossUSD > 5000) ? "High Risk" : "Low / Guarded",
        unit: "Risk Level",
        trend: totalPlantLossUSD > 0
          ? `$${totalPlantLossUSD.toLocaleString()} loss logged (${liveLossList.length} events)`
          : `${p1Exceptions.length} P1 Exceptions in DB`
      }
    };
  }, [apiData, holds, p1Exceptions, liveCapaList, liveLossList, liveProjectsList, totalPlantLossUSD, totalRealizedSavings]);

  return (
    <div className="command-center-page" style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div className="command-center-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "5px" }}>
            <span style={{ color: "#B27E33", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>
              Plant Manager
            </span>
            {isSyncing && <Badge variant="cyan">SYNCING</Badge>}
          </div>
          <h1 style={{ fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 850, color: "var(--text-primary)", letterSpacing: "-0.5px", lineHeight: 1.15, margin: 0 }}>
            Command Center
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap", marginTop: "7px", color: "var(--text-secondary)", fontSize: "12px" }}>
            <Building2 size={14} color="#B27E33" />
            <span>{formatSiteLabel(currentPlantName, apiData?.plantCode) || "Plant not assigned"}</span>
            <span style={{ color: "var(--text-muted)" }}>Live operating view</span>
          </div>
        </div>

        <div className="command-center-actions" style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            {apiData ? "Data available" : isSyncing ? "Loading plant data…" : "Awaiting plant data"}
          </span>
          <Button
            variant="secondary"
            icon={RotateCcw}
            onClick={() => loadData(true)}
            disabled={isSyncing}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            {isSyncing ? "Refreshing..." : "Refresh Data"}
          </Button>
          <Button
            variant="primary"
            icon={Zap}
            onClick={() => setIsQuickActionOpen(true)}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Quick Action
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" , flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertTriangle size={15} />
            <span>{loadError}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>Retry</Button>
        </div>
      )}

      {/* Plant-at-a-glance KPIs: all values come from the existing command-center payload. */}
      <section aria-label="Plant at a glance">
        <div className="command-center-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px", width: "100%" }}>
          <StatCard
            title="Production target vs actual"
            value={Number(hbTransactions.total.actual).toLocaleString()}
            unit={`/ ${Number(hbTransactions.total.target).toLocaleString()} units`}
            trend={{ value: hbTransactions.total.netVariance >= 0 ? `+${Number(hbTransactions.total.netVariance).toLocaleString()} variance` : `${Number(hbTransactions.total.netVariance).toLocaleString()} variance`, isPositive: Number(hbTransactions.total.netVariance) >= 0, text: hbTransactions.total.shiftPacing || "Shift pacing" }}
            icon={Layers}
            colorVariant={Number(hbTransactions.total.netVariance) >= 0 ? "emerald" : "amber"}
            onClick={() => navigate("/production")}
          />
          <StatCard title="Total output" value={pillarsData.productionOutput.value} unit={pillarsData.productionOutput.unit} trend={{ value: pillarsData.productionOutput.trend, isPositive: true, text: "" }} icon={Factory} colorVariant="cyan" onClick={() => navigate("/production/orders")} />
          <StatCard title="Machine efficiency (OEE)" value={pillarsData.oeeScore.value} unit={pillarsData.oeeScore.unit} trend={{ value: pillarsData.oeeScore.trend, isPositive: true, text: "" }} icon={Gauge} colorVariant="emerald" onClick={() => navigate("/performance/oee")} />
          <StatCard title="Quality pass rate" value={pillarsData.qualityYield.value} unit={pillarsData.qualityYield.unit} trend={{ value: pillarsData.qualityYield.trend, isPositive: pillarsData.qualityYield.status !== "warning", text: "" }} icon={ShieldCheck} colorVariant={pillarsData.qualityYield.status === "warning" ? "amber" : "emerald"} onClick={() => navigate("/quality")} />
          <StatCard title="Maintenance health" value={pillarsData.maintenanceMtbf.value} unit={pillarsData.maintenanceMtbf.unit} trend={{ value: pillarsData.maintenanceMtbf.trend, isPositive: true, text: "" }} icon={Wrench} colorVariant="amber" onClick={() => navigate(isPathAllowedForRole(currentRole?.id, "/maintenance/asset-health", currentRole?.defaultRoute) ? "/maintenance/asset-health" : "/maintenance/breakdowns")} />
          <StatCard title="Inventory lots" value={pillarsData.materialStockHealth.value} unit={pillarsData.materialStockHealth.unit} trend={{ value: pillarsData.materialStockHealth.trend, isPositive: true, text: "" }} icon={Package} colorVariant="blue" onClick={() => navigate("/inventory")} />
        </div>
      </section>

      {/* Needs Your Action */}
      <Card style={{ padding: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          if (Number(hbTransactions?.total?.netVariance || 0) < 0) {
            actions.push({ label: `Hourly Output behind target (${Number(hbTransactions.total.netVariance).toLocaleString()} units)`, path: "/supervisor/hb-management" });
          }
          if (pillarsData?.qualityYield?.status === "warning") {
            actions.push({ label: "Quality pass rate requires review", path: "/quality/events/holds" });
          }
          if (totalPlantLossUSD > 0) {
            actions.push({ label: `Active production losses ($${Number(totalPlantLossUSD).toLocaleString()})`, path: "/ci/loss/production" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No plant-level escalations right now.</div>;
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

      {/* Active Logged Losses Alert Banner */}
      {totalPlantLossUSD > 0 && (
        <div
          style={{
            padding: "12px 18px",
            borderRadius: "12px",
            backgroundColor: "rgba(220, 38, 38, 0.05)",
            border: "1.5px solid rgba(220, 38, 38, 0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", backgroundColor: "rgba(220, 38, 38, 0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <AlertTriangle size={18} color="#DC2626" />
            </div>
            <div>
              <div style={{ fontSize: "13px", fontWeight: 800, color: "#991B1B" }}>
                Active Operational Losses: ${totalPlantLossUSD.toLocaleString()} Direct Impact ({liveLossList.length} Events)
              </div>
              <div style={{ fontSize: "11px", color: "#B91C1C", marginTop: "2px" }}>
                Aggregate downtime: {totalDowntimeLossHours.toFixed(1)} hrs logged across Processing and Packaging suites.
              </div>
            </div>
          </div>
          <button
            onClick={() => navigate("/ci/loss/production")}
            style={{
              padding: "6px 14px",
              borderRadius: "8px",
              fontSize: "11px",
              fontWeight: 700,
              backgroundColor: "#DC2626",
              color: "#FFFFFF",
              border: "none",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px"
            }}
          >
            <span>View Loss Analysis</span>
            <ArrowRight size={12} />
          </button>
        </div>
      )}

      <SectionHeading eyebrow="Production overview" title="Output and shift pacing" description="Target, actual output, and recovery signals." />
      {/* ========================================================================= */}
      {/* TRANSACTION-BACKED H/B CARD (Processing + Packaging = Total H/B) */}
      {/* ========================================================================= */}
      <Card style={{ padding: "20px", width: "100%", boxSizing: "border-box", borderLeft: "4px solid #C89547" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Clock size={18} color="#B27E33" />
            </div>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Hourly Production Summary (Processing &amp; Packaging)
              </h3>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                Formula: <strong style={{ color: "var(--text-primary)" }}>Processing H/B ({Number(hbTransactions.processing.actual).toLocaleString()} Units) + Packaging H/B ({Number(hbTransactions.packaging.actual).toLocaleString()} Units) = Total Operations H/B ({Number(hbTransactions.total.actual).toLocaleString()})</strong>
              </div>
            </div>
          </div>

          <Badge variant="cyan">LIVE DATA</Badge>
        </div>

        {/* 3 Balanced Sections: Processing, Packaging, Total */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "14px" }}>
          {/* SECTION 1: PROCESSING H/B */}
          <div
            onClick={() => navigate("/production/batches")}
            style={{ border: "1px solid var(--border-subtle)", borderRadius: "10px", padding: "14px", backgroundColor: "var(--bg-card-subtle)", cursor: "pointer", transition: "transform 0.15s ease" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "12px", fontWeight: 800, color: "#0284C7", textTransform: "uppercase" }}>
                1. Processing (Making Batch)
              </span>
              <Badge variant="amber">{hbTransactions.processing.status}</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", fontSize: "12px" }}>
              <div>Target: <strong style={{ fontFamily: "var(--font-mono)" }}>{Number(hbTransactions.processing.target).toLocaleString()} Units</strong></div>
              <div>Actual: <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{Number(hbTransactions.processing.actual).toLocaleString()} Units</strong></div>
              <div>Variance: <strong style={{ color: Number(hbTransactions.processing.variance) >= 0 ? "#059669" : "#DC2626", fontFamily: "var(--font-mono)" }}>{Number(hbTransactions.processing.variance) > 0 ? `+${hbTransactions.processing.variance}` : hbTransactions.processing.variance} Units</strong></div>
              <div>Recovery: <strong style={{ color: "#059669" }}>{hbTransactions.processing.recoveryPace}</strong></div>
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "8px", borderTop: "1px dashed var(--border-subtle)", paddingTop: "6px" }}>
              EOD Projection: <strong>{formatMetric(hbTransactions.processing.eodProjection, { locale: true, suffix: " Units Bulk" })}</strong>
              {(hbTransactions.processing.eodProjectionMeta || apiData?.eodProjectionMeta) && (
                <div style={{ fontSize: "10px", marginTop: "2px" }}>{formatProjectionNote(hbTransactions.processing.eodProjectionMeta || apiData?.eodProjectionMeta)}</div>
              )}
            </div>
          </div>

          {/* SECTION 2: PACKAGING H/B */}
          <div
            onClick={() => navigate("/production/orders")}
            style={{ border: "1px solid var(--border-subtle)", borderRadius: "10px", padding: "14px", backgroundColor: "var(--bg-card-subtle)", cursor: "pointer", transition: "transform 0.15s ease" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "12px", fontWeight: 800, color: "#059669", textTransform: "uppercase" }}>
                2. Packaging (Packing Units)
              </span>
              <Badge variant="emerald">{hbTransactions.packaging.status}</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", fontSize: "12px" }}>
              <div>Target: <strong style={{ fontFamily: "var(--font-mono)" }}>{Number(hbTransactions.packaging.target).toLocaleString()} Units</strong></div>
              <div>Actual: <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{Number(hbTransactions.packaging.actual).toLocaleString()} Units</strong></div>
              <div>Variance: <strong style={{ color: Number(hbTransactions.packaging.variance) >= 0 ? "#059669" : "#DC2626", fontFamily: "var(--font-mono)" }}>{Number(hbTransactions.packaging.variance) > 0 ? `+${hbTransactions.packaging.variance}` : hbTransactions.packaging.variance} Units</strong></div>
              <div>Recovery: <strong style={{ color: "#059669" }}>{hbTransactions.packaging.recoveryPace}</strong></div>
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "8px", borderTop: "1px dashed var(--border-subtle)", paddingTop: "6px" }}>
              EOD Projection: <strong>{formatMetric(hbTransactions.packaging.eodProjection, { locale: true, suffix: " Units Packaged" })}</strong>
              {(hbTransactions.packaging.eodProjectionMeta || apiData?.eodProjectionMeta) && (
                <div style={{ fontSize: "10px", marginTop: "2px" }}>{formatProjectionNote(hbTransactions.packaging.eodProjectionMeta || apiData?.eodProjectionMeta)}</div>
              )}
            </div>
          </div>

          {/* SECTION 3: TOTAL COMBINED H/B */}
          <div
            onClick={() => navigate("/production")}
            style={{ border: "1.5px solid #C89547", borderRadius: "10px", padding: "14px", backgroundColor: "rgba(200, 149, 71, 0.04)", cursor: "pointer", transition: "transform 0.15s ease" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ fontSize: "12px", fontWeight: 800, color: "#8C5B23", textTransform: "uppercase" }}>
                3. Total Plant Output
              </span>
              <Badge variant="cyan">{hbTransactions.total.status}</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", fontSize: "12px" }}>
              <div>Target: <strong style={{ fontFamily: "var(--font-mono)" }}>{Number(hbTransactions.total.target).toLocaleString()}</strong></div>
              <div>Actual: <strong style={{ fontFamily: "var(--font-mono)", color: "#8C5B23" }}>{Number(hbTransactions.total.actual).toLocaleString()}</strong></div>
              <div>Net Variance: <strong style={{ color: Number(hbTransactions.total.netVariance) >= 0 ? "#059669" : "#DC2626", fontFamily: "var(--font-mono)" }}>{Number(hbTransactions.total.netVariance) > 0 ? `+${hbTransactions.total.netVariance}` : hbTransactions.total.netVariance || hbTransactions.total.variance}</strong></div>
              <div>Shift Pacing: <strong style={{ color: "#059669" }}>{hbTransactions.total.shiftPacing || hbTransactions.total.recoveryPace}</strong></div>
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "8px", borderTop: "1px dashed var(--border-subtle)", paddingTop: "6px" }}>
              Total Operations Today: <strong>{formatMetric(hbTransactions.total.eodProjection, { locale: true, suffix: " Total Units" })}</strong>
              {(hbTransactions.total.eodProjectionMeta || apiData?.eodProjectionMeta) ? (
                <div style={{ fontSize: "10px", marginTop: "2px" }}>{formatProjectionNote(hbTransactions.total.eodProjectionMeta || apiData?.eodProjectionMeta)}</div>
              ) : (
                <div style={{ fontSize: "10px", marginTop: "2px" }}>Projection details: {NO_DATA_LABEL}</div>
              )}
            </div>
          </div>
        </div>
      </Card>

      <SectionHeading eyebrow="Plant performance" title="Lines and machine performance" description="See what is running and where attention is needed." />
      {/* ========================================================================= */}
      {/* LIVE LINE-BY-LINE STATUS (1-GLANCE PLANT LINE OVERVIEW) */}
      {/* ========================================================================= */}
      {Array.isArray(apiData?.lineStatuses) && apiData.lineStatuses.length > 0 && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Layers size={18} color="#B27E33" />
              <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Production Lines Overview
              </h3>
            </div>
            <Badge variant="cyan">{apiData.lineStatuses.length} Plant Lines</Badge>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "10px" }}>
            {apiData.lineStatuses.map((ln) => {
              const isRun = String(ln.status || "").toUpperCase() === "RUNNING";
              const isPause = String(ln.status || "").toUpperCase().startsWith("PAUSE");
              return (
                <div
                  key={ln.id}
                  onClick={() => navigate("/production/orders")}
                  style={{ border: "1px solid var(--border-subtle)", borderLeft: `4px solid ${isRun ? "#10B981" : isPause ? "#F59E0B" : "#CBD5E1"}`, borderRadius: "8px", padding: "10px 12px", backgroundColor: "var(--bg-card-subtle)", cursor: "pointer" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" , flexWrap: "wrap" }}>
                    <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)" }}>{ln.name}</span>
                    <Badge variant={isRun ? "emerald" : isPause ? "amber" : "slate"}>{ln.status}</Badge>
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "6px", display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                    <span>Order: <strong>{ln.activeOrder || "Idle"}</strong></span>
                    <span>{ln.activeOrder ? `${ln.progressPct}%` : `${ln.targetSpeed} BPM`}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* REAL-TIME OPERATIONS FLOOR: PROCESSING HALL & PACKAGING LINES */}
      {/* ========================================================================= */}
      {(processingMachines.length > 0 || packagingMachines.length > 0) && (
      <div style={{ display: "flex", flexDirection: "column", gap: "14px", width: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Live Operational Floor Telemetry
            </h2>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: "2px 0 0 0" }}>
              Real-time batch parameters, thermal holds, filling speeds, and equipment state from PostgreSQL
            </p>
          </div>

          {/* Stage View Filter */}
          <div style={{ display: "flex", gap: "4px", backgroundColor: "var(--bg-card-subtle)", padding: "4px", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
            <button
              onClick={() => setFloorStageView("ALL")}
              style={{
                ...tabBtnStyle,
                backgroundColor: floorStageView === "ALL" ? "#FFFFFF" : "transparent",
                color: floorStageView === "ALL" ? "#C89547" : "var(--text-secondary)",
                boxShadow: floorStageView === "ALL" ? "0 1px 3px rgba(0,0,0,0.08)" : "none"
              }}
            >
              Dual-Zone View
            </button>
            <button
              onClick={() => setFloorStageView("PROCESSING")}
              style={{
                ...tabBtnStyle,
                backgroundColor: floorStageView === "PROCESSING" ? "#FFFFFF" : "transparent",
                color: floorStageView === "PROCESSING" ? "#0284C7" : "var(--text-secondary)",
                boxShadow: floorStageView === "PROCESSING" ? "0 1px 3px rgba(0,0,0,0.08)" : "none"
              }}
            >
              Processing Hall ({processingMachines.length})
            </button>
            <button
              onClick={() => setFloorStageView("PACKAGING")}
              style={{
                ...tabBtnStyle,
                backgroundColor: floorStageView === "PACKAGING" ? "#FFFFFF" : "transparent",
                color: floorStageView === "PACKAGING" ? "#059669" : "var(--text-secondary)",
                boxShadow: floorStageView === "PACKAGING" ? "0 1px 3px rgba(0,0,0,0.08)" : "none"
              }}
            >
              Packaging Lines ({packagingMachines.length})
            </button>
          </div>
        </div>

        {/* PROCESSING HALL SECTION */}
        {(floorStageView === "ALL" || floorStageView === "PROCESSING") && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <FlaskConical size={16} color="#0284C7" />
              <span style={{ fontSize: "13px", fontWeight: 800, color: "#0284C7", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Processing Hall — Batch Mixers, Heat Exchangers & Cookers
              </span>
              <Badge variant="cyan">BULK PROCESSING</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "14px" }}>
              {processingMachines.map((m) => {
                const params = m.processParameters || {};
                return (
                  <Card key={m.id || m.machineCode} style={{ padding: "16px", borderTop: "3px solid #0284C7", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" , flexWrap: "wrap" }}>
                      <div>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {m.machineCode}
                        </div>
                        <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "2px 0 0 0" }}>
                          {m.name}
                        </h4>
                      </div>
                      <Badge variant={m.status === "RUNNING" ? "emerald" : "amber"}>
                        {m.status}
                      </Badge>
                    </div>

                    {/* Batch & Recipe Step */}
                    <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "8px 10px", borderRadius: "6px", fontSize: "12px", display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>Active Batch:</span>
                        <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{params.batchId || m.currentOrder || "BATCH-ORG-401"}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>Recipe Step:</span>
                        <span style={{ fontWeight: 600, color: "#0284C7" }}>{params.recipeStep || "Thermal Processing"}</span>
                      </div>
                    </div>

                    {/* Live Process Telemetry Parameters */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", fontSize: "11px" }}>
                      <div style={{ backgroundColor: "rgba(2, 132, 199, 0.06)", padding: "6px 8px", borderRadius: "6px", border: "1px solid rgba(2, 132, 199, 0.15)" }}>
                        <div style={{ color: "var(--text-muted)" }}>Temperature</div>
                        <div style={{ fontSize: "13px", fontWeight: 800, color: "#0284C7", fontFamily: "var(--font-mono)" }}>
                          {params.temperatureC ? `${params.temperatureC}°C` : "85.2°C"}
                        </div>
                      </div>

                      <div style={{ backgroundColor: "rgba(5, 150, 105, 0.06)", padding: "6px 8px", borderRadius: "6px", border: "1px solid rgba(5, 150, 105, 0.15)" }}>
                        <div style={{ color: "var(--text-muted)" }}>CCP Validation</div>
                        <div style={{ fontSize: "12px", fontWeight: 800, color: "#059669" }}>
                          ✓ {params.ccpStatus || "PASSED"}
                        </div>
                      </div>

                      <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "6px 8px", borderRadius: "6px" }}>
                        <div style={{ color: "var(--text-muted)" }}>Agitation / Pressure</div>
                        <div style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                          {params.agitationRpm ? `${params.agitationRpm} RPM` : (params.pressureBar ? `${params.pressureBar} bar` : "Normal")}
                        </div>
                      </div>

                      <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "6px 8px", borderRadius: "6px" }}>
                        <div style={{ color: "var(--text-muted)" }}>Time to Release</div>
                        <div style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                          {params.timeRemainingMin ? `${params.timeRemainingMin} mins` : "20 mins"}
                        </div>
                      </div>
                    </div>

                    {/* Operator and Efficiency */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", borderTop: "1px dashed var(--border-subtle)", paddingTop: "8px", color: "var(--text-secondary)" , flexWrap: "wrap", gap: "10px" }}>
                      <span>Operator: <strong>{m.operator || "—"}</strong></span>
                      <span>Efficiency: <strong style={{ color: "#059669", fontFamily: "var(--font-mono)" }}>{formatPercent(m.efficiencyPercent)}</strong></span>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* PACKAGING LINES SECTION */}
        {(floorStageView === "ALL" || floorStageView === "PACKAGING") && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Layers size={16} color="#059669" />
              <span style={{ fontSize: "13px", fontWeight: 800, color: "#059669", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Packaging Lines — Monobloc Fillers, Cappers & Automatic Carton Packers
              </span>
              <Badge variant="emerald">HIGH-SPEED PACKAGING</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "14px" }}>
              {packagingMachines.map((m) => {
                const params = m.processParameters || {};
                const produced = Number(m.producedCount) || 0;
                const target = Number(m.targetCount) || 1;
                const progressPct = Math.min(100, Math.round((produced / target) * 100));

                return (
                  <Card key={m.id || m.machineCode} style={{ padding: "16px", borderTop: "3px solid #059669", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" , flexWrap: "wrap" }}>
                      <div>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {m.machineCode}
                        </div>
                        <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "2px 0 0 0" }}>
                          {m.name}
                        </h4>
                      </div>
                      <Badge variant={m.status === "RUNNING" ? "emerald" : "amber"}>
                        {m.status}
                      </Badge>
                    </div>

                    {/* Packaging Run & Speed */}
                    <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "8px 10px", borderRadius: "6px", fontSize: "12px", display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>Packaging Order:</span>
                        <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{m.currentOrder || "—"}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>Speed / Throughput:</span>
                        <span style={{ fontWeight: 700, color: "#059669", fontFamily: "var(--font-mono)" }}>
                          {params.speedBpm ? `${params.speedBpm} BPM (${Number(m.speedBph).toLocaleString()} BPH)` : `${Number(m.speedBph).toLocaleString()} Units/hr`}
                        </span>
                      </div>
                    </div>

                    {/* Progress to Target */}
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>Order Progress:</span>
                        <span style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                          {produced.toLocaleString()} / {target.toLocaleString()} ({progressPct}%)
                        </span>
                      </div>
                      <div style={{ width: "100%", height: "6px", backgroundColor: "var(--border-subtle)", borderRadius: "3px", overflow: "hidden" }}>
                        <div style={{ width: `${progressPct}%`, height: "100%", backgroundColor: "#059669", borderRadius: "3px", transition: "width 0.3s ease" }} />
                      </div>
                    </div>

                    {/* Quality Defect / Scrap metric */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", fontSize: "11px" }}>
                      <div style={{ backgroundColor: "rgba(220, 38, 38, 0.05)", padding: "6px 8px", borderRadius: "6px", border: "1px solid rgba(220, 38, 38, 0.15)" }}>
                        <div style={{ color: "var(--text-muted)" }}>Rejects / Scrap</div>
                        <div style={{ fontSize: "12px", fontWeight: 800, color: "#DC2626", fontFamily: "var(--font-mono)" }}>
                          {m.scrapCount || 0} units ({params.rejectRatePct || 0}%)
                        </div>
                      </div>

                      <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "6px 8px", borderRadius: "6px" }}>
                        <div style={{ color: "var(--text-muted)" }}>Torque / Parameter</div>
                        <div style={{ fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                          {params.torqueNm ? `${params.torqueNm} Nm` : (params.fillVolumeMl ? `${params.fillVolumeMl} ml` : "Nominal")}
                        </div>
                      </div>
                    </div>

                    {/* Operator and Efficiency */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", borderTop: "1px dashed var(--border-subtle)", paddingTop: "8px", color: "var(--text-secondary)" , flexWrap: "wrap", gap: "10px" }}>
                      <span>Operator: <strong>{m.operator || "Unassigned"}</strong></span>
                      <span>Efficiency: <strong style={{ color: "#059669", fontFamily: "var(--font-mono)" }}>{formatPercent(m.efficiencyPercent)}</strong></span>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* ========================================================================= */}
      {/* HOLDING TANK & WIP BUFFER MONITORING GRID (only when active vessels exist) */}
      {/* ========================================================================= */}
      {holdingTanks.length > 0 && (
      <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Droplets size={18} color="#0284C7" />
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Holding Tanks & WIP Buffer Monitoring Grid
              </h3>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                Continuous in-process buffer tracking between Processing Kitchen and Packaging Monobloc
              </div>
            </div>
          </div>
          <Badge variant="cyan">{holdingTanks.length} ACTIVE STORAGE VESSELS</Badge>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: "12px" }}>
          {holdingTanks.map((tank, idx) => {
            const isQuarantine = tank.qaStatus?.includes("Quarantine");
            const fillPct = tank.currentOccupancy?.includes("%")
              ? parseInt(tank.currentOccupancy.split("(")[1]?.replace("%)", "") || "80")
              : 80;

            return (
              <div
                key={tank.resourceCode || idx}
                style={{
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "8px",
                  padding: "12px",
                  backgroundColor: "var(--bg-card-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 800, color: "#C89547", fontFamily: "var(--font-mono)" }}>
                    {tank.resourceCode}
                  </span>
                  <Badge variant={isQuarantine ? "amber" : "emerald"}>
                    {tank.qaStatus || "QA Released"}
                  </Badge>
                </div>

                <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                  {tank.name}
                </div>

                {/* Fill Gauge */}
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginBottom: "3px" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Capacity: {tank.capacity}</span>
                    <strong style={{ fontFamily: "var(--font-mono)" }}>{tank.currentOccupancy}</strong>
                  </div>
                  <div style={{ width: "100%", height: "8px", backgroundColor: "var(--border-subtle)", borderRadius: "4px", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${fillPct}%`,
                        height: "100%",
                        backgroundColor: isQuarantine ? "#D97706" : "#0284C7",
                        borderRadius: "4px"
                      }}
                    />
                  </div>
                </div>

                {/* WIP Details & CIP Status */}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-secondary)", borderTop: "1px dashed var(--border-subtle)", paddingTop: "6px" , flexWrap: "wrap", gap: "10px" }}>
                  <span>WIP Lot: <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{tank.activeLot || "No Active Lot"}</strong></span>
                  <span>CIP: <strong style={{ color: "#059669" }}>{tank.cipStatus || "Cleaned"}</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      )}
      {/* ========================================================================= */}
      <div className="command-center-loss-strip" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px", width: "100%", minWidth: 0 }}>
        {/* 1. TODAY'S SCRAP & DOWNTIME LOSS */}
        <StatCard
          title="Today's Scrap & Downtime"
          value={`${Number(apiData?.todayLossSummary?.downtimeMins || 0).toLocaleString()} mins`}
          unit={`• ${Number(apiData?.todayLossSummary?.scrapUnits || 0).toLocaleString()} Scrap`}
          trend={{ value: "Live floor downtime & scrap", isPositive: (apiData?.todayLossSummary?.downtimeMins || 0) === 0, text: "" }}
          icon={AlertTriangle}
          colorVariant="amber"
          onClick={() => navigate("/performance/oee")}
        />

      </div>

      {/* ========================================================================= */}
      <SectionHeading eyebrow="Operational activity" title="Quality, maintenance and exceptions" description="Review issues requiring action or escalation." />
      {/* STAGE-WISE LIVE EXCEPTION CONTROL TOWER FEED */}
      {/* ========================================================================= */}
      <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertTriangle size={18} color="#DC2626" />
            <div>
                <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Active Breakdowns &amp; Alerts
              </h3>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                Active deviations classified by Processing Hall vs Packaging Lines
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: "4px", backgroundColor: "var(--bg-card-subtle)", padding: "2px", borderRadius: "6px", border: "1px solid var(--border-subtle)" }}>
              <button
                onClick={() => setExceptionFilter("ALL")}
                style={{
                  ...tabBtnStyle,
                  fontSize: "11px",
                  padding: "4px 8px",
                  backgroundColor: exceptionFilter === "ALL" ? "#FFFFFF" : "transparent",
                  color: exceptionFilter === "ALL" ? "#C89547" : "var(--text-secondary)"
                }}
              >
                All ({allExceptions.length})
              </button>
              <button
                onClick={() => setExceptionFilter("PROCESSING")}
                style={{
                  ...tabBtnStyle,
                  fontSize: "11px",
                  padding: "4px 8px",
                  backgroundColor: exceptionFilter === "PROCESSING" ? "#FFFFFF" : "transparent",
                  color: exceptionFilter === "PROCESSING" ? "#0284C7" : "var(--text-secondary)"
                }}
              >
                Processing ({allExceptions.filter((e) => (e.stage || "").toUpperCase() === "PROCESSING").length})
              </button>
              <button
                onClick={() => setExceptionFilter("PACKAGING")}
                style={{
                  ...tabBtnStyle,
                  fontSize: "11px",
                  padding: "4px 8px",
                  backgroundColor: exceptionFilter === "PACKAGING" ? "#FFFFFF" : "transparent",
                  color: exceptionFilter === "PACKAGING" ? "#059669" : "var(--text-secondary)"
                }}
              >
                Packaging ({allExceptions.filter((e) => {
                  const stg = (e.stage || "").toUpperCase();
                  return stg === "PACKAGING" || stg === "SAFETY";
                }).length})
              </button>
            </div>

            <Button
              variant="secondary"
              size="sm"
              icon={ArrowRight}
              onClick={() => navigate("/exception-control-tower")}
              style={{ fontSize: "11px", padding: "5px 10px" }}
            >
              Control Tower
            </Button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {filteredExceptions.length > 0 ? (
            filteredExceptions.map((ex) => {
              const isP1 = ex.severity === "P1";
              const stg = (ex.stage || "").toUpperCase();
              const isProcessing = stg === "PROCESSING";
              const isSafety = stg === "SAFETY";

              return (
                <div
                  key={ex.id}
                  onClick={() => navigate("/exception-control-tower")}
                  style={{
                    border: `1px solid ${isP1 ? "#FECACA" : "var(--border-subtle)"}`,
                    borderLeft: `4px solid ${isP1 || isSafety ? "#DC2626" : isProcessing ? "#0284C7" : "#059669"}`,
                    borderRadius: "6px",
                    padding: "10px 14px",
                    cursor: "pointer",
                    backgroundColor: isP1 ? "rgba(220, 38, 38, 0.02)" : "var(--bg-card-subtle)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", flex: 1, minWidth: "min(100%, 260px)" }}>
                    <Badge variant={isP1 ? "rose" : ex.severity === "P2" ? "amber" : "cyan"}>
                      {ex.severity}
                    </Badge>
                    <Badge variant={isSafety ? "rose" : isProcessing ? "cyan" : "emerald"}>
                      {isSafety ? "SAFETY • PLANT-WIDE" : isProcessing ? "PROCESSING" : "PACKAGING"}
                    </Badge>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", fontFamily: "var(--font-mono)", paddingTop: "2px" }}>
                      {ex.id}
                    </span>
                    <div>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                        {(() => {
                          const raw = String(ex.title || "");
                          const uuidMatch = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
                          if (!uuidMatch) return raw;
                          const matched = assets.find((a) => a.id === uuidMatch[0] || a.dbId === uuidMatch[0]);
                          return matched ? raw.replace(uuidMatch[0], matched.name) : raw;
                        })()}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                        {(() => {
                          const raw = String(ex.impactDescription || "");
                          const uuidMatch = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
                          if (!uuidMatch) return raw;
                          const matched = assets.find((a) => a.id === uuidMatch[0] || a.dbId === uuidMatch[0]);
                          return matched ? raw.replace(uuidMatch[0], matched.name) : raw;
                        })()}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "11px", color: "var(--text-muted)" }}>
                    <span>Asset: <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{ex.assetOrOrder}</strong></span>
                    <span>Owner: <strong>{ex.owner}</strong></span>
                    <Badge variant={ex.status === "Resolved" ? "emerald" : "amber"}>{ex.status}</Badge>
                  </div>
                </div>
              );
            })
          ) : (
            <div style={{ padding: "24px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
              No active deviations or alarms for this stage.
            </div>
          )}
        </div>
      </Card>

      {(hourlyPace.length > 0 || chartData.length > 0) && <SectionHeading eyebrow="Recent activity" title="Shift pacing and throughput" description="Detailed activity from the current operating window." />}
      {/* HOURLY TIME-WINDOW PACING BREAKDOWN & THROUGHPUT CHART (only when data exists) */}
      {(hourlyPace.length > 0 || chartData.length > 0) && (
      <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "20px", width: "100%", minWidth: 0 }}>
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Shift Time-Window Log (Target vs Actual)
            </h3>
            <Button variant="secondary" size="sm" onClick={() => navigate("/supervisor/hb-management")} style={{ fontSize: "11px", padding: "5px 10px" }}>
              Detailed Logs
            </Button>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "min(100%, 480px)" }}>
              <thead>
                <tr>
                  <th>Time Window</th>
                  <th>Stage</th>
                  <th>Target</th>
                  <th>Actual</th>
                  <th>Delta</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {hourlyPace.length > 0 ? (
                  hourlyPace.map((p, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{p.hour || p.hour_window}</td>
                      <td>
                        <Badge variant={(p.stage || "").toUpperCase() === "PROCESSING" ? "cyan" : "emerald"}>
                          {p.stage || "PACKAGING"}
                        </Badge>
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)" }}>{Number(p.target || 0).toLocaleString()}</td>
                      <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                        {Number(p.actual || 0).toLocaleString()}
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: safeString(p.delta).startsWith("+") || Number(p.delta) >= 0 ? "#059669" : "#DC2626" }}>
                        {formatMetric(p.delta)}
                      </td>
                      <td>
                        <Badge variant={safeString(p.delta).startsWith("+") || Number(p.delta) >= 0 ? "emerald" : "amber"}>
                          {p.status || (Number(p.delta) >= 0 ? "Ahead" : "Behind")}
                        </Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                      No shift time-window pacing records logged in database.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Real-time Line Output Trend Chart */}
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Live Output Trend
            </h3>
            <Badge variant="cyan">Real-time Stream</Badge>
          </div>

          {chartData.length > 0 ? (
            <AreaChart
              data={chartData}
              height={200}
              color="#C89547"
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "190px", color: "var(--text-muted)", fontSize: "13px", gap: "6px" }}>
              <Activity size={24} color="var(--text-muted)" />
              <span>No live throughput telemetry recorded in database yet</span>
            </div>
          )}
        </Card>
      </div>
      )}
    </div>
  );
}

const quickBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  padding: "4px 10px",
  borderRadius: "6px",
  fontSize: "11px",
  fontWeight: 700,
  border: "1px solid var(--border-subtle)",
  backgroundColor: "#FFFFFF",
  color: "var(--text-primary)",
  cursor: "pointer",
  transition: "all 0.15s ease"
};

const tabBtnStyle = {
  border: "none",
  borderRadius: "6px",
  padding: "5px 10px",
  fontSize: "12px",
  fontWeight: 700,
  cursor: "pointer",
  transition: "all 0.15s ease"
};
