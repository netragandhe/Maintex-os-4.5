import React, { useState, useMemo } from "react";
import {
  History,
  Wrench,
  Clock,
  DollarSign,
  CheckCircle2,
  AlertTriangle,
  Search,
  Filter,
  Download,
  Eye,
  X,
  FileText,
  ShieldCheck,
  CalendarRange,
  RotateCcw,
  Sparkles,
  ExternalLink
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { DataTable } from "../../components/tables/DataTable";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { maintenanceService } from "../../services/maintenanceService";

// Initial historical maintenance records (empty by default, loaded from database)
const INITIAL_MAINTENANCE_HISTORY = [];

// Quote one CSV cell; empty for missing values (never "undefined"/"null").
function csvCell(v) {
  if (v === null || v === undefined) return '""';
  return `"${String(v).replace(/"/g, '""')}"`;
}

export function MaintenanceHistory() {
  const { workOrders = [], breakdowns = [] } = useCMMS();
  const { addToast } = useApp();
  const [historyRecords, setHistoryRecords] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(null);

  React.useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await maintenanceService.getHistory();
        const list = Array.isArray(res) ? res : (res?.data || []);
        if (Array.isArray(list)) {
          setHistoryRecords(list);
        }
      } catch (err) {
        console.warn("API maintenance history fetch notice:", err.message || err);
      }
    };
    fetchHistory();
  }, []);

  const handleRefresh = async () => {
    try {
      addToast("Refreshing maintenance history from database...", "info");
      const res = await maintenanceService.getHistory();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        setHistoryRecords(list);
      }
      addToast("Maintenance history synchronized with database.", "success");
    } catch (err) {
      addToast("Maintenance history refreshed", "info");
    }
  };

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [stageFilter, setStageFilter] = useState("ALL"); // ALL | PROCESSING | PACKAGING
  const [dateRangeFilter, setDateRangeFilter] = useState("30_DAYS");

  const detectDowntimeStage = (rec) => {
    if (rec.stage === "PROCESSING" || rec.stage === "PACKAGING") return rec.stage;
    const str = `${rec.assetName || ""} ${rec.assetId || ""} ${rec.taskTitle || ""}`.toLowerCase();
    if (
      str.includes("vessel") ||
      str.includes("mixer") ||
      str.includes("cooker") ||
      str.includes("blend") ||
      str.includes("pasteuriz") ||
      str.includes("tank") ||
      str.includes("kettle") ||
      str.includes("homogeniz") ||
      str.includes("agitator") ||
      str.includes("heat exchanger") ||
      str.includes("cip") ||
      str.includes("ferment") ||
      str.includes("batching") ||
      str.includes("formulation") ||
      str.includes("processing")
    ) {
      return "PROCESSING";
    }
    return "PACKAGING";
  };

  // Merge context completed items if any
  const allRecords = useMemo(() => {
    const liveWOs = workOrders
      .filter((w) => w.status === "Completed" || w.status === "Verified" || w.status === "Closed")
      .map((w, idx) => ({
        id: `HIST-LIVE-${w.id}`,
        date: w.completedDate || w.createdDate || null,
        time: null,
        assetId: w.assetId,
        assetName: w.assetName,
        stage: w.stage || detectDowntimeStage(w),
        type: w.type === "Preventive" ? "Preventive Maintenance" : "Breakdown Repair",
        taskTitle: w.title,
        technician: w.assignedTechnician || null,
        downtimeMinutes: w.durationMinutes ?? (w.actualHours ? Math.round(Number(w.actualHours) * 60) : 0),
        partsUsed: w.partsUsed || "None",
        costUSD: Number(w.cost ?? w.partsCost ?? 0),
        status: w.status,
        rootCause: w.description || null,
        actionTaken: w.resolution || w.repairAction || w.description || null,
        signoffBy: w.signedOffBy || null,
        complianceRef: null
      }));

    // Combine and deduplicate
    const combined = [...historyRecords];
    liveWOs.forEach((lw) => {
      if (!combined.some((c) => c.taskTitle === lw.taskTitle)) {
        combined.push(lw);
      }
    });

    return combined.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [historyRecords, workOrders]);

  // Filtered Records
  const filteredRecords = useMemo(() => {
    return allRecords.filter((rec) => {
      const q = searchTerm.toLowerCase();
      const matchSearch = [rec.taskTitle, rec.assetName, rec.assetId, rec.technician, rec.id]
        .some((v) => String(v || "").toLowerCase().includes(q));

      const matchType = typeFilter === "ALL" || rec.type === typeFilter;
      const recStage = detectDowntimeStage(rec);
      const matchStage = stageFilter === "ALL" || recStage === stageFilter;

      return matchSearch && matchType && matchStage;
    });
  }, [allRecords, searchTerm, typeFilter, stageFilter]);

  // Aggregate Metrics
  const totalCompleted = filteredRecords.length;
  const totalDowntimeHours = (filteredRecords.reduce((sum, r) => sum + r.downtimeMinutes, 0) / 60).toFixed(1);
  const totalCostUSD = filteredRecords.reduce((sum, r) => sum + r.costUSD, 0);
  const firstTimeFixRate = totalCompleted > 0
    ? `${Math.round((filteredRecords.filter((r) => !r.isRework && r.status !== "Reopened").length / totalCompleted) * 100)}%`
    : "0%";

  const getTypeBadge = (type) => {
    switch (type) {
      case "Breakdown Repair":
        return <Badge variant="rose">Breakdown</Badge>;
      case "Preventive Maintenance":
        return <Badge variant="cyan">Preventive</Badge>;
      case "Calibration":
        return <Badge variant="amber">Calibration</Badge>;
      default:
        return <Badge variant="slate">{type}</Badge>;
    }
  };

  const columns = [
    {
      header: "Date & Time",
      accessor: "date",
      render: (val, row) => (
        <div>
          <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{val}</strong>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{row.time}</div>
        </div>
      )
    },
    {
      header: "Job Scope & Reference",
      accessor: "taskTitle",
      render: (val, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ padding: "8px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", color: "#8C5B23" }}>
            <Wrench size={16} />
          </div>
          <div>
            <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{val}</div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontFamily: "var(--font-mono)" }}>
              ID: {row.id}{row.complianceRef ? ` • Ref: ${row.complianceRef}` : ""}
            </div>
          </div>
        </div>
      )
    },
    {
      header: "Target Machine",
      accessor: "assetName",
      render: (val, row) => (
        <div>
          <strong style={{ color: "var(--text-primary)" }}>{val}</strong>
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{row.assetId}</div>
        </div>
      )
    },
    {
      header: "Stage",
      accessor: "stage",
      render: (_, row) => {
        const stg = detectDowntimeStage(row);
        return stg === "PROCESSING" ? (
          <Badge variant="purple">Processing</Badge>
        ) : (
          <Badge variant="blue">Packaging</Badge>
        );
      }
    },
    {
      header: "Work Type",
      accessor: "type",
      render: (val) => getTypeBadge(val)
    },
    {
      header: "Technician",
      accessor: "technician",
      render: (val) => <span style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 600 }}>{val || "—"}</span>
    },
    {
      header: "Downtime",
      accessor: "downtimeMinutes",
      render: (val) => (
        <span style={{ fontSize: "12px", fontWeight: 700, color: "#D97706", fontFamily: "var(--font-mono)" }}>
          {val}m
        </span>
      )
    },
    {
      header: "Parts & Cost (USD)",
      accessor: "costUSD",
      render: (val, row) => (
        <div>
          <strong style={{ color: "#10B981", fontFamily: "var(--font-mono)" }}>
            ${val.toFixed(2)}
          </strong>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", maxWidth: "160px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={row.partsUsed}>
            {row.partsUsed}
          </div>
        </div>
      )
    },
    {
      header: "Audit Status",
      accessor: "status",
      render: (val) => (
        <Badge variant="slate" dot>
          {val || "—"}
        </Badge>
      )
    },
    {
      header: "Action",
      accessor: "actions",
      sortable: false,
      render: (_, row) => (
        <Button
          variant="ghost"
          size="sm"
          icon={Eye}
          onClick={() => setSelectedRecord(row)}
        >
          Audit Details
        </Button>
      )
    }
  ];

  const handleExportCSV = () => {
    const headers = ["Record ID,Date,Time,Asset ID,Asset Name,Type,Task,Technician,Downtime (min),Cost (USD),Status,Signoff"];
    const rows = filteredRecords.map((r) =>
      [r.id, r.date, r.time, r.assetId, r.assetName, r.type, r.taskTitle, r.technician, r.downtimeMinutes, r.costUSD, r.status, r.signoffBy].map(csvCell).join(",")
    );
    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `maintenx_maintenance_history_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addToast("Maintenance History export downloaded successfully!", "success");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Maintenance History & Regulatory Audit Log
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export Audit CSV
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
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
          title="Completed Jobs"
          value={totalCompleted.toString()}
          unit="Records"
          icon={CheckCircle2}
          colorVariant="emerald"
        />
        <StatCard
          title="Total Resolved Downtime"
          value={totalDowntimeHours}
          unit="Hours"
          icon={Clock}
          colorVariant="amber"
        />
        <StatCard
          title="Parts Spend (USD)"
          value={`$${totalCostUSD.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`}
          unit="Total Parts"
          icon={DollarSign}
          colorVariant="cyan"
        />
        <StatCard
          title="First-Time Fix Rate"
          value={firstTimeFixRate}
          unit="Compliance"
          icon={ShieldCheck}
          colorVariant="emerald"
        />
      </div>

      {/* Filter and Search Bar */}
      <Card style={{ padding: "14px 16px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", width: "100%", minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", width: "100%" }}>
            <div style={{ position: "relative", width: "100%", maxWidth: "420px", flex: 1, minWidth: "220px" }}>
              <Search size={16} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                type="text"
                placeholder="Search asset, task, technician, ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="form-input"
                style={{ paddingLeft: "32px", fontSize: "12px", backgroundColor: "var(--bg-card)", width: "100%" }}
              />
            </div>

            <span style={{ fontSize: "12px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
              Showing {filteredRecords.length} records
            </span>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>STAGE:</span>
              {[
                { key: "ALL", label: `All Stages (${allRecords.length})` },
                { key: "PROCESSING", label: `⚡ Processing (${allRecords.filter(r => detectDowntimeStage(r) === "PROCESSING").length})` },
                { key: "PACKAGING", label: `📦 Packaging (${allRecords.filter(r => detectDowntimeStage(r) === "PACKAGING").length})` }
              ].map((stg) => (
                <button
                  key={stg.key}
                  onClick={() => setStageFilter(stg.key)}
                  style={{
                    padding: "5px 11px",
                    fontSize: "12px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                    backgroundColor: stageFilter === stg.key ? (stg.key === "PROCESSING" ? "#7C3AED" : stg.key === "PACKAGING" ? "#2563EB" : "var(--accent-blue)") : "var(--bg-card)",
                    color: stageFilter === stg.key ? "#FFFFFF" : "var(--text-secondary)",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    transition: "all 0.15s ease"
                  }}
                >
                  {stg.label}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: "6px", alignItems: "center", overflowX: "auto" }}>
              <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>TYPE:</span>
              {["ALL", "Breakdown Repair", "Preventive Maintenance", "Calibration"].map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  style={{
                    padding: "5px 11px",
                    fontSize: "12px",
                    fontWeight: 700,
                    borderRadius: "6px",
                    border: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                    backgroundColor: typeFilter === t ? "#8C5B23" : "var(--bg-card)",
                    color: typeFilter === t ? "#FFFFFF" : "var(--text-secondary)",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    transition: "all 0.15s ease"
                  }}
                >
                  {t === "ALL" ? "All Types" : t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Historical Audit Table */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <DataTable
          title="Consolidated Maintenance History Archive"
          columns={columns}
          data={filteredRecords}
          searchPlaceholder="Filter table rows..."
          exportFilename="maintenx_maintenance_history.csv"
        />
      </Card>

      {/* DETAIL AUDIT MODAL */}
      {selectedRecord && (
        <div className="modal-backdrop" onClick={() => setSelectedRecord(null)}>
          <div className="modal-content" style={{ maxWidth: "620px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <History size={18} color="#8C5B23" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Maintenance Job Completion Dossier
                </h2>
              </div>
              <button onClick={() => setSelectedRecord(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Header Info */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    {selectedRecord.taskTitle}
                  </h3>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", fontFamily: "var(--font-mono)", marginTop: "2px" }}>
                    Archive Tag: {selectedRecord.id}{selectedRecord.complianceRef ? ` • Ref: ${selectedRecord.complianceRef}` : ""}
                  </div>
                </div>
                {getTypeBadge(selectedRecord.type)}
              </div>

              {/* Data Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px", padding: "14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", fontSize: "12px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Asset Involved:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedRecord.assetName}</strong>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{selectedRecord.assetId}</div>
                </div>

                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Completion Timestamp:</span>
                  <strong style={{ color: "#8C5B23", fontFamily: "var(--font-mono)" }}>
                    {selectedRecord.date || "—"}{selectedRecord.time ? ` at ${selectedRecord.time}` : ""}
                  </strong>
                </div>

                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Lead Technician:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedRecord.technician || "Not recorded"}</strong>
                </div>

                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Downtime Impact:</span>
                  <strong style={{ color: "#D97706", fontFamily: "var(--font-mono)" }}>{selectedRecord.downtimeMinutes} Minutes</strong>
                </div>

                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Replaced Spare Parts:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedRecord.partsUsed}</strong>
                </div>

                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Total Job Cost:</span>
                  <strong style={{ color: "#10B981", fontFamily: "var(--font-mono)" }}>${selectedRecord.costUSD.toFixed(2)} USD</strong>
                </div>
              </div>

              {/* Engineering Root Cause & Action */}
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "12px" }}>
                <div style={{ padding: "10px 12px", backgroundColor: "rgba(239, 68, 68, 0.05)", borderLeft: "3px solid #EF4444", borderRadius: "4px" }}>
                  <span style={{ fontWeight: 700, color: "#EF4444", display: "block", marginBottom: "2px" }}>Identified Root Cause:</span>
                  <span style={{ color: "var(--text-secondary)" }}>{selectedRecord.rootCause || "Not recorded"}</span>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "rgba(16, 185, 129, 0.05)", borderLeft: "3px solid #10B981", borderRadius: "4px" }}>
                  <span style={{ fontWeight: 700, color: "#10B981", display: "block", marginBottom: "2px" }}>Corrective Action Taken & Verification:</span>
                  <span style={{ color: "var(--text-secondary)" }}>{selectedRecord.actionTaken || "Not recorded"}</span>
                </div>
              </div>

              {/* Electronic Sign-off Badge */}
              <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <ShieldCheck size={18} color={selectedRecord.signoffBy ? "#10B981" : "var(--text-muted)"} />
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                      Sign-off: {selectedRecord.signoffBy || "Not signed off"}
                    </div>
                  </div>
                </div>
                <Badge variant="slate">{selectedRecord.status || "—"}</Badge>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setSelectedRecord(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  icon={Download}
                  onClick={async () => {
                    try {
                      const res = await maintenanceService.exportHistory(selectedRecord.id);
                      const rec = (res?.record || res?.data?.record);
                      if (!rec) throw new Error("The server returned no record to export.");
                      const fields = ["id", "date", "time", "assetId", "assetName", "type", "taskTitle", "technician", "downtimeMinutes", "partsUsed", "costUSD", "status", "rootCause", "actionTaken", "signoffBy", "complianceRef"];
                      const csv = ["Field,Value", ...fields.map((k) => `${csvCell(k)},${csvCell(rec[k])}`)].join("\n");
                      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = `maintenance_record_${rec.id}.csv`;
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      URL.revokeObjectURL(url);
                      addToast(`Downloaded record ${rec.id}`, "success");
                      setSelectedRecord(null);
                    } catch (err) {
                      addToast(err?.response?.data?.message || err?.message || "Failed to export formal dossier.", "error");
                    }
                  }}
                >
                  Download Record
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
