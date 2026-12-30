import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Gauge,
  TrendingUp,
  Activity,
  ShieldCheck,
  Download
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { AreaChart } from "../../components/charts/AreaChart";
import { BarChart } from "../../components/charts/BarChart";
import { useApp } from "../../context/AppContext";
import productionService from "../../services/productionService";
import { NO_DATA_LABEL, formatPercent, isMissingMetric } from "../../utils/metricFormat";

export function OEEPage() {
  const { addToast } = useApp();
  const navigate = useNavigate();
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const [oeeData, setOeeData] = useState(null);
  const [lossViewMode, setLossViewMode] = useState("bars"); // "bars" | "list"

  useEffect(() => {
    let mounted = true;
    productionService
      .getOEE()
      .then((res) => {
        if (!mounted) return;
        const payload = res?.data !== undefined ? res.data : res;
        setOeeData(payload);
      })
      .catch((err) => console.warn("OEE load:", err.message));
    return () => {
      mounted = false;
    };
  }, []);

  const lineOEE = oeeData?.lineMatrix?.length ? oeeData.lineMatrix : [];

  const rawLosses = oeeData?.sixBigLosses?.length ? oeeData.sixBigLosses : [];

  const categoryColors = {
    "Availability Loss": "#EF4444",
    "Performance Loss": "#F59E0B",
    "Quality Loss": "#8B5CF6"
  };

  const sixBigLosses = rawLosses.map((l) => ({
    ...l,
    actual: l.value,
    color: categoryColors[l.category] || "#DC2626"
  }));

  const totalLoss = sixBigLosses.reduce((acc, curr) => acc + (curr.value || 0), 0).toFixed(1);

  const hourlyTrend = oeeData?.hourlyTrend?.length ? oeeData.hourlyTrend : [];

  const handleExportCSV = () => {
    const headers = "Line,OEE %,Availability %,Performance %,Quality %,Status\n";
    const rows = lineOEE
      .map((l) => `"${l.line}",${l.oee},${l.avail},${l.perf},${l.qual},"${l.status}"`)
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Plant_OEE_Performance_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("OEE performance metrics exported to CSV.", "info");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Machine Efficiency
            </h1>
            <Badge variant="emerald">Target: 85%+</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
        </div>
      </div>

      {oeeData?.dataIssue && (
        <div role="alert" style={{ padding: "10px 14px", borderRadius: "8px", background: "rgba(245, 158, 11, 0.12)", border: "1px solid rgba(245, 158, 11, 0.4)", color: "var(--text-primary)", fontSize: "13px" }}>
          OEE not shown — data needs checking: {oeeData?.dataIssue}
        </div>
      )}

      {/* 4 OEE Factor KPI Tickers - 2x2 on mobile, 4 on desktop */}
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
          title="Overall Efficiency"
          value={formatPercent(oeeData?.overallOEE)}
          unit={isMissingMetric(oeeData?.overallOEE) ? "" : "Overall"}
          trend={{ value: !isMissingMetric(oeeData?.overallOEE) ? "Live plant efficiency" : NO_DATA_LABEL, isPositive: true, text: "" }}
          icon={Gauge}
          colorVariant="emerald"
          onClick={scrollToTable}
        />
        <StatCard
          title="Machine Uptime"
          value={formatPercent(oeeData?.availability)}
          unit={isMissingMetric(oeeData?.availability) ? "" : "Running Time"}
          trend={{ value: lineOEE[0]?.lineName || lineOEE[0]?.line ? `Line: ${lineOEE[0].lineName || lineOEE[0].line}` : NO_DATA_LABEL, isPositive: (oeeData?.availability ?? 0) > 0, text: "" }}
          icon={Activity}
          colorVariant="cyan"
          onClick={() => navigate("/production/downtime-loss")}
        />
        <StatCard
          title="Production Speed"
          value={formatPercent(oeeData?.performance)}
          unit={isMissingMetric(oeeData?.performance) ? "" : "Speed"}
          trend={{ value: "Target vs Actual speed", isPositive: true, text: "" }}
          icon={TrendingUp}
          colorVariant="cyan"
          onClick={() => navigate("/production")}
        />
        <StatCard
          title="Good Quality Output"
          value={formatPercent(oeeData?.qualityRate)}
          unit={isMissingMetric(oeeData?.qualityRate) ? "" : "Pass Rate"}
          trend={{ value: "Scrap & Rejects tracking", isPositive: true, text: "" }}
          icon={ShieldCheck}
          colorVariant="emerald"
          onClick={() => navigate("/quality/ccp-checks")}
        />
      </div>

      {/* Main Grid: Line-by-Line Breakdown & Six Big Losses */}
      <div ref={tableRef} className="grid-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "20px", width: "100%", minWidth: 0, scrollMarginTop: "16px" }}>
        {/* Line by Line OEE Table */}
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                Line-by-Line Efficiency
              </h3>
              <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                Live telemetry from Master Lines
              </div>
            </div>
            <Badge variant="cyan">{lineOEE.length} Active Lines</Badge>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "min(100%, 480px)" }}>
              <thead>
                <tr>
                  <th>Production Line</th>
                  <th>OEE</th>
                  <th>Avail</th>
                  <th>Perf</th>
                  <th>Qual</th>
                </tr>
              </thead>
              <tbody>
                {lineOEE.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: "24px", color: "var(--text-muted)" }}>
                      {NO_DATA_LABEL}
                    </td>
                  </tr>
                ) : lineOEE.map((l, idx) => {
                  const oeeVal = l.oee;
                  const availVal = l.availability ?? l.avail;
                  const perfVal = l.performance ?? l.perf;
                  const qualVal = l.quality ?? l.qual;
                  return (
                    <tr key={l.lineId || l.id || idx}>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{l.lineName || l.line || NO_DATA_LABEL}</div>
                        <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>Status: {l.status || NO_DATA_LABEL}</div>
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)", fontWeight: 800, color: isMissingMetric(oeeVal) ? "var(--text-muted)" : oeeVal >= 85 ? "#059669" : "#D97706", fontSize: "14px" }}>
                        {formatPercent(oeeVal)}
                      </td>
                      <td style={{ fontFamily: "var(--font-mono)", fontSize: "12px" }}>{formatPercent(availVal)}</td>
                      <td style={{ fontFamily: "var(--font-mono)", fontSize: "12px" }}>{formatPercent(perfVal)}</td>
                      <td style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: isMissingMetric(qualVal) ? "var(--text-muted)" : "#059669" }}>{formatPercent(qualVal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Six Big Losses Pareto Chart / Breakdown */}
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                Six Big Losses Impact (% of Production)
              </h3>
              <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                TPM Breakdown: Availability, Speed & Quality
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{ display: "flex", backgroundColor: "var(--bg-muted)", borderRadius: "6px", padding: "2px", border: "1px solid var(--border-subtle)" }}>
                <button
                  type="button"
                  onClick={() => setLossViewMode("bars")}
                  style={{
                    border: "none",
                    background: lossViewMode === "bars" ? "var(--bg-surface)" : "transparent",
                    color: lossViewMode === "bars" ? "var(--text-primary)" : "var(--text-muted)",
                    padding: "3px 8px",
                    borderRadius: "4px",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                    boxShadow: lossViewMode === "bars" ? "0 1px 2px rgba(0,0,0,0.08)" : "none"
                  }}
                >
                  Bars
                </button>
                <button
                  type="button"
                  onClick={() => setLossViewMode("list")}
                  style={{
                    border: "none",
                    background: lossViewMode === "list" ? "var(--bg-surface)" : "transparent",
                    color: lossViewMode === "list" ? "var(--text-primary)" : "var(--text-muted)",
                    padding: "3px 8px",
                    borderRadius: "4px",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                    boxShadow: lossViewMode === "list" ? "0 1px 2px rgba(0,0,0,0.08)" : "none"
                  }}
                >
                  List
                </button>
              </div>
              <Badge variant="rose">Loss: {totalLoss}%</Badge>
            </div>
          </div>

          {lossViewMode === "bars" ? (
            <div style={{ width: "100%" }}>
              <BarChart
                data={sixBigLosses}
                height={190}
                unit="%"
                showLegend={false}
                actualLabel="Loss"
              />
              <div style={{ display: "flex", justifyContent: "center", gap: "14px", marginTop: "12px", fontSize: "11px", color: "var(--text-secondary)", flexWrap: "wrap" }}>
                <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "2px", backgroundColor: "#EF4444" }} />
                  Availability ({sixBigLosses.filter(l => l.category === "Availability Loss").reduce((a, c) => a + (c.value || 0), 0).toFixed(1)}%)
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "2px", backgroundColor: "#F59E0B" }} />
                  Performance ({sixBigLosses.filter(l => l.category === "Performance Loss").reduce((a, c) => a + (c.value || 0), 0).toFixed(1)}%)
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "2px", backgroundColor: "#8B5CF6" }} />
                  Quality ({sixBigLosses.filter(l => l.category === "Quality Loss").reduce((a, c) => a + (c.value || 0), 0).toFixed(1)}%)
                </span>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
              {sixBigLosses.map((l, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                    padding: "6px 8px",
                    borderRadius: "6px",
                    backgroundColor: "var(--bg-muted)",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px" , flexWrap: "wrap", gap: "10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: l.color }} />
                      <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{l.label}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {l.durationMins && (
                        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{l.durationMins} min</span>
                      )}
                      <span style={{ fontWeight: 800, fontFamily: "var(--font-mono)", color: l.color }}>
                        {l.value}%
                      </span>
                    </div>
                  </div>
                  <div style={{ width: "100%", height: "4px", backgroundColor: "rgba(0,0,0,0.06)", borderRadius: "2px", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${Math.min((l.value / 6) * 100, 100)}%`,
                        height: "100%",
                        backgroundColor: l.color,
                        borderRadius: "2px"
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Hourly OEE Trend */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
            24-Hour Rolling OEE Trend Curve
          </h3>
          <Badge variant="emerald">UCL: 92%</Badge>
        </div>

        <AreaChart
          data={hourlyTrend}
          height={200}
          color="#059669"
          unit="%"
        />
      </Card>
    </div>
  );
}
