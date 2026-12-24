import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  Download,
  Plus,
  DollarSign,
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

export function DowntimeLoss() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const {
    lossRecords = [],
    createLoss,
    deleteLoss,
    refreshLosses,
    availableAssets = [],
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
    assetId: "",
    lineId: "",
    stage: "PACKAGING",
    startTime: "",
    endTime: "",
    hoursLost: "",
    eventName: "",
    unitsLost: "",
    financialImpactUSD: "",
    linkedRcaId: "",
    date: todayStr
  });

  const assetMap = useMemo(() => {
    const map = {};
    availableAssets.forEach((a) => {
      map[a.id] = a;
      if (a.assetCode) map[a.assetCode] = a;
    });
    return map;
  }, [availableAssets]);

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

  const downtimeLosses = useMemo(() => {
    return lossRecords.filter(
      (l) => l.category?.toLowerCase().includes("downtime") || (Number(l.hoursLost) > 0 && !l.category?.toLowerCase().includes("yield") && !l.category?.toLowerCase().includes("scrap") && !l.category?.toLowerCase().includes("quality"))
    );
  }, [lossRecords]);

  const totalDowntimeHours = useMemo(() => {
    return downtimeLosses.reduce((acc, l) => acc + (Number(l.hoursLost) || 0), 0);
  }, [downtimeLosses]);

  const totalFinancialLoss = useMemo(() => {
    return downtimeLosses.reduce((acc, l) => acc + (Number(l.financialImpactUSD) || 0), 0);
  }, [downtimeLosses]);

  const filteredLosses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return downtimeLosses.filter((l) => {
      const assetLabel = l.assetName || assetMap[l.assetId]?.name || l.assetId || "";
      const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "";
      const matchesSearch =
        !q ||
        (l.id || "").toLowerCase().includes(q) ||
        (l.eventName || "").toLowerCase().includes(q) ||
        assetLabel.toLowerCase().includes(q) ||
        lineLabel.toLowerCase().includes(q);
      const matchesStage = stageFilter === "ALL" || (l.stage || "PACKAGING") === stageFilter;
      const matchesFrom = !dateFrom || (l.date && l.date >= dateFrom);
      const matchesTo = !dateTo || (l.date && l.date <= dateTo);
      return matchesSearch && matchesStage && matchesFrom && matchesTo;
    });
  }, [downtimeLosses, searchQuery, stageFilter, dateFrom, dateTo, assetMap, lineMap]);

  const handleTimeChange = (field, value) => {
    const updated = { ...formData, [field]: value };
    if (updated.startTime && updated.endTime) {
      const start = new Date(updated.startTime);
      const end = new Date(updated.endTime);
      if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
        const diffHours = ((end - start) / 3600000).toFixed(2);
        updated.hoursLost = diffHours;
      }
    }
    setFormData(updated);
  };

  const handleAssetChange = (assetId) => {
    const selected = availableAssets.find((a) => a.id === assetId);
    setFormData((prev) => ({
      ...prev,
      assetId,
      lineId: selected?.lineId || prev.lineId
    }));
    if (formErrors.assetId) setFormErrors((p) => ({ ...p, assetId: "" }));
  };

  const handleExportCSV = () => {
    if (filteredLosses.length === 0) {
      addToast("No machine downtime records to export.", "info");
      return;
    }
    const headers = "Loss ID,Reason for Downtime,Machine / Equipment,Production Line,Stage,Downtime Start,Downtime End,Hours Stopped,Production Units Lost,Downtime Cost ($),Related Investigation,Reported By,Date\n";
    const rows = filteredLosses
      .map((l) => {
        const assetLabel = l.assetName || assetMap[l.assetId]?.name || l.assetId || "-";
        const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "-";
        return `"${l.id}","${(l.eventName || "").replace(/"/g, '""')}","${assetLabel}","${lineLabel}","${l.stage || "PACKAGING"}","${l.startTime || "-"}","${l.endTime || "-"}",${l.hoursLost},${l.unitsLost},${l.financialImpactUSD},"${l.linkedRcaId || "-"}","${l.reportedBy || "-"}","${l.date}"`;
      })
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Machine_Downtime_${todayStr}.csv`;
    a.click();
    addToast("Machine downtime records exported to CSV.", "info");
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!formData.assetId) errors.assetId = "Please select a Machine / Equipment.";
    if (!formData.lineId) errors.lineId = "Please select a Production Line.";
    if (!formData.hoursLost || Number(formData.hoursLost) <= 0) errors.hoursLost = "Please enter Total Hours Stopped.";
    if (!formData.eventName.trim()) errors.eventName = "Please describe the reason for downtime.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const selectedAsset = availableAssets.find((a) => a.id === formData.assetId);
    const selectedLine = availableLines.find((l) => l.id === formData.lineId);

    setIsSubmitting(true);
    try {
      await createLoss({
        category: "Downtime Loss",
        stage: formData.stage,
        assetId: formData.assetId,
        assetName: selectedAsset?.name || formData.assetId,
        lineId: formData.lineId,
        lineName: selectedLine?.name || formData.lineId,
        startTime: formData.startTime || null,
        endTime: formData.endTime || null,
        hoursLost: Number(formData.hoursLost) || 0,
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
        assetId: "",
        lineId: "",
        stage: "PACKAGING",
        startTime: "",
        endTime: "",
        hoursLost: "",
        eventName: "",
        unitsLost: "",
        financialImpactUSD: "",
        linkedRcaId: "",
        date: todayStr
      });
    } catch (err) {
      console.error("Create machine downtime error:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Delete machine downtime record "${name || id}"?`)) {
      await deleteLoss(id);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2, margin: 0 }}>
            Machine Downtime
          </h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            Track unplanned machine stops, hours stopped, production units lost, and downtime cost.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setFormErrors({}); setIsCreateModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Report Machine Downtime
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
          title="Total Machine Downtime"
          value={`${totalDowntimeHours.toFixed(1)} hrs`}
          unit={`${downtimeLosses.length} recorded events`}
          icon={Clock}
          colorVariant="amber"
        />
        <StatCard
          title="Downtime Cost"
          value={`$${totalFinancialLoss.toLocaleString()}`}
          unit="Estimated financial impact"
          icon={DollarSign}
          colorVariant="rose"
        />
      </div>

      {/* Table Card */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: "220px", flex: 1, maxWidth: "340px" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                type="text"
                placeholder="Search by ID, machine, line, or reason..."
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
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Reason for Downtime</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Machine / Production Line</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Hours Stopped</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Production Units Lost</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Downtime Cost</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Related Investigation</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Date</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLosses.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No machine downtime records found. Click <strong>Report Machine Downtime</strong> to add a record.
                  </td>
                </tr>
              ) : (
                filteredLosses.map((l) => {
                  const assetLabel = l.assetName || assetMap[l.assetId]?.name || l.assetId || "—";
                  const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "—";
                  const linkedInv = l.linkedRcaId ? investigationMap[l.linkedRcaId] : null;
                  return (
                    <tr key={l.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontSize: "12px", fontWeight: 700, color: "var(--text-muted)" }}>
                        {l.id}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{l.eventName}</div>
                        {l.reportedBy && (
                          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Reported by: {l.reportedBy}</div>
                        )}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "12px" }}>{assetLabel}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{lineLabel} · {l.stage || "PACKAGING"}</div>
                      </td>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#D97706", fontSize: "13px" }}>
                        {Number(l.hoursLost || 0).toFixed(1)} hrs
                      </td>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-primary)" }}>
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

      {/* Report Machine Downtime Modal */}
      {isCreateModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Clock size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Report Machine Downtime
                </h2>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "82vh", overflowY: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Machine / Equipment *</label>
                  <select
                    value={formData.assetId}
                    onChange={(e) => handleAssetChange(e.target.value)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Machine --</option>
                    {availableAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name || a.assetCode || a.id}
                      </option>
                    ))}
                  </select>
                  {formErrors.assetId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.assetId}</div>}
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Downtime Start</label>
                  <input
                    type="datetime-local"
                    value={formData.startTime}
                    onChange={(e) => handleTimeChange("startTime", e.target.value)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Downtime End</label>
                  <input
                    type="datetime-local"
                    value={formData.endTime}
                    onChange={(e) => handleTimeChange("endTime", e.target.value)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Total Hours Stopped *</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="e.g. 2.5"
                    value={formData.hoursLost}
                    onChange={(e) => {
                      setFormData({ ...formData, hoursLost: e.target.value });
                      if (formErrors.hoursLost) setFormErrors((p) => ({ ...p, hoursLost: "" }));
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.hoursLost && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.hoursLost}</div>}
                </div>
                <div>
                  <label className="form-label">Production Units Lost</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={formData.unitsLost}
                    onChange={(e) => setFormData({ ...formData, unitsLost: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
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
                <label className="form-label">Reason for Downtime *</label>
                <textarea
                  rows={2}
                  placeholder="Describe why the machine stopped (e.g., Conveyor belt jam at sealer station)"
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Production Stage</label>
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
                  <label className="form-label">Created Date</label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", fontSize: "11px", color: "var(--text-muted)" }}>
                Reported By: <strong>{reporterName || "Current User"}</strong>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Report Machine Downtime"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
