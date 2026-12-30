import React, { useState, useEffect, useRef } from "react";
import { 
  ShieldCheck, 
  Plus, 
  Search, 
  X, 
  Clock, 
  CheckCircle2, 
  AlertTriangle,
  Download,
  Lock,
  Trash2,
  Eye,
  EyeOff
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../../context/AppContext";
import { useRole } from "../../../context/RoleContext";
import qualityService from "../../../services/qualityService";

export function CCPChecks() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const navigate = useNavigate();

  const signedInName =
    currentRole?.user?.name ||
    currentRole?.user?.email ||
    currentRole?.label ||
    "";

  const [ccps, setCcps] = useState([]);
  const [ccpSpecs, setCcpSpecs] = useState([]);
  const [batches, setBatches] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingContext, setIsLoadingContext] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [selectedSpecId, setSelectedSpecId] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [newVal, setNewVal] = useState("");
  const [signaturePin, setSignaturePin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [formError, setFormError] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const selectedBatch = batches.find((b) => String(b.id) === String(selectedBatchId)) || null;
  const eligibleSpecs = ccpSpecs.filter((s) => !s.skuId || !selectedBatch?.skuId || String(s.skuId) === String(selectedBatch.skuId));
  const selectedSpec = eligibleSpecs.find((s) => String(s.id) === String(selectedSpecId)) || eligibleSpecs[0] || null;

  const formatSpecLimits = (spec) => {
    if (!spec) return "—";
    const min = spec.minTolerance ?? spec.min;
    const max = spec.maxTolerance ?? spec.max;
    const uom = spec.uom ? ` ${spec.uom}` : "";
    if (min !== null && min !== undefined && min !== "" && max !== null && max !== undefined && max !== "") {
      return `${Number(min)} – ${Number(max)}${uom}`;
    }
    if (min !== null && min !== undefined && min !== "") return `≥ ${Number(min)}${uom}`;
    if (max !== null && max !== undefined && max !== "") return `≤ ${Number(max)}${uom}`;
    if (spec.targetValue !== null && spec.targetValue !== undefined && spec.targetValue !== "") {
      return `Target ${Number(spec.targetValue)}${uom}`;
    }
    return "Limits not configured";
  };

  const formatCheckTimeAndDate = (checkedAt) => {
    if (!checkedAt) {
      const now = new Date();
      return {
        time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
      };
    }

    // Strip trailing 'Z' if backend returned timestamp without timezone to prevent double-offsetting
    let d;
    if (typeof checkedAt === "string") {
      const clean = checkedAt.replace(/Z$/i, "");
      d = new Date(clean);
      if (isNaN(d.getTime())) d = new Date(checkedAt);
    } else {
      d = new Date(checkedAt);
    }

    if (isNaN(d.getTime())) d = new Date();

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");

    return {
      time: d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      date: `${year}-${month}-${day}`
    };
  };

  const fetchCcpContext = async () => {
    setIsLoadingContext(true);
    try {
      const res = await qualityService.getCcpContext();
      const ctx = res?.specs ? res : (res?.data?.specs ? res.data : res?.data || {});
      const specsList = Array.isArray(ctx?.specs) ? ctx.specs : [];
      const batchesList = Array.isArray(ctx?.batches) ? ctx.batches : [];
      setCcpSpecs(specsList);
      setBatches(batchesList);
      setSelectedSpecId((prev) => (prev && specsList.some((s) => String(s.id) === String(prev)) ? prev : (specsList[0]?.id ? String(specsList[0].id) : "")));
      setSelectedBatchId((prev) => (prev && batchesList.some((b) => String(b.id) === String(prev)) ? prev : (batchesList[0]?.id ? String(batchesList[0].id) : "")));
    } catch (err) {
      console.warn("CCP context fetch error:", err.message);
    } finally {
      setIsLoadingContext(false);
    }
  };

  const fetchCcps = async () => {
    setIsLoading(true);
    try {
      const res = await qualityService.getCCPChecks();
      const rawList = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
      if (rawList.length > 0) {
        const mapped = rawList.map((c, idx) => {
          const { time, date } = formatCheckTimeAndDate(c.checkedAt);
          const uomStr = c.uom ? ` ${c.uom}` : "";
          const limitRange =
            c.criticalLimitMin !== null && c.criticalLimitMin !== undefined && c.criticalLimitMax !== null && c.criticalLimitMax !== undefined
              ? `${Number(c.criticalLimitMin)} – ${Number(c.criticalLimitMax)}${uomStr}`
              : c.criticalLimit || (c.targetValue !== null && c.targetValue !== undefined ? `Target: ${Number(c.targetValue)}${uomStr}` : "—");

          return {
            id: c.id || idx + 1,
            name: c.ccpName || "CCP Check",
            ccpCode: c.ccpCode || `CCP-${idx + 1}`,
            target: limitRange,
            actual: `${c.actualValue ?? ""} ${c.uom || ""}`.trim(),
            status: c.status || "—",
            time,
            date,
            operator: c.operator || "—",
            equipment: c.lineName || "Production Line",
            location: c.lineName ? `${c.lineName} — Processing Area` : "Processing Floor",
            method: "Calibrated Sensor & Electronic Sign-Off",
            criticalLimit: limitRange,
            corrective: c.status === "PASS" ? "N/A — Within limits" : "Quarantine Hold & Deviation Logged",
            notes: c.notes || "Recorded via QA Control Center",
            batchId: c.batchNumber || "—"
          };
        });
        setCcps(mapped);
      } else {
        setCcps([]);
      }
    } catch (err) {
      console.warn("CCP fetch error:", err.message);
      setCcps([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteCcp = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this CCP record?")) return;
    try {
      await qualityService.deleteCCPCheck(id);
      setCcps(prev => prev.filter(c => c.id !== id));
      addToast("CCP check record deleted successfully.", "info");
    } catch (err) {
      console.error("Delete CCP error:", err);
      addToast("Failed to delete CCP record.", "error");
    }
  };

  useEffect(() => {
    if (showModal) {
      setFormError("");
      fetchCcpContext();
    }
  }, [showModal]);

  useEffect(() => {
    fetchCcps();
    fetchCcpContext();
  }, []);

  const totalCount = ccps.length;
  const passCount = ccps.filter(c => c.status === "PASS").length;
  const failCount = ccps.filter(c => c.status === "FAIL").length;

  const handleRecord = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!selectedSpec) {
      const msg = "Select a CCP specification first.";
      setFormError(msg);
      addToast(msg, "warning");
      return;
    }
    if (!selectedBatch) {
      const msg = "Select a production batch.";
      setFormError(msg);
      addToast(msg, "warning");
      return;
    }

    const trimmedVal = String(newVal || "").trim();
    const numericVal = Number(trimmedVal);
    if (!trimmedVal || !/^-?\d+(\.\d+)?$/.test(trimmedVal) || !Number.isFinite(numericVal)) {
      const msg = "Please enter a valid numeric sensor reading (non-numeric values are rejected).";
      setFormError(msg);
      addToast(msg, "error");
      return;
    }

    const cleanPin = String(signaturePin || "").trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      const msg = "Enter your 4-6 digit electronic signature PIN.";
      setFormError(msg);
      addToast(msg, "warning");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await qualityService.submitCCPCheck({
        specId: selectedSpec.id,
        ccpCode: selectedSpec.specId || selectedSpec.parameter,
        ccpName: selectedSpec.parameterName || selectedSpec.parameter,
        actualValue: numericVal,
        uom: selectedSpec.uom || undefined,
        batchId: selectedBatch.id,
        batchNumber: selectedBatch.batchNumber,
        lineId: selectedBatch.lineId || undefined,
        lineName: selectedBatch.lineName || undefined,
        signaturePin: cleanPin,
        notes: notes.trim() || undefined,
      });

      const saved = res?.data?.data ?? res?.data ?? res ?? {};
      const backendStatus = String(saved.status || "").toUpperCase();

      await fetchCcps();
      setShowModal(false);
      setNewVal("");
      setSignaturePin("");
      setNotes("");

      if (backendStatus === "PASS") {
        addToast(
          `CCP check PASS (${saved.actualValue} ${saved.uom || selectedSpec.uom || ""}) recorded & e-signed by ${saved.operator || signedInName}.`,
          "success"
        );
      } else if (backendStatus === "FAIL") {
        addToast(
          `CRITICAL CCP FAILURE (${saved.actualValue} ${saved.uom || selectedSpec.uom || ""})! Deviation ${saved.deviationId || ""} & Quality Hold ${saved.holdId || ""} created for batch ${saved.batchNumber || selectedBatch.batchNumber}.`,
          "error"
        );
      } else {
        addToast(`CCP check recorded (${backendStatus || "LOGGED"}).`, "info");
      }
    } catch (err) {
      console.warn("CCP save failed:", err);
      const errMsg = err?.data?.error?.message || err?.message || "Failed to record CCP check.";
      setFormError(errMsg);
      addToast(errMsg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await qualityService.exportCcpChecks({ count: ccps.length });
    } catch (err) {
      console.warn("Export CCP error:", err.message);
    }

    const headers = "ID,CCP Code,Parameter Name,Target Limit,Actual Value,Status,Recorded Time,Operator,Batch ID\n";
    const rows = ccps
      .map(c => `"${c.id}","${c.ccpCode}","${c.name}","${c.target}","${c.actual}","${c.status}","${c.date} ${c.time}","${c.operator}","${c.batchId}"`)
      .join("\n");

    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CCP_Checks_Log_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("CCP compliance log exported to CSV.", "info");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%", width: "100%", fontFamily: "var(--font-sans, system-ui, sans-serif)", boxSizing: "border-box" }}>
      
      {/* Header Section */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", width: "100%" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 850, color: "#2B1D11", margin: 0, letterSpacing: "-0.3px" }}>
            Safety &amp; CCP Checks
          </h1>
          <p style={{ fontSize: "13.5px", color: "var(--text-secondary, #6B5B4E)", margin: "4px 0 0 0" }}>
            Monitor cooking core temperature, metal detector checks, and corrective actions.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            onClick={handleExportCSV}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "9px 15px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #E8DDCF)",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 750,
              color: "#261603",
              cursor: "pointer",
              boxShadow: "0 2px 6px rgba(40, 25, 10, 0.03)"
            }}
          >
            <Download size={15} color="#B27E33" /> Export CSV Log
          </button>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "9px 18px",
              background: "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
              color: "#261603",
              border: "none",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: "0 3px 10px rgba(200, 149, 71, 0.3)"
            }}
          >
            <Plus size={16} /> + Record CCP Check
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "14px", width: "100%" }}>
        <div role="button" tabIndex={0} aria-pressed={statusFilter === "ALL"} onClick={() => { setStatusFilter("ALL"); scrollToTable(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setStatusFilter("ALL"); scrollToTable(); } }} style={{ cursor: "pointer", backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: statusFilter === "ALL" ? "2px solid #C89547" : "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>TOTAL CCP CHECKS</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <ShieldCheck size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#2B1D11" }}>{totalCount} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>Logged</span></div>
          <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>
            {totalCount > 0 ? "All safety checks" : "No checks logged"}
          </div>
        </div>

        <div role="button" tabIndex={0} aria-pressed={statusFilter === "PASS"} onClick={() => { setStatusFilter((prev) => (prev === "PASS" ? "ALL" : "PASS")); scrollToTable(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setStatusFilter((prev) => (prev === "PASS" ? "ALL" : "PASS")); scrollToTable(); } }} style={{ cursor: "pointer", backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: statusFilter === "PASS" ? "2px solid #059669" : "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>PASSED CHECKS</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#B27E33" }}>{passCount} / {totalCount}</div>
          <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>
            {totalCount > 0 ? `${Math.round((passCount / totalCount) * 100)}% Within Limits` : "0% — No data"}
          </div>
        </div>

        <div role="button" tabIndex={0} aria-pressed={statusFilter === "FAIL"} onClick={() => { setStatusFilter((prev) => (prev === "FAIL" ? "ALL" : "FAIL")); scrollToTable(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setStatusFilter((prev) => (prev === "FAIL" ? "ALL" : "FAIL")); scrollToTable(); } }} style={{ cursor: "pointer", backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: statusFilter === "FAIL" ? "2px solid #DC2626" : "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>FAILED CHECKS</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <AlertTriangle size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: failCount > 0 ? "#EF4444" : "#2B1D11" }}>{failCount}</div>
          <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>{failCount > 0 ? "Action Required" : "Zero Failures"}</div>
        </div>

        <div role="button" tabIndex={0} onClick={scrollToTable} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); scrollToTable(); } }} style={{ cursor: "pointer", backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>CHECK SCHEDULE</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: "20px", fontWeight: 900, color: "#B27E33", marginTop: "2px" }}>
            {totalCount > 0 ? "Hourly Routine" : "Not Started"}
          </div>
          <div style={{ fontSize: "11px", color: "#6B5B4E", fontWeight: 700, marginTop: "4px" }}>
            {totalCount > 0 ? "Active Monitoring" : "Record first CCP check"}
          </div>
        </div>
      </div>

      {/* Structured CCP Data Table */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px", backgroundColor: "#FFFFFF", borderRadius: "16px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 10px rgba(40, 25, 10, 0.03)", overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FBF9F5", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 style={{ fontSize: "15.5px", fontWeight: 850, color: "#2B1D11", margin: 0 }}>
              Live Critical Control Point Surveillance Stream
            </h2>
            <span style={{ fontSize: "12px", color: "#6B5B4E" }}>
              Continuous automated telemetry & manual sensor verification records.
            </span>
          </div>
          <span style={{ fontSize: "12px", fontWeight: 800, color: "#B27E33", background: "rgba(200, 149, 71, 0.15)", padding: "5px 12px", borderRadius: "6px", border: "1px solid rgba(200, 149, 71, 0.3)" }}>
            {passCount} of {totalCount} Compliant
          </span>
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "1150px", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ backgroundColor: "#F6F3EE", borderBottom: "1px solid #E8DDCF" }}>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "28%" }}>CCP Name & Equipment</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "20%" }}>Target Critical Limit</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "18%" }}>Recorded Value</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "14%" }}>Status & Time</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "20%", textAlign: "center" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {ccps.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: "40px 20px", textAlign: "center", color: "#6B5B4E" }}>
                    <ShieldCheck size={36} color="#B27E33" style={{ marginBottom: "8px" }} />
                    <div style={{ fontWeight: 800, fontSize: "14px", color: "#2B1D11" }}>No CCP checks recorded yet</div>
                    <div style={{ fontSize: "12px", marginTop: "4px" }}>Record an in-process thermal or metal detection check to begin live monitoring.</div>
                    <button
                      type="button"
                      onClick={() => setShowModal(true)}
                      style={{ marginTop: "12px", padding: "8px 16px", borderRadius: "8px", background: "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)", border: "none", color: "#261603", fontWeight: 800, cursor: "pointer", fontSize: "12px" }}
                    >
                      + Record First CCP Check
                    </button>
                  </td>
                </tr>
              ) : (
                ccps.filter((c) => statusFilter === "ALL" || c.status === statusFilter).map((c) => {
                  const isPass = c.status === "PASS";

                  return (
                    <tr 
                      key={c.id}
                      style={{ 
                        borderBottom: "1px solid #F0E8DD",
                        backgroundColor: isPass ? "rgba(200, 149, 71, 0.04)" : "#FFFFFF",
                        transition: "background-color 0.15s ease"
                      }}
                    >
                      {/* CCP Name & Equipment */}
                      <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                        <div style={{ fontWeight: 800, color: "#2B1D11", fontSize: "13.5px" }}>
                          {c.name}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#6B5B4E", marginTop: "3px" }}>
                          <span style={{ fontWeight: 800, color: "#B27E33", marginRight: "6px" }}>[{c.ccpCode}]</span>
                          {c.equipment}
                          {c.batchId && c.batchId !== "—" && (
                            <span style={{ marginLeft: "8px", color: "#2B1D11", fontWeight: 700 }}>• Batch: {c.batchId}</span>
                          )}
                        </div>
                        <div style={{ fontSize: "11px", color: "#8B6914", marginTop: "2px", fontWeight: 650 }}>
                          Signed by: {c.operator}
                        </div>
                      </td>

                      {/* Target Critical Limit */}
                      <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                        <div style={{ padding: "8px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "12px", color: "#2B1D11", fontWeight: 650 }}>
                          {c.target}
                        </div>
                      </td>

                      {/* Recorded Value */}
                      <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                        <div style={{ 
                          display: "inline-block", 
                          padding: "6px 12px", 
                          borderRadius: "8px", 
                          backgroundColor: "rgba(200, 149, 71, 0.12)", 
                          color: "#8B6914", 
                          border: "1px solid rgba(200, 149, 71, 0.3)", 
                          fontSize: "12.5px", 
                          fontWeight: 800 
                        }}>
                          {c.actual}
                        </div>
                      </td>

                      {/* Status & Time */}
                      <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                          <span style={{ 
                            padding: "4px 8px", 
                            borderRadius: "5px", 
                            backgroundColor: isPass ? "rgba(200, 149, 71, 0.18)" : "rgba(239, 68, 68, 0.15)", 
                            color: isPass ? "#8B6914" : "#DC2626", 
                            border: isPass ? "1px solid #B27E33" : "1px solid #F87171",
                            fontSize: "11px", 
                            fontWeight: 850,
                            width: "fit-content"
                          }}>
                            {c.status}
                          </span>
                          <span style={{ fontSize: "11.5px", color: "#6B5B4E" }}>@{c.time}</span>
                        </div>
                      </td>

                      {/* Action Buttons */}
                      <td style={{ padding: "16px 18px", textAlign: "center", verticalAlign: "middle" }}>
                        <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                          <button
                            type="button"
                            onClick={() => setSelectedDetail(c)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "6px",
                              padding: "8px 14px",
                              borderRadius: "8px",
                              border: "1px solid #E8DDCF",
                              backgroundColor: "#FFFFFF",
                              color: "#261603",
                              fontSize: "12px",
                              fontWeight: 750,
                              cursor: "pointer",
                              boxShadow: "0 1px 3px rgba(40, 25, 10, 0.04)"
                            }}
                          >
                            <Search size={14} color="#B27E33" /> View Full Dossier
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete CCP record ${c.ccpCode}`}
                            onClick={(e) => handleDeleteCcp(c.id, e)}
                            title="Delete CCP Record"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: "8px 10px",
                              borderRadius: "8px",
                              border: "1px solid #FECACA",
                              backgroundColor: "#FEF2F2",
                              color: "#EF4444",
                              fontSize: "12px",
                              cursor: "pointer"
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record CCP Check Modal */}
      {showModal && (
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
          zIndex: 9999,
          padding: "20px"
        }}>
          <div role="dialog" aria-modal="true" aria-labelledby="ccp-record-title" style={{
            backgroundColor: "#FFFFFF",
            borderRadius: "16px",
            border: "1px solid #E8DDCF",
            boxShadow: "0 20px 40px rgba(40, 25, 10, 0.2)",
            maxWidth: "520px",
            width: "100%",
            padding: "24px",
            boxSizing: "border-box"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <ShieldCheck size={20} color="#B27E33" aria-hidden="true" />
                <h3 id="ccp-record-title" style={{ margin: 0, fontSize: "17px", fontWeight: 850, color: "#2B1D11" }}>
                  Record Critical Control Point (CCP)
                </h3>
              </div>
              <button 
                type="button" 
                aria-label="Close"
                onClick={() => setShowModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E" }}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleRecord} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
                  CCP Specification (from Quality Specs):
                </label>
                {isLoadingContext && ccpSpecs.length === 0 ? (
                  <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #D8CBBA", backgroundColor: "#FAF8F5", fontSize: "12px", color: "#6B5B4E" }}>
                    Loading CCP specifications...
                  </div>
                ) : eligibleSpecs.length === 0 ? (
                  <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #F59E0B", backgroundColor: "#FFFBEB", fontSize: "12px", color: "#92400E" }}>
                    <div style={{ fontWeight: 800 }}>No approved specification</div>
                    <div style={{ marginTop: "4px" }}>
                      No approved specification found for the selected product and line. Configure CCP parameter limits (<code>is_ccp = true</code>) in{" "}
                      <strong>Master Data → Quality Specifications</strong> or <strong>Quality → Specifications</strong>.
                    </div>
                    <button
                      type="button"
                      onClick={() => { setShowModal(false); navigate("/quality/checks/specs"); }}
                      style={{ marginTop: "8px", padding: "5px 10px", borderRadius: "6px", border: "1px solid #D97706", backgroundColor: "#FFFFFF", color: "#92400E", fontWeight: 700, fontSize: "11.5px", cursor: "pointer" }}
                    >
                      Open Quality Specifications →
                    </button>
                  </div>
                ) : (
                  <>
                    <select
                      value={selectedSpecId}
                      onChange={e => setSelectedSpecId(e.target.value)}
                      required
                      style={{
                        padding: "9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #E8DDCF",
                        backgroundColor: "#F6F3EE",
                        color: "#261603",
                        fontSize: "13px",
                        fontWeight: 700,
                        outline: "none"
                      }}
                    >
                      {eligibleSpecs.map((spec) => (
                        <option key={spec.id} value={spec.id}>
                          {spec.specId ? `${spec.specId}: ` : ""}{spec.parameterName || spec.parameter} ({formatSpecLimits(spec)}){spec.skuName ? ` — ${spec.skuName}` : ""}
                        </option>
                      ))}
                    </select>
                    {selectedSpec && (
                      <div style={{ fontSize: "11.5px", color: "#8B6914", backgroundColor: "rgba(200, 149, 71, 0.08)", padding: "6px 10px", borderRadius: "6px", border: "1px solid rgba(200, 149, 71, 0.25)" }}>
                        <strong>Spec Critical Limits:</strong> {formatSpecLimits(selectedSpec)}
                        {selectedSpec.targetValue !== null && selectedSpec.targetValue !== undefined ? ` • Target: ${Number(selectedSpec.targetValue)}${selectedSpec.uom ? " " + selectedSpec.uom : ""}` : ""}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="ccp-batch-select" style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
                  Production Batch:
                </label>
                {batches.length === 0 ? (
                  <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #E8DDCF", backgroundColor: "#F6F3EE", fontSize: "12px", color: "#6B5B4E" }}>
                    No production batches found for this organization. Create a batch in <strong>Production</strong> before recording a batch CCP check.
                  </div>
                ) : (
                  <select
                    id="ccp-batch-select"
                    value={selectedBatchId}
                    onChange={e => setSelectedBatchId(e.target.value)}
                    required
                    aria-required="true"
                    style={{
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #E8DDCF",
                      backgroundColor: "#F6F3EE",
                      color: "#261603",
                      fontSize: "13px",
                      fontWeight: 700,
                      outline: "none"
                    }}
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchNumber} ({b.status}){b.skuName ? ` — ${b.skuName}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="ccp-actual-val" style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
                  Actual Sensor Reading ({selectedSpec?.uom || "Numeric Value"}):
                </label>
                <input
                  id="ccp-actual-val"
                  type="number"
                  step="any"
                  aria-required="true"
                  aria-invalid={Boolean(formError)}
                  aria-describedby={formError ? "ccp-form-error" : undefined}
                  placeholder={selectedSpec?.uom ? `Enter numeric value in ${selectedSpec.uom}` : "Enter numeric reading (e.g. 76.0)"}
                  value={newVal}
                  onChange={e => setNewVal(e.target.value)}
                  required
                  style={{
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #D8CBBA",
                    backgroundColor: "#FFFFFF",
                    color: "#261603",
                    fontSize: "13px",
                    fontWeight: 700,
                    outline: "none"
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "180px", display: "flex", flexDirection: "column", gap: "4px" }}>
                  <label htmlFor="ccp-inspector" style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
                    Signed-In QA Inspector (Read-Only):
                  </label>
                  <input
                    id="ccp-inspector"
                    type="text"
                    value={signedInName || "Authenticated User"}
                    readOnly
                    disabled
                    style={{
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #E8DDCF",
                      backgroundColor: "#F6F3EE",
                      color: "#6B5B4E",
                      fontSize: "13px",
                      fontWeight: 700,
                      outline: "none",
                      cursor: "not-allowed"
                    }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: "180px", display: "flex", flexDirection: "column", gap: "4px" }}>
                  <label htmlFor="ccp-sig-pin" style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Lock size={11} color="#B27E33" aria-hidden="true" /> E-Signature PIN (4–6 Digits) *
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      id="ccp-sig-pin"
                      type={showPin ? "text" : "password"}
                      name="ccp-signature-pin"
                      autoComplete="new-password"
                      inputMode="numeric"
                      maxLength={6}
                      aria-required="true"
                      aria-invalid={Boolean(formError)}
                      aria-describedby={formError ? "ccp-form-error" : undefined}
                      placeholder="Enter your 4-6 digit PIN"
                      value={signaturePin}
                      onChange={e => { setSignaturePin(e.target.value.replace(/\D/g, "")); setFormError(""); }}
                      required
                      style={{
                        width: "100%",
                        padding: "9px 38px 9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #D8CBBA",
                        backgroundColor: "#FFFFFF",
                        color: "#261603",
                        fontSize: "13px",
                        fontWeight: 700,
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin(p => !p)}
                      aria-label={showPin ? "Hide PIN" : "Show PIN"}
                      style={{
                        position: "absolute",
                        right: "8px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        background: "none",
                        border: "none",
                        padding: "2px",
                        cursor: "pointer",
                        color: "#6B5B4E",
                        display: "flex",
                        alignItems: "center"
                      }}
                    >
                      {showPin ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="ccp-audit-notes" style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
                  Audit Notes (Optional):
                </label>
                <input
                  id="ccp-audit-notes"
                  type="text"
                  placeholder="Sensor probe ID or corrective context..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  style={{
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #E8DDCF",
                    backgroundColor: "#FFFFFF",
                    color: "#261603",
                    fontSize: "13px",
                    fontWeight: 600,
                    outline: "none"
                  }}
                />
              </div>

              <div style={{ fontSize: "11px", color: "#6B5B4E", lineHeight: 1.4 }}>
                PASS/FAIL is evaluated by the server against your organization&apos;s CCP specification. Need to set or reset your PIN? Configure it in{" "}
                <button
                  type="button"
                  onClick={() => { setShowModal(false); navigate("/quality/profile"); }}
                  style={{ background: "none", border: "none", padding: 0, color: "#B27E33", fontWeight: 750, cursor: "pointer", textDecoration: "underline", fontSize: "11px" }}
                >
                  Quality Profile
                </button>.
              </div>

              {formError && (
                <div
                  id="ccp-form-error"
                  role="alert"
                  style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  backgroundColor: "#FEF2F2",
                  border: "1px solid #FECACA",
                  color: "#B91C1C",
                  fontSize: "12.5px",
                  fontWeight: 700,
                }}>
                  {formError}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  style={{
                    padding: "9px 16px",
                    borderRadius: "8px",
                    border: "1px solid #E8DDCF",
                    backgroundColor: "#FFFFFF",
                    color: "#6B5B4E",
                    fontSize: "13px",
                    fontWeight: 750,
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || ccpSpecs.length === 0 || batches.length === 0}
                  style={{
                    padding: "9px 20px",
                    borderRadius: "8px",
                    border: "none",
                    background: "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
                    color: "#261603",
                    fontSize: "13px",
                    fontWeight: 800,
                    cursor: isSubmitting || ccpSpecs.length === 0 || batches.length === 0 ? "not-allowed" : "pointer",
                    opacity: isSubmitting || ccpSpecs.length === 0 || batches.length === 0 ? 0.6 : 1,
                    boxShadow: "0 3px 10px rgba(200, 149, 71, 0.3)"
                  }}
                >
                  {isSubmitting ? "Signing & Saving..." : "Sign & Record CCP Check"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedDetail && (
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
          zIndex: 9999,
          padding: "20px"
        }}>
          <div role="dialog" aria-modal="true" aria-labelledby="ccp-detail-title" style={{
            backgroundColor: "#FFFFFF",
            borderRadius: "16px",
            border: "1px solid #E8DDCF",
            boxShadow: "0 20px 40px rgba(40, 25, 10, 0.2)",
            maxWidth: "600px",
            width: "100%",
            padding: "26px",
            boxSizing: "border-box"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <span style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase" }}>[{selectedDetail.ccpCode}] CCP Full Verification Dossier</span>
                <h3 id="ccp-detail-title" style={{ margin: "2px 0 0 0", fontSize: "18px", fontWeight: 850, color: "#2B1D11" }}>{selectedDetail.name}</h3>
              </div>
              <button 
                type="button" 
                aria-label="Close"
                onClick={() => setSelectedDetail(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E" }}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px", fontSize: "12.5px" }}>
              <div style={{ padding: "10px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                <div style={{ color: "#6B5B4E", fontSize: "11px", fontWeight: 700 }}>BATCH RUN:</div>
                <div style={{ fontWeight: 800, color: "#2B1D11", marginTop: "2px" }}>{selectedDetail.batchId}</div>
              </div>
              <div style={{ padding: "10px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                <div style={{ color: "#6B5B4E", fontSize: "11px", fontWeight: 700 }}>EQUIPMENT:</div>
                <div style={{ fontWeight: 800, color: "#2B1D11", marginTop: "2px" }}>{selectedDetail.equipment}</div>
              </div>
              <div style={{ padding: "10px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                <div style={{ color: "#6B5B4E", fontSize: "11px", fontWeight: 700 }}>CRITICAL LIMIT:</div>
                <div style={{ fontWeight: 800, color: "#2B1D11", marginTop: "2px" }}>{selectedDetail.criticalLimit}</div>
              </div>
              <div style={{ padding: "10px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                <div style={{ color: "#6B5B4E", fontSize: "11px", fontWeight: 700 }}>ACTUAL READING:</div>
                <div style={{ fontWeight: 800, color: "#B27E33", marginTop: "2px" }}>{selectedDetail.actual}</div>
              </div>
              <div style={{ padding: "10px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                <div style={{ color: "#6B5B4E", fontSize: "11px", fontWeight: 700 }}>SIGNED BY (INSPECTOR):</div>
                <div style={{ fontWeight: 800, color: "#2B1D11", marginTop: "2px" }}>{selectedDetail.operator}</div>
              </div>
              <div style={{ padding: "10px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                <div style={{ color: "#6B5B4E", fontSize: "11px", fontWeight: 700 }}>EVALUATION STATUS:</div>
                <div style={{ fontWeight: 800, color: selectedDetail.status === "PASS" ? "#059669" : "#DC2626", marginTop: "2px" }}>{selectedDetail.status}</div>
              </div>
            </div>

            <div style={{ marginTop: "14px", padding: "12px 14px", backgroundColor: "rgba(200, 149, 71, 0.08)", borderRadius: "8px", border: "1px solid rgba(200, 149, 71, 0.25)" }}>
              <div style={{ fontSize: "11.5px", fontWeight: 800, color: "#8B6914" }}>INSPECTOR AUDIT NOTES:</div>
              <div style={{ fontSize: "12.5px", color: "#2B1D11", marginTop: "4px" }}>{selectedDetail.notes}</div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "18px" }}>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "1px solid #E8DDCF",
                  backgroundColor: "#FFFFFF",
                  color: "#261603",
                  fontSize: "13px",
                  fontWeight: 750,
                  cursor: "pointer"
                }}
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
