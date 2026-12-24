import React from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  RotateCcw,
  SearchCode,
  ArrowRight,
  TrendingDown,
  Wrench,
  Clock,
  DollarSign,
  ShieldAlert,
  CheckCircle2,
  Layers
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { maintenanceService } from "../../services/maintenanceService";

export function RepeatFailures() {
  const { repeatFailures = [], reliabilityMetrics = {}, solutions = [] } = useCMMS();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const [rcaCount, setRcaCount] = React.useState(0);

  React.useEffect(() => {
    maintenanceService.getRCAInvestigations()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        setRcaCount(list.length);
      })
      .catch(() => {});
  }, []);

  const getDowntime = (r) => r.totalDowntimeHours ?? r.cumulativeDowntimeHours ?? 0;
  const getCost = (r) => r.cumulativeCostUSD ?? r.totalFinancialLossUSD ?? 0;
  const getRootCause = (r) => r.rootCauseCandidate ?? r.suspectedRootCause ?? "Component mechanical wear";
  const getAction = (r) => r.actionRecommended ?? r.recommendedCountermeasure ?? "Preventive component upgrade";
  const getFailureMode = (r) => r.failureName ?? r.failureModeDescription ?? "Recurrent breakdown mode";

  const totalDowntime = repeatFailures.reduce((sum, r) => sum + getDowntime(r), 0);
  const totalCost = repeatFailures.reduce((sum, r) => sum + getCost(r), 0);
  const repeatRate = reliabilityMetrics?.plantOverall?.repeatFailureRate ?? 0;
  const topWorst = [...repeatFailures].sort((a, b) => getDowntime(b) - getDowntime(a)).slice(0, 2).map((r) => r.assetId).join(" & ");
  const capaPct = repeatFailures.length > 0
    ? Math.min(100, Math.round(((solutions.length + rcaCount) / Math.max(repeatFailures.length, 1)) * 100))
    : (solutions.length > 0 ? 100 : 0);

  const handleOpenRCA = async () => {
    try {
      await maintenanceService.getRCAInvestigations();
    } catch (err) {
      console.warn("RCA Investigations fetch notice:", err);
    }
    navigate("/ci/rca/investigations");
  };

  const handleStartRCA = async (assetId, failureCode) => {
    try {
      await maintenanceService.createRCAInvestigation({
        assetId,
        failureCode,
        title: `RCA for ${assetId} - ${failureCode || "Chronic Repeat Failure"}`
      });
      addToast(`Root Cause Analysis (RCA) initiated for repeat failure on ${assetId}!`, "success");
      navigate("/ci/rca/investigations");
    } catch (err) {
      console.warn("Initiate RCA error:", err);
      addToast(err?.response?.data?.message || err?.message || "Failed to initiate RCA.", "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Repeat Failure Tracking & Elimination
            </h1>
            <Badge variant="rose">{repeatFailures.length} RECURRING MODES</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={SearchCode} onClick={handleOpenRCA} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Open RCA / 5-Why Portal
          </Button>
        </div>
      </div>

      {/* Repeat Failure Tickers Grid - 2x2 on mobile, 4 on desktop */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Repeat Breakdown Rate"
          value={`${repeatRate}%`}
          unit="of outages"
          trend={{ value: `${repeatFailures.length} Chronic Modes`, isPositive: repeatFailures.length === 0, text: repeatFailures.length > 0 ? "action required" : "clean" }}
          icon={AlertTriangle}
          colorVariant="rose"
        />
        <StatCard
          title="Cumulative Downtime"
          value={`${totalDowntime.toFixed(1)} hrs`}
          unit="Lost Uptime"
          trend={{ value: topWorst ? `${topWorst} highest loss` : "Zero chronic losses", isPositive: totalDowntime === 0, text: "" }}
          icon={Clock}
          colorVariant="amber"
        />
        <StatCard
          title="Repeat Cost Impact"
          value={`$${totalCost.toLocaleString()}`}
          unit="USD"
          trend={{ value: repeatFailures.length > 0 ? "Target: Elimination via RCA" : "No recurring losses", isPositive: totalCost === 0, text: "" }}
          icon={DollarSign}
          colorVariant="rose"
        />
        <StatCard
          title="CAPA Execution"
          value={`${capaPct}%`}
          unit="Covered"
          trend={{ value: `${solutions.length} Solutions verified`, isPositive: true, text: "" }}
          icon={CheckCircle2}
          colorVariant="emerald"
        />
      </div>

      {/* Repeat Failure Alerts Cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px", width: "100%" }}>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)" }}>
          Identified Chronic Repeat Defect Patterns
        </h3>

        {repeatFailures.length === 0 ? (
          <Card style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
            Reliability information will appear when sufficient machine history is available.
          </Card>
        ) : (
          repeatFailures.map((rep) => (
          <Card
            key={rep.id}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              borderLeft: "4px solid #DC2626",
              padding: "18px",
              boxSizing: "border-box"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ padding: "8px", borderRadius: "8px", backgroundColor: "rgba(220, 38, 38, 0.1)", color: "#DC2626" }}>
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 800, fontSize: "15px", color: "var(--text-primary)" }}>
                      {rep.assetName} ({rep.assetId})
                    </span>
                    <Badge variant="rose">{rep.failureCode}</Badge>
                    <span style={{ fontSize: "11px", color: "#DC2626", fontWeight: 800, fontFamily: "var(--font-mono)" }}>
                      {rep.occurrencesCount ?? 0} RECURRENCES (90 DAYS)
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    {getFailureMode(rep)}
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleStartRCA(rep.assetId, rep.failureCode)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: 700,
                  background: "linear-gradient(180deg, #E2B670 0%, #C89547 100%)",
                  color: "#261603",
                  border: "1px solid #E8C182",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <span>Initiate 8D / 5-Why RCA</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                gap: "10px",
                padding: "12px",
                backgroundColor: "var(--bg-card-subtle)",
                borderRadius: "8px",
                border: "1px solid var(--border-subtle)",
                fontSize: "12px"
              }}
            >
              <div>
                <span style={{ color: "var(--text-muted)" }}>Total Downtime: </span>
                <strong style={{ color: "#DC2626" }}>{getDowntime(rep)} hours</strong>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>Financial Loss: </span>
                <strong style={{ color: "#DC2626" }}>${getCost(rep).toLocaleString()} USD</strong>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>Suspected Root Cause: </span>
                <strong style={{ color: "var(--text-primary)" }}>{getRootCause(rep)}</strong>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>Proposed Action: </span>
                <strong style={{ color: "#059669" }}>{getAction(rep)}</strong>
              </div>
            </div>
          </Card>
        )))}
      </div>
    </div>
  );
}
