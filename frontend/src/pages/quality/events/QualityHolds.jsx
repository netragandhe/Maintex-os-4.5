import React, { useState, useEffect, useRef } from "react";
import { 
  AlertOctagon, Plus, Search, ShieldAlert, FileSpreadsheet, 
  RefreshCw, X, Info, CheckCircle2, ShieldCheck, ArrowRight, Trash2, Lock
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import { useRole } from "../../../context/RoleContext";
import { qualityService } from "../../../services/qualityService";
import { useNavigate } from "react-router-dom";

export function QualityHolds() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const navigate = useNavigate();
  const signedInReleaser =
    currentRole?.user?.name ||
    currentRole?.user?.email ||
    currentRole?.label ||
    "Authenticated User";

  const [holds, setHolds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedHold, setSelectedHold] = useState(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Form State
  const [formBatch, setFormBatch] = useState("");
  const [formLot, setFormLot] = useState("");
  const [formReason, setFormReason] = useState("");
  const [formSeverity, setFormSeverity] = useState("HIGH");
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Review State
  const [reviewAction, setReviewAction] = useState("RELEASE");
  const [reviewNotes, setReviewNotes] = useState("");
  const [releasePin, setReleasePin] = useState("");
  const [reviewErrors, setReviewErrors] = useState({});
  const [submittingReview, setSubmittingReview] = useState(false);

  const resetCreateForm = () => {
    setFormBatch("");
    setFormLot("");
    setFormReason("");
    setFormSeverity("HIGH");
    setFormErrors({});
  };

  const closeCreateModal = () => {
    resetCreateForm();
    setShowCreateModal(false);
  };

  const resetReviewForm = () => {
    setReviewAction("RELEASE");
    setReviewNotes("");
    setReleasePin("");
    setReviewErrors({});
  };

  const closeReviewModal = () => {
    resetReviewForm();
    setShowReviewModal(false);
    setSelectedHold(null);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (showReviewModal) closeReviewModal();
      else if (showCreateModal) closeCreateModal();
      else if (selectedHold) setSelectedHold(null);
    };
    if (showCreateModal || showReviewModal || selectedHold) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [showCreateModal, showReviewModal, selectedHold]);

  const fetchHolds = async () => {
    setLoading(true);
    try {
      const res = await qualityService.getHolds();
      const rawList = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
      setHolds(rawList);
    } catch (err) {
      console.error("Failed to load holds", err);
      setHolds([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHolds();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const cleanLot = formLot.trim();
    const cleanReason = formReason.trim();
    const nextErrors = {};
    if (!cleanLot) nextErrors.lot = "Lot number is required (cannot be whitespace only).";
    if (!cleanReason) nextErrors.reason = "Reason for quarantine hold is required (cannot be whitespace only).";
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      addToast("Please fix the highlighted fields.", "warning");
      return;
    }
    setFormErrors({});

    setSubmitting(true);
    try {
      const payload = {
        lotNumber: cleanLot,
        batchId: formBatch.trim() || undefined,
        reason: cleanReason,
        severity: formSeverity
      };

      await qualityService.placeHold(payload);
      await fetchHolds();
      addToast("Quality Quarantine Hold created.", "success");
      closeCreateModal();
    } catch (err) {
      console.error(err);
      addToast(err?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to place hold", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteHold = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this Quality Hold?")) return;
    try {
      await qualityService.deleteHold(id);
      setHolds(prev => prev.filter(h => h.id !== id));
      addToast("Quality hold record deleted successfully.", "info");
    } catch (err) {
      console.error("Delete hold error:", err);
      addToast("Failed to delete quality hold.", "error");
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!selectedHold) return;

    const isRelease = reviewAction === "RELEASE";
    const cleanNotes = reviewNotes.trim();
    const cleanPin = releasePin.trim();

    const nextReviewErrors = {};
    if (isRelease) {
      if (!cleanNotes) nextReviewErrors.notes = "Release justification notes are required.";
      if (!/^\d{4,6}$/.test(cleanPin)) nextReviewErrors.pin = "Enter a 4–6 digit electronic signature PIN.";
    }
    if (Object.keys(nextReviewErrors).length > 0) {
      setReviewErrors(nextReviewErrors);
      addToast("Please fix the highlighted fields.", "warning");
      return;
    }
    setReviewErrors({});

    setSubmittingReview(true);
    try {
      if (isRelease) {
        await qualityService.releaseHold({
          holdId: selectedHold.id,
          reason: cleanNotes,
          notes: cleanNotes,
          signaturePin: cleanPin,
        });
      } else {
        await qualityService.reviewHold({ holdId: selectedHold.id, action: reviewAction, notes: cleanNotes });
      }

      await fetchHolds();
      addToast(`Hold ${selectedHold.id} updated: ${isRelease ? "Released (e-signed)" : reviewAction}.`, "success");
      closeReviewModal();
    } catch (err) {
      console.error(err);
      addToast(
        err?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to update hold disposition",
        "error"
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await qualityService.exportHolds({ count: holds.length });
    } catch (err) {
      console.warn("Export holds telemetry warning:", err);
    }

    const headers = "Hold ID,Batch,Lot Number,Quarantine Reason,Severity,Status,Date\n";
    const rows = holds.map(h => `"${h.id}","${h.batch || '—'}","${h.lotNumber || '—'}","${h.reason}","${h.severity || '—'}","${h.status}","${h.date || '—'}"`).join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Quality_Quarantine_Holds_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    addToast("Quality Holds exported as CSV.", "info");
  };

  const filteredHolds = holds.filter(h => {
    const matchesSearch = (h.id || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (h.batch || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (h.lotNumber || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (h.reason || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "ACTIVE"
        ? h.status === "Active" || h.status === "ACTIVE_HOLD"
        : statusFilter === "RELEASED"
        ? h.status === "RELEASED" || h.status === "Released"
        : h.status === statusFilter);
    return matchesSearch && matchesStatus;
  });

  const totalHolds = holds.length;
  const activeHolds = holds.filter(h => h.status === "Active" || h.status === "ACTIVE_HOLD").length;
  const releasedHolds = holds.filter(h => h.status === "RELEASED" || h.status === "Released").length;
  const criticalHolds = holds.filter(h => h.severity === "HIGH" || h.severity === "CRITICAL").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", paddingBottom: "40px" }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <ShieldAlert size={20} color="#C89547" />
            </div>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
              Quarantine Holds
            </h1>
          </div>
          <p style={{ margin: "4px 0 0 46px", fontSize: "13px", color: "#6B5B4E" }}>
            Track held batches, quarantine reasons, and release approvals
          </p>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <Button variant="outline" icon={FileSpreadsheet} onClick={handleExportCSV}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setShowCreateModal(true)}>
            + Add Hold
          </Button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <Card interactive onClick={() => { setStatusFilter("ALL"); scrollToTable(); }} style={{ padding: "18px 20px", borderRadius: "14px", border: statusFilter === "ALL" ? "2px solid #C89547" : "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Total Holds</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              All Records
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {totalHolds}
          </div>
          <div style={{ fontSize: "12px", color: "#8B6914", marginTop: "4px" }}>
            Total lots on hold
          </div>
        </Card>

        <Card interactive onClick={() => { setStatusFilter("ACTIVE"); scrollToTable(); }} style={{ padding: "18px 20px", borderRadius: "14px", border: statusFilter === "ACTIVE" ? "2px solid #DC2626" : "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Active Holds</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(239, 68, 68, 0.12)", color: "#B91C1C", fontSize: "12px", fontWeight: 700 }}>
              Quarantined
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {activeHolds}
          </div>
          <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "4px" }}>
            Blocked from shipping
          </div>
        </Card>

        <Card interactive onClick={() => { setStatusFilter("RELEASED"); scrollToTable(); }} style={{ padding: "18px 20px", borderRadius: "14px", border: statusFilter === "RELEASED" ? "2px solid #059669" : "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Released Holds</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Cleared
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {releasedHolds}
          </div>
          <div style={{ fontSize: "12px", color: "#8B6914", marginTop: "4px" }}>
            Re-tested and approved
          </div>
        </Card>

        <Card interactive onClick={() => { setStatusFilter("ALL"); scrollToTable(); }} style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>High / Critical Holds</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Priority
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {criticalHolds}
          </div>
          <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "4px" }}>
            Needs QA review
          </div>
        </Card>
      </div>

      {/* Search & Filter Bar */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px" }}></div>
      <Card style={{ padding: "16px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: "min(100%, 260px)", maxWidth: "450px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF", borderRadius: "10px", padding: "8px 14px" }}>
          <Search size={18} color="#6B5B4E" />
          <input 
            type="text" 
            placeholder="Search by Hold ID, batch, lot number, quarantine reason..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ border: "none", background: "transparent", outline: "none", width: "100%", fontSize: "13px", color: "#2B1D11" }}
          />
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Filter:</span>
          {["ALL", "ACTIVE", "RELEASED"].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              style={{
                padding: "6px 14px",
                borderRadius: "8px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                border: statusFilter === st ? "1px solid #C89547" : "1px solid #E8DDCF",
                backgroundColor: statusFilter === st ? "rgba(200, 149, 71, 0.15)" : "#FFFFFF",
                color: statusFilter === st ? "#8B6914" : "#6B5B4E",
                transition: "all 0.2s"
              }}
            >
              {st === "ALL" ? "All Holds" : st}
            </button>
          ))}
        </div>
      </Card>

      {/* Structured Table Card */}
      <Card style={{ padding: "0", borderRadius: "16px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF", overflow: "hidden" }}>
        <div style={{ padding: "18px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#2B1D11", margin: 0 }}>
              Quarantine Hold Register ({filteredHolds.length})
            </h3>
            <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#6B5B4E" }}>
              Enforced physical and digital lockouts across packaging lines and pallet racking
            </p>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ backgroundColor: "#FAF8F5", borderBottom: "1px solid #E8DDCF" }}>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Hold ID</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Batch & Lot Reference</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Reason for Hold</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Severity</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Hold Date</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredHolds.map((h, index) => {
                const isActive = h.status === "Active" || h.status === "ACTIVE_HOLD";

                return (
                  <tr 
                    key={h.id || index}
                    style={{ 
                      borderBottom: index === filteredHolds.length - 1 ? "none" : "1px solid #F0E8DD",
                      transition: "background 0.15s"
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#FAF8F5"}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                  >
                    <td style={{ padding: "16px 20px", fontWeight: 700, color: "#2B1D11" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <div style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: isActive ? "#EF4444" : "#C89547" }} />
                        <span>{h.id}</span>
                      </div>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <div style={{ fontWeight: 700, color: "#2B1D11" }}>{h.batch || "—"}</div>
                      <div style={{ fontSize: "12px", color: "#8B6914", fontWeight: 600 }}>Lot: {h.lotNumber || "—"}</div>
                    </td>
                    <td style={{ padding: "16px 20px", maxWidth: "300px", color: "#2B1D11", fontWeight: 600 }}>
                      {h.reason}
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <span style={{ 
                        padding: "4px 10px", 
                        borderRadius: "6px", 
                        fontSize: "11px", 
                        fontWeight: 700,
                        backgroundColor: h.severity === "CRITICAL" ? "rgba(239, 68, 68, 0.12)" : "rgba(200, 149, 71, 0.15)",
                        color: h.severity === "CRITICAL" ? "#B91C1C" : "#8B6914"
                      }}>
                        {h.severity || "—"}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px", color: "#6B5B4E", fontSize: "12px" }}>
                      {h.date ? new Date(h.date).toISOString().split('T')[0] : "Recent"}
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
                        backgroundColor: isActive ? "rgba(200, 149, 71, 0.15)" : "rgba(200, 149, 71, 0.3)",
                        color: isActive ? "#8B6914" : "#2B1D11",
                        border: "1px solid rgba(200, 149, 71, 0.4)"
                      }}>
                        {h.status}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
                        <Button 
                          variant="secondary" 
                          size="sm" 
                          icon={Search} 
                          onClick={() => setSelectedHold(h)}
                        >
                          View Hold
                        </Button>
                        {isActive && (
                          <Button 
                            variant="primary" 
                            size="sm" 
                            icon={ShieldAlert} 
                            onClick={() => {
                              setSelectedHold(h);
                              setReviewAction("RELEASE");
                              setReviewNotes("");
                              setReleasePin("");
                              setShowReviewModal(true);
                            }}
                          >
                            Review Hold
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          icon={Trash2}
                          onClick={(e) => handleDeleteHold(h.id, e)}
                          title="Delete Hold"
                          style={{ borderColor: "#FECACA", color: "#EF4444", padding: "6px 10px" }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredHolds.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ padding: "40px", textAlign: "center", color: "#6B5B4E" }}>
                    No Quarantine Holds match the selected criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: Create New Hold */}
      {showCreateModal && (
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
            maxWidth: "560px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            overflow: "hidden"
          }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FAF8F5" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ShieldAlert size={18} color="#C89547" />
                </div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                  Place Lot on Quality Quarantine Hold
                </h3>
              </div>
              <button 
                type="button"
                aria-label="Close"
                onClick={closeCreateModal}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E", padding: "4px" }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreate} noValidate style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label htmlFor="qh-batch" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                    Batch ID (optional)
                  </label>
                  <input 
                    id="qh-batch"
                    type="text"
                    placeholder="e.g. BAT-2026-0890"
                    value={formBatch}
                    onChange={(e) => setFormBatch(e.target.value)}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", outline: "none", boxSizing: "border-box" }}
                  />
                </div>

                <div>
                  <label htmlFor="qh-lot" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                    Lot Number *
                  </label>
                  <input 
                    id="qh-lot"
                    type="text"
                    placeholder="Enter lot number"
                    value={formLot}
                    onChange={(e) => { setFormLot(e.target.value); if (formErrors.lot) setFormErrors((p) => ({ ...p, lot: undefined })); }}
                    aria-invalid={Boolean(formErrors.lot)}
                    aria-describedby={formErrors.lot ? "qh-lot-error" : undefined}
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${formErrors.lot ? "#DC2626" : "#E8DDCF"}`, fontSize: "13px", color: "#2B1D11", outline: "none", boxSizing: "border-box" }}
                    required
                  />
                  {formErrors.lot && <div id="qh-lot-error" role="alert" style={{ fontSize: "11px", color: "#DC2626", marginTop: "4px" }}>{formErrors.lot}</div>}
                </div>
              </div>

              <div>
                <label htmlFor="qh-severity" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Severity Level
                </label>
                <select
                  id="qh-severity"
                  value={formSeverity}
                  onChange={(e) => setFormSeverity(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", backgroundColor: "#FFFFFF", outline: "none", boxSizing: "border-box" }}
                >
                  <option value="CRITICAL">Critical (Food Safety / Immediate Halt)</option>
                  <option value="HIGH">High (Excursion / Specification Failure)</option>
                  <option value="MEDIUM">Medium (Sampling Re-verification Required)</option>
                </select>
              </div>

              <div>
                <label htmlFor="qh-reason" style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Reason for Quarantine Hold *
                </label>
                <textarea
                  id="qh-reason"
                  placeholder="Detail exact trigger, out-of-spec readings, suspected foreign material, sensor alarm..."
                  value={formReason}
                  onChange={(e) => { setFormReason(e.target.value); if (formErrors.reason) setFormErrors((p) => ({ ...p, reason: undefined })); }}
                  aria-invalid={Boolean(formErrors.reason)}
                  aria-describedby={formErrors.reason ? "qh-reason-error" : undefined}
                  rows={3}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${formErrors.reason ? "#DC2626" : "#E8DDCF"}`, fontSize: "13px", color: "#2B1D11", resize: "vertical", outline: "none", boxSizing: "border-box" }}
                  required
                />
                {formErrors.reason && <div id="qh-reason-error" role="alert" style={{ fontSize: "11px", color: "#DC2626", marginTop: "4px" }}>{formErrors.reason}</div>}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button type="button" variant="outline" onClick={closeCreateModal}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? "Placing Hold..." : "Apply Quarantine Hold"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Review Hold */}
      {showReviewModal && selectedHold && (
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
            maxWidth: "560px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            overflow: "hidden"
          }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FAF8F5" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ShieldCheck size={18} color="#C89547" />
                </div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                  Review & Release Hold: {selectedHold.id}
                </h3>
              </div>
              <button 
                type="button"
                aria-label="Close"
                onClick={closeReviewModal}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E", padding: "4px" }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} noValidate style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ padding: "12px 16px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>Batch: {selectedHold.batch} | Lot: {selectedHold.lotNumber}</div>
                <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "2px" }}>Trigger Reason: {selectedHold.reason}</div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Disposition Decision *
                </label>
                <select
                  value={reviewAction}
                  onChange={(e) => setReviewAction(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#2B1D11", backgroundColor: "#FFFFFF", outline: "none", boxSizing: "border-box" }}
                >
                  <option value="RELEASE">Authorize Full Release (Lab Passed / Spec Cleared)</option>
                  <option value="REWORK">Schedule Rework & Re-processing</option>
                  <option value="SCRAP">Authorize Scrap / Destruction</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Authorized Releaser (Read-Only)
                </label>
                <input
                  type="text"
                  value={signedInReleaser}
                  readOnly
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "13px", color: "#6B5B4E", backgroundColor: "#FAF8F5", fontWeight: 600, boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  {reviewAction === "RELEASE" ? "QA Release Justification *" : "QA Authorization Notes"}
                </label>
                <textarea
                  id="qh-review-notes"
                  placeholder="Enter lab verification reference number, secondary test results..."
                  value={reviewNotes}
                  onChange={(e) => { setReviewNotes(e.target.value); if (reviewErrors.notes) setReviewErrors((p) => ({ ...p, notes: undefined })); }}
                  aria-invalid={Boolean(reviewErrors.notes)}
                  aria-describedby={reviewErrors.notes ? "qh-review-notes-error" : undefined}
                  rows={3}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${reviewErrors.notes ? "#DC2626" : "#E8DDCF"}`, fontSize: "13px", color: "#2B1D11", resize: "vertical", outline: "none", boxSizing: "border-box" }}
                  required={reviewAction === "RELEASE"}
                />
                {reviewErrors.notes && <div id="qh-review-notes-error" role="alert" style={{ fontSize: "11px", color: "#DC2626", marginTop: "4px" }}>{reviewErrors.notes}</div>}
              </div>

              {reviewAction === "RELEASE" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <label htmlFor="qh-review-pin" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#2B1D11" }}>
                    <Lock size={14} color="#B27E33" />
                    <span>Electronic Signature PIN (4–6 Digits) *</span>
                  </label>
                  <input
                    id="qh-review-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter your PIN"
                    value={releasePin}
                    onChange={(e) => { setReleasePin(e.target.value.replace(/\D/g, "")); if (reviewErrors.pin) setReviewErrors((p) => ({ ...p, pin: undefined })); }}
                    aria-invalid={Boolean(reviewErrors.pin)}
                    aria-describedby={reviewErrors.pin ? "qh-review-pin-error" : undefined}
                    required
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: `1px solid ${reviewErrors.pin ? "#DC2626" : "#D8CBBA"}`, fontSize: "14px", fontWeight: 700, color: "#261603", outline: "none", boxSizing: "border-box" }}
                  />
                  {reviewErrors.pin && <div id="qh-review-pin-error" role="alert" style={{ fontSize: "11px", color: "#DC2626" }}>{reviewErrors.pin}</div>}
                  <div style={{ fontSize: "11px", color: "#6B5B4E", lineHeight: 1.4 }}>
                    Need to set or update your signature PIN? Configure it in{" "}
                    <button
                      type="button"
                      onClick={() => {
                        closeReviewModal();
                        navigate("/quality/profile");
                      }}
                      style={{ background: "none", border: "none", padding: 0, color: "#B27E33", fontWeight: 700, cursor: "pointer", textDecoration: "underline", fontSize: "11px" }}
                    >
                      Quality Profile
                    </button>.
                  </div>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={closeReviewModal}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submittingReview}>
                  {submittingReview ? "Verifying..." : reviewAction === "RELEASE" ? "Sign & Release Hold" : "Submit Disposition"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View Hold Dossier */}
      {selectedHold && !showReviewModal && (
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
            maxWidth: "560px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            overflow: "hidden"
          }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FAF8F5" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Info size={18} color="#C89547" />
                </div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                  {selectedHold.id} Quarantine Record
                </h3>
              </div>
              <button 
                onClick={() => setSelectedHold(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E", padding: "4px" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ padding: "14px", borderRadius: "10px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#8B6914", textTransform: "uppercase" }}>Quarantine Trigger</span>
                <p style={{ margin: "4px 0 0 0", fontSize: "14px", fontWeight: 700, color: "#2B1D11" }}>{selectedHold.reason}</p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Batch Reference</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>{selectedHold.batch || "—"}</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Lot Number</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#8B6914" }}>{selectedHold.lotNumber || "—"}</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Lockout Date</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>{selectedHold.date || "—"}</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Current Status</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>{selectedHold.status}</span>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button variant="outline" onClick={() => setSelectedHold(null)}>
                  Close
                </Button>
                {(selectedHold.status === "Active" || selectedHold.status === "ACTIVE_HOLD") && (
                  <Button 
                    variant="primary" 
                    icon={ShieldCheck}
                    onClick={() => {
                      setReviewAction("RELEASE");
                      setReviewNotes("");
                      setReleasePin("");
                      setShowReviewModal(true);
                    }}
                  >
                    Review & Release
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
