import React, { useState, useEffect } from "react";
import {
  DollarSign,
  TrendingDown,
  TrendingUp,
  Sparkles,
  PieChart,
  Download,
  AlertCircle,
  CheckCircle2,
  Info
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { useApp } from "../../context/AppContext";
import executiveService from "../../services/executiveService";
import { NO_DATA_LABEL, formatCurrency, formatPercent, isMissingMetric } from "../../utils/metricFormat";

const EMPTY_COSTING_DATA = {
  batchCostSummary: {
    batchId: "—",
    productName: "No Batch Selected",
    totalBatchCostUSD: null,
    costPerUnitUSD: null,
    varianceUSD: null,
    variancePercentage: null,
    materialCostUSD: null,
    wasteCostUSD: null,
    costBreakdown: [],
    aiCostOptimizations: [],
  },
  costBreakdown: [],
};

export function CostingAnalytics() {
  const { addToast } = useApp();
  const [costData, setCostData] = useState(EMPTY_COSTING_DATA);
  const summary = costData.batchCostSummary;

  useEffect(() => {
    executiveService
      .getManufacturingCost?.()
      .then((res) => {
        if (res && typeof res === "object") {
          setCostData((prev) => ({
            batchCostSummary: res.batchCostSummary || prev.batchCostSummary,
            costBreakdown: Array.isArray(res.costBreakdown) ? res.costBreakdown : prev.costBreakdown,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const getTagBadge = (tag) => {
    switch (tag) {
      case "FACT":
        return <Badge variant="emerald">FACT (Direct Invoice / Scan)</Badge>;
      case "CALCULATION":
        return <Badge variant="cyan">CALCULATED (Deterministic)</Badge>;
      case "ESTIMATE":
        return <Badge variant="amber">ESTIMATE (Standard Allocation)</Badge>;
      case "AI_RECOMMENDATION":
        return <Badge variant="purple">AI RECOMMENDATION</Badge>;
      default:
        return null;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Activity-Based Manufacturing Costing & Variance
            </h1>
            <Badge variant="cyan">ERP Ledger Reconciliation</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Standard vs actual cost accounting across materials, direct labour, machine kilowatt duty, downtime loss, and scrap waste.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Button variant="secondary" icon={Download} onClick={() => addToast("Exporting Cost Variance Audit Ledger (CSV/Excel)...")}>
            Export Cost Model
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div className="grid-4">
        <StatCard
          title="Actual Cost Per Unit"
          value={formatCurrency(summary.costPerUnitUSD, 2)}
          unit={isMissingMetric(summary.costPerUnitUSD) ? "" : "/ unit"}
          trend={{ value: isMissingMetric(summary.varianceUSD) ? NO_DATA_LABEL : formatCurrency(summary.varianceUSD, 2), isPositive: (summary.varianceUSD ?? 0) <= 0, text: isMissingMetric(summary.varianceUSD) ? "" : "vs budget" }}
          icon={DollarSign}
          colorVariant="blue"
        />
        <StatCard
          title="Total Batch Actual Spend"
          value={formatCurrency(summary.totalBatchCostUSD, 2)}
          unit={isMissingMetric(summary.totalBatchCostUSD) ? "" : "USD"}
          trend={{ value: isMissingMetric(summary.variancePercentage) ? NO_DATA_LABEL : `${formatPercent(summary.variancePercentage)} Variance`, isPositive: (summary.variancePercentage ?? 0) <= 0, text: isMissingMetric(summary.variancePercentage) ? "" : "absorbed" }}
          icon={TrendingDown}
          colorVariant="amber"
        />
        <StatCard
          title="Raw & Packaging Material"
          value={formatCurrency(summary.materialCostUSD, 2)}
          unit={isMissingMetric(summary.materialCostUSD) ? "" : "USD"}
          trend={{ value: isMissingMetric(summary.materialCostUSD) ? NO_DATA_LABEL : "ERP Invoices", isPositive: true, text: isMissingMetric(summary.materialCostUSD) ? "" : "material" }}
          icon={CheckCircle2}
          colorVariant="emerald"
        />
        <StatCard
          title="Downtime & Scrap Waste"
          value={formatCurrency(summary.wasteCostUSD, 2)}
          unit={isMissingMetric(summary.wasteCostUSD) ? "" : "absorbed"}
          trend={{ value: isMissingMetric(summary.wasteCostUSD) ? NO_DATA_LABEL : "Recorded waste", isPositive: (summary.wasteCostUSD ?? 0) <= 0, text: isMissingMetric(summary.wasteCostUSD) ? "" : "waste impact" }}
          icon={AlertCircle}
          colorVariant="rose"
        />
      </div>

      {/* Tagged Cost Breakdown Table */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
              Detailed Batch Cost Breakdown by Category
            </h3>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Batch ID: <strong style={{ color: "#38BDF8" }}>{summary.batchId}</strong> ({summary.productName})
            </p>
          </div>
          <Badge variant="cyan">Standard Absorption Model</Badge>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Cost Category</th>
                <th>Source Classification</th>
                <th>Actual Cost (USD)</th>
                <th>Budget Cost (USD)</th>
                <th>Variance Gap</th>
                <th>Accounting Basis / Telemetry Source</th>
              </tr>
            </thead>
            <tbody>
              {(summary.costBreakdown || []).length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)" }}>
                    No batch cost records recorded yet. Manufacturing costs will calculate automatically upon batch logging.
                  </td>
                </tr>
              ) : (
                summary.costBreakdown.map((row, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 700, color: "#FFFFFF" }}>{row.category}</td>
                    <td>{getTagBadge(row.tag)}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                      ${(row.actualCostUSD || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
                      ${(row.budgetCostUSD || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      <Badge variant={row.varianceUSD <= 0 ? "emerald" : "rose"}>
                        {row.varianceUSD > 0 ? `+$${row.varianceUSD.toFixed(2)}` : `$${row.varianceUSD.toFixed(2)}`} ({row.variancePercent}%)
                      </Badge>
                    </td>
                    <td style={{ fontSize: "12px", color: "var(--text-muted)" }}>{row.notes}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* AI Cost Reduction Opportunities */}
      <Card style={{ borderLeft: "4px solid #A855F7" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
          <Sparkles size={20} color="#A855F7" />
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
            AI Predictive Cost Reduction Insights
          </h3>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {(summary.aiCostOptimizations || []).length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", padding: "12px 0" }}>
              No cost anomalies detected. AI optimization suggestions will appear when variance thresholds are exceeded.
            </p>
          ) : (
            summary.aiCostOptimizations.map((opt, i) => (
            <div
              key={i}
              style={{
                padding: "14px 16px",
                borderRadius: "10px",
                backgroundColor: "var(--bg-card-subtle)",
                border: "1px solid var(--border-subtle)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px"
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {opt.insight}
                  </h4>
                  {getTagBadge(opt.tag)}
                </div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                  {opt.reason} • Confidence: <strong style={{ color: "#38BDF8" }}>{opt.confidence}</strong>
                </p>
                <div style={{ fontSize: "12px", color: "#34D399", fontWeight: 600, marginTop: "4px" }}>
                  Action: {opt.recommendedAction}
                </div>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => addToast("Applied AI Cost Optimization to APS master scheduling recipe.")}
              >
                Apply Optimization
              </Button>
            </div>
          )))}
        </div>
      </Card>
    </div>
  );
}
