import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { useCurrentPlantName } from "../../hooks/useCurrentPlantName";
import { usePlanning } from "../../context/PlanningContext";
import { useProduction } from "../../context/ProductionContext";
import { useMasterData } from "../../context/MasterDataContext";
import planningService from "../../services/planningService";
import {
  TrendingUp,
  CalendarRange,
  Layers,
  AlertTriangle,
  ShoppingBag,
  ShieldAlert,
  ChevronRight,
  Factory,
  Boxes,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
      <span style={{ color: "#B27E33", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>{eyebrow}</span>
      <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "16px", fontWeight: 800 }}>{title}</h2>
      {description && <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{description}</span>}
    </div>
  );
}

export function PlannerDashboard() {
  const navigate = useNavigate();
  const { addToast, selectedPlant } = useApp();
  const currentPlantName = useCurrentPlantName();
  const planningContext = usePlanning();
  const productionContext = useProduction();
  const masterDataContext = useMasterData();

  const [loading, setLoading] = useState(true);
  const [apiData, setApiData] = useState(null);
  const [loadError, setLoadError] = useState("");

  const fetchDashboardData = useCallback(async (showToast = false) => {
    try {
      setLoading(true);
      setLoadError("");
      const res = await planningService.getDashboardSummary();
      if (res && res.metrics) {
        setApiData(res);
        setLoadError("");
      } else {
        setLoadError("The planning summary returned no live metrics. Showing available planning context.");
      }
    } catch (err) {
      console.warn("Backend planner dashboard summary fallback:", err);
      setLoadError("Live planning data could not be loaded. Showing available planning context.");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchDashboardData(false);
  }, [fetchDashboardData]);

  const dashboard = apiData || {};
  const metrics = dashboard?.metrics || {};
  const countMeta = dashboard?.countMeta || {};
  const formatMetaLabel = (meta) => {
    if (!meta) return "";
    const parts = [];
    if (meta.stage) parts.push(String(meta.stage).replace(/_/g, " "));
    if (meta.period) parts.push(String(meta.period).replace(/_/g, " "));
    return parts.join(" • ");
  };
  const customerDemandSummary = Array.isArray(dashboard?.customerDemandSummary) ? dashboard.customerDemandSummary : [];
  const materialShortageAlerts = Array.isArray(dashboard?.materialShortageAlerts) ? dashboard.materialShortageAlerts : [];
  const scheduleLines = Array.isArray(dashboard?.productionScheduleOverview?.lines) ? dashboard.productionScheduleOverview.lines : [];
  const scheduleRuns = Array.isArray(dashboard?.productionScheduleOverview?.schedules) ? dashboard.productionScheduleOverview.schedules : [];
  const productionOrderStatus = Array.isArray(dashboard?.productionOrderStatus) ? dashboard.productionOrderStatus : [];
  const shipmentStatus = Array.isArray(dashboard?.shipmentStatus) ? dashboard.shipmentStatus : [];

  const openDemandVolume = Number(metrics.openDemandVolume) || 0;
  const openOrdersCount = Number(countMeta?.demand?.openCount ?? metrics.openOrdersCount) || 0;
  const totalOrdersCount = Number(countMeta?.demand?.totalCount ?? metrics.totalOrdersCount) || 0;
  const ordersUom = metrics.ordersUom || "Units";

  const totalForecastVolume = Number(metrics.totalForecastVolume) || 0;
  const forecastsCount = Number(countMeta?.forecasts?.count ?? metrics.forecastsCount) || 0;
  const forecastUom = metrics.forecastUom || "Units";

  const mrpCalculations = Array.isArray(planningContext?.mrpCalculations) ? planningContext.mrpCalculations : [];
  const capacityCalculations = Array.isArray(planningContext?.capacityCalculations) ? planningContext.capacityCalculations : [];
  const productionOrders = Array.isArray(planningContext?.productionOrders) ? planningContext.productionOrders : [];
  const schedules = Array.isArray(planningContext?.schedules) ? planningContext.schedules : [];
  const materialReservations = Array.isArray(planningContext?.materialReservations) ? planningContext.materialReservations : [];
  const scheduleVersions = Array.isArray(planningContext?.scheduleVersions) ? planningContext.scheduleVersions : [];
  const validateActiveSchedule = planningContext?.validateActiveSchedule || null;
  const activeRequisitionsCount = countMeta?.demand?.openCount ?? apiData?.metrics?.activeRequisitionsCount ?? 0;
  const shortagesCount = countMeta?.mrpShortages?.count ?? apiData?.metrics?.shortagesCount ?? mrpCalculations.filter((m) => m.shortage > 0).length;
  const conflictsCount = apiData?.metrics?.conflictsCount ?? capacityCalculations.filter((c) => c.hasConflict).length;

  const avgLineUtil = apiData?.metrics?.avgLineUtil ?? (
    capacityCalculations.length > 0
      ? Math.round(capacityCalculations.reduce((sum, c) => sum + (c.utilizationPercent || 0), 0) / capacityCalculations.length)
      : 0
  );

  const prodOrdersCount = countMeta?.productionOrders?.totalCount ?? apiData?.metrics?.productionOrdersCount ?? productionOrders.length;
  const prodOrdersActiveCount = countMeta?.productionOrders?.activeCount ?? null;
  const shipmentsPendingCount = countMeta?.shipments?.count ?? null;
  const schedulesCount = apiData?.metrics?.apsSchedulesCount ?? schedules.length;
  const materialAllocationsCount = apiData?.metrics?.materialAllocationsCount ?? materialReservations.length;
  const unreservedMaterialsCount = apiData?.metrics?.unreservedMaterialsCount ?? materialReservations.filter((r) => r.status === "Partially Reserved" || r.status === "Unreserved").length;

  const activePublishedVer = apiData?.activePublishedVersion ?? scheduleVersions.find((v) => v.status === "Published")?.versionId ?? null;
  const validationStatus = apiData?.metrics?.validationGateStatus ?? (validateActiveSchedule?.isPublishable ? "VALIDATED" : "CHECK REQUIRED");
  const validationScore = apiData?.metrics?.validationScore ?? `${validateActiveSchedule?.passCount ?? 0}/${validateActiveSchedule?.checks?.length ?? 0} Passed`;

  const mrpAllocations = Array.isArray(apiData?.mrpAllocations) && apiData.mrpAllocations.length > 0
    ? apiData.mrpAllocations
    : materialShortageAlerts.map((m) => ({
        item: m.skuName || m.itemName || m.skuCode || m.material || "Material",
        status: m.shortageQty || m.shortage ? `Short ${m.shortageQty || m.shortage}` : (m.status || "Low Stock"),
        hasShortage: true,
      }));
  const capacityLines = Array.isArray(apiData?.capacityOverview?.lines) && apiData.capacityOverview.lines.length > 0
    ? apiData.capacityOverview.lines
    : scheduleLines;
  const publishedVersionLabel = apiData?.capacityOverview?.publishedVersion ?? (activePublishedVer ? `Version ${activePublishedVer} Published` : "No Published Version");
  return (
    <div className="planner-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0, paddingBottom: "40px" }}>
      {/* Header and Horizon Toggle */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ color: "#B27E33", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "5px" }}>Production Planning</div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 850, color: "var(--text-primary)", letterSpacing: "-0.5px", lineHeight: 1.15, margin: 0 }}>
              Planning Overview
            </h1>
            <span style={{
              fontSize: "11px",
              fontWeight: 800,
              letterSpacing: "0.05em",
              background: "rgba(200, 149, 71, 0.18)",
              color: "#2B1D11",
              padding: "4px 10px",
              borderRadius: "6px",
              border: "1px solid rgba(200, 149, 71, 0.35)"
            }}>
              MASTER SCHEDULE {activePublishedVer ? `${activePublishedVer} ACTIVE` : "DRAFT MODE"}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "8px", color: "var(--text-secondary)", fontSize: "12px" }}>
            <span>{currentPlantName || "Plant not assigned"}</span>
            <span style={{ color: "var(--text-muted)" }}>•</span>
            <span>{publishedVersionLabel}</span>
            <span style={{ color: "var(--text-muted)" }}>•</span>
            <span>Planning horizon: active schedule</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <Button 
            variant="outline" 
            size="sm" 
            icon={RefreshCw} 
            onClick={() => {
              fetchDashboardData();
              addToast("Planning Overview refreshed from live backend API", "success");
            }} 
            loading={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" , flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><AlertTriangle size={15} /><span>{loadError}</span></div>
          <Button variant="secondary" size="sm" onClick={() => fetchDashboardData(false)}>Retry</Button>
        </div>
      )}

      {/* Top Clickable KPI Cards (max 6) */}
      <div
        className="kpi-grid-responsive grid-3"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: "14px",
          width: "100%",
          minWidth: 0
        }}
      >
        <div onClick={() => navigate("/planner/demand/customer-orders")} style={{ cursor: "pointer" }}>
          <StatCard
            title="CUSTOMER ORDERS"
            value={`${Math.round(openDemandVolume).toLocaleString()} Units`}
            description={`${activeRequisitionsCount} open / ${totalOrdersCount} total${formatMetaLabel(countMeta?.demand) ? ` (${formatMetaLabel(countMeta.demand)})` : ""}`}
            icon={ShoppingBag}
            colorVariant="cyan"
          />
        </div>

        <div onClick={() => navigate("/planner/mrp/shortages")} style={{ cursor: "pointer" }}>
          {(() => {
            const mrpEval = apiData?.mrpEvaluation || metrics?.mrpEvaluation || null;
            const notEvaluated = mrpEval && mrpEval.evaluated === false;
            return (
              <StatCard
                title="MATERIAL SHORTAGES"
                value={notEvaluated ? "Not evaluated" : `${shortagesCount} Low Items`}
                description={
                  notEvaluated
                    ? (mrpEval.reasonLabel || "Not evaluated")
                    : `${shortagesCount > 0 ? "Purchase order needed" : "All materials in stock"}${formatMetaLabel(countMeta?.mrpShortages) ? ` (${formatMetaLabel(countMeta.mrpShortages)})` : ""}`
                }
                icon={AlertTriangle}
                colorVariant={notEvaluated ? "amber" : (shortagesCount > 0 ? "rose" : "emerald")}
              />
            );
          })()}
        </div>

        <div onClick={() => navigate("/planner/aps/capacity")} style={{ cursor: "pointer" }}>
          <StatCard
            title="LINE CAPACITY USED"
            value={`${avgLineUtil}% Used`}
            description={`${conflictsCount} overloaded lines`}
            icon={CalendarRange}
            colorVariant={conflictsCount > 0 ? "rose" : "amber"}
          />
        </div>

        <div onClick={() => navigate("/planner/production-orders")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Production Orders"
            value={prodOrdersCount.toLocaleString()}
            unit="Orders"
            description={`${prodOrdersActiveCount !== null ? `${prodOrdersActiveCount} active • ` : ""}${schedulesCount.toLocaleString()} scheduled${formatMetaLabel(countMeta?.productionOrders) ? ` (${formatMetaLabel(countMeta.productionOrders)})` : ""}`}
            icon={Factory}
            colorVariant="cyan"
          />
        </div>

        <div onClick={() => navigate("/planner/material-reservation")} style={{ cursor: "pointer" }}>
          <StatCard title="Material Readiness" value={`${materialAllocationsCount - unreservedMaterialsCount}/${materialAllocationsCount}`} unit="Reserved" description={`${unreservedMaterialsCount} unreserved or partial`} icon={Boxes} colorVariant={unreservedMaterialsCount > 0 ? "amber" : "emerald"} />
        </div>

        <div onClick={() => navigate("/planner/aps/validation")} style={{ cursor: "pointer" }}>
          <StatCard title="Schedule Status" value={validationStatus} unit={validationScore} description={`${conflictsCount} capacity conflicts`} icon={CheckCircle2} colorVariant={validationStatus === "VALIDATED" ? "emerald" : "amber"} />
        </div>
      </div>

      {/* Needs Your Action */}
      <Card style={{ padding: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          if (shortagesCount > 0) {
            actions.push({ label: `${shortagesCount} material shortage(s) flagged by Material Planning`, path: "/planner/mrp/shortages" });
          }
          if (unreservedMaterialsCount > 0) {
            actions.push({ label: `${unreservedMaterialsCount} order(s) with unreserved or partial materials`, path: "/planner/material-reservation" });
          }
          if (conflictsCount > 0 || validationStatus !== "VALIDATED") {
            actions.push({ label: `Schedule check: ${validationStatus} (${conflictsCount} capacity conflicts)`, path: "/planner/aps/validation" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No planning actions needed right now.</div>;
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


      <SectionHeading eyebrow="Pending planning tasks" title="Material availability and scheduling" description="Resolve shortages and capacity issues before publishing." />
      {/* Interactive Planning Exceptions & Alerts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "16px" }}>
        {/* MRP Material Allocations Card */}
        <Card style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px", borderRadius: "16px", background: "white", border: "1px solid #E8DDCF" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px", margin: 0 }}>
            <Layers size={20} color="#8B6914" strokeWidth={2} /> MRP Net Material Allocation
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "13px" }}>
            {mrpAllocations.length > 0 ? (
              mrpAllocations.map((item, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #E8DDCF", paddingBottom: "10px", gap: "8px", alignItems: "center" , flexWrap: "wrap" }}>
                  <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>{item.item}:</span>
                  <span style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "6px",
                    background: item.hasShortage ? "rgba(220, 38, 38, 0.12)" : "rgba(200, 149, 71, 0.15)",
                    color: item.hasShortage ? "#DC2626" : "#8B6914",
                    whiteSpace: "nowrap"
                  }}>
                    {item.status}
                  </span>
                </div>
              ))
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: "13px", padding: "8px 0" }}>
                No MRP material requirements calculated yet.
              </div>
            )}
          </div>
          <div style={{ display: "flex", marginTop: "auto", gap: "8px", flexWrap: "wrap", paddingTop: "8px" }}>
            <Button variant="secondary" onClick={() => navigate("/planner/material-reservation")} style={{ flex: 1, fontSize: "12px" }}>
              Material Reservation
            </Button>
          </div>
        </Card>

        {/* Capacity & APS Scheduling Card */}
        <Card style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px", borderRadius: "16px", background: "white", border: "1px solid #E8DDCF" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px", margin: 0 }}>
            <CalendarRange size={20} color="#8B6914" strokeWidth={2} /> Line Capacity & Scheduling
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "13px" }}>
            {capacityLines.length > 0 ? (
              capacityLines.map((line, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #E8DDCF", paddingBottom: "10px", gap: "8px" , flexWrap: "wrap" }}>
                  <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>{line.name}:</span>
                  <span style={{ fontWeight: 700, color: line.utilizationPercent > 100 ? "#DC2626" : "var(--text-primary)", whiteSpace: "nowrap" }}>
                    {line.utilizationPercent}% Capacity Load
                  </span>
                </div>
              ))
            ) : (
              <div style={{ color: "var(--text-muted)", fontSize: "13px", padding: "8px 0" }}>
                No production lines configured yet.
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #E8DDCF", paddingBottom: "10px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>Active Shop Floor Version:</span>
              <span style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: "6px",
                background: "rgba(200, 149, 71, 0.15)",
                color: "#8B6914"
              }}>
                {publishedVersionLabel}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", marginTop: "auto", flexWrap: "wrap", paddingTop: "8px" }}>
            <Button variant="secondary" onClick={() => navigate("/planner/production-orders")} style={{ flex: 1, fontSize: "12px" }}>
              Production Orders
            </Button>
          </div>
        </Card>
      </div>

    </div>
  );
}

export default PlannerDashboard;
