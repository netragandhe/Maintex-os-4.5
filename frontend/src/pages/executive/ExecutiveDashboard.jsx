import React, { useState, useMemo } from "react";
import { 
  Building, 
  DollarSign, 
  AlertTriangle, 
  Zap, 
  TrendingUp, 
  BrainCircuit, 
  RefreshCw, 
  BarChart2, 
  Download, 
  CheckCircle2, 
  Send, 
  ChevronRight,
  Layers,
  Package,
  Activity,
  Gauge,
  Clock,
  Wrench
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";

// Contexts for Enterprise Data Integration
import { useMasterData } from "../../context/MasterDataContext";
import { useProduction } from "../../context/ProductionContext";
import { useCMMS } from "../../context/CMMSContext";
import { useCI } from "../../context/CIContext";
import { useQuality } from "../../context/QualityContext";
import { useInventory } from "../../context/InventoryContext";

import { executiveService } from "../../services/executiveService";
import { NO_DATA_LABEL, formatPercent, formatHours, formatCurrency, formatMetric, isMissingMetric } from "../../utils/metricFormat";

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
      <span style={{ color: "#B27E33", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>{eyebrow}</span>
      <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "16px", fontWeight: 800 }}>{title}</h2>
      {description && <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{description}</span>}
    </div>
  );
}

