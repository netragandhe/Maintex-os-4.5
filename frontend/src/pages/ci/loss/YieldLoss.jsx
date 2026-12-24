import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  TrendingDown,
  Download,
  Plus,
  DollarSign,
  Percent,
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

export function YieldLoss() {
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

  const [selectedStage, setSelectedStage] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const reporterName = typeof currentUser === "string" ? currentUser : currentUser?.name || currentUser?.email || "";
  const todayStr = new Date().toISOString().substring(0, 10);

  const [formData, setFormData] = useState({
    stage: "PROCESSING",
    lineId: "",
    inputQuantity: "",
    expectedOutput: "",
    actualOutput: "",
    unitsLost: "",
    eventName: "",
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

  const yieldLosses = useMemo(() => {
    return lossRecords.filter(
      (l) => l.category?.toLowerCase().includes("yield") || l.category?.toLowerCase().includes("production loss")
    );
  }, [lossRecords]);

  const stageLosses = useMemo(() => {
    if (selectedStage === "ALL") return yieldLosses;
    return yieldLosses.filter((l) => (l.stage || "PROCESSING") === selectedStage);
  }, [yieldLosses, selectedStage]);

  const filteredLosses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return stageLosses.filter((l) => {
      const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "";
      const matchesSearch =
        !q ||
        (l.id || "").toLowerCase().includes(q) ||
        (l.eventName || "").toLowerCase().includes(q) ||
        lineLabel.toLowerCase().includes(q);
      const matchesFrom = !dateFrom || (l.date && l.date >= dateFrom);
      const matchesTo = !dateTo || (l.date && l.date <= dateTo);
      return matchesSearch && matchesFrom && matchesTo;
    });
  }, [stageLosses, searchQuery, dateFrom, dateTo, lineMap]);

  const totalUnitsWasted = useMemo(() => {
    return stageLosses.reduce((acc, l) => acc + (Number(l.unitsLost) || 0), 0);
  }, [stageLosses]);

  const totalFinancialLoss = useMemo(() => {
    return stageLosses.reduce((acc, l) => acc + (Number(l.financialImpactUSD) || 0), 0);
  }, [stageLosses]);

  const productionYieldPct = useMemo(() => {
    if (stageLosses.length === 0) return "N/A";
    const totalExpected = stageLosses.reduce((acc, l) => acc + (Number(l.expectedOutput) || 0), 0);
    const totalActual = stageLosses.reduce((acc, l) => acc + (Number(l.actualOutput) || 0), 0);
    if (totalExpected > 0) {
      const pct = Math.max(0, Math.min(100, (totalActual / totalExpected) * 100));
      return `${pct.toFixed(1)}%`;
    }
    return "N/A";
  }, [stageLosses]);

  const handleOutputChange = (field, value) => {
    const updated = { ...formData, [field]: value };
    const exp = Number(updated.expectedOutput);
    const act = Number(updated.actualOutput);
    if (updated.expectedOutput !== "" && updated.actualOutput !== "" && !isNaN(exp) && !isNaN(act)) {
      updated.unitsLost = String(Math.max(0, Math.round(exp - act)));
    }
    setFormData(updated);
  };

  const handleExportCSV = () => {
    if (filteredLosses.length === 0) {
      addToast("No production yield loss records to export.", "info");
      return;
    }
    const headers = "Loss ID,Production Stage,Production Line,Input Material Qty,Expected Output Qty,Actual Output Qty,Units Wasted,Reason for Yield Loss,Financial Loss ($),Related Investigation,Reported By,Date\n";
    const rows = filteredLosses
      .map((l) => {
        const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "-";
        return `"${l.id}","${l.stage || "PROCESSING"}","${lineLabel}",${l.inputQuantity ?? "-"},${l.expectedOutput ?? "-"},${l.actualOutput ?? "-"},${l.unitsLost},"${(l.eventName || "").replace(/"/g, '""')}",${l.financialImpactUSD},"${l.linkedRcaId || "-"}","${l.reportedBy || "-"}","${l.date}"`;
      })
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Production_Yield_Loss_${todayStr}.csv`;
    a.click();
    addToast("Production yield records exported to CSV.", "info");
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!formData.lineId) errors.lineId = "Please select a Production Line.";
    if (!formData.eventName.trim()) errors.eventName = "Please describe the reason for yield loss.";
    if (formData.unitsLost === "" || Number(formData.unitsLost) < 0) errors.unitsLost = "Please enter Units Wasted.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const selectedLine = availableLines.find((l) => l.id === formData.lineId);

    setIsSubmitting(true);
    try {
      await createLoss({
        category: "Yield Loss",
        stage: formData.stage,
        lineId: formData.lineId,
        lineName: selectedLine?.name || formData.lineId,
        inputQuantity: formData.inputQuantity !== "" ? Number(formData.inputQuantity) : null,
        expectedOutput: formData.expectedOutput !== "" ? Number(formData.expectedOutput) : null,
        actualOutput: formData.actualOutput !== "" ? Number(formData.actualOutput) : null,
        unitsLost: Number(formData.unitsLost) || 0,
        eventName: formData.eventName.trim(),
        financialImpactUSD: Number(formData.financialImpactUSD) || 0,
        linkedRcaId: formData.linkedRcaId || null,
        reportedBy: reporterName || null,
        date: formData.date || todayStr
      });
      setIsCreateModalOpen(false);
      setFormErrors({});
      setFormData({
        stage: "PROCESSING",
        lineId: "",
        inputQuantity: "",
        expectedOutput: "",
        actualOutput: "",
        unitsLost: "",
        eventName: "",
        financialImpactUSD: "",
        linkedRcaId: "",
        date: todayStr
      });
    } catch (err) {
      console.error("Create yield loss error:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Delete yield loss record "${name || id}"?`)) {
      await deleteLoss(id);
    }
  };

  const hasProcessingData = yieldLosses.some((l) => (l.stage || "PROCESSING") === "PROCESSING");
  const hasPackagingData = yieldLosses.some((l) => l.stage === "PACKAGING");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2, margin: 0 }}>
            Production Yield
          </h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            Track material yield, units wasted, and financial loss across Processing and Packaging.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button
            variant={selectedStage === "ALL" ? "primary" : "secondary"}
            onClick={() => setSelectedStage("ALL")}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            All Stages
          </Button>
          <Button
            variant={selectedStage === "PROCESSING" ? "primary" : "secondary"}
            onClick={() => setSelectedStage("PROCESSING")}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Processing Material Tracking
          </Button>
          <Button
            variant={selectedStage === "PACKAGING" ? "primary" : "secondary"}
            onClick={() => setSelectedStage("PACKAGING")}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Packaging Overfill
          </Button>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setFormErrors({}); setIsCreateModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Report Yield Loss
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Production Yield Percentage"
          value={productionYieldPct}
          unit={productionYieldPct === "N/A" ? "Requires expected & actual output" : "Actual vs expected output"}
          icon={Percent}
          colorVariant="emerald"
        />
        <StatCard
          title="Units Wasted"
          value={totalUnitsWasted.toLocaleString()}
          unit={`${stageLosses.length} yield loss records`}
          icon={TrendingDown}
          colorVariant="amber"
        />
        <StatCard
          title="Financial Loss"
          value={`$${totalFinancialLoss.toLocaleString()}`}
          unit="Total yield loss cost"
          icon={DollarSign}
          colorVariant="rose"
        />
      </div>

      {/* Stage Indicators (only displayed when real data is present) */}
      {(hasProcessingData || hasPackagingData) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: "12px" }}>
          {hasProcessingData && (
            <Card style={{ padding: "14px 16px", backgroundColor: "#FFFDF9", border: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>Processing Material Tracking</div>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                Tracks material weight before and after processing.
              </div>
            </Card>
          )}
          {hasPackagingData && (
            <Card style={{ padding: "14px 16px", backgroundColor: "#FFFDF9", border: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>Packaging Overfill</div>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                Tracks excess product quantity added during packaging.
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Production Loss Summary Table */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
          <h2 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Production Loss Summary
          </h2>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: "220px" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                type="text"
                placeholder="Search by ID, line, or reason..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                style={{ paddingLeft: "32px", fontSize: "12px", width: "100%" }}
              />
            </div>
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
        </div>

        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Loss ID</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Reason for Yield Loss</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Production Stage & Line</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Expected vs Actual</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Units Wasted</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Financial Loss</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Related Investigation</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Date</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLosses.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No production yield loss records found. Click <strong>Report Yield Loss</strong> to add a record.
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
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{l.eventName}</div>
                        {l.reportedBy && <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Reported by: {l.reportedBy}</div>}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <Badge variant={l.stage === "PROCESSING" ? "amber" : "cyan"}>{l.stage || "PROCESSING"}</Badge>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "3px" }}>{lineLabel}</div>
                      </td>
                      <td style={{ padding: "12px 14px", fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                        {l.expectedOutput != null || l.actualOutput != null
                          ? `${l.actualOutput ?? "—"} / ${l.expectedOutput ?? "—"}`
                          : "—"}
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

      {/* Report Yield Loss Modal */}
      {isCreateModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <TrendingDown size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Report Yield Loss
                </h2>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "82vh", overflowY: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Production Stage *</label>
                  <select
                    value={formData.stage}
                    onChange={(e) => setFormData({ ...formData, stage: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="PROCESSING">Processing</option>
                    <option value="PACKAGING">Packaging</option>
                  </select>
                </div>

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
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Input Material Qty</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="0"
                    value={formData.inputQuantity}
                    onChange={(e) => setFormData({ ...formData, inputQuantity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Expected Output Qty</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="0"
                    value={formData.expectedOutput}
                    onChange={(e) => handleOutputChange("expectedOutput", e.target.value)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Actual Output Qty</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="0"
                    value={formData.actualOutput}
                    onChange={(e) => handleOutputChange("actualOutput", e.target.value)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Units Wasted *</label>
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
              </div>

              <div>
                <label className="form-label">Reason for Yield Loss *</label>
                <textarea
                  rows={2}
                  placeholder="Describe why material or product was lost (e.g., Smokehouse shrink loss or slicer trim waste)"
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
                  {isSubmitting ? "Saving..." : "Report Yield Loss"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
