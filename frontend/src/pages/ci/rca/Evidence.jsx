import React, { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  Plus,
  Download,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Layers,
  ArrowRight,
  Trash2,
  ShieldCheck,
  Activity,
  Search,
  X,
  FileCheck,
  Pencil,
  Eye,
  Paperclip,
  Image,
  FileSpreadsheet,
  Cpu
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import { useCI } from "../../../context/CIContext";
import { useApp } from "../../../context/AppContext";
import ciService from "../../../services/ciService";

export function Evidence() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const {
    evidenceList = [],
    investigations = [],
    addEvidence,
    updateEvidence,
    deleteEvidence,
    refreshEvidence,
    refreshInvestigations,
    currentUser
  } = useCI();

  const [selectedRcaFilter, setSelectedRcaFilter] = useState("ALL");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const tableRef = useRef(null);
  const scrollToTable = () => {
    setTimeout(() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [viewingEvidence, setViewingEvidence] = useState(null);
  const [editingEvidence, setEditingEvidence] = useState(null);

  useEffect(() => {
    refreshEvidence?.();
    refreshInvestigations?.();
  }, [refreshEvidence, refreshInvestigations]);

  const EVIDENCE_TYPES = [
    "Inspection Photo",
    "Machine / Sensor Data",
    "Lab Report",
    "Maintenance Record",
    "Quality Inspection",
    "Production Record",
    "Other"
  ];

  const [newEvidence, setNewEvidence] = useState({
    rcaId: investigations[0]?.id || "",
    type: "Inspection Photo",
    title: "",
    sampleId: "",
    details: "",
    fileUrl: "",
    fileName: "",
    uploadedBy: currentUser?.name || currentUser || ""
  });
  const [selectedFileObj, setSelectedFileObj] = useState(null);
  const [evidenceErrors, setEvidenceErrors] = useState({});
  const [isUploading, setIsUploading] = useState(false);

  // Keep default RCA in sync
  useEffect(() => {
    if (!newEvidence.rcaId && investigations.length > 0) {
      setNewEvidence((prev) => ({ ...prev, rcaId: investigations[0].id }));
    }
  }, [investigations, newEvidence.rcaId]);

  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedExts = [".jpg", ".jpeg", ".png", ".pdf", ".csv", ".xls", ".xlsx", ".txt"];
    const lowerName = file.name.toLowerCase();
    if (!allowedExts.some((ext) => lowerName.endsWith(ext))) {
      setEvidenceErrors((p) => ({
        ...p,
        file: "Unsupported file type. Allowed: JPG, JPEG, PNG, PDF, CSV, XLS, XLSX, TXT."
      }));
      setSelectedFileObj(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setEvidenceErrors((p) => ({ ...p, file: "File size must be under 10 MB." }));
      setSelectedFileObj(null);
      return;
    }
    setSelectedFileObj(file);
    setNewEvidence((prev) => ({ ...prev, fileName: file.name }));
    setEvidenceErrors((p) => ({ ...p, file: undefined }));
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!newEvidence.rcaId) errors.rcaId = "Please select a Related Investigation.";
    if (!newEvidence.type) errors.type = "Please select an Evidence Type.";
    if (!newEvidence.title.trim()) errors.title = "Evidence Name is required.";
    if (!selectedFileObj && !newEvidence.fileUrl) errors.file = "Please upload an evidence file.";
    if (!newEvidence.details.trim()) errors.details = "Evidence Notes are required.";

    if (Object.keys(errors).length > 0) {
      setEvidenceErrors(errors);
      addToast("Please fill in all required fields.", "warning");
      return;
    }

    setIsUploading(true);
    try {
      let uploadedFileUrl = newEvidence.fileUrl || null;
      if (selectedFileObj) {
        const base64Data = await readFileAsBase64(selectedFileObj);
        const uploadRes = await ciService.uploadEvidenceFile({
          fileName: selectedFileObj.name,
          mimeType: selectedFileObj.type,
          base64Data
        });
        const uploadData = uploadRes?.data || uploadRes;
        uploadedFileUrl = uploadData?.fileUrl || uploadedFileUrl;
      }

      await addEvidence({
        rcaId: newEvidence.rcaId,
        type: newEvidence.type,
        title: newEvidence.title.trim(),
        sampleId: newEvidence.sampleId?.trim() || null,
        details: newEvidence.details.trim(),
        fileUrl: uploadedFileUrl,
        uploadedBy: newEvidence.uploadedBy || currentUser?.name || currentUser || "",
        date: new Date().toISOString().substring(0, 10)
      });

      setIsAddModalOpen(false);
      setSelectedFileObj(null);
      setEvidenceErrors({});
      setNewEvidence({
        rcaId: investigations[0]?.id || "",
        type: "Inspection Photo",
        title: "",
        sampleId: "",
        details: "",
        fileUrl: "",
        fileName: "",
        uploadedBy: currentUser?.name || currentUser || ""
      });
      await refreshEvidence?.();
    } catch (err) {
      addToast(`Error saving evidence: ${err.message}`, "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenEdit = (ev) => {
    setEditingEvidence({
      id: ev.id,
      rcaId: ev.rcaId,
      type: ev.type,
      title: ev.title || "",
      sampleId: ev.sampleId || "",
      details: ev.details || "",
      fileUrl: ev.fileUrl || "",
      uploadedBy: ev.uploadedBy || ""
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingEvidence) return;
    if (!editingEvidence.title.trim() || !editingEvidence.details.trim()) {
      addToast("Evidence Name and Evidence Notes are required.", "warning");
      return;
    }
    try {
      const payload = {
        rcaId: editingEvidence.rcaId,
        type: editingEvidence.type,
        title: editingEvidence.title.trim(),
        sampleId: editingEvidence.sampleId?.trim() || null,
        details: editingEvidence.details.trim()
      };
      if (updateEvidence) {
        await updateEvidence(editingEvidence.id, payload);
      } else {
        await ciService.updateEvidence(editingEvidence.id, payload);
      }
      setEditingEvidence(null);
      await refreshEvidence?.();
      addToast(`Evidence ${editingEvidence.id} updated successfully.`, "success");
    } catch (err) {
      addToast(`Failed to update evidence: ${err.message}`, "error");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(`Are you sure you want to delete evidence record ${id}? This action cannot be undone.`)) {
      return;
    }
    try {
      await deleteEvidence(id);
      await refreshEvidence?.();
    } catch (err) {
      addToast(`Failed to delete evidence: ${err.message}`, "error");
    }
  };

  const handleExportCSV = () => {
    const headers = "Evidence ID,Linked RCA,Category,Title,Details,Attachment,Uploaded By,Date\n";
    const rows = filteredItems
      .map(
        (ev) =>
          `"${ev.id}","${ev.rcaId}","${ev.type}","${ev.title.replace(/"/g, '""')}","${ev.details.replace(/"/g, '""')}","${ev.fileUrl || "None"}","${ev.uploadedBy}","${ev.date}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RCA_Evidence_Locker_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Evidence records exported to CSV.", "info");
  };

  const getCategoryBadgeVariant = (type) => {
    const lower = (type || "").toLowerCase();
    if (lower.includes("scada") || lower.includes("telemetry")) return "emerald";
    if (lower.includes("photo") || lower.includes("physical")) return "cyan";
    if (lower.includes("lab") || lower.includes("qc")) return "purple";
    return "amber";
  };

  const getAttachmentIcon = (fileUrl, type) => {
    const lower = ((fileUrl || "") + (type || "")).toLowerCase();
    if (lower.includes(".jpg") || lower.includes(".png") || lower.includes("photo") || lower.includes("image")) {
      return <Image size={13} color="#0284C7" />;
    }
    if (lower.includes(".csv") || lower.includes(".xls") || lower.includes("scada")) {
      return <FileSpreadsheet size={13} color="#059669" />;
    }
    return <Paperclip size={13} color="#8C5B23" />;
  };

  const filteredItems = useMemo(() => {
    return evidenceList.filter((ev) => {
      const matchesRca = selectedRcaFilter === "ALL" || ev.rcaId === selectedRcaFilter;
      const matchesCategory = selectedCategoryFilter === "ALL" || ev.type === selectedCategoryFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        ev.title?.toLowerCase().includes(q) ||
        ev.details?.toLowerCase().includes(q) ||
        ev.rcaId?.toLowerCase().includes(q) ||
        ev.type?.toLowerCase().includes(q) ||
        ev.id?.toLowerCase().includes(q);

      return matchesRca && matchesCategory && matchesSearch;
    });
  }, [evidenceList, selectedRcaFilter, selectedCategoryFilter, searchQuery]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Evidence
            </h1>
            <Badge variant="cyan">{evidenceList.length} FILES</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setEvidenceErrors({}); setSelectedFileObj(null); setIsAddModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Evidence
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Total Evidence Files"
          value={evidenceList.length.toString()}
          unit="All Records"
          icon={FileText}
          colorVariant="cyan"
          style={selectedCategoryFilter === "ALL" ? { border: "2px solid #0284C7" } : undefined}
          onClick={() => { setSelectedCategoryFilter("ALL"); scrollToTable(); }}
        />
        <StatCard
          title="Machine Data"
          value={evidenceList.filter((i) => {
            const t = (i.type || "").toLowerCase();
            return t.includes("machine") || t.includes("sensor") || t.includes("scada");
          }).length.toString()}
          unit="Sensor Logs"
          icon={Activity}
          colorVariant="emerald"
          style={selectedCategoryFilter === "Machine / Sensor Data" ? { border: "2px solid #059669" } : undefined}
          onClick={() => { setSelectedCategoryFilter((prev) => (prev === "Machine / Sensor Data" ? "ALL" : "Machine / Sensor Data")); scrollToTable(); }}
        />
        <StatCard
          title="Photos & Reports"
          value={evidenceList.filter((i) => {
            const t = (i.type || "").toLowerCase();
            return t.includes("lab") || t.includes("photo") || t.includes("physical") || t.includes("report");
          }).length.toString()}
          unit="Proof Files"
          icon={ShieldCheck}
          colorVariant="amber"
          style={selectedCategoryFilter === "Inspection Photo" ? { border: "2px solid #D97706" } : undefined}
          onClick={() => { setSelectedCategoryFilter((prev) => (prev === "Inspection Photo" ? "ALL" : "Inspection Photo")); scrollToTable(); }}
        />
      </div>

      {/* Main Table Card */}
      <div ref={tableRef}>
      <Card
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid var(--border-subtle)",
          borderRadius: "14px",
          overflow: "hidden"
        }}
      >
        {/* Controls Bar */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            backgroundColor: "var(--bg-card-subtle)"
          }}
        >
          <div style={{ position: "relative", minWidth: "min(100%, 260px)", flex: 1 }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }}
            />
            <input
              type="text"
              placeholder="Search evidence ID, title, findings, or RCA reference..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{
                paddingLeft: "36px",
                backgroundColor: "#FFFFFF",
                fontSize: "12px",
                width: "100%"
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Evidence Types</option>
              {EVIDENCE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <select
              value={selectedRcaFilter}
              onChange={(e) => setSelectedRcaFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Investigations ({investigations.length})</option>
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.id} — {inv.title.substring(0, 26)}...
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Linked RCA</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Evidence Artifact</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Category</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Attachment / File</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Empirical Observations</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Chain of Custody</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No evidence records found for the selected criteria. Click <strong>&quot;+ Log Evidence&quot;</strong> to archive empirical artifacts.
                  </td>
                </tr>
              ) : (
                filteredItems.map((ev) => (
                  <tr key={ev.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    {/* Linked RCA */}
                    <td style={{ padding: "12px 16px" }}>
                      <button
                        onClick={() => navigate("/ci/rca/investigations")}
                        title="Jump to Investigation"
                        style={{
                          background: "transparent",
                          border: "none",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          fontFamily: "var(--font-mono)",
                          fontWeight: 800,
                          fontSize: "12px",
                          color: "#8C5B23"
                        }}
                      >
                        <span>{ev.rcaId}</span>
                        <ExternalLink size={11} />
                      </button>
                    </td>

                    {/* Title + ID */}
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>
                        {ev.title}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", marginTop: "2px" }}>
                        Artifact ID: {ev.id}
                      </div>
                    </td>

                    {/* Category */}
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant={getCategoryBadgeVariant(ev.type)}>
                        {ev.type}
                      </Badge>
                    </td>

                    {/* Attachment / File */}
                    <td style={{ padding: "12px 16px" }}>
                      {ev.fileUrl ? (
                        <div
                          onClick={() => setViewingEvidence(ev)}
                          title="Click to preview attachment"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "4px 8px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            border: "1px solid var(--border-subtle)",
                            fontSize: "11px",
                            fontWeight: 700,
                            color: "var(--text-primary)",
                            cursor: "pointer"
                          }}
                        >
                          {getAttachmentIcon(ev.fileUrl, ev.type)}
                          <span style={{ maxWidth: "140px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {ev.fileUrl}
                          </span>
                        </div>
                      ) : (
                        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>None attached</span>
                      )}
                    </td>

                    {/* Details & Observations */}
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)", maxWidth: "280px" }}>
                      <div style={{ overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", lineHeight: 1.4 }}>
                        {ev.details}
                      </div>
                    </td>

                    {/* Chain of Custody */}
                    <td style={{ padding: "12px 16px", fontSize: "11.5px", color: "var(--text-muted)" }}>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{ev.uploadedBy}</div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: "11px" }}>{ev.date}</div>
                    </td>

                    {/* ACTIONS Column */}
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        {/* 1. View / Inspect Button */}
                        <button
                          onClick={() => setViewingEvidence(ev)}
                          title="Inspect Evidence Artifact"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "var(--text-primary)",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Eye size={13} />
                        </button>

                        {/* 2. Edit Button */}
                        <button
                          onClick={() => handleOpenEdit(ev)}
                          title="Edit Evidence Record"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "rgba(2, 132, 199, 0.08)",
                            color: "#0284C7",
                            border: "1px solid rgba(2, 132, 199, 0.25)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Pencil size={13} />
                        </button>

                        {/* 3. Jump to RCA */}
                        <button
                          onClick={() => navigate("/ci/rca/investigations")}
                          title={`Open ${ev.rcaId} Investigation`}
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "#8C5B23",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <ExternalLink size={13} />
                        </button>

                        {/* 4. Delete Button */}
                        <button
                          onClick={() => handleDelete(ev.id)}
                          title="Delete Evidence Record"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "rgba(239, 68, 68, 0.08)",
                            color: "#EF4444",
                            border: "1px solid rgba(239, 68, 68, 0.25)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      {/* ======================================================================= */}
      {/* 1. VIEW / INSPECT EVIDENCE MODAL */}
      {/* ======================================================================= */}
      {viewingEvidence && (
        <div className="modal-backdrop" onClick={() => setViewingEvidence(null)}>
          <div className="modal-content" style={{ maxWidth: "620px", margin: "16px", maxHeight: "88vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <FileText size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Evidence Inspection Dossier — {viewingEvidence.id}
                </h2>
              </div>
              <button onClick={() => setViewingEvidence(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Evidence Title & Category */}
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                  <Badge variant={getCategoryBadgeVariant(viewingEvidence.type)}>{viewingEvidence.type}</Badge>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    Linked to Case: <strong style={{ color: "#8C5B23" }}>{viewingEvidence.rcaId}</strong>
                  </span>
                </div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: "4px 0 0 0" }}>
                  {viewingEvidence.title}
                </h3>
              </div>

              {/* Evidence Notes Box */}
              <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "14px", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Evidence Notes
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-primary)", marginTop: "6px", lineHeight: 1.5 }}>
                  {viewingEvidence.details}
                </div>
                {viewingEvidence.sampleId && (
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "8px" }}>
                    <strong>Batch / Sample ID:</strong> {viewingEvidence.sampleId}
                  </div>
                )}
              </div>

              {/* Attachment Preview Box */}
              <div style={{ backgroundColor: "rgba(2, 132, 199, 0.04)", padding: "14px", borderRadius: "8px", border: "1px solid rgba(2, 132, 199, 0.2)" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#0284C7", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "6px" }}>
                  <Paperclip size={13} />
                  Attached File
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "8px", gap: "8px" , flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                    {getAttachmentIcon(viewingEvidence.fileUrl, viewingEvidence.type)}
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {viewingEvidence.fileUrl || "No file attached"}
                    </span>
                  </div>
                  {viewingEvidence.fileUrl && (
                    <a href={viewingEvidence.fileUrl} target="_blank" rel="noreferrer" style={{ fontSize: "11px", fontWeight: 700, color: "#0284C7", whiteSpace: "nowrap" }}>
                      Open File
                    </a>
                  )}
                </div>
              </div>

              {/* Evidence History */}
              <div style={{ borderTop: "1px dashed var(--border-subtle)", paddingTop: "12px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: "8px" }}>
                  Evidence History
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", fontSize: "12px" }}>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Uploaded By:</span>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{viewingEvidence.uploadedBy || "-"}</div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Uploaded Date &amp; Time:</span>
                    <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {viewingEvidence.createdAt ? new Date(viewingEvidence.createdAt).toLocaleString() : viewingEvidence.date}
                    </div>
                  </div>
                  {viewingEvidence.updatedBy && (
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Last Updated By:</span>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{viewingEvidence.updatedBy}</div>
                    </div>
                  )}
                  {viewingEvidence.updatedAt && (
                    <div>
                      <span style={{ color: "var(--text-muted)" }}>Last Updated Date:</span>
                      <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                        {new Date(viewingEvidence.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
                {Array.isArray(viewingEvidence.activityHistory) && viewingEvidence.activityHistory.length > 0 && (
                  <div style={{ marginTop: "8px", display: "flex", flexDirection: "column", gap: "4px" }}>
                    {viewingEvidence.activityHistory.map((item, idx) => (
                      <div key={idx} style={{ fontSize: "11px", color: "var(--text-secondary)", backgroundColor: "var(--bg-card-subtle)", padding: "5px 8px", borderRadius: "4px" }}>
                        <strong>{item.action}</strong> by {item.by} ({item.at ? new Date(item.at).toLocaleString() : "-"}) {item.details ? `— ${item.details}` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewingEvidence(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const ev = viewingEvidence;
                    setViewingEvidence(null);
                    handleOpenEdit(ev);
                  }}
                >
                  Edit Evidence
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================= */}
      {/* 2. EDIT EVIDENCE MODAL */}
      {/* ======================================================================= */}
      {editingEvidence && (
        <div className="modal-backdrop" onClick={() => setEditingEvidence(null)}>
          <div className="modal-content" style={{ maxWidth: "540px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Pencil size={18} color="#0284C7" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Evidence {editingEvidence.id}
                </h2>
              </div>
              <button onClick={() => setEditingEvidence(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Related Investigation</label>
                  <select
                    value={editingEvidence.rcaId}
                    onChange={(e) => setEditingEvidence({ ...editingEvidence, rcaId: e.target.value })}
                    className="form-select"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {investigations.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.id} — {inv.title.substring(0, 24)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Evidence Type</label>
                  <select
                    value={editingEvidence.type}
                    onChange={(e) => setEditingEvidence({ ...editingEvidence, type: e.target.value })}
                    className="form-select"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {EVIDENCE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Evidence Name *</label>
                <input
                  type="text"
                  required
                  value={editingEvidence.title}
                  onChange={(e) => setEditingEvidence({ ...editingEvidence, title: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Batch / Sample ID (Optional)</label>
                <input
                  type="text"
                  placeholder="Optional batch or sample reference"
                  value={editingEvidence.sampleId || ""}
                  onChange={(e) => setEditingEvidence({ ...editingEvidence, sampleId: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Original Uploaded File (Preserved)</label>
                <div style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
                  {editingEvidence.fileUrl || "No file attached"}
                </div>
              </div>

              <div>
                <label className="form-label">Evidence Notes *</label>
                <textarea
                  rows={3}
                  required
                  value={editingEvidence.details}
                  onChange={(e) => setEditingEvidence({ ...editingEvidence, details: e.target.value })}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingEvidence(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================= */}
      {/* 3. ADD EVIDENCE MODAL */}
      {/* ======================================================================= */}
      {isAddModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "540px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <FileText size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Evidence
                </h2>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdd} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "12px", maxHeight: "82vh", overflowY: "auto" }}>
              <div>
                <label className="form-label">Related Investigation *</label>
                {investigations.length === 0 ? (
                  <div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "rgba(245, 158, 11, 0.1)", border: "1px solid rgba(245, 158, 11, 0.3)", fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" , flexWrap: "wrap" }}>
                    <span style={{ color: "#92400E" }}>No investigations found. Create an investigation first to link evidence.</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => { setIsAddModalOpen(false); navigate("/ci/rca/investigations"); }}
                      style={{ fontSize: "11px", whiteSpace: "nowrap" }}
                    >
                      Go to Investigations
                    </Button>
                  </div>
                ) : (
                  <select
                    value={newEvidence.rcaId}
                    onChange={(e) => { setNewEvidence({ ...newEvidence, rcaId: e.target.value }); setEvidenceErrors((p) => ({ ...p, rcaId: undefined })); }}
                    className="form-select"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Related Investigation --</option>
                    {investigations.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.id} — {inv.title}
                      </option>
                    ))}
                  </select>
                )}
                {evidenceErrors.rcaId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{evidenceErrors.rcaId}</div>}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Evidence Type *</label>
                  <select
                    value={newEvidence.type}
                    onChange={(e) => { setNewEvidence({ ...newEvidence, type: e.target.value }); setEvidenceErrors((p) => ({ ...p, type: undefined })); }}
                    className="form-select"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {EVIDENCE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  {evidenceErrors.type && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{evidenceErrors.type}</div>}
                </div>

                <div>
                  <label className="form-label">Batch / Sample ID (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. BATCH-2026-104"
                    value={newEvidence.sampleId}
                    onChange={(e) => setNewEvidence({ ...newEvidence, sampleId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Evidence Name *</label>
                <input
                  type="text"
                  placeholder="Enter a clear name (e.g., Door Gasket Inspection Photo)"
                  value={newEvidence.title}
                  onChange={(e) => { setNewEvidence({ ...newEvidence, title: e.target.value }); setEvidenceErrors((p) => ({ ...p, title: undefined })); }}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
                {evidenceErrors.title && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{evidenceErrors.title}</div>}
              </div>

              <div>
                <label className="form-label">Upload File * (JPG, PNG, PDF, CSV, XLS, XLSX, TXT)</label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,.csv,.xls,.xlsx,.txt"
                  onChange={handleFileChange}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF", padding: "6px 10px" }}
                />
                {selectedFileObj && (
                  <div style={{ fontSize: "11px", color: "#059669", marginTop: "4px", fontWeight: 600 }}>
                    Selected: {selectedFileObj.name} ({Math.max(1, Math.round(selectedFileObj.size / 1024))} KB)
                  </div>
                )}
                {evidenceErrors.file && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{evidenceErrors.file}</div>}
              </div>

              <div>
                <label className="form-label">Evidence Notes *</label>
                <textarea
                  rows={3}
                  placeholder="Write your observations for this photo, lab report, machine data, or maintenance record..."
                  value={newEvidence.details}
                  onChange={(e) => { setNewEvidence({ ...newEvidence, details: e.target.value }); setEvidenceErrors((p) => ({ ...p, details: undefined })); }}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
                {evidenceErrors.details && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{evidenceErrors.details}</div>}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isUploading || investigations.length === 0}>
                  {isUploading ? "Uploading..." : "Save Evidence"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