export function ExecutiveDashboard() {
  const { addToast } = useApp();
  const { currentRole } = useRole();
  const navigate = useNavigate();

  // Connect Contexts
  const { plants } = useMasterData();
  const { productionOrders } = useProduction();
  const { workOrders, assets } = useCMMS();
  const { 
    fleetMTBF, 
    fleetMTTR, 
    realizedSavingsTotal, 
    projectedSavingsTotal,
    ciProjects,
    lossRecords
  } = useCI();
  const { qualityChecks, holds } = useQuality();
  const { inventory } = useInventory();

  // Local State
  const [selectedPlantId, setSelectedPlantId] = useState("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Modals state
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isPlantModalOpen, setIsPlantModalOpen] = useState(false);
  const [activePlantDetail, setActivePlantDetail] = useState(null);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await executiveService.getDashboardSummary({
        plantId: selectedPlantId !== "ALL" ? selectedPlantId : undefined
      });
      if (res && res.data) {
        setDashboardData(res.data);
        setLoadError("");
      }
    } catch (err) {
      console.warn("Executive dashboard fetch error:", err);
      setLoadError("Live executive summary could not be loaded. Showing available operational data.");
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchDashboard();
  }, [selectedPlantId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await executiveService.syncDashboardData({ plantId: selectedPlantId });
      await fetchDashboard();
      addToast("Executive portfolio data synced with live operational modules.", "success");
    } catch (err) {
      console.warn("Sync error:", err);
      addToast(err?.response?.data?.message || err?.message || "Failed to sync executive portfolio data.", "error");
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportBoardReport = async () => {
    const authorName = currentRole?.user?.name || currentRole?.user?.email || "—";
    try {
      await executiveService.exportBoardReport({ plantId: selectedPlantId });
    } catch (err) {
      console.warn("Export report error:", err);
    }

    const plantRows = (dashboardData?.plants || plantPerformance || [])
      .map((p) => `   - ${p.name}: ${formatPercent(p.achievement)} Attainment (${p.status || NO_DATA_LABEL})`)
      .join("\n");
    const recRows = Array.isArray(dashboardData?.recommendations) && dashboardData.recommendations.length > 0
      ? dashboardData.recommendations.map((r) => `   - Recommendation: ${typeof r === "string" ? r : r.title || r.text || "—"}`).join("\n")
      : "   - Recommendations: None recorded";
    const riskRows = Array.isArray(dashboardData?.risks) && dashboardData.risks.length > 0
      ? dashboardData.risks.map((r) => `   - Strategic Risk: ${typeof r === "string" ? r : r.title || r.text || "—"}`).join("\n")
      : "   - Strategic Risks: None recorded";

    const reportBrand = CLIENT_BRANDING.tagline
      ? `${CLIENT_BRANDING.companyName} ${CLIENT_BRANDING.tagline}`.toUpperCase()
      : CLIENT_BRANDING.companyName.toUpperCase();

    const reportContent = `=====================================================
${reportBrand} - EXECUTIVE BOARD REPORT
Quarterly Enterprise Operations & Financial Intelligence
=====================================================
Report Scope: ${selectedPlantId === "ALL" ? "Enterprise (All Plants)" : "Plant ID: " + selectedPlantId}
Generated At: ${new Date().toISOString()}
Author: ${authorName}
-----------------------------------------------------
1. EXECUTIVE PERFORMANCE SUMMARY
   - Production Attainment: ${formatPercent(dashboardData?.productionAttainment ?? (productionStats.totalTarget > 0 ? productionStats.achievement : null))}
   - Fleet MTBF: ${formatHours(dashboardData?.fleetMTBF ?? fleetMTBF)}
   - Realized CI Savings: ${isMissingMetric(dashboardData?.realizedSavingsTotal) ? NO_DATA_LABEL : formatCurrency(dashboardData.realizedSavingsTotal)}
   - Manufacturing Cost (MTD): ${isMissingMetric(dashboardData?.manufacturingCostMTD) ? NO_DATA_LABEL : formatMetric(dashboardData.manufacturingCostMTD)}
-----------------------------------------------------
2. ACTIVE PLANT PERFORMANCE PORTFOLIO
${plantRows || "   - No plants recorded"}
-----------------------------------------------------
3. STRATEGIC RISKS & AI RECOMMENDATIONS
${recRows}
${riskRows}
=====================================================`;

    const blob = new Blob([reportContent], { type: "text/plain" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Executive_Board_Report_${new Date().toISOString().split("T")[0]}.txt`;
    a.click();
    addToast("Generating Executive Board Summary Report (PDF)... Download started.", "success");
  };

  const handleOpenPlantModal = (plant) => {
    setActivePlantDetail(plant);
    setIsPlantModalOpen(true);
  };

  // --- Dynamic Enterprise Calculations ---
  
  // 1. Filtered active plants
  const activePlants = useMemo(() => {
    if (selectedPlantId === "ALL") return plants;
    return plants.filter(p => p.id === selectedPlantId);
  }, [plants, selectedPlantId]);

  // 2. Production Performance (Achievement %)
  const productionStats = useMemo(() => {
    let totalTarget = 0;
    let totalActual = 0;
    
    productionOrders.forEach(order => {
      // Apply plant filter if necessary
      if (selectedPlantId !== "ALL" && order.plantId !== selectedPlantId) return;
      
      totalTarget += (Number(order.targetQuantity) || 0);
      totalActual += (Number(order.actualQuantity) || 0);
    });

    const achievement = totalTarget > 0 ? Number(((totalActual / totalTarget) * 100).toFixed(1)) : null;
    return { achievement, totalTarget, totalActual };
  }, [productionOrders, selectedPlantId]);

  // 3. Plant Performance Portfolio (Comparison Table)
  const plantPerformance = useMemo(() => {
    return activePlants.map(plant => {
      // Plant-specific Production
      const pOrders = productionOrders.filter(o => o.plantId === plant.id);
      const pTarget = pOrders.reduce((sum, o) => sum + (Number(o.targetQuantity) || 0), 0);
      const pActual = pOrders.reduce((sum, o) => sum + (Number(o.actualQuantity) || 0), 0);
      const pAch = pTarget > 0 ? Number(((pActual / pTarget) * 100).toFixed(1)) : null;

      // Plant-specific CI Projects
      const activeCI = ciProjects.filter(p => p.plantId === plant.id && p.status === "Active").length;

      // Determine Status
      let status = pAch === null ? "No data" : "Optimal";
      if (pAch !== null && pAch < 85) status = "Warning";
      if (pAch !== null && pAch < 70) status = "Critical";

      return {
        ...plant,
        achievement: pAch !== null ? `${pAch.toFixed(1)}%` : null,
        activeCI,
        status,
        lines: plant.lines ?? null,
        oee: plant.oee ?? null,
        cost: plant.cost ?? null,
        scrapRate: plant.scrapRate ?? null,
        mtbf: plant.mtbf ?? null
      };
    });
  }, [activePlants, productionOrders, ciProjects]);

  // 4. Executive Alerts Engine
  const executiveAlerts = useMemo(() => {
    const alerts = [];
    
    // Check Production Risk
    if (productionStats.achievement !== null && Number(productionStats.achievement) < 80 && productionStats.totalTarget > 0) {
      alerts.push({
        type: "Critical",
        title: "Production Volume Risk",
        desc: `Enterprise production achievement is critically low at ${productionStats.achievement}%.`,
        icon: AlertTriangle,
        color: "#DC2626",
        bg: "rgba(239, 68, 68, 0.06)",
        border: "rgba(239, 68, 68, 0.15)",
        link: "/production"
      });
    }

    // Check Quality Holds (DB stores ACTIVE_HOLD)
    const activeHolds = holds ? holds.filter((h) => {
      const s = String(h.status || "").toUpperCase();
      return s === "OPEN" || s === "ACTIVE" || s === "ACTIVE_HOLD" || s === "QUARANTINE" || s === "QUARANTINED";
    }) : [];
    if (activeHolds.length > 0) {
      alerts.push({
        type: "Warning",
        title: "Active Quality Holds",
        desc: `There are ${activeHolds.length} open quality holds requiring review.`,
        icon: AlertTriangle,
        color: "#D97706",
        bg: "rgba(217, 119, 6, 0.06)",
        border: "rgba(217, 119, 6, 0.15)",
        link: "/quality"
      });
    }

    return alerts;
  }, [productionStats, holds]);

  // 5. Top Loss Analysis (Aggregated from CIContext)
  const topLosses = useMemo(() => {
    let filteredLosses = lossRecords;
    if (selectedPlantId !== "ALL") {
      filteredLosses = lossRecords.filter(l => !l.plantId || l.plantId === selectedPlantId);
    }
    
    // Sort by financial impact descending
    const sorted = [...filteredLosses].sort((a, b) => (b.financialImpactUSD || 0) - (a.financialImpactUSD || 0));
    return sorted.slice(0, 3);
  }, [lossRecords, selectedPlantId]);

  const activeQualityHolds = useMemo(() => (
    holds?.filter((hold) => {
      const s = String(hold.status || "").toUpperCase();
      return s === "OPEN" || s === "ACTIVE" || s === "ACTIVE_HOLD" || s === "QUARANTINE" || s === "QUARANTINED";
    }).length || 0
  ), [holds]);

  const activeMaintenanceIssues = useMemo(() => (
    workOrders?.filter((workOrder) => workOrder.status !== "Closed" && workOrder.status !== "Completed").length || 0
  ), [workOrders]);

  const machineAvailability = useMemo(() => {
    if (!assets?.length) return null;
    const operational = assets.filter((asset) => ["Operational", "Running"].includes(asset.status)).length;
    return `${((operational / assets.length) * 100).toFixed(1)}%`;
  }, [assets]);

  return (
    <div className="executive-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <h1 style={{ fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 850, color: "var(--text-primary)", letterSpacing: "-0.5px", lineHeight: 1.15, margin: 0 }}>
            Executive Dashboard
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "8px", color: "var(--text-secondary)", fontSize: "12px" }}>
            <span>{selectedPlantId === "ALL" ? "Enterprise portfolio" : plants.find((plant) => plant.id === selectedPlantId)?.name || selectedPlantId}</span>
            <span style={{ color: "var(--text-muted)" }}>•</span>
            <span>Current reporting period</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          {/* Plant Selector */}
          <select
            aria-label="Filter by plant"
            value={selectedPlantId}
            onChange={(e) => setSelectedPlantId(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
              fontWeight: 600,
              outline: "none",
              fontSize: "13px",
              cursor: "pointer",
              minWidth: "150px"
            }}
          >
            <option value="ALL">Enterprise (All Plants)</option>
            {plants.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <Button variant="success" icon={Download} onClick={handleExportBoardReport}>
            Export Board Report (PDF)
          </Button>
          <Button variant="secondary" icon={RefreshCw} onClick={handleRefresh} disabled={refreshing}>
            {refreshing ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" , flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><AlertTriangle size={15} /><span>{loadError}</span></div>
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>Retry</Button>
        </div>
      )}

      <SectionHeading eyebrow="Decision view" title="Executive summary" description="High-level production, quality, maintenance and operational risk signals." />
      {/* Top Executive Stats Row */}
      <div className="kpi-grid-responsive" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: "12px" }}>
        <StatCard
          onClick={() => navigate("/executive/enterprise/kpis")}
          title="Production target vs actual"
          value={formatPercent(!isMissingMetric(dashboardData?.productionAttainment) ? dashboardData.productionAttainment : productionStats.achievement)}
          icon={TrendingUp}
          color="#0284C7"
        />
        <StatCard
          onClick={() => navigate("/executive/finance/machine")}
          title="Machine health (MTBF)"
          value={(() => {
            const raw = !isMissingMetric(dashboardData?.fleetMTBF) ? dashboardData.fleetMTBF : fleetMTBF;
            const numVal = Number(String(raw ?? "").replace(/[^\d.-]/g, ""));
            return !raw || (Number.isFinite(numVal) && numVal === 0) ? NO_DATA_LABEL : formatHours(raw);
          })()}
          icon={Zap}
          color="#D97706"
        />
        <StatCard
          onClick={() => navigate("/executive/finance/ci-savings")}
          title="Improvement performance"
          value={
            !isMissingMetric(dashboardData?.realizedSavingsTotal)
              ? formatMetric(dashboardData.realizedSavingsTotal)
              : isMissingMetric(realizedSavingsTotal)
                ? NO_DATA_LABEL
                : `$${(Number(realizedSavingsTotal) / 1000).toFixed(1)}K`
          }
          icon={DollarSign}
          color="#059669"
        />
        <StatCard
          onClick={() => navigate("/executive/finance/manufacturing")}
          title="Manufacturing cost (MTD)"
          value={formatMetric(dashboardData?.manufacturingCostMTD)}
          icon={DollarSign}
          color="#0284C7"
        />
        <StatCard
          onClick={() => navigate("/quality/events/holds")}
          title="Quality holds"
          value={dashboardData?.activeQualityHolds ?? activeQualityHolds}
          icon={AlertTriangle}
          color={(dashboardData?.activeQualityHolds ?? activeQualityHolds) > 0 ? "#DC2626" : "#059669"}
        />
        <StatCard
          onClick={() => navigate("/executive/finance/machine")}
          title="Active maintenance issues"
          value={dashboardData?.activeMaintenanceIssues ?? activeMaintenanceIssues}
          icon={Wrench}
          color={activeMaintenanceIssues > 0 ? "#D97706" : "#059669"}
        />
      </div>

      {/* Needs Your Action */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "16px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          if (activeQualityHolds > 0) {
            actions.push({ label: `${activeQualityHolds} active quality hold(s) across plants`, path: "/quality/events/holds" });
          }
          if (activeMaintenanceIssues > 0) {
            actions.push({ label: `${activeMaintenanceIssues} active maintenance issue(s) impacting machine cost`, path: "/executive/finance/machine" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No executive escalations right now.</div>;
          }
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {actions.map((a, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => navigate(a.path)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid var(--border-subtle)", cursor: "pointer", fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", flexWrap: "wrap", gap: "10px", fontFamily: "inherit" }}
                >
                  <span>{a.label}</span>
                  <span style={{ fontSize: "12px", color: "#B27E33", fontWeight: 700 }}>Open →</span>
                </button>
              ))}
            </div>
          );
        })()}
      </Card>

      {/* Main Content Layout */}
      <div style={{ display: "flex", flexDirection: "column", gap: "24px", width: "100%" }}>
        
        {/* Left Side: Plant Performance & Loss Analysis */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          
          <SectionHeading eyebrow="Production performance" title="Plant performance portfolio" description="Compare production attainment across the selected executive scope." />
          <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
              <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Production Performance
              </h3>
              <Badge variant="cyan">{activePlants.length} Facilities Active</Badge>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {(dashboardData?.plants || plantPerformance).map((plant, idx) => (
                <div
                  key={idx}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedPlantId(plant.id);
                    handleOpenPlantModal(plant);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedPlantId(plant.id);
                      handleOpenPlantModal(plant);
                    }
                  }}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "12px",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)",
                    transition: "transform 0.2s ease, border-color 0.2s ease",
                    cursor: "pointer"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-2px)";
                    e.currentTarget.style.borderColor = "#C89547";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "none";
                    e.currentTarget.style.borderColor = "var(--border-subtle)";
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                    <div style={{ width: "36px", height: "36px", borderRadius: "50%", backgroundColor: "rgba(2, 132, 199, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#0284C7", flexShrink: 0 }}>
                      <Building size={16} />
                    </div>
                    <div>
                      <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", display: "block" }}>{plant.name}</span>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{plant.region || plant.location || "Central Facility"}</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "16px", marginLeft: "auto" }}>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Achievement</span>
                      <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{formatPercent(plant.achievement)}</span>
                    </div>
                    <Badge variant={plant.status === "Optimal" ? "emerald" : (plant.status === "Warning" ? "warning" : plant.status === "No data" ? "slate" : "destructive")}>
                      {plant.status || NO_DATA_LABEL}
                    </Badge>
                    <ChevronRight size={16} color="var(--text-muted)" />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <SectionHeading eyebrow="Operational risks" title="Losses and alerts" description="Prioritize the exceptions requiring management attention." />
          <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {executiveAlerts.length > 0 ? executiveAlerts.map((alert, idx) => (
                <button
                  key={`${alert.title}-${idx}`}
                  type="button"
                  onClick={() => navigate(alert.link)}
                  style={{ display: "flex", alignItems: "center", gap: "12px", width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: "8px", backgroundColor: alert.bg, border: `1px solid ${alert.border}`, cursor: "pointer", fontFamily: "inherit" }}
                >
                  <alert.icon size={17} color={alert.color} aria-hidden="true" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: "block", color: "var(--text-primary)", fontSize: "13px" }}>{alert.title}</strong>
                    <span style={{ color: "var(--text-secondary)", fontSize: "11px" }}>{alert.desc}</span>
                  </div>
                  <ChevronRight size={15} color="var(--text-muted)" aria-hidden="true" />
                </button>
              )) : (
                <div style={{ padding: "12px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                  No alerts
                </div>
              )}
            </div>
          </Card>

          <SectionHeading eyebrow="Operational risk" title="Loss exposure and recent activity" description="YTD loss exposure from existing CI records." />
          <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" , flexWrap: "wrap", gap: "10px" }}>
              <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Top Major Losses (YTD)
              </h3>
              <Button variant="secondary" size="sm" onClick={() => navigate("/ci/reports")}>View All</Button>
            </div>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {(dashboardData?.topLosses || topLosses).length > 0 ? (dashboardData?.topLosses || topLosses).map((loss, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "6px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)",
                    fontSize: "13px",
                    flexWrap: "wrap",
                    gap: "8px"
                  }}
                >
                  <div>
                    <span style={{ color: "var(--text-primary)", fontWeight: 700, display: "block" }}>
                      {loss.category}
                    </span>
                    <span style={{ color: "var(--text-secondary)", fontSize: "11px" }}>
                      {loss.eventName} — Line: {loss.lineId}
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: "14px", alignItems: "center", marginLeft: "auto" }}>
                    <span style={{ color: "var(--text-secondary)", fontSize: "12px", textAlign: "right" }}>
                      Hours Lost: <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{formatHours(loss.hoursLost)}</strong>
                    </span>
                    <span style={{ color: "#DC2626", fontWeight: 800, fontFamily: "var(--font-mono)", fontSize: "13px" }}>
                      {isMissingMetric(loss.financialImpactUSD) ? NO_DATA_LABEL : `-${formatCurrency(loss.financialImpactUSD, 0)}`}
                    </span>
                  </div>
                </div>
              )) : (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                  No significant losses recorded for this period/plant.
                </div>
              )}
            </div>
          </Card>
        </div>

      </div>

      {/* AI Recommendation Governance Approval Modal */}
      <Modal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        title="AI Routing Governance Approval"
        subtitle="Observe → Analyze → Recommend → Human Approves"
        maxWidth="500px"
        footer={
          <Button variant="secondary" onClick={() => setIsAiModalOpen(false)}>
            Close
          </Button>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ padding: "20px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", fontSize: "13px", color: "var(--text-secondary)", textAlign: "center" }}>
            No recommendations yet
          </div>
        </div>
      </Modal>

      {/* Plant Deep-Dive Drill-Down Modal */}
      <Modal
        isOpen={isPlantModalOpen}
        onClose={() => setIsPlantModalOpen(false)}
        title={`Plant Deep-Dive: ${activePlantDetail?.name || ""}`}
        subtitle={`MTD Manufacturing Cost: ${formatMetric(activePlantDetail?.cost)}`}
        maxWidth="540px"
        footer={
          <Button variant="secondary" onClick={() => setIsPlantModalOpen(false)}>
            Close Drill-Down View
          </Button>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "13px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
              <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>Active Lines:</span>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                {isMissingMetric(activePlantDetail?.lines) ? NO_DATA_LABEL : `${activePlantDetail.lines} Packaging Lines`}
              </div>
            </div>
            <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
              <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>Plant OEE Average:</span>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "#0284C7" }}>{formatPercent(activePlantDetail?.oee)}</div>
            </div>
            <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
              <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>Scrap Rate:</span>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "#059669" }}>{formatPercent(activePlantDetail?.scrapRate)}</div>
            </div>
            <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
              <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>Equipment MTBF:</span>
              <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>{formatHours(activePlantDetail?.mtbf)}</div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
