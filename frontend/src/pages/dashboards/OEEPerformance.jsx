import React, { useMemo, useState } from "react";
import {
  Gauge,
  Download,
  CheckCircle2,
  Clock,
  Zap,
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { OEEGauges } from "../../components/charts/OEEGauges";
import { AreaChart } from "../../components/charts/AreaChart";
import { ParetoChart } from "../../components/charts/ParetoChart";
import { useApp } from "../../context/AppContext";
import { useMasterData } from "../../context/MasterDataContext";
import productionService from "../../services/productionService";
import { NO_DATA_LABEL, formatPercent } from "../../utils/metricFormat";

function toNum(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function fmtStat(val) {
  const n = toNum(val);
  return n === null ? NO_DATA_LABEL : n.toFixed(1);
}

function fmtPctCell(val) {
  return formatPercent(val, 1);
}

export function OEEPerformance() {
  const { addToast, selectedPlant } = useApp();
  const { lines = [] } = useMasterData();
  const [selectedLine, setSelectedLine] = useState("all");
  const [selectedPeriod, setSelectedPeriod] = useState("daily"); // daily, weekly, monthly
  const [liveOeeData, setLiveOeeData] = useState(null);

  React.useEffect(() => {
    let isMounted = true;
    async function loadOee() {
      try {
        const res = await productionService.getOEE(selectedPlant?.id || "", selectedPeriod);
        if (isMounted) {
          setLiveOeeData(res?.data || null);
        }
      } catch (err) {
        if (isMounted) setLiveOeeData(null);
        console.warn("Failed to load OEE data:", err.message);
      }
    }
    loadOee();
    return () => { isMounted = false; };
  }, [selectedPlant, selectedPeriod]);

  const apiLineMatrix = Array.isArray(liveOeeData?.lineMatrix) ? liveOeeData.lineMatrix : [];

  // Combine tenant master lines with API lineMatrix rows
  const combinedLineRows = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    const rows = [];

    lines.forEach((l) => {
      const id = l.id || l.lineId || "";
      const name = l.name || l.lineCode || String(id || "Unnamed Line");
      const entry = {
        key: String(id || name),
        lineId: id,
        lineName: name,
        department: l.department || l.area || "—",
        status: l.status || "—",
        availability: null,
        performance: null,
        quality: null,
        oee: null,
        produced: null,
        scrap: null,
      };
      rows.push(entry);
      if (id) byId.set(String(id), entry);
      byName.set(String(name).trim().toLowerCase(), entry);
    });

    apiLineMatrix.forEach((m) => {
      const match =
        (m.lineId && byId.get(String(m.lineId))) ||
        (m.lineName && byName.get(String(m.lineName).trim().toLowerCase()));
      if (match) {
        match.availability = toNum(m.availability);
        match.performance = toNum(m.performance);
        match.quality = toNum(m.quality);
        match.oee = toNum(m.oee);
        match.produced = toNum(m.produced);
        match.scrap = toNum(m.scrap);
      } else {
        rows.push({
          key: String(m.lineId || m.lineName || rows.length),
          lineId: m.lineId || "",
          lineName: m.lineName || "Unnamed Line",
          department: "—",
          status: "—",
          availability: toNum(m.availability),
          performance: toNum(m.performance),
          quality: toNum(m.quality),
          oee: toNum(m.oee),
          produced: toNum(m.produced),
          scrap: toNum(m.scrap),
        });
      }
    });

    return rows;
  }, [lines, apiLineMatrix]);

  const activeLineRow =
    selectedLine === "all"
      ? null
      : combinedLineRows.find(
          (r) => String(r.lineId) === String(selectedLine) || String(r.lineName) === String(selectedLine)
        ) || null;

  const displayMetrics = activeLineRow
    ? {
        oee: activeLineRow.oee,
        availability: activeLineRow.availability,
        performance: activeLineRow.performance,
        quality: activeLineRow.quality,
      }
    : {
        oee: toNum(liveOeeData?.overallOEE),
        availability: toNum(liveOeeData?.availability),
        performance: toNum(liveOeeData?.performance),
        quality: toNum(liveOeeData?.qualityRate),
      };

  const hasAnyOeeMetric =
    displayMetrics.oee !== null ||
    displayMetrics.availability !== null ||
    displayMetrics.performance !== null ||
    displayMetrics.quality !== null;

  const lossRows = Array.isArray(liveOeeData?.sixBigLosses) ? liveOeeData.sixBigLosses : [];
  const totalLossMinutes = Number(
    lossRows.reduce((sum, l) => sum + (toNum(l.minutes) || 0), 0).toFixed(1)
  );

  const paretoItems = useMemo(() => {
    const total = lossRows.reduce((sum, l) => sum + (toNum(l.minutes) || 0), 0);
    let cumulative = 0;
    return lossRows.map((l) => {
      const mins = toNum(l.minutes) || 0;
      cumulative += mins;
      return {
        label: l.reason || "Unclassified",
        count: mins,
        percentage: total > 0 ? Number(((cumulative / total) * 100).toFixed(1)) : 0,
      };
    });
  }, [lossRows]);

  const trendData = useMemo(() => {
    const raw = Array.isArray(liveOeeData?.hourlyTrend) ? liveOeeData.hourlyTrend : [];
    return raw.map((h) => ({
      label: h.hour || "",
      value: toNum(h.good) || 0,
    }));
  }, [liveOeeData]);

  const totalGoodUnits = trendData.reduce((sum, d) => sum + d.value, 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              OEE & Performance Analytics
            </h1>
            <Badge variant="cyan">TPM Standard</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Overall Equipment Effectiveness breakdown, recorded downtime losses, and rate attainment.
          </p>
        </div>

        {/* Global Filter Bar */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <select
            className="form-select"
            aria-label="Filter OEE by production line"
            style={{ width: "auto", height: "36px", fontSize: "12px" }}
            value={selectedLine}
            onChange={(e) => {
              setSelectedLine(e.target.value);
              const label = e.target.selectedOptions?.[0]?.text || e.target.value;
              addToast(`Filtered OEE by line: ${label}`);
            }}
          >
            <option value="all">All Manufacturing Lines</option>
            {combinedLineRows.map((row) => (
              <option key={row.key} value={row.lineId || row.lineName}>
                {row.lineName}
              </option>
            ))}
          </select>

          <div style={{ display: "flex", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--border-subtle)", padding: "2px" }}>
            {["daily", "weekly", "monthly"].map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={selectedPeriod === p}
                onClick={() => setSelectedPeriod(p)}
                style={{
                  padding: "5px 12px",
                  fontSize: "12px",
                  fontWeight: selectedPeriod === p ? 700 : 500,
                  color: selectedPeriod === p ? "#FFFFFF" : "var(--text-secondary)",
                  backgroundColor: selectedPeriod === p ? "#0284C7" : "transparent",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  textTransform: "capitalize",
                  transition: "all 0.15s ease"
                }}
              >
                {p}
              </button>
            ))}
          </div>

          <Button
            variant="secondary"
            icon={Download}
            onClick={() => addToast("Exporting OEE Detailed Waterfall Report (PDF/Excel)...")}
          >
            Export Report
          </Button>
        </div>
      </div>

      {/* Top Level Metric Cards */}
      <div className="grid-4">
        <StatCard
          title="Overall OEE"
          value={fmtStat(displayMetrics.oee)}
          unit={displayMetrics.oee !== null ? "%" : ""}
          trend={
            displayMetrics.oee !== null
              ? { value: displayMetrics.oee >= 85 ? "World Class" : "Below 85%", isPositive: displayMetrics.oee >= 85, text: "vs 85% benchmark" }
              : { value: "No data", isPositive: true, text: "recorded yet" }
          }
          icon={Gauge}
          colorVariant="cyan"
        />
        <StatCard
          title="Availability (A)"
          value={fmtStat(displayMetrics.availability)}
          unit={displayMetrics.availability !== null ? "%" : ""}
          trend={
            displayMetrics.availability !== null
              ? { value: `${liveOeeData?.downtimeMinutes ?? 0}m down`, isPositive: (liveOeeData?.downtimeMinutes ?? 0) === 0, text: "in period" }
              : { value: "No data", isPositive: true, text: "recorded yet" }
          }
          icon={Clock}
          colorVariant="amber"
        />
        <StatCard
          title="Performance (P)"
          value={fmtStat(displayMetrics.performance)}
          unit={displayMetrics.performance !== null ? "%" : ""}
          trend={
            displayMetrics.performance !== null
              ? { value: `${liveOeeData?.runMinutes ?? 0}m run`, isPositive: displayMetrics.performance >= 85, text: "in period" }
              : { value: "No data", isPositive: true, text: "recorded yet" }
          }
          icon={Zap}
          colorVariant="blue"
        />
        <StatCard
          title="Quality Rate (Q)"
          value={fmtStat(displayMetrics.quality)}
          unit={displayMetrics.quality !== null ? "%" : ""}
          trend={
            displayMetrics.quality !== null
              ? { value: "First pass", isPositive: displayMetrics.quality >= 95, text: "recorded yield" }
              : { value: "No data", isPositive: true, text: "recorded yet" }
          }
          icon={CheckCircle2}
          colorVariant="emerald"
        />
      </div>

      {liveOeeData?.dataIssue && (
        <div role="alert" style={{ padding: "10px 14px", borderRadius: "8px", background: "rgba(245, 158, 11, 0.12)", border: "1px solid rgba(245, 158, 11, 0.4)", color: "var(--text-primary)", fontSize: "13px" }}>
          OEE not shown — data needs checking: {liveOeeData?.dataIssue}
        </div>
      )}

      {/* Gauges & Historical Trend Area Chart */}
      <div className="grid-2">
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                OEE Component Deconstruction
              </h3>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Formula: OEE = Availability × Performance × Quality
              </p>
            </div>
            <Badge variant={displayMetrics.oee === null ? "slate" : displayMetrics.oee >= 85 ? "emerald" : "amber"}>
              {displayMetrics.oee === null ? "No Data" : displayMetrics.oee >= 85 ? "World Class Tier" : "Below Target"}
            </Badge>
          </div>

          {hasAnyOeeMetric ? (
            <OEEGauges
              oee={displayMetrics.oee}
              availability={displayMetrics.availability}
              performance={displayMetrics.performance}
              quality={displayMetrics.quality}
            />
          ) : (
            <div role="img" aria-label="OEE chart, no data recorded yet" style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
              <div>No OEE data recorded yet</div>
              {liveOeeData?.note && (
                <div style={{ fontSize: "12px", marginTop: "6px" }}>{liveOeeData.note}</div>
              )}
            </div>
          )}
        </Card>

        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                Hourly Good Output Trend
              </h3>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Recorded from shift production logs
              </p>
            </div>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "13px", color: trendData.length > 0 ? "#38BDF8" : "var(--text-muted)", fontWeight: 700 }}>
              {trendData.length > 0 ? `Total: ${totalGoodUnits.toLocaleString()} units` : NO_DATA_LABEL}
            </span>
          </div>

          {trendData.length >= 2 ? (
            <AreaChart data={trendData} height={200} color="#38BDF8" unit=" units" />
          ) : (
            <div role="img" aria-label="Hourly good output trend chart, no data recorded yet" style={{ height: "200px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "13px" }}>
              No OEE data recorded yet
            </div>
          )}
        </Card>
      </div>

      {/* Recorded Downtime Losses & Pareto */}
      <div className="grid-2">
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                Recorded Downtime Losses
              </h3>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Downtime duration grouped by recorded reason
              </p>
            </div>
            <Badge variant={totalLossMinutes > 0 ? "rose" : "slate"}>Total Loss: {totalLossMinutes} mins</Badge>
          </div>

          {lossRows.length === 0 ? (
            <div style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
              No OEE data recorded yet
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {lossRows.map((loss, i) => (
                <div
                  key={i}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between"
                  }}
                >
                  <div>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)" }}>
                      {loss.reason || "Unclassified"}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                      {loss.events ?? 0} event{(loss.events ?? 0) === 1 ? "" : "s"}
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: "13px", fontWeight: 700, color: "#EF4444" }}>
                      {toNum(loss.minutes) ?? 0} mins
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Pareto Downtime Breakdown */}
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                Loss Pareto 80/20 Distribution
              </h3>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Root cause loss categories ranked by recorded downtime minutes
              </p>
            </div>
            <Badge variant="amber">Pareto Priority</Badge>
          </div>

          <ParetoChart items={paretoItems} height={200} />
        </Card>
      </div>

      {/* Line-by-Line OEE Comparison Grid */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
              Plant Line Performance Matrix
            </h3>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Cross-line performance from recorded production orders and output logs
            </p>
          </div>
        </div>

        {combinedLineRows.length === 0 ? (
          <div style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
            No OEE data recorded yet
          </div>
        ) : (
          <div className="data-table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Production Line</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Availability (A)</th>
                  <th>Performance (P)</th>
                  <th>Quality (Q)</th>
                  <th>Overall OEE</th>
                  <th>Recorded Output</th>
                </tr>
              </thead>
              <tbody>
                {combinedLineRows.map((row) => (
                  <tr key={row.key}>
                    <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{row.lineName}</td>
                    <td>{row.department}</td>
                    <td>
                      {row.status && row.status !== "—" ? (
                        <Badge variant="slate">{row.status}</Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{fmtPctCell(row.availability)}</td>
                    <td>{fmtPctCell(row.performance)}</td>
                    <td>{fmtPctCell(row.quality)}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: row.oee === null ? "var(--text-muted)" : row.oee >= 85 ? "#10B981" : "#38BDF8" }}>
                      {fmtPctCell(row.oee)}
                    </td>
                    <td>
                      {row.produced !== null
                        ? `${row.produced.toLocaleString()} good / ${(row.scrap ?? 0).toLocaleString()} scrap`
                        : NO_DATA_LABEL}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!liveOeeData && (
              <div style={{ padding: "12px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "12px" }}>
                No OEE data recorded yet
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
