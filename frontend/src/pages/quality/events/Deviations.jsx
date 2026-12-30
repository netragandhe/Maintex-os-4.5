import React, { useState, useEffect } from "react";
import { 
  AlertTriangle, Plus, Search, Microscope, FileSpreadsheet, 
  Info, CheckCircle2, ShieldAlert, Clock, RefreshCw, X, ArrowRight, Activity, Trash2
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { Modal } from "../../../components/common/Modal";
import { useApp } from "../../../context/AppContext";
import { qualityService } from "../../../services/qualityService";
import { useNavigate } from "react-router-dom";

export function Deviations() {
  const { addToast } = useApp();
  const navigate = useNavigate();

  const [deviations, setDeviations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDeviation, setSelectedDeviation] = useState(null);

  // Form State
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formSeverity, setFormSeverity] = useState("MAJOR");
  const [formHoldId, setFormHoldId] = useState("");
  const [devErrors, setDevErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [showAddCatModal, setShowAddCatModal] = useState(false);
  const [newCatData, setNewCatData] = useState({ name: "", code: "", description: "" });
  const [savingCat, setSavingCat] = useState(false);

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setFormTitle("");
    setFormDesc("");
    setFormSeverity("MAJOR");
    setFormHoldId("");
    setDevErrors({});
  };

  const [categories, setCategories] = useState([]);

  const fetchCategories = async () => {
    try {
      const res = await qualityService.getDeviationCategories();
      const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setCategories(list);
      if (list.length > 0) {
        setFormCategory(prev => prev || list[0].code || list[0].name);
      } else {
        setFormCategory("");
      }
    } catch (err) {
      console.warn("Could not load categories:", err);
    }
  };

  const handleQuickAddCategory = async (e) => {
    e.preventDefault();
    if (!newCatData.name.trim()) {
      addToast("Please enter category name", "warning");
      return;
    }
    setSavingCat(true);
    try {
      await qualityService.saveDeviationCategory(newCatData);
      addToast(`Category "${newCatData.name}" saved to Database!`, "success");
      await fetchCategories();
      const codeToSelect = newCatData.code ? newCatData.code.toUpperCase().replace(/\s+/g, "_") : newCatData.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_");
      setFormCategory(codeToSelect);
      setShowAddCatModal(false);
      setNewCatData({ name: "", code: "", description: "" });
    } catch (err) {
      console.error("Failed to add category:", err);
      addToast("Failed to save category", "error");
    } finally {
      setSavingCat(false);
    }
  };

  const fetchDeviations = async () => {
    setLoading(true);
    try {
      const res = await qualityService.getDeviations();
      const rawList = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
      setDeviations(rawList);
    } catch (err) {
      console.error("Failed to load deviations", err);
      setDeviations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeviations();
    fetchCategories();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!formTitle.trim()) errs.title = "Deviation title is required.";
    if (!formDesc.trim()) errs.desc = "Description is required.";
    if (Object.keys(errs).length > 0) {
      setDevErrors(errs);
      return;
    }
    setDevErrors({});

    setSubmitting(true);
    try {
      const payload = {
        title: formTitle.trim(),
        description: formDesc.trim(),
        category: formCategory,
        severity: formSeverity,
        holdId: formHoldId.trim() || "None"
      };

      await qualityService.reportDeviation(payload);
      await fetchDeviations();
      addToast("Quality deviation logged successfully.", "success");
      closeCreateModal();
    } catch (err) {
      console.error(err);
      addToast("Error reporting deviation to backend.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDeviation = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this Quality Deviation?")) return;
    try {
      await qualityService.deleteDeviation(id);
      setDeviations(prev => prev.filter(d => (d.id !== id && d.deviationNumber !== id)));
      addToast("Quality deviation record deleted successfully.", "info");
    } catch (err) {
      console.error("Delete deviation error:", err);
      addToast("Failed to delete deviation.", "error");
    }
  };

  const handleStartInvestigation = async (dev) => {
    try {
      const devId = dev.deviationNumber || dev.id;
      const res = await qualityService.startInvestigation({ devId, title: `Investigation for ${devId}` });
      const invId = res?.data?.id;
      
      setDeviations(prev => prev.map(d => (d.deviationNumber === devId || d.id === devId) ? { ...d, status: "Under Investigation" } : d));
      addToast(invId ? `Investigation ${invId} initiated for deviation ${devId}.` : `Investigation initiated for deviation ${devId}.`, "success");
      
      setTimeout(() => {
        navigate("/quality/events/investigations");
      }, 1000);
    } catch (err) {
      console.error(err);
      addToast("Failed to start investigation", "error");
    }
  };

  const handleExportCSV = async () => {
    try {
      await qualityService.exportDeviations({ count: deviations.length });
    } catch (err) {
      console.warn("Export deviations telemetry warning:", err);
    }

    const headers = "Deviation ID,Title,Category,Severity,Status,Linked Hold,Date\n";
    const rows = deviations.map(d => `"${d.deviationNumber || d.id}","${d.title || d.description}","${d.category || '—'}","${d.severity || '—'}","${d.status || 'Open'}","${d.holdId || 'None'}","${d.createdAt || '—'}"`).join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Quality_Deviations_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    addToast("Deviations log exported as CSV.", "info");
  };

  const filteredDeviations = deviations.filter(d => {
    const matchesSearch = (d.deviationNumber || d.id || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (d.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (d.description || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (d.holdId || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSeverity = severityFilter === "ALL" || (d.severity || "").toUpperCase() === severityFilter;
    return matchesSearch && matchesSeverity;
  });

  const totalDevs = deviations.length;
  const openDevs = deviations.filter(d => d.status === "Open" || d.status === "UNDER_INVESTIGATION").length;
  const underInv = deviations.filter(d => d.status === "Under Investigation" || d.status === "UNDER_INVESTIGATION").length;
  const resolved = deviations.filter(d => d.status === "Resolved" || d.status === "CLOSED").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", paddingBottom: "40px" }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <AlertTriangle size={20} color="#C89547" />
            </div>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
              Quality Deviations
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <Button variant="outline" icon={FileSpreadsheet} onClick={handleExportCSV}>
            Export Logs
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setShowCreateModal(true)}>
            Report Deviation
          </Button>
        </div>
      </div>

      {!loading && categories.length === 0 && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "12px",
            border: "1px solid #F59E0B",
            backgroundColor: "#FFFBEB",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "13px",
            color: "#92400E"
          }}
        >
          <div>
            <strong>No deviation categories configured for this organization.</strong>{" "}
            Configure master deviation categories in{" "}
            <strong>Master Data → Quality Specifications → Deviation Categories</strong> (<code>/master-data/quality-specs</code>) or add one here.
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Button variant="outline" size="sm" onClick={() => navigate("/master-data/quality-specs")}>
              Configure in Master Data
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => setShowAddCatModal(true)}>
              + Add Category
            </Button>
          </div>
        </div>
      )}

      {/* KPI Overview Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <Card interactive onClick={() => { setSeverityFilter("ALL"); document.getElementById("qa-dev-table")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Total Deviations</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              All
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {totalDevs}
          </div>
        </Card>

        <Card interactive onClick={() => document.getElementById("qa-dev-table")?.scrollIntoView({ behavior: "smooth", block: "start" })} style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Open Issues</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(239, 68, 68, 0.12)", color: "#B91C1C", fontSize: "12px", fontWeight: 700 }}>
              Action Needed
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {openDevs}
          </div>
          <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "4px" }}>
            Needs QA review
          </div>
        </Card>

        <Card interactive onClick={() => document.getElementById("qa-dev-table")?.scrollIntoView({ behavior: "smooth", block: "start" })} style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>In Investigation</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              In Progress
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {underInv}
          </div>
          <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "4px" }}>
            Root cause review active
          </div>
        </Card>

        <Card interactive onClick={() => document.getElementById("qa-dev-table")?.scrollIntoView({ behavior: "smooth", block: "start" })} style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Resolved &amp; Closed</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Verified
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {resolved}
          </div>
          <div style={{ fontSize: "12px", color: "#8B6914", marginTop: "4px" }}>
            Reviewed &amp; cleared
          </div>
        </Card>
      </div>

      {/* Search & Filter Bar */}
      <Card style={{ padding: "16px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: "min(100%, 260px)", maxWidth: "450px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF", borderRadius: "10px", padding: "8px 14px" }}>
          <Search size={18} color="#6B5B4E" />
          <input 
            type="text" 
            placeholder="Search by ID, summary, lot, hold reference..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ border: "none", background: "transparent", outline: "none", width: "100%", fontSize: "13px", color: "#2B1D11" }}
          />
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Severity Filter:</span>
          {["ALL", "CRITICAL", "MAJOR", "MINOR"].map(sev => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              style={{
                padding: "6px 14px",
                borderRadius: "8px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                border: severityFilter === sev ? "1px solid #C89547" : "1px solid #E8DDCF",
                backgroundColor: severityFilter === sev ? "rgba(200, 149, 71, 0.15)" : "#FFFFFF",
                color: severityFilter === sev ? "#8B6914" : "#6B5B4E",
                transition: "all 0.2s"
              }}
            >
              {sev}
            </button>
          ))}
        </div>
      </Card>

      {/* Structured Table Card */}
      <Card style={{ padding: "0", borderRadius: "16px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF", overflow: "hidden" }}>
        <div style={{ padding: "18px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#2B1D11", margin: 0 }}>
              Logged Deviation Records ({filteredDeviations.length})
            </h3>
            <div id="qa-dev-table" style={{ scrollMarginTop: "16px" }} />
            <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#6B5B4E" }}>
              Track quality issues, out-of-range checks, and corrective actions.
            </p>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ backgroundColor: "#FAF8F5", borderBottom: "1px solid #E8DDCF" }}>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Deviation ID</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Excursion Description</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Category</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Severity</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Linked Hold</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeviations.map((d, index) => {
                const isOpen = d.status === "Open" || d.status === "UNDER_INVESTIGATION";
                const isUnderInv = d.status === "Under Investigation" || d.status === "UNDER_INVESTIGATION";
                const isResolved = d.status === "Resolved" || d.status === "CLOSED";

                return (
                  <tr 
                    key={d.id || index}
                    style={{ 
                      borderBottom: index === filteredDeviations.length - 1 ? "none" : "1px solid #F0E8DD",
                      transition: "background 0.15s"
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#FAF8F5"}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                  >
                    <td style={{ padding: "16px 20px", fontWeight: 700, color: "#2B1D11" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <div style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: isOpen ? "#EF4444" : "#C89547" }} />
                        <span>{d.deviationNumber || d.id}</span>
                      </div>
                    </td>
                    <td style={{ padding: "16px 20px", maxWidth: "340px" }}>
                      <div style={{ fontWeight: 600, color: "#2B1D11" }}>{d.title || d.description}</div>
                      <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {d.description}
                      </div>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <span style={{ padding: "4px 8px", borderRadius: "6px", backgroundColor: "#F4EDE4", color: "#6B5B4E", fontSize: "11px", fontWeight: 600 }}>
                        {d.category || "PROCESS_DEVIATION"}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <span style={{ 
                        padding: "4px 10px", 
                        borderRadius: "6px", 
                        fontSize: "11px", 
                        fontWeight: 700,
                        backgroundColor: d.severity === "CRITICAL" ? "rgba(239, 68, 68, 0.12)" : "rgba(200, 149, 71, 0.15)",
                        color: d.severity === "CRITICAL" ? "#B91C1C" : "#8B6914"
                      }}>
                        {d.severity || "—"}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      {d.holdId && d.holdId !== "None" ? (
                        <span style={{ color: "#8B6914", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}>
                          <ShieldAlert size={14} /> {d.holdId}
                        </span>
                      ) : (
                        <span style={{ color: "#A89A8E" }}>None</span>
                      )}
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <span style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "4px 10px",
                        borderRadius: "8px",
                        fontSize: "11px",
                        fontWeight: 700,
                        backgroundColor: isOpen ? "rgba(200, 149, 71, 0.15)" : "rgba(200, 149, 71, 0.25)",
                        color: isOpen ? "#8B6914" : "#2B1D11",
                        border: "1px solid rgba(200, 149, 71, 0.3)"
                      }}>
                        {d.status || "Open"}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
                        <Button 
                          variant="secondary" 
                          size="sm" 
                          icon={Search} 
                          onClick={() => setSelectedDeviation(d)}
                        >
                          View Details
                        </Button>
                        {isOpen && !isUnderInv && (
                          <Button 
                            variant="primary" 
                            size="sm" 
                            icon={Microscope} 
                            onClick={() => handleStartInvestigation(d)}
                          >
                            Start Investigation
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          icon={Trash2}
                          onClick={(e) => handleDeleteDeviation(d.id || d.deviationNumber, e)}
                          title="Delete Deviation"
                          style={{ borderColor: "#FECACA", color: "#EF4444", padding: "6px 10px" }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredDeviations.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ padding: "40px", textAlign: "center", color: "#6B5B4E" }}>
                    No deviations found matching current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: Report New Deviation */}
      <Modal
        isOpen={showCreateModal}
        onClose={closeCreateModal}
        title="Report Quality Excursion / Deviation"
        maxWidth="560px"
      >
            <form noValidate onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label htmlFor="dev-title" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Deviation Title / Short Description *
                </label>
                <input
                  id="dev-title"
                  type="text"
                  placeholder="e.g. Smokehouse #2 temperature dip"
                  value={formTitle}
                  onChange={(e) => {
                    setFormTitle(e.target.value);
                    if (devErrors.title) setDevErrors((prev) => ({ ...prev, title: "" }));
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(devErrors.title)}
                  aria-describedby={devErrors.title ? "dev-title-err" : undefined}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", boxSizing: "border-box" }}
                  required
                />
                {devErrors.title && (
                  <div id="dev-title-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                    {devErrors.title}
                  </div>
                )}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 700, color: "#2B1D11" }}>
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddCatModal(true)}
                      style={{
                        background: "rgba(140, 91, 35, 0.08)",
                        border: "1px solid rgba(140, 91, 35, 0.3)",
                        borderRadius: "5px",
                        padding: "2px 8px",
                        fontSize: "11px",
                        color: "#8C5B23",
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                      title="Add a new category directly to Database"
                    >
                      + Add Category
                    </button>
                  </div>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", backgroundColor: "#FFFFFF", outline: "none", boxSizing: "border-box" }}
                  >
                    {categories.length === 0 ? (
                      <option value="">No categories configured yet</option>
                    ) : (
                      <>
                        <option value="">-- Select Category --</option>
                        {categories.map((cat) => (
                          <option key={cat.id || cat.code} value={cat.code || cat.name}>
                            {cat.name} ({cat.code})
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                  {categories.length === 0 && (
                    <div style={{ marginTop: "6px", fontSize: "11.5px", color: "#92400E", backgroundColor: "#FFFBEB", padding: "6px 8px", borderRadius: "6px", border: "1px solid #FCD34D" }}>
                      Deviation categories are empty. Configure them in{" "}
                      <strong>Master Data → Quality Specifications → Deviation Categories</strong> (<code>/master-data/quality-specs</code>) or click <strong>+ Add Category</strong> above.
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                    Severity
                  </label>
                  <select
                    value={formSeverity}
                    onChange={(e) => setFormSeverity(e.target.value)}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", backgroundColor: "#FFFFFF", outline: "none", boxSizing: "border-box" }}
                  >
                    <option value="CRITICAL">Critical (Safety / Recall Risk)</option>
                    <option value="MAJOR">Major (Process Out of Spec)</option>
                    <option value="MINOR">Minor (Observation / Transient)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Linked Quarantine Hold ID (Optional)
                </label>
                <input 
                  type="text"
                  placeholder="e.g. HLD-401 or leave blank"
                  value={formHoldId}
                  onChange={(e) => setFormHoldId(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label htmlFor="dev-desc" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Excursion Detailed Description *
                </label>
                <textarea
                  id="dev-desc"
                  placeholder="Detail exact sensor readings, duration, operator observations, affected pallets..."
                  value={formDesc}
                  onChange={(e) => {
                    setFormDesc(e.target.value);
                    if (devErrors.desc) setDevErrors((prev) => ({ ...prev, desc: "" }));
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(devErrors.desc)}
                  aria-describedby={devErrors.desc ? "dev-desc-err" : undefined}
                  rows={4}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", resize: "vertical", boxSizing: "border-box" }}
                  required
                />
                {devErrors.desc && (
                  <div id="dev-desc-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                    {devErrors.desc}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button type="button" variant="outline" onClick={closeCreateModal}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? "Logging..." : "Log Deviation"}
                </Button>
              </div>
            </form>
      </Modal>

      {/* Modal: View Deviation Details */}
      {selectedDeviation && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(30, 20, 10, 0.5)",
          backdropFilter: "blur(4px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "20px"
        }}>
          <div style={{
            backgroundColor: "#FFFFFF",
            borderRadius: "20px",
            border: "1px solid #E8DDCF",
            width: "100%",
            maxWidth: "600px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            overflow: "hidden"
          }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FAF8F5" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Info size={18} color="#C89547" />
                </div>
                <div>
                  <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                    {selectedDeviation.deviationNumber || selectedDeviation.id} Dossier
                  </h3>
                  <span style={{ fontSize: "12px", color: "#6B5B4E" }}>Logged: {selectedDeviation.createdAt || "Recent Excursion"}</span>
                </div>
              </div>
              <button 
                onClick={() => setSelectedDeviation(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E", padding: "4px" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "18px" }}>
              <div style={{ padding: "14px 16px", borderRadius: "10px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#8B6914", textTransform: "uppercase" }}>Excursion Summary</span>
                <p style={{ margin: "6px 0 0 0", fontSize: "14px", fontWeight: 600, color: "#2B1D11" }}>
                  {selectedDeviation.title || selectedDeviation.description}
                </p>
                <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#6B5B4E" }}>
                  {selectedDeviation.description}
                </p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Category</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>{selectedDeviation.category || "PROCESS_DEVIATION"}</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Severity Tier</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#B91C1C" }}>{selectedDeviation.severity || "—"}</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Quarantine Hold</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#8B6914" }}>{selectedDeviation.holdId || "None"}</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Investigation Status</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>{selectedDeviation.status || "Open"}</span>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button variant="outline" onClick={() => setSelectedDeviation(null)}>
                  Close
                </Button>
                {selectedDeviation.status === "Open" && (
                  <Button 
                    variant="primary" 
                    icon={Microscope}
                    onClick={() => {
                      const dev = selectedDeviation;
                      setSelectedDeviation(null);
                      handleStartInvestigation(dev);
                    }}
                  >
                    Start Investigation
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QUICK ADD CATEGORY MODAL */}
      {showAddCatModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(38, 22, 3, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "16px"
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "460px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              border: "1px solid #E8DDCF",
              overflow: "hidden"
            }}
          >
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FAF7F2" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={18} color="#B27E33" />
                <h3 style={{ fontSize: "15px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                  Add Deviation Category
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowAddCatModal(false)} 
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "#6B5B4E" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleQuickAddCategory} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#6B5B4E", marginBottom: "4px", textTransform: "uppercase" }}>
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Foreign Material Contamination"
                  value={newCatData.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setNewCatData(prev => ({
                      ...prev,
                      name,
                      code: prev.code || name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')
                    }));
                  }}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #E8DDCF", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#6B5B4E", marginBottom: "4px", textTransform: "uppercase" }}>
                  Category Code (System ID)
                </label>
                <input
                  type="text"
                  placeholder="e.g. FOREIGN_MAT"
                  value={newCatData.code}
                  onChange={(e) => setNewCatData({ ...newCatData, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #E8DDCF", fontSize: "13px", fontFamily: "monospace", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#6B5B4E", marginBottom: "4px", textTransform: "uppercase" }}>
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Details regarding this deviation type..."
                  value={newCatData.description}
                  onChange={(e) => setNewCatData({ ...newCatData, description: e.target.value })}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #E8DDCF", fontSize: "12px", boxSizing: "border-box", resize: "vertical" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
                <Button variant="outline" type="button" onClick={() => setShowAddCatModal(false)} style={{ fontSize: "12px" }}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={savingCat} style={{ fontSize: "12px" }}>
                  {savingCat ? "Saving to DB..." : "Save to Database"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
