import React, { useState, useEffect } from "react";
import { TrendingUp, RefreshCw, Loader2, Play, CheckCircle2 } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { Modal } from "../../../components/common/Modal";
import { useApp } from "../../../context/AppContext";
import { useRole } from "../../../context/RoleContext";
import { executiveService } from "../../../services/executiveService";
import { NO_DATA_LABEL, formatPercent, formatProjectionNote, isMissingMetric } from "../../../utils/metricFormat";

export function Trends() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  // Pre-fill sign-off fields with the signed-in person, never a placeholder name.
  const signedInName = currentRole?.user?.name || "";
  const [runningSim, setRunningSim] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSimModalOpen, setIsSimModalOpen] = useState(false);

  const [oeeTrend, setOeeTrend] = useState(null);
  const [costVarianceTrend, setCostVarianceTrend] = useState(null);
  const [demandGrowthTrend, setDemandGrowthTrend] = useState(null);
  const [trendItems, setTrendItems] = useState([]);
  const [projectionMeta, setProjectionMeta] = useState(null);
  const [simActiveBanner, setSimActiveBanner] = useState(null);
  const [simErrors, setSimErrors] = useState({});

  const DEFAULT_SIM_HORIZON = "30 Days Operational Forecast";
  const DEFAULT_SIM_SCENARIO = "Baseline Optimal Run (Continuous Pacing)";
  const DEFAULT_SIM_METRICS = { batchCost: true, fpy: true, utility: true, oee: true };

  // Form State for Trend Simulation Modal
  const [simHorizon, setSimHorizon] = useState(DEFAULT_SIM_HORIZON);
  const [simScenario, setSimScenario] = useState(DEFAULT_SIM_SCENARIO);
  const [simLead, setSimLead] = useState(signedInName);
  const [simMetrics, setSimMetrics] = useState(DEFAULT_SIM_METRICS);
  const [simDirectives, setSimDirectives] = useState("");

  const resetSimForm = () => {
    setSimHorizon(DEFAULT_SIM_HORIZON);
    setSimScenario(DEFAULT_SIM_SCENARIO);
    setSimLead(signedInName);
    setSimMetrics({ ...DEFAULT_SIM_METRICS });
    setSimDirectives("");
    setSimErrors({});
  };

  const closeSimModal = () => {
    setIsSimModalOpen(false);
    resetSimForm();
  };

  const fetchTrendsData = async () => {
    try {
      setLoading(true);
      const res = await executiveService.getBusinessTrends();
      const data = res?.data || res;
      if (data) {
        setOeeTrend(isMissingMetric(data.oeeTrend30d) ? null : data.oeeTrend30d);
        setCostVarianceTrend(isMissingMetric(data.costVarianceTrend) ? null : data.costVarianceTrend);
        setDemandGrowthTrend(isMissingMetric(data.demandGrowthTrend) ? null : data.demandGrowthTrend);
        setTrendItems(Array.isArray(data.trends) ? data.trends : []);
        setProjectionMeta(data.projectionMeta || null);
      }
    } catch (err) {
      console.error("Error loading trends data:", err);
      addToast("Failed to load trends telemetry", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrendsData();
  }, []);

  const handleToggleMetric = (key) => {
    setSimMetrics(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenSimModal = () => {
    setIsSimModalOpen(true);
  };

  const handleConfirmSimulation = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const nextErrors = {};
    if (!simLead.trim()) {
      nextErrors.simLead = "Simulation Analyst name is required.";
    }
    if (simDirectives && !simDirectives.trim()) {
      nextErrors.simDirectives = "Directives cannot be whitespace only.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setSimErrors(nextErrors);
      addToast(Object.values(nextErrors)[0], "error");
      return;
    }
    setSimErrors({});

    try {
      setRunningSim(true);
      const payload = {
        horizon: simHorizon,
        scenario: simScenario,
        lead: simLead.trim(),
        metrics: simMetrics,
        directives: simDirectives.trim(),
        timestamp: new Date().toISOString()
      };

      const res = await executiveService.simulateBusinessTrends(payload);
      const data = res.data || res;

      setSimActiveBanner({
        scenario: simScenario,
        horizon: simHorizon,
        lead: simLead.trim(),
        timestamp: "Just Now"
      });

      addToast(
        data?.message || `Predictive trends simulation executed by ${simLead.trim()}! Forecast models updated.`,
        "success"
      );
      closeSimModal();
    } catch (err) {
      console.error("Error running simulation:", err);
      addToast(err?.response?.data?.message || err?.message || "Failed to run predictive trends simulation.", "error");
    } finally {
      setRunningSim(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Enterprise Trends & Forecasting
          </h1>
          {simActiveBanner && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", marginTop: "4px" }}>
              <Badge variant="emerald" style={{ fontSize: "11px", fontWeight: 700 }}>
                <CheckCircle2 size={12} /> Simulation Active: {simActiveBanner.scenario} ({simActiveBanner.timestamp})
              </Badge>
            </div>
          )}
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={handleOpenSimModal} disabled={runningSim}>
          Run Trend Simulation
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="OEE Trend (30D)" value={formatPercent(oeeTrend)} description={trendItems.length > 0 ? "30-day rolling movement" : NO_DATA_LABEL} icon={TrendingUp} color="#10B981" />
        <StatCard title="Cost Variance Trend" value={formatPercent(costVarianceTrend)} description="MTD movement" icon={TrendingUp} color="#10B981" />
        <StatCard title="Demand Growth Trend" value={formatPercent(demandGrowthTrend)} description="Inbound order growth" icon={TrendingUp} color="#38BDF8" />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>
            Predictive Operational Trends Mapping
          </h3>
          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            Projection basis: {formatProjectionNote(projectionMeta)}
          </span>
        </div>
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "30px" }}>
            <Loader2 className="animate-spin" size={24} style={{ color: "var(--color-primary)" }} />
          </div>
        ) : trendItems.length === 0 ? (
          <div style={{ padding: "20px", textAlign: "center", fontSize: "13px", color: "var(--text-muted)" }}>
            {NO_DATA_LABEL}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {trendItems.map((item, idx) => (
              <div key={idx} style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <div>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{item.metric || NO_DATA_LABEL}</span>
                  <div style={{ display: "flex", gap: "15px", marginTop: "4px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap" }}>
                    <span>Current: <strong style={{ fontFamily: "var(--font-mono)" }}>{isMissingMetric(item.current) ? NO_DATA_LABEL : item.current}</strong></span>
                    <span>Predicted (30D): <strong style={{ fontFamily: "var(--font-mono)" }}>{isMissingMetric(item.predicted30d) ? NO_DATA_LABEL : item.predicted30d}</strong></span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: item.impact === "Positive" ? "#10B981" : item.impact === "Negative" ? "#EF4444" : "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{isMissingMetric(item.change) ? NO_DATA_LABEL : item.change}</span>
                  <span style={{ fontSize: "12px", color: item.impact === "Positive" ? "#10B981" : item.impact === "Negative" ? "#EF4444" : "var(--text-muted)", fontWeight: 700 }}>{isMissingMetric(item.impact) ? NO_DATA_LABEL : item.impact}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Simulation Modal Form */}
      <Modal
        isOpen={isSimModalOpen}
        onClose={closeSimModal}
        title="Executive Trend & Forecasting Simulation"
        subtitle="Configure predictive operational assumptions, time horizons, and calculate forecast models."
        maxWidth="580px"
        footer={
          <>
            <Button variant="secondary" onClick={closeSimModal}>
              Cancel
            </Button>
            <Button variant="primary" icon={Play} onClick={handleConfirmSimulation} disabled={runningSim}>
              {runningSim ? "Simulating..." : "Run Simulation & Apply"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmSimulation} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
                Simulation Time Horizon *
              </label>
              <select
                value={simHorizon}
                onChange={(e) => setSimHorizon(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: "6px",
                  border: "1px solid var(--border-subtle)",
                  backgroundColor: "#FFFFFF",
                  fontSize: "12px",
                  color: "var(--text-primary)",
                  outline: "none"
                }}
              >
                <option value="30 Days Operational Forecast">30 Days Operational Forecast</option>
                <option value="60 Days Quarterly Ramp-Up">60 Days Quarterly Ramp-Up</option>
                <option value="90 Days Q4 Executive Outlook">90 Days Q4 Executive Outlook</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
                Operating Scenario *
              </label>
              <select
                value={simScenario}
                onChange={(e) => setSimScenario(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: "6px",
                  border: "1px solid var(--border-subtle)",
                  backgroundColor: "#FFFFFF",
                  fontSize: "12px",
                  color: "var(--text-primary)",
                  outline: "none"
                }}
              >
                <option value="Baseline Optimal Run (Continuous Pacing)">Baseline Optimal Run (Continuous Pacing)</option>
                <option value="Supply Chain Stress (+5% Raw Cost)">Supply Chain Stress (+5% Raw Cost)</option>
                <option value="Line 1 Speed Boost (+10% CPM)">Line 1 Speed Boost (+10% CPM)</option>
                <option value="Peak Shift Energy Tariff (+15% Electricity)">Peak Shift Energy Tariff (+15% Electricity)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="trends-sim-lead" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
              Simulation Analyst / Officer *
            </label>
            <input
              id="trends-sim-lead"
              type="text"
              value={simLead}
              onChange={(e) => {
                setSimLead(e.target.value);
                if (simErrors.simLead) setSimErrors((prev) => ({ ...prev, simLead: "" }));
              }}
              aria-required="true"
              aria-invalid={Boolean(simErrors.simLead)}
              aria-describedby={simErrors.simLead ? "trends-sim-lead-error" : undefined}
              required
              placeholder="Enter analyst name"
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "6px",
                border: simErrors.simLead ? "1px solid #DC2626" : "1px solid var(--border-subtle)",
                backgroundColor: "#FFFFFF",
                fontSize: "12px",
                color: "var(--text-primary)",
                outline: "none"
              }}
            />
            {simErrors.simLead && (
              <div id="trends-sim-lead-error" role="alert" style={{ fontSize: "11px", color: "#DC2626", marginTop: "4px", fontWeight: 600 }}>
                {simErrors.simLead}
              </div>
            )}
          </div>

          {/* Metric Checkboxes */}
          <div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>
              Metrics to Model & Forecast
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px" }}>
              {[
                { key: "batchCost", label: "Standard Batch Cost (-1.2% Target)" },
                { key: "fpy", label: "First Pass Yield (FPY +0.3%)" },
                { key: "utility", label: "Utility Cost / Batch (+3.5%)" },
                { key: "oee", label: "Plant-Wide OEE (+1.8% 30D)" }
              ].map((m) => (
                <label
                  key={m.key}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "12px",
                    color: "var(--text-secondary)",
                    padding: "8px 10px",
                    borderRadius: "6px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer"
                  }}
                >
                  <input
                    type="checkbox"
                    checked={simMetrics[m.key]}
                    onChange={() => handleToggleMetric(m.key)}
                    style={{ accentColor: "#B27E33" }}
                  />
                  {m.label}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="trends-sim-directives" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
              Simulation Directives & Assumptions
            </label>
            <textarea
              id="trends-sim-directives"
              rows={2}
              value={simDirectives}
              onChange={(e) => {
                setSimDirectives(e.target.value);
                if (simErrors.simDirectives) setSimErrors((prev) => ({ ...prev, simDirectives: "" }));
              }}
              aria-invalid={Boolean(simErrors.simDirectives)}
              aria-describedby={simErrors.simDirectives ? "trends-sim-directives-error" : undefined}
              placeholder="Enter simulation assumptions..."
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "6px",
                border: simErrors.simDirectives ? "1px solid #DC2626" : "1px solid var(--border-subtle)",
                backgroundColor: "#FFFFFF",
                fontSize: "12px",
                color: "var(--text-primary)",
                outline: "none",
                resize: "vertical"
              }}
            />
            {simErrors.simDirectives && (
              <div id="trends-sim-directives-error" role="alert" style={{ fontSize: "11px", color: "#DC2626", marginTop: "4px", fontWeight: 600 }}>
                {simErrors.simDirectives}
              </div>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}
