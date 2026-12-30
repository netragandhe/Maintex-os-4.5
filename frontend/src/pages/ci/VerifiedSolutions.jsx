import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileCheck,
  Download,
  Search,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  ThumbsUp,
  Clock,
  Plus,
  X,
  Filter,
  Wrench,
  Layers,
  Sparkles,
  BookOpen,
  Trash2
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { StatCard } from "../../components/common/StatCard";
import { Modal } from "../../components/common/Modal";
import { useCI } from "../../context/CIContext";
import { useApp } from "../../context/AppContext";
import ciService from "../../services/ciService";

export function VerifiedSolutions() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const {
    verifiedSolutions = [],
    refreshSolutions,
    createVerifiedSolution,
    deleteVerifiedSolution,
    investigations = [],
    availableAssets = [],
    currentUser
  } = useCI();

  useEffect(() => {
    refreshSolutions?.();
  }, [refreshSolutions]);

  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const defaultAsset = availableAssets[0] || { id: "", name: "" };

  const makeEmptySolution = () => ({
    assetId: availableAssets[0]?.id || "",
    assetName: availableAssets[0]?.name || "",
    failureMode: "",
    symptom: "",
    rootCause: "",
    solutionSteps: "",
    partsUsed: "",
    sourceRcaId: investigations[0]?.id || ""
  });

  const [newSolution, setNewSolution] = useState(makeEmptySolution);

  const closeAddModal = () => {
    setIsModalOpen(false);
    setNewSolution(makeEmptySolution());
    setFormErrors({});
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!newSolution.failureMode.trim()) errs.failureMode = "Failure mode is required.";
    if (!newSolution.symptom.trim()) errs.symptom = "Observed symptom is required.";
    if (!newSolution.rootCause.trim()) errs.rootCause = "Validated root cause is required.";
    if (!newSolution.solutionSteps.trim()) errs.solutionSteps = "Solution steps are required.";
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      addToast("Please fill in all required fields.", "warning");
      return;
    }
    setFormErrors({});

    try {
      await createVerifiedSolution({
        ...newSolution,
        failureMode: newSolution.failureMode.trim(),
        symptom: newSolution.symptom.trim(),
        rootCause: newSolution.rootCause.trim(),
        solutionSteps: newSolution.solutionSteps.trim(),
        partsUsed: newSolution.partsUsed.trim(),
        verifiedBy: currentUser?.name || currentUser?.email || "Quality Engineering"
      });
      closeAddModal();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to publish verified solution.", "error");
    }
  };

  const handleExportCSV = () => {
    const headers = "Solution ID,Asset Name,Failure Mode,Symptom,Root Cause,Solution Steps,Parts Used,Source RCA,Verified By,Date,Status\n";
    const rows = filteredSolutions
      .map((s) => `"${s.id}","${s.assetName}","${s.failureMode}","${s.symptom}","${s.rootCause}","${s.solutionSteps}","${s.partsUsed || "-"}","${s.sourceRcaId || "-"}","${s.verifiedBy}","${s.verifiedDate}","${s.status}"`)
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Verified_Troubleshooting_Solutions_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Verified solutions library exported to CSV.", "info");
  };

  const filteredSolutions = useMemo(() => {
    return verifiedSolutions.filter((s) => {
      const q = searchTerm.toLowerCase().trim();
      return (
        !q ||
        s.id.toLowerCase().includes(q) ||
        s.assetName?.toLowerCase().includes(q) ||
        s.failureMode.toLowerCase().includes(q) ||
        s.symptom.toLowerCase().includes(q) ||
        s.rootCause.toLowerCase().includes(q) ||
        s.solutionSteps.toLowerCase().includes(q)
      );
    });
  }, [verifiedSolutions, searchTerm]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Proven Fixes
            </h1>
            <Badge variant="cyan">{verifiedSolutions.length} STANDARDIZED REMEDIES</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export Library CSV
          </Button>
          <Button variant="secondary" onClick={() => navigate("/ci/standards")} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Controlled Standards
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Publish Verified Solution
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
          title="Published Solutions"
          value={verifiedSolutions.length.toString()}
          unit="Proven Fixes"
          icon={FileCheck}
          colorVariant="emerald"
          onClick={() => document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
        <StatCard
          title="Verified Status"
          value={verifiedSolutions.length > 0 ? "100%" : "0%"}
          unit="Approved Fixes"
          icon={CheckCircle2}
          colorVariant="emerald"
          onClick={() => document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
        <StatCard
          title="Machines Covered"
          value={new Set(verifiedSolutions.map((s) => s.assetId).filter(Boolean)).size.toString()}
          unit="Assets"
          icon={Clock}
          colorVariant="cyan"
          onClick={() => document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
        <StatCard
          title="Knowledge Sharing"
          value={verifiedSolutions.length > 0 ? "Active" : "Standby"}
          unit="Available"
          icon={BookOpen}
          colorVariant="emerald"
          onClick={() => document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
      </div>

      {/* Main Table Card */}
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
          <div style={{ position: "relative", minWidth: "min(100%, 280px)", flex: 1 }}>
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
              placeholder="Search by equipment, symptom, root cause or failure mode..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input"
              style={{
                paddingLeft: "36px",
                backgroundColor: "#FFFFFF",
                fontSize: "12px",
                width: "100%"
              }}
            />
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Equipment & Failure Mode</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Symptom & Root Cause</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Standardized Fix Steps</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Spare Parts Required</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Verified By</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSolutions.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: "40px 16px", textAlign: "center", color: "var(--text-muted)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                      <FileCheck size={32} style={{ opacity: 0.3 }} />
                      <div style={{ fontWeight: 600, fontSize: "14px", color: "var(--text-secondary)" }}>
                        No Verified Troubleshooting Solutions Found
                      </div>
                      <div style={{ fontSize: "12px", maxWidth: "420px" }}>
                        There are no published remedies registered in the database. Publish a verified solution from an RCA investigation or directly to build the knowledge base.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSolutions.map((s) => (
                <tr key={s.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{s.failureMode}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                      {s.id} • {s.assetName}
                    </div>
                  </td>
                  <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                    <div><strong>Symptom:</strong> {s.symptom}</div>
                    <div style={{ color: "#D97706", marginTop: "2px" }}><strong>Cause:</strong> {s.rootCause}</div>
                  </td>
                  <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-primary)", fontWeight: 600 }}>
                    {s.solutionSteps}
                  </td>
                  <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)", fontFamily: "var(--font-mono)" }}>
                    {s.partsUsed || "Standard tooling"}
                  </td>
                  <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                    <div>{s.verifiedBy}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{s.verifiedDate}</div>
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <Badge variant="emerald">PUBLISHED</Badge>
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "right" }}>
                    <button
                      onClick={async () => {
                        if (window.confirm(`Delete verified solution "${s.failureMode}" (${s.id})?`)) {
                          await deleteVerifiedSolution(s.id);
                        }
                      }}
                      title="Remove Solution"
                      style={{
                        width: "30px",
                        height: "30px",
                        borderRadius: "6px",
                        backgroundColor: "var(--bg-card-subtle)",
                        color: "var(--text-muted)",
                        border: "1px solid var(--border-subtle)",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center"
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* PUBLISH SOLUTION MODAL */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeAddModal}
        title="Publish Verified Solution"
        maxWidth="560px"
      >
        <form noValidate onSubmit={handleAddSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label htmlFor="ci-vs-asset" className="form-label">Target Asset</label>
              <select
                id="ci-vs-asset"
                value={newSolution.assetId}
                onChange={(e) => {
                  const sel = availableAssets.find((a) => a.id === e.target.value);
                  setNewSolution({
                    ...newSolution,
                    assetId: e.target.value,
                    assetName: sel?.name || e.target.value
                  });
                }}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              >
                {availableAssets.length > 0 ? (
                  availableAssets.map((ast) => (
                    <option key={ast.id} value={ast.id}>
                      {ast.id} — {ast.name}
                    </option>
                  ))
                ) : (
                  <option value="">Select Machine</option>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="ci-vs-rca" className="form-label">Source RCA Investigation</label>
              <select
                id="ci-vs-rca"
                value={newSolution.sourceRcaId}
                onChange={(e) => setNewSolution({ ...newSolution, sourceRcaId: e.target.value })}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              >
                <option value="">Direct Verification</option>
                {investigations.map((inv) => (
                  <option key={inv.id} value={inv.id}>{inv.id} — {inv.title.substring(0, 20)}...</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ci-vs-mode" className="form-label">Failure Mode *</label>
            <input
              id="ci-vs-mode"
              type="text"
              required
              aria-required="true"
              aria-invalid={Boolean(formErrors.failureMode)}
              aria-describedby={formErrors.failureMode ? "ci-vs-mode-err" : undefined}
              placeholder="e.g. Pneumatic Actuator Slow Divert on Temperature Plunge"
              value={newSolution.failureMode}
              onChange={(e) => {
                setNewSolution({ ...newSolution, failureMode: e.target.value });
                if (formErrors.failureMode) setFormErrors((prev) => ({ ...prev, failureMode: "" }));
              }}
              className="form-input"
              style={{ backgroundColor: "#FFFFFF" }}
            />
            {formErrors.failureMode && (
              <div id="ci-vs-mode-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                {formErrors.failureMode}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label htmlFor="ci-vs-symptom" className="form-label">Observed Symptom *</label>
              <input
                id="ci-vs-symptom"
                type="text"
                required
                aria-required="true"
                aria-invalid={Boolean(formErrors.symptom)}
                aria-describedby={formErrors.symptom ? "ci-vs-symptom-err" : undefined}
                placeholder="e.g. Divert valve chatter, CCP warning"
                value={newSolution.symptom}
                onChange={(e) => {
                  setNewSolution({ ...newSolution, symptom: e.target.value });
                  if (formErrors.symptom) setFormErrors((prev) => ({ ...prev, symptom: "" }));
                }}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              />
              {formErrors.symptom && (
                <div id="ci-vs-symptom-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                  {formErrors.symptom}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="ci-vs-root" className="form-label">Validated Root Cause *</label>
              <input
                id="ci-vs-root"
                type="text"
                required
                aria-required="true"
                aria-invalid={Boolean(formErrors.rootCause)}
                aria-describedby={formErrors.rootCause ? "ci-vs-root-err" : undefined}
                placeholder="e.g. Particulate fouling in pilot regulator"
                value={newSolution.rootCause}
                onChange={(e) => {
                  setNewSolution({ ...newSolution, rootCause: e.target.value });
                  if (formErrors.rootCause) setFormErrors((prev) => ({ ...prev, rootCause: "" }));
                }}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              />
              {formErrors.rootCause && (
                <div id="ci-vs-root-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                  {formErrors.rootCause}
                </div>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ci-vs-steps" className="form-label">Standardized Solution Steps *</label>
            <textarea
              id="ci-vs-steps"
              rows={3}
              required
              aria-required="true"
              aria-invalid={Boolean(formErrors.solutionSteps)}
              aria-describedby={formErrors.solutionSteps ? "ci-vs-steps-err" : undefined}
              placeholder="1. Isolate air line. 2. Clean regulator screen in ultrasonic bath. 3. Replace pilot seal ring..."
              value={newSolution.solutionSteps}
              onChange={(e) => {
                setNewSolution({ ...newSolution, solutionSteps: e.target.value });
                if (formErrors.solutionSteps) setFormErrors((prev) => ({ ...prev, solutionSteps: "" }));
              }}
              className="form-textarea"
              style={{ backgroundColor: "#FFFFFF" }}
            />
            {formErrors.solutionSteps && (
              <div id="ci-vs-steps-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                {formErrors.solutionSteps}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="ci-vs-parts" className="form-label">Parts / Consumables Used</label>
            <input
              id="ci-vs-parts"
              type="text"
              placeholder="e.g. Pneumatic Seal Kit SKU-SP-4402, Loctite 243"
              value={newSolution.partsUsed}
              onChange={(e) => setNewSolution({ ...newSolution, partsUsed: e.target.value })}
              className="form-input"
              style={{ backgroundColor: "#FFFFFF" }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
            <Button variant="secondary" type="button" onClick={closeAddModal}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Publish to Knowledge Base
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
