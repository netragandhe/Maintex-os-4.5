import React, { useState, useEffect } from "react";
import { usePlanning } from "../../context/PlanningContext";
import { useApp } from "../../context/AppContext";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { StatCard } from "../../components/common/StatCard";
import {
  FileSpreadsheet,
  Download,
  Printer,
  CheckCircle2,
  Calendar,
  Layers,
  TrendingUp,
  FileText
} from "lucide-react";

import planningService from "../../services/planningService";

export function PlanningReports() {
  const { demandOrders = [], forecasts = [], mrpCalculations = [], capacityCalculations = [] } = usePlanning();
  const { addToast } = useApp();

  const [downloadingId, setDownloadingId] = useState(null);
  const [reports, setReports] = useState([]);
  const [countMeta, setCountMeta] = useState(null);
  const [loadError, setLoadError] = useState("");

  const defaultReports = [
    {
      id: "RPT-MRP-01",
      title: "MRP Gross-to-Net Bill of Materials Explosion",
      description: "Full material requirement breakdown, safety buffers, and vendor shortage deficits.",
      category: "Material Planning",
      stage: "ALL",
      period: "14d",
      count: mrpCalculations.length,
      recordCount: `${mrpCalculations.length} SKUs`,
      type: "CSV / Excel"
    },
    {
      id: "RPT-APS-02",
      title: "APS Work Center Capacity Utilization Summary",
      description: "Line-by-line planned hours, remaining buffer time, and scheduled batch runs.",
      category: "Capacity & Scheduling",
      stage: "ALL",
      period: "14d",
      count: capacityCalculations.length,
      recordCount: `${capacityCalculations.length} Lines`,
      type: "CSV / PDF"
    },
    {
      id: "RPT-DMD-03",
      title: "Commercial Demand vs Forecast Variance Matrix",
      description: "Actual firm purchase orders reconciled against statistical baseline projections.",
      category: "Demand Management",
      stage: "OPEN_AND_TOTAL",
      period: "14d",
      count: demandOrders.length,
      recordCount: `${demandOrders.length} Orders`,
      type: "CSV / Excel"
    }
  ];

  useEffect(() => {
    const loadReports = async () => {
      try {
        const [repRes, dashRes] = await Promise.allSettled([
          planningService.getPlanningReports(),
          planningService.getDashboardSummary()
        ]);
        if (dashRes.status === "fulfilled" && dashRes.value?.countMeta) {
          setCountMeta(dashRes.value.countMeta);
        }
        if (repRes.status === "fulfilled") {
          const data = repRes.value?.data || repRes.value;
          if (Array.isArray(data?.reports) && data.reports.length > 0) {
            setReports(data.reports);
          } else {
            setReports([]);
          }
          setLoadError("");
        } else {
          setLoadError(repRes.reason?.message || "Failed to load planning reports.");
          setReports(defaultReports);
        }
      } catch (err) {
        console.warn("Planning reports API fallback:", err.message);
        setLoadError(err.message || "Failed to load planning reports.");
        setReports(defaultReports);
      }
    };
    loadReports();
  }, [mrpCalculations.length, capacityCalculations.length, demandOrders.length]);

  const reportList = reports.length > 0 ? reports : (loadError ? defaultReports : []);

  const handleDownloadReport = (rep) => {
    setDownloadingId(rep.id);
    addToast(`Compiling data for ${rep.title}...`, "info");

    setTimeout(() => {
      const getExportRows = () => {
        if (Array.isArray(rep.rows)) return rep.rows;
        if (rep.id === "RPT-MRP-01") return mrpCalculations;
        if (rep.id === "RPT-APS-02") return capacityCalculations;
        return demandOrders;
      };
      const exportRows = getExportRows();
      let content = `Report: ${rep.title}\nStage: ${rep.stage || "ALL"}\nPeriod: ${rep.period || "ALL_TIME"}\nRow Count: ${exportRows.length}\nGenerated: ${new Date().toISOString()}\n\n`;
      if (rep.id === "RPT-MRP-01") {
        content += "SKU,Material Name,Category,Gross Req,Safety Stock,Available,Shortage,Risk\n";
        exportRows.forEach((m) => {
          content += `"${m.skuCode || ""}","${m.name || ""}","${m.category || ""}",${m.grossRequirement ?? 0},${m.safetyStock ?? 0},${m.availableInventory ?? 0},${m.shortage ?? 0},"${m.riskLevel || ""}"\n`;
        });
      } else if (rep.id === "RPT-APS-02") {
        content += "Line,Plant,Available Hours,Planned Hours,Remaining Hours,Utilization\n";
        exportRows.forEach((c) => {
          content += `"${c.name || ""}","${c.plantName || ""}",${c.availableHours ?? 0},${c.plannedHours ?? 0},${c.remainingHours ?? 0},"${c.utilizationPercent ?? 0}%"\n`;
        });
      } else {
        content += "Order Number,Customer,Product,Quantity,UOM,Status\n";
        exportRows.forEach((d) => {
          content += `"${d.orderNumber || ""}","${d.customer || ""}","${d.productName || ""}",${d.quantity ?? 0},"${d.uom || ""}","${d.status || ""}"\n`;
        });
      }

      const blob = new Blob([content], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${rep.id}_${new Date().toISOString().substring(0, 10)}.csv`;
      a.click();

      setDownloadingId(null);
      addToast(`${rep.title} successfully downloaded!`, "success");
    }, 1000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
            Supply Chain & Production Planning Reports
          </h1>
        </div>
      </div>

      {/* KPI Tickers */}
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
        <StatCard
          title="Available Report Models"
          value={reportList.length.toString()}
          unit="Standard Templates"
          icon={FileSpreadsheet}
          colorVariant="amber"
        />
        <StatCard
          title="Export Format"
          value="CSV / Excel"
          unit="Direct Data Dumps"
          icon={Download}
          colorVariant="amber"
        />
        <StatCard
          title="Data Freshness"
          value="Live Real-Time"
          unit="Dynamic Master State"
          icon={CheckCircle2}
          colorVariant="amber"
        />
        <StatCard
          title="Compliance Logging"
          value="Audited"
          unit="SOC2 / GMP Aligned"
          icon={FileText}
          colorVariant="amber"
        />
      </div>

      {/* Reports List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {reportList.map((rep) => {
          const isDownloading = downloadingId === rep.id;

          return (
            <Card
              key={rep.id}
              style={{
                padding: "20px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "14px"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: "1 1 320px" }}>
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "8px",
                    backgroundColor: "rgba(200, 149, 71, 0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}
                >
                  <FileSpreadsheet size={22} color="#B27E33" />
                </div>

                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)" }}>{rep.title}</span>
                    <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "#8C5B23", fontWeight: 700 }}>{rep.id}</span>
                    <Badge variant="amber">{rep.category}</Badge>
                  </div>

                  <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    {rep.description}
                  </div>

                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Payload: <strong>{typeof rep.count === "number" ? `${rep.count} rows` : rep.recordCount}</strong>
                    {rep.stage && <> • Stage: <strong>{String(rep.stage).replace(/_/g, " ")}</strong></>}
                    {rep.period && <> • Period: <strong>{String(rep.period).replace(/_/g, " ")}</strong></>}
                    {" "}• File Type: <strong>{rep.type}</strong>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Button
                  variant="primary"
                  size="sm"
                  icon={Download}
                  onClick={() => handleDownloadReport(rep)}
                  disabled={isDownloading}
                  style={{ fontSize: "12px", padding: "6px 12px" }}
                >
                  {isDownloading ? "Generating CSV..." : "Download Dataset"}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
