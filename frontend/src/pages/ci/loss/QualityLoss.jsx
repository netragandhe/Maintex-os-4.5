import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldAlert,
  Download,
  Plus,
  DollarSign,
  PackageX,
  CheckCircle2,
  AlertTriangle,
  Search,
  Trash2,
  X,
  ExternalLink
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { useCI } from "../../../context/CIContext";
import { useApp } from "../../../context/AppContext";

const QUALITY_ISSUE_CATEGORIES = [
  "Packaging Defect",
  "Weight / Fill Issue",
  "Contamination / Foreign Material",
  "Temperature / Cooking Deviation",
  "Labeling Error",
  "Other"
];

export function QualityLoss() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const {
    lossRecords = [],
    createLoss,
    deleteLoss,
    refreshLosses,
    availableLines = [],
    investigations = [],
    currentUser
  } = useCI();

  useEffect(() => {
    refreshLosses?.();
  }, [refreshLosses]);

  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const reporterName = typeof currentUser === "string" ? currentUser : currentUser?.name || currentUser?.email || "";
  const todayStr = new Date().toISOString().substring(0, 10);

  const [formData, setFormData] = useState({
    materialName: "",
    batchNumber: "",
    lineId: "",
    stage: "PACKAGING",
    eventName: "",
    unitsLost: "",
    issueCategory: "Packaging Defect",
    financialImpactUSD: "",
    linkedRcaId: "",
    date: todayStr
  });

  const lineMap = useMemo(() => {
    const map = {};
    availableLines.forEach((l) => {
      map[l.id] = l;
      if (l.code) map[l.code] = l;
    });
    return map;
  }, [availableLines]);

  const investigationMap = useMemo(() => {
    const map = {};
    investigations.forEach((inv) => {
      map[inv.id] = inv;
    });
    return map;
  }, [investigations]);

  const qualityLosses = useMemo(() => {
    return lossRecords.filter((l) => l.category?.toLowerCase().includes("quality"));
  }, [lossRecords]);

  const filteredLosses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return qualityLosses.filter((l) => {
      const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "";
      const matchesSearch =
        !q ||
        (l.id || "").toLowerCase().includes(q) ||
        (l.eventName || "").toLowerCase().includes(q) ||
        (l.materialName || "").toLowerCase().includes(q) ||
        (l.batchNumber || "").toLowerCase().includes(q) ||
        lineLabel.toLowerCase().includes(q);
      const matchesStage = stageFilter === "ALL" || (l.stage || "PACKAGING") === stageFilter;
      const matchesFrom = !dateFrom || (l.date && l.date >= dateFrom);
      const matchesTo = !dateTo || (l.date && l.date <= dateTo);
      return matchesSearch && matchesStage && matchesFrom && matchesTo;
    });
  }, [qualityLosses, searchQuery, stageFilter, dateFrom, dateTo, lineMap]);

  const totalQualityCost = useMemo(() => {
    return qualityLosses.reduce((acc, l) => acc + (Number(l.financialImpactUSD) || 0), 0);
  }, [qualityLosses]);

  const totalRejectedUnits = useMemo(() => {
    return qualityLosses.reduce((acc, l) => acc + (Number(l.unitsLost) || 0), 0);
  }, [qualityLosses]);

  const uniqueBatchesWithIssues = useMemo(() => {
    const set = new Set();
    qualityLosses.forEach((l) => {
      set.add(l.batchNumber || l.id);
    });
    return set.size;
  }, [qualityLosses]);

  // Only show percentage when real production output vs rejected data is available; otherwise N/A
  const firstTimePassRate = useMemo(() => {
    if (qualityLosses.length === 0) return "N/A";
    const totalExpected = qualityLosses.reduce((acc, l) => acc + (Number(l.expectedOutput) || 0), 0);
    if (totalExpected > 0) {
      const rate = Math.max(0, Math.min(100, ((totalExpected - totalRejectedUnits) / totalExpected) * 100));
      return `${rate.toFixed(1)}%`;
    }
    return "N/A";
  }, [qualityLosses, totalRejectedUnits]);

  const paretoCauses = useMemo(() => {
    const grouped = {};
    qualityLosses.forEach((l) => {
      const key = l.issueCategory || "Other";
      if (!grouped[key]) grouped[key] = { category: key, count: 0, cost: 0, units: 0 };
      grouped[key].count += 1;
      grouped[key].cost += Number(l.financialImpactUSD) || 0;
      grouped[key].units += Number(l.unitsLost) || 0;
    });
    return Object.values(grouped).sort((a, b) => b.cost - a.cost || b.count - a.count);
  }, [qualityLosses]);

  const handleExportCSV = () => {
    if (filteredLosses.length === 0) {
      addToast("No quality problem records to export.", "info");
      return;
    }
    const headers = "Loss ID,Product Name,Batch Number,Production Line,Stage,Issue Category,Quality Problem,Rejected Units,Quality Cost ($),Related Investigation,Reported By,Date\n";
    const rows = filteredLosses
      .map((l) => {
        const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "-";
        return `"${l.id}","${(l.materialName || "-").replace(/"/g, '""')}","${l.batchNumber || "-"}","${lineLabel}","${l.stage || "PACKAGING"}","${l.issueCategory || "-"}","${(l.eventName || "").replace(/"/g, '""')}",${l.unitsLost},${l.financialImpactUSD},"${l.linkedRcaId || "-"}","${l.reportedBy || "-"}","${l.date}"`;
      })
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Quality_Loss_${todayStr}.csv`;
    a.click();
    addToast("Quality loss records exported to CSV.", "info");
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!formData.materialName.trim()) errors.materialName = "Please enter Product Name.";
    if (!formData.batchNumber.trim()) errors.batchNumber = "Please enter Batch Number.";
    if (!formData.lineId) errors.lineId = "Please select a Production Line.";
    if (!formData.eventName.trim()) errors.eventName = "Please describe the quality problem.";
    if (formData.unitsLost === "" || Number(formData.unitsLost) < 0) errors.unitsLost = "Please enter Defective Quantity.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const selectedLine = availableLines.find((l) => l.id === formData.lineId);

    setIsSubmitting(true);
    try {
      await createLoss({
        category: "Quality / Defect Loss",
        stage: formData.stage,
        lineId: formData.lineId,
        lineName: selectedLine?.name || formData.lineId,
        materialName: formData.materialName.trim(),
        batchNumber: formData.batchNumber.trim(),
        issueCategory: formData.issueCategory,
        eventName: formData.eventName.trim(),
        unitsLost: Number(formData.unitsLost) || 0,
        financialImpactUSD: Number(formData.financialImpactUSD) || 0,
        linkedRcaId: formData.linkedRcaId || null,
        reportedBy: reporterName || null,
        date: formData.date || todayStr
      });
      setIsCreateModalOpen(false);
      setFormErrors({});
      setFormData({
        materialName: "",
        batchNumber: "",
        lineId: "",
        stage: "PACKAGING",
        eventName: "",
        unitsLost: "",
        issueCategory: "Packaging Defect",
        financialImpactUSD: "",
        linkedRcaId: "",
        date: todayStr
      });
    } catch (err) {
      console.error("Create quality loss error:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Delete quality loss record "${name || id}"?`)) {
      await deleteLoss(id);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2, margin: 0 }}>
            Quality Loss
          </h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            Track product quality problems, defective batches, rejected units, and quality costs.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setFormErrors({}); setIsCreateModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Report Quality Problem
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Total Quality Cost"
          value={`$${totalQualityCost.toLocaleString()}`}
          unit="Financial impact of defects"
          icon={DollarSign}
          colorVariant="rose"
        />
        <StatCard
          title="Batches with Quality Issues"
          value={uniqueBatchesWithIssues.toString()}
          unit="Batches needing rework or hold"
          icon={AlertTriangle}
          colorVariant="amber"
        />
        <StatCard
          title="First-Time Pass Rate"
          value={firstTimePassRate}
          unit="Batches passing inspection first time"
          icon={CheckCircle2}
          colorVariant="emerald"
        />
        <StatCard
          title="Rejected Units"
          value={totalRejectedUnits.toLocaleString()}
          unit="Total defective units"
          icon={PackageX}
          colorVariant="cyan"
        />
      </div>

      {/* Main Quality Loss Reasons (only shown when real records exist) */}
      {paretoCauses.length > 0 && (
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <h2 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 12px 0" }}>
            Main Quality Loss Reasons
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "10px" }}>
            {paretoCauses.map((c) => (
              <div
                key={c.category}
                style={{
                  padding: "12px",
                  borderRadius: "10px",
                  backgroundColor: "var(--bg-card-subtle)",
                  border: "1px solid var(--border-subtle)"
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>{c.category}</div>
                <div style={{ fontSize: "18px", fontWeight: 800, color: "#DC2626", marginTop: "4px", fontFamily: "var(--font-mono)" }}>
                  ${c.cost.toLocaleString()}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                  {c.count} {c.count === 1 ? "incident" : "incidents"} · {c.units.toLocaleString()} units
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Table Card */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: "220px", flex: 1, maxWidth: "340px" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                type="text"
                placeholder="Search by ID, product, batch, line, or problem..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                style={{ paddingLeft: "32px", fontSize: "12px", width: "100%" }}
              />
            </div>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", width: "auto", padding: "7px 10px" }}
            >
              <option value="ALL">All Stages</option>
              <option value="PROCESSING">Processing</option>
              <option value="PACKAGING">Packaging</option>
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="From Date"
              className="form-input"
              style={{ fontSize: "12px", width: "auto", padding: "6px 10px" }}
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="To Date"
              className="form-input"
              style={{ fontSize: "12px", width: "auto", padding: "6px 10px" }}
            />
          </div>
          <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
            {filteredLosses.length} {filteredLosses.length === 1 ? "record" : "records"}
          </span>
        </div>

        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Loss ID</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Product & Batch</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Quality Problem</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Production Line</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Rejected Units</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Quality Cost</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Related Investigation</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Date</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLosses.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No quality problems reported. Click <strong>Report Quality Problem</strong> to add a record.
                  </td>
                </tr>
              ) : (
                filteredLosses.map((l) => {
                  const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "—";
                  const linkedInv = l.linkedRcaId ? investigationMap[l.linkedRcaId] : null;
                  return (
                    <tr key={l.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontSize: "12px", fontWeight: 700, color: "var(--text-muted)" }}>
                        {l.id}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{l.materialName || "—"}</div>
                        {l.batchNumber && (
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>Batch: {l.batchNumber}</div>
                        )}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{l.eventName}</div>
                        {l.issueCategory && <Badge variant="amber">{l.issueCategory}</Badge>}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>{lineLabel}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{l.stage || "PACKAGING"}</div>
                      </td>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#D97706", fontSize: "13px" }}>
                        {Number(l.unitsLost || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#DC2626", fontSize: "13px" }}>
                        ${Number(l.financialImpactUSD || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        {l.linkedRcaId ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/ci/rca/investigations/${l.linkedRcaId}`)}
                            style={{ background: "transparent", border: "none", padding: 0, cursor: "pointer", color: "#8C5B23", textAlign: "left" }}
                          >
                            <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              {l.linkedRcaId} <ExternalLink size={11} />
                            </div>
                            {linkedInv && (
                              <div style={{ fontSize: "11px", color: "var(--text-muted)", maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {linkedInv.title}
                              </div>
                            )}
                          </button>
                        ) : (
                          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: "12px 14px", fontSize: "12px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                        {l.date}
                      </td>
                      <td style={{ padding: "12px 14px", textAlign: "right" }}>
                        <button
                          onClick={() => handleDelete(l.id, l.eventName)}
                          title="Delete Record"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Report Quality Problem Modal */}
      {isCreateModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <ShieldAlert size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Report Quality Problem
                </h2>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "82vh", overflowY: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Product Name *</label>
                  <input
                    type="text"
                    placeholder="e.g., Smoked Bacon 500g"
                    value={formData.materialName}
                    onChange={(e) => {
                      setFormData({ ...formData, materialName: e.target.value });
                      if (formErrors.materialName) setFormErrors((p) => ({ ...p, materialName: "" }));
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.materialName && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.materialName}</div>}
                </div>

                <div>
                  <label className="form-label">Batch Number *</label>
                  <input
                    type="text"
                    placeholder="e.g., BATCH-2026-104"
                    value={formData.batchNumber}
                    onChange={(e) => {
                      setFormData({ ...formData, batchNumber: e.target.value });
                      if (formErrors.batchNumber) setFormErrors((p) => ({ ...p, batchNumber: "" }));
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.batchNumber && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.batchNumber}</div>}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Production Line *</label>
                  <select
                    value={formData.lineId}
                    onChange={(e) => {
                      setFormData({ ...formData, lineId: e.target.value });
                      if (formErrors.lineId) setFormErrors((p) => ({ ...p, lineId: "" }));
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Production Line --</option>
                    {availableLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name || l.code || l.id}
                      </option>
                    ))}
                  </select>
                  {formErrors.lineId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.lineId}</div>}
                </div>

                <div>
                  <label className="form-label">Quality Issue Category *</label>
                  <select
                    value={formData.issueCategory}
                    onChange={(e) => setFormData({ ...formData, issueCategory: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {QUALITY_ISSUE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Defective Quantity *</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={formData.unitsLost}
                    onChange={(e) => {
                      setFormData({ ...formData, unitsLost: e.target.value });
                      if (formErrors.unitsLost) setFormErrors((p) => ({ ...p, unitsLost: "" }));
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.unitsLost && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.unitsLost}</div>}
                </div>
                <div>
                  <label className="form-label">Financial Loss ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formData.financialImpactUSD}
                    onChange={(e) => setFormData({ ...formData, financialImpactUSD: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Production Stage</label>
                  <select
                    value={formData.stage}
                    onChange={(e) => setFormData({ ...formData, stage: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="PACKAGING">Packaging</option>
                    <option value="PROCESSING">Processing</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Quality Problem *</label>
                <textarea
                  rows={2}
                  placeholder="Describe the defect or quality issue found..."
                  value={formData.eventName}
                  onChange={(e) => {
                    setFormData({ ...formData, eventName: e.target.value });
                    if (formErrors.eventName) setFormErrors((p) => ({ ...p, eventName: "" }));
                  }}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
                {formErrors.eventName && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.eventName}</div>}
              </div>

              <div>
                <label className="form-label">Related Investigation (Optional)</label>
                <select
                  value={formData.linkedRcaId}
                  onChange={(e) => setFormData({ ...formData, linkedRcaId: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">-- None (Optional) --</option>
                  {investigations.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.id} — {inv.title}
                      {inv.assetName || inv.lineName ? ` (${inv.assetName || inv.lineName})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", fontSize: "11px", color: "var(--text-muted)" }}>
                Reported By: <strong>{reporterName || "Current User"}</strong>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Report Quality Problem"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
