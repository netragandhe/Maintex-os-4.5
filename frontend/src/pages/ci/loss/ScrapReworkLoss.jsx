import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Trash2,
  Download,
  Plus,
  DollarSign,
  PackageX,
  ClipboardList,
  Search,
  X,
  ExternalLink
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { useCI } from "../../../context/CIContext";
import { useApp } from "../../../context/AppContext";

export function ScrapReworkLoss() {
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
    stage: "PACKAGING",
    assetId: "",
    lineId: "",
    recordType: "Scrap",
    materialName: "",
    unitsLost: "",
    reworkQuantity: "",
    eventName: "",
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

  const scrapLosses = useMemo(() => {
    return lossRecords.filter(
      (l) => l.category?.toLowerCase().includes("scrap") || l.category?.toLowerCase().includes("rework")
    );
  }, [lossRecords]);

  const stageLosses = useMemo(() => {
    if (selectedStage === "ALL") return scrapLosses;
    return scrapLosses.filter((l) => (l.stage || "PACKAGING") === selectedStage);
  }, [scrapLosses, selectedStage]);

  const filteredLosses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return stageLosses.filter((l) => {
      const assetLabel = l.assetName || assetMap[l.assetId]?.name || l.assetId || "";
      const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "";
      const matchesSearch =
        !q ||
        (l.id || "").toLowerCase().includes(q) ||
        (l.eventName || "").toLowerCase().includes(q) ||
        (l.materialName || "").toLowerCase().includes(q) ||
        assetLabel.toLowerCase().includes(q) ||
        lineLabel.toLowerCase().includes(q);
      const matchesFrom = !dateFrom || (l.date && l.date >= dateFrom);
      const matchesTo = !dateTo || (l.date && l.date <= dateTo);
      return matchesSearch && matchesFrom && matchesTo;
    });
  }, [stageLosses, searchQuery, dateFrom, dateTo, assetMap, lineMap]);

  const totalRejectedUnits = useMemo(() => {
    return stageLosses.reduce((acc, l) => acc + (Number(l.unitsLost) || 0), 0);
  }, [stageLosses]);

  const totalFinancialLoss = useMemo(() => {
    return stageLosses.reduce((acc, l) => acc + (Number(l.financialImpactUSD) || 0), 0);
  }, [stageLosses]);

  const handleAssetChange = (assetId) => {
    const selected = availableAssets.find((a) => a.id === assetId);
    setFormData((prev) => ({
      ...prev,
      assetId,
      lineId: selected?.lineId || prev.lineId
    }));
  };

  const handleExportCSV = () => {
    if (filteredLosses.length === 0) {
      addToast("No scrap or reprocessing records to export.", "info");
      return;
    }
    const headers = "Loss ID,Record Type,Material / Product,Production Stage,Machine / Production Line,Rejected Qty,Reprocessing Qty,Reason,Scrap Cost ($),Related Investigation,Reported By,Date\n";
    const rows = filteredLosses
      .map((l) => {
        const assetLabel = l.assetName || assetMap[l.assetId]?.name || l.assetId || "-";
        const lineLabel = l.lineName || lineMap[l.lineId]?.name || l.lineId || "-";
        return `"${l.id}","${l.recordType || "Scrap"}","${(l.materialName || "-").replace(/"/g, '""')}","${l.stage || "PACKAGING"}","${assetLabel} / ${lineLabel}",${l.unitsLost},${l.reworkQuantity || 0},"${(l.eventName || "").replace(/"/g, '""')}",${l.financialImpactUSD},"${l.linkedRcaId || "-"}","${l.reportedBy || "-"}","${l.date}"`;
      })
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Scrap_Reprocessing_${todayStr}.csv`;
    a.click();
    addToast("Scrap & reprocessing records exported to CSV.", "info");
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!formData.lineId && !formData.assetId) errors.lineId = "Please select a Machine or Production Line.";
    if (!formData.materialName.trim()) errors.materialName = "Please enter Material / Product.";
    if (!formData.eventName.trim()) errors.eventName = "Please enter a reason.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const selectedAsset = availableAssets.find((a) => a.id === formData.assetId);
    const selectedLine = availableLines.find((l) => l.id === formData.lineId);

    setIsSubmitting(true);
    try {
      await createLoss({
        category: "Scrap / Rework Loss",
        stage: formData.stage,
        assetId: formData.assetId || "",
        assetName: selectedAsset?.name || formData.assetId || null,
        lineId: formData.lineId || "",
        lineName: selectedLine?.name || formData.lineId || null,
        recordType: formData.recordType,
        materialName: formData.materialName.trim(),
        unitsLost: Number(formData.unitsLost) || 0,
        reworkQuantity: Number(formData.reworkQuantity) || 0,
        eventName: formData.eventName.trim(),
        financialImpactUSD: Number(formData.financialImpactUSD) || 0,
        linkedRcaId: formData.linkedRcaId || null,
        reportedBy: reporterName || null,
        date: formData.date || todayStr
      });
      setIsCreateModalOpen(false);
      setFormErrors({});
      setFormData({
        stage: "PACKAGING",
        assetId: "",
        lineId: "",
        recordType: "Scrap",
        materialName: "",
        unitsLost: "",
        reworkQuantity: "",
        eventName: "",
        financialImpactUSD: "",
        linkedRcaId: "",
        date: todayStr
      });
    } catch (err) {
      console.error("Create scrap/rework error:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Delete record "${name || id}"?`)) {
      await deleteLoss(id);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2, margin: 0 }}>
            Scrap & Reprocessing
          </h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            Track rejected material, reprocessing quantities, and scrap costs across production stages.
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
            variant={selectedStage === "PACKAGING" ? "primary" : "secondary"}
            onClick={() => setSelectedStage("PACKAGING")}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Packaging Scrap & Rejects
          </Button>
          <Button
            variant={selectedStage === "PROCESSING" ? "primary" : "secondary"}
            onClick={() => setSelectedStage("PROCESSING")}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Processing Rework
          </Button>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setFormErrors({}); setIsCreateModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Report Scrap or Reprocessing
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
          title="Scrap Cost"
          value={`$${totalFinancialLoss.toLocaleString()}`}
          unit="Financial impact from scrap & rework"
          icon={DollarSign}
          colorVariant="rose"
        />
        <StatCard
          title="Rejected Units"
          value={totalRejectedUnits.toLocaleString()}
          unit="Total rejected / scrapped units"
          icon={PackageX}
          colorVariant="amber"
        />
        <StatCard
          title="Total Scrap Cases"
          value={stageLosses.length.toString()}
          unit="Logged cases in database"
          icon={ClipboardList}
          colorVariant="cyan"
        />
      </div>

      {/* Table Card */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
          <h2 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Scrap & Reprocessing Records
          </h2>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: "220px" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                type="text"
                placeholder="Search by ID, material, machine, or reason..."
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
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Material / Reason</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Type & Stage</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Machine / Production Line</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Rejected / Reprocess Qty</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Scrap Cost</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Related Investigation</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Date</th>
                <th style={{ padding: "11px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLosses.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No scrap or reprocessing records found. Click <strong>Report Scrap or Reprocessing</strong> to add a record.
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
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{l.materialName || l.eventName}</div>
                        {l.materialName && <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{l.eventName}</div>}
                        {l.reportedBy && <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Reported by: {l.reportedBy}</div>}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <Badge variant={l.recordType === "Reprocessing" ? "amber" : "rose"}>{l.recordType || "Scrap"}</Badge>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "3px" }}>{l.stage || "PACKAGING"}</div>
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>{assetLabel}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{lineLabel}</div>
                      </td>
                      <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)", fontSize: "12px" }}>
                        <div>Rejected: <strong>{Number(l.unitsLost || 0).toLocaleString()}</strong></div>
                        {Number(l.reworkQuantity) > 0 && (
                          <div style={{ color: "#D97706" }}>Reprocess: <strong>{Number(l.reworkQuantity).toLocaleString()}</strong></div>
                        )}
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

      {/* Report Scrap or Reprocessing Modal */}
      {isCreateModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Trash2 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Report Scrap or Reprocessing
                </h2>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "82vh", overflowY: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Record Type *</label>
                  <select
                    value={formData.recordType}
                    onChange={(e) => setFormData({ ...formData, recordType: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Scrap">Scrap (Rejected)</option>
                    <option value="Reprocessing">Reprocessing (Rework)</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Production Stage *</label>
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Machine / Equipment</label>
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

              <div>
                <label className="form-label">Material / Product *</label>
                <input
                  type="text"
                  placeholder="e.g., Vacuum Pouches, Smoked Sausage Batch, Outer Cartons"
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Rejected Quantity</label>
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
                  <label className="form-label">Reprocessing Qty</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={formData.reworkQuantity}
                    onChange={(e) => setFormData({ ...formData, reworkQuantity: e.target.value })}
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
                <label className="form-label">Reason *</label>
                <textarea
                  rows={2}
                  placeholder="Describe why the material was scrapped or sent for reprocessing..."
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
                  {isSubmitting ? "Saving..." : "Report Scrap or Reprocessing"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
