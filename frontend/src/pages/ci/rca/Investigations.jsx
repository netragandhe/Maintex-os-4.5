import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  SearchCode,
  ChevronRight,
  Plus,
  Download,
  AlertOctagon,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  ArrowRight,
  Sparkles,
  Search,
  Filter,
  Eye,
  FileText,
  X,
  Wrench,
  RefreshCw,
  Pencil,
  Trash2
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import { useCI } from "../../../context/CIContext";
import { useCMMS } from "../../../context/CMMSContext";
import { useApp } from "../../../context/AppContext";
import { ciService } from "../../../services/ciService";
import { maintenanceService } from "../../../services/maintenanceService";

export function Investigations() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const { assets = [] } = useCMMS();
  const {
    investigations = [],
    evidenceList = [],
    hypotheses = [],
    capaActions = [],
    openRcaCount,
    advanceRcaPhase,
    initiateRCA,
    updateRCA,
    deleteRCA,
    addHypothesis,
    validateRootCause,
    refreshInvestigations,
    refreshAll,
    availableAssets = [],
    availableLines = []
  } = useCI();

  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedRcaDetail, setSelectedRcaDetail] = useState(null);
  const [editingRca, setEditingRca] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const tableRef = useRef(null);
  const scrollToTable = () => {
    setTimeout(() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const [newTitle, setNewTitle] = useState("");
  const [newAssetId, setNewAssetId] = useState("");
  const [newLineId, setNewLineId] = useState("");
  const [newSeverity, setNewSeverity] = useState("High");
  const [newDescription, setNewDescription] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [isCreating, setIsCreating] = useState(false);
  const [stageFilter, setStageFilter] = useState("ALL"); // ALL | PROCESSING | PACKAGING
  const [newStage, setNewStage] = useState("");
  const [detailHypForm, setDetailHypForm] = useState({ statement: "", testMethod: "" });

  const allAssetsPool = useMemo(() => {
    const map = new Map();
    [...(availableAssets || []), ...(assets || [])].forEach((a) => {
      const key = a.assetCode || a.asset_code || a.id;
      if (key && !map.has(key)) map.set(key, a);
    });
    return Array.from(map.values());
  }, [availableAssets, assets]);

  // Dependent machines filtered by selected Production Line
  const filteredAssetsForLine = useMemo(() => {
    if (!newLineId) return allAssetsPool;
    const selectedLineObj = (availableLines || []).find(
      (l) => l.id === newLineId || l.code === newLineId || l.lineCode === newLineId
    );
    return allAssetsPool.filter((ast) => {
      if (ast.lineId && (ast.lineId === newLineId || ast.lineId === selectedLineObj?.id || ast.lineId === selectedLineObj?.code)) {
        return true;
      }
      if (selectedLineObj && ast.lineName && ast.lineName === selectedLineObj.name) {
        return true;
      }
      return false;
    });
  }, [allAssetsPool, availableLines, newLineId]);

  // Derive valid stages for selected Production Line where supported
  const availableStagesForLine = useMemo(() => {
    const selectedLineObj = (availableLines || []).find(
      (l) => l.id === newLineId || l.code === newLineId || l.lineCode === newLineId
    );
    if (!selectedLineObj) {
      return [
        { value: "PROCESSING", label: "Processing Hall" },
        { value: "PACKAGING", label: "Packaging Lines" }
      ];
    }
    const lineStage = String(selectedLineObj.stage || "").toUpperCase();
    const lineText = `${selectedLineObj.name || ""} ${selectedLineObj.code || ""} ${selectedLineObj.department || ""}`.toLowerCase();
    if (lineStage === "PROCESSING" || lineText.includes("raw") || lineText.includes("smoke") || lineText.includes("dehydrat") || lineText.includes("process")) {
      return [{ value: "PROCESSING", label: "Processing Hall" }];
    }
    if (lineStage === "PACKAGING" || lineText.includes("pack") || lineText.includes("vacuum")) {
      return [{ value: "PACKAGING", label: "Packaging Lines" }];
    }
    return [
      { value: "PROCESSING", label: "Processing Hall" },
      { value: "PACKAGING", label: "Packaging Lines" }
    ];
  }, [availableLines, newLineId]);

  useEffect(() => {
    if (availableStagesForLine.length === 1) {
      setNewStage(availableStagesForLine[0].value);
    } else if (!newStage && availableStagesForLine.length > 0) {
      setNewStage(availableStagesForLine[0].value);
    }
  }, [availableStagesForLine]);

  const handleLineSelectChange = (lineVal) => {
    setNewLineId(lineVal);
    setFormErrors((prev) => ({ ...prev, lineId: undefined, assetId: undefined }));
    if (lineVal) {
      const selectedLineObj = (availableLines || []).find(
        (l) => l.id === lineVal || l.code === lineVal || l.lineCode === lineVal
      );
      const validAssets = allAssetsPool.filter((ast) =>
        ast.lineId === lineVal ||
        (selectedLineObj && (ast.lineId === selectedLineObj.id || ast.lineId === selectedLineObj.code || ast.lineName === selectedLineObj.name))
      );
      if (newAssetId && !validAssets.some((a) => (a.assetCode || a.asset_code || a.id) === newAssetId)) {
        setNewAssetId("");
      }
    }
  };

  const handleAssetSelectChange = (assetVal) => {
    setNewAssetId(assetVal);
    setFormErrors((prev) => ({ ...prev, assetId: undefined, lineId: undefined }));
    if (!assetVal) return;
    const selectedAsset = allAssetsPool.find((a) => (a.assetCode || a.asset_code || a.id) === assetVal);
    if (selectedAsset) {
      const matchedLine = (availableLines || []).find(
        (l) => l.id === selectedAsset.lineId || l.code === selectedAsset.lineId || l.name === selectedAsset.lineName
      );
      if (matchedLine) {
        setNewLineId(matchedLine.id || matchedLine.code);
      }
      if (selectedAsset.stage) {
        const stg = String(selectedAsset.stage).toUpperCase();
        if (stg.includes("PROCESS")) setNewStage("PROCESSING");
        else if (stg.includes("PACK")) setNewStage("PACKAGING");
      }
    }
  };

  const phases = ["Event", "Evidence", "Hypothesis & Tests", "Occurrence Cause", "Escape Cause", "CAPA", "Verification", "Closed"];

  const loadData = async () => {
    try {
      if (refreshInvestigations) await refreshInvestigations();
      ciService.getInvestigations().catch(() => {});
      maintenanceService.getRCAInvestigations().catch(() => {});
      const res = await ciService.getRCASummary();
      const summary = res?.data || res;
      if (summary) setSummaryData(summary);
    } catch (err) {
      console.warn("RCA data sync warning:", err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadData();
      addToast("RCA Investigations synchronized with backend REST API.", "success");
    } catch (err) {
      addToast("Failed to synchronize with backend.", "error");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!newTitle.trim()) errors.title = "Problem Title is required.";
    if (!newLineId) errors.lineId = "Please select a Production Line.";
    if (!newAssetId) errors.assetId = "Please select a Machine / Equipment.";
    if (!newStage) errors.stage = "Please select a Production Stage.";
    if (!newSeverity) errors.severity = "Please select a Problem Severity.";
    if (!newDescription.trim()) errors.description = "Please enter Problem Description / Initial Findings.";

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      addToast("Please fill in all required fields.", "warning");
      return;
    }

    const selectedAsset = allAssetsPool.find((a) => (a.assetCode || a.asset_code || a.id) === newAssetId) || {};
    const selectedLine = (availableLines || []).find((l) => l.id === newLineId || l.code === newLineId || l.lineCode === newLineId) || {};

    const assetCode = selectedAsset.assetCode || selectedAsset.asset_code || selectedAsset.id || newAssetId;
    const assetName = selectedAsset.name || selectedAsset.assetName || assetCode;
    const lineId = selectedLine.code || selectedLine.lineCode || selectedLine.id || newLineId;
    const lineName = selectedLine.name || selectedAsset.lineName || lineId;

    setIsCreating(true);
    try {
      const created = await initiateRCA({
        title: newTitle.trim(),
        assetId: assetCode,
        assetName,
        lineId,
        lineName,
        severity: newSeverity,
        problemStatement: newDescription.trim(),
        stage: newStage,
      });
      if (!created) return;

      setNewTitle("");
      setNewAssetId("");
      setNewLineId("");
      setNewSeverity("High");
      setNewDescription("");
      setFormErrors({});
      setIsCreateModalOpen(false);
      await loadData();
      if (refreshAll) await refreshAll();
    } catch (err) {
      addToast(`Failed to create investigation: ${err.message}`, "error");
    } finally {
      setIsCreating(false);
    }
  };

  const handleAdvancePhase = async (id, nextPhase) => {
    try {
      await advanceRcaPhase(id, nextPhase);
      await loadData();
    } catch (err) {
      addToast("Failed to advance RCA phase.", "error");
    }
  };

  const handleOpenEdit = (inv) => {
    setEditingRca({
      id: inv.id,
      title: inv.title || "",
      severity: inv.severity || "High",
      stage: inv.stage || "PACKAGING",
      status: inv.status || "Open",
      problemStatement: inv.problemStatement || "",
      lineName: inv.lineName || "",
      assetName: inv.assetName || ""
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRca) return;
    try {
      await updateRCA(editingRca.id, {
        title: editingRca.title.trim(),
        severity: editingRca.severity,
        stage: editingRca.stage,
        status: editingRca.status,
        problemStatement: editingRca.problemStatement
      });
      setEditingRca(null);
      await loadData();
      addToast(`Investigation ${editingRca.id} updated successfully.`, "success");
    } catch (err) {
      addToast(`Failed to update investigation: ${err.message}`, "error");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(`Are you sure you want to delete investigation ${id}? This action cannot be undone.`)) {
      return;
    }
    try {
      await deleteRCA(id);
      await loadData();
    } catch (err) {
      addToast(`Failed to delete investigation: ${err.message}`, "error");
    }
  };

  const handleExportCSV = () => {
    const headers = "Investigation ID,Title,Asset ID,Asset Name,Line,Plant,Phase,Status,Severity,Lead Investigator,Days Active\n";
    const rows = filteredInvestigations
      .map((inv) => `"${inv.id}","${inv.title}","${inv.assetId}","${inv.assetName}","${inv.lineName}","${inv.plantId}","${inv.currentPhase}","${inv.status}","${inv.severity}","${inv.leadInvestigator}",${inv.daysActive}`)
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RCA_Investigations_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("RCA investigations exported to CSV.", "info");
  };

  const getPhaseRoute = (phase) => {
    switch (phase) {
      case "Evidence":
        return "/ci/rca/evidence";
      case "Hypothesis & Tests":
        return "/ci/rca/hypothesis";
      case "Occurrence Cause":
        return "/ci/rca/occurrence";
      case "Escape Cause":
        return "/ci/rca/escape";
      case "CAPA":
        return "/ci/capa/corrective";
      case "Verification":
        return "/ci/capa/verification";
      default:
        return "/ci/rca/investigations";
    }
  };

  const filteredInvestigations = useMemo(() => {
    return investigations.filter((inv) => {
      const matchesSeverity = severityFilter === "ALL" || inv.severity === severityFilter;
      const matchesStage = stageFilter === "ALL" || (inv.stage || "PACKAGING") === stageFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        inv.title?.toLowerCase().includes(q) ||
        inv.id?.toLowerCase().includes(q) ||
        inv.assetName?.toLowerCase().includes(q) ||
        inv.leadInvestigator?.toLowerCase().includes(q);

      return matchesSeverity && matchesStage && matchesSearch;
    });
  }, [investigations, searchQuery, severityFilter, stageFilter]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Investigations
            </h1>
            <Badge variant="cyan">{investigations.length} ACTIVE INVESTIGATIONS</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={RefreshCw} onClick={handleManualRefresh} style={{ fontSize: "12px", padding: "7px 12px" }}>
            {isRefreshing ? "Refreshing..." : "Refresh"}
          </Button>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => navigate("/ci/rca/evidence")} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Evidence Library
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setFormErrors({}); setIsCreateModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            New Investigation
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
          title="Open Investigations"
          value={(summaryData?.activeCount !== undefined ? summaryData.activeCount : openRcaCount).toString()}
          unit="In Progress"
          icon={SearchCode}
          colorVariant="rose"
          onClick={() => { setSeverityFilter("ALL"); scrollToTable(); }}
        />
        <StatCard
          title="Confirmed Causes"
          value={(summaryData?.validatedCount !== undefined ? summaryData.validatedCount : investigations.filter((i) => i.status.includes("Validated")).length).toString()}
          unit="Confirmed"
          icon={CheckCircle2}
          colorVariant="emerald"
          onClick={() => scrollToTable()}
        />
        <StatCard
          title="Investigation Method"
          value={summaryData?.methodology || "5-Why + 8D"}
          unit="Standard"
          icon={Layers}
          colorVariant="cyan"
          onClick={() => scrollToTable()}
        />
        <StatCard
          title="Average Resolution Time"
          value={summaryData?.meanTimeToContain || "0 hrs"}
          unit="To Control"
          icon={Clock}
          colorVariant="emerald"
          onClick={() => scrollToTable()}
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
          <div style={{ position: "relative", minWidth: "240px", flex: 1 }}>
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
              placeholder="Search RCA title, ID, asset or investigator..."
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
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF", fontWeight: 700 }}
            >
              <option value="ALL">All Stages</option>
              <option value="PROCESSING">Processing Hall</option>
              <option value="PACKAGING">Packaging Lines</option>
            </select>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Investigation Details</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Machine & Production Line</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Problem Source</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Investigation Stage</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvestigations.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No investigations recorded yet. Click <strong>"New Investigation"</strong> to log a problem.
                  </td>
                </tr>
              ) : (
                filteredInvestigations.map((inv) => (
                  <tr key={inv.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{inv.title}</span>
                      <Badge variant={inv.stage === "PROCESSING" ? "amber" : "cyan"}>
                        {inv.stage || "PACKAGING"}
                      </Badge>
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", marginTop: "2px" }}>
                      {inv.id} • Lead: {inv.leadInvestigator}
                    </div>
                  </td>
                  <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{inv.assetName}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{inv.lineName}</div>
                  </td>
                  <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontSize: "12px", color: "#8C5B23", fontWeight: 700 }}>
                    {inv.sourceBreakdownId || "Direct Trigger"}
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <div
                      onClick={() => {
                        if (inv.currentPhase === "Event" || inv.currentPhase === "Closed") {
                          setSelectedRcaDetail(inv);
                        } else {
                          navigate(getPhaseRoute(inv.currentPhase));
                        }
                      }}
                      title={`Open ${inv.currentPhase} details`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        cursor: "pointer",
                        padding: "4px 8px",
                        borderRadius: "6px",
                        backgroundColor: "var(--bg-card-subtle)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "#8C5B23"
                      }}
                    >
                      <span>{inv.currentPhase}</span>
                      <ExternalLink size={11} />
                    </div>
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <Badge variant={inv.status.includes("Validated") || inv.status === "Closed" ? "emerald" : inv.severity === "Critical" ? "rose" : "amber"}>
                      {inv.status}
                    </Badge>
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "right" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <button
                        onClick={() => setSelectedRcaDetail(inv)}
                        title="View 5-Why & 8D Dossier"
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
                      <button
                        onClick={() => handleOpenEdit(inv)}
                        title="Edit Investigation"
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
                      <button
                        onClick={async () => {
                          if (inv.currentPhase === "Closed" || inv.status?.includes("Closed")) {
                            addToast(`Investigation ${inv.id} is already completed & verified.`, "info");
                            return;
                          }
                          const currIdx = phases.indexOf(inv.currentPhase);
                          const nextPhase = currIdx !== -1 && currIdx < phases.length - 1
                            ? phases[currIdx + 1]
                            : "Closed";
                          await handleAdvancePhase(inv.id, nextPhase);
                        }}
                        title={
                          inv.currentPhase === "Closed"
                            ? "Investigation Closed & Completed"
                            : inv.currentPhase === "Verification"
                            ? "Complete & Close Investigation"
                            : "Advance Investigation Phase"
                        }
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          backgroundColor: "var(--bg-card-subtle)",
                          color: inv.currentPhase === "Closed" ? "#10B981" : "#059669",
                          border: "1px solid var(--border-subtle)",
                          cursor: inv.currentPhase === "Closed" ? "default" : "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        {inv.currentPhase === "Closed" ? (
                          <CheckCircle2 size={14} color="#10B981" />
                        ) : (
                          <ChevronRight size={14} />
                        )}
                      </button>
                      <button
                        onClick={() => handleDelete(inv.id)}
                        title="Delete Investigation"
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
              )))}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      {/* CREATE RCA MODAL */}
      {isCreateModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <SearchCode size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Create Investigation
                </h2>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreate} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "12px", maxHeight: "80vh", overflowY: "auto" }}>
              <div>
                <label className="form-label">Problem Title *</label>
                <input
                  type="text"
                  placeholder="Enter a clear title (e.g., Smokehouse Door Seal Steam Leak)"
                  value={newTitle}
                  onChange={(e) => { setNewTitle(e.target.value); setFormErrors((p) => ({ ...p, title: undefined })); }}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
                {formErrors.title && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.title}</div>}
              </div>

              <div>
                <label className="form-label">Production Line *</label>
                <select
                  value={newLineId}
                  onChange={(e) => handleLineSelectChange(e.target.value)}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">-- Select Production Line --</option>
                  {(availableLines || []).map((line) => (
                    <option key={line.id || line.code} value={line.id || line.code}>
                      {line.name || line.line_name || line.code || line.id}
                    </option>
                  ))}
                </select>
                {formErrors.lineId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.lineId}</div>}
              </div>

              <div>
                <label className="form-label">Machine / Equipment *</label>
                <select
                  value={newAssetId}
                  onChange={(e) => handleAssetSelectChange(e.target.value)}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">
                    {filteredAssetsForLine.length === 0
                      ? "No machines assigned to this production line"
                      : "-- Select Machine / Equipment --"}
                  </option>
                  {filteredAssetsForLine.map((ast) => {
                    const code = ast.asset_code || ast.assetCode || ast.tag || ast.id;
                    const name = ast.name || ast.asset_name || ast.assetName || code;
                    return (
                      <option key={ast.id || code} value={code}>
                        {code} — {name}
                      </option>
                    );
                  })}
                </select>
                {newLineId && filteredAssetsForLine.length === 0 && (
                  <div style={{ color: "#D97706", fontSize: "11px", marginTop: "4px" }}>
                    No machines are currently assigned to this production line in Master Data.
                  </div>
                )}
                {formErrors.assetId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.assetId}</div>}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Production Stage *</label>
                  <select
                    value={newStage}
                    onChange={(e) => { setNewStage(e.target.value); setFormErrors((p) => ({ ...p, stage: undefined })); }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF", fontWeight: 600 }}
                  >
                    {availableStagesForLine.map((st) => (
                      <option key={st.value} value={st.value}>{st.label}</option>
                    ))}
                  </select>
                  {formErrors.stage && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.stage}</div>}
                </div>

                <div>
                  <label className="form-label">Problem Severity *</label>
                  <select
                    value={newSeverity}
                    onChange={(e) => { setNewSeverity(e.target.value); setFormErrors((p) => ({ ...p, severity: undefined })); }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Critical">Critical – Safety / CCP / Regulatory Risk</option>
                    <option value="High">High – Major Breakdown / High Scrap</option>
                    <option value="Medium">Medium – Performance Reduction</option>
                    <option value="Low">Low – Minor Issue</option>
                  </select>
                  {formErrors.severity && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.severity}</div>}
                </div>
              </div>

              <div>
                <label className="form-label">Problem Description / Initial Findings *</label>
                <textarea
                  rows={3}
                  placeholder="Describe what happened, symptoms observed, and initial impact..."
                  value={newDescription}
                  onChange={(e) => { setNewDescription(e.target.value); setFormErrors((p) => ({ ...p, description: undefined })); }}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
                {formErrors.description && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.description}</div>}
              </div>

              <div style={{ fontSize: "11px", color: "var(--text-muted)", backgroundColor: "var(--bg-card-subtle)", padding: "8px 10px", borderRadius: "6px" }}>
                Investigation ID, Created Date/Time, Created By, and Initial Status (Open) are assigned automatically.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isCreating}>
                  {isCreating ? "Saving..." : "Create Investigation"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT RCA MODAL */}
      {editingRca && (
        <div className="modal-backdrop" onClick={() => setEditingRca(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Pencil size={18} color="#0284C7" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Investigation {editingRca.id}
                </h2>
              </div>
              <button onClick={() => setEditingRca(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Problem Statement / Failure Title *</label>
                <input
                  type="text"
                  required
                  value={editingRca.title}
                  onChange={(e) => setEditingRca({ ...editingRca, title: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Operational Stage</label>
                  <select
                    value={editingRca.stage}
                    onChange={(e) => setEditingRca({ ...editingRca, stage: e.target.value })}
                    className="form-select"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="PROCESSING">Processing Hall</option>
                    <option value="PACKAGING">Packaging Lines</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Severity Level</label>
                  <select
                    value={editingRca.severity}
                    onChange={(e) => setEditingRca({ ...editingRca, severity: e.target.value })}
                    className="form-select"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Investigation Status</label>
                <select
                  value={editingRca.status}
                  onChange={(e) => setEditingRca({ ...editingRca, status: e.target.value })}
                  className="form-select"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Root Cause Validated">Root Cause Validated</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="form-label">Detailed Failure Description / Statement</label>
                <textarea
                  rows={4}
                  value={editingRca.problemStatement}
                  onChange={(e) => setEditingRca({ ...editingRca, problemStatement: e.target.value })}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingRca(null)}>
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

      {/* 5-WHY & 8D DETAIL MODAL */}
      {/* INVESTIGATION DETAIL WORKSPACE (All 11 Sections) */}
      {selectedRcaDetail && (() => {
        const linkedEvidence = evidenceList.filter((ev) => ev.rcaId === selectedRcaDetail.id);
        const linkedHypotheses = hypotheses.filter((h) => h.rcaId === selectedRcaDetail.id);
        const linkedActions = capaActions.filter((a) => a.rcaId === selectedRcaDetail.id);
        return (
        <div className="modal-backdrop" onClick={() => setSelectedRcaDetail(null)}>
          <div className="modal-content" style={{ maxWidth: "820px", margin: "16px", maxHeight: "88vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <FileText size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  {selectedRcaDetail.id} — {selectedRcaDetail.title}
                </h2>
              </div>
              <button onClick={() => setSelectedRcaDetail(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* 1. Investigation Overview + 3. Machine & Production Line + 4. Severity + 5. Status */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: "10px", backgroundColor: "var(--bg-card-subtle)", padding: "12px", borderRadius: "8px", border: "1px solid var(--border-subtle)", fontSize: "12px" }}>
                <div>
                  <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Investigation Overview</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>{selectedRcaDetail.id}</div>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>By: {selectedRcaDetail.leadInvestigator} • {selectedRcaDetail.eventDate || (selectedRcaDetail.createdAt ? String(selectedRcaDetail.createdAt).substring(0, 10) : "-")}</div>
                </div>
                <div>
                  <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Machine &amp; Production Line</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>{selectedRcaDetail.assetName || selectedRcaDetail.assetId || "-"}</div>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{selectedRcaDetail.lineName || selectedRcaDetail.lineId || "-"} ({selectedRcaDetail.stage || "PACKAGING"})</div>
                </div>
                <div>
                  <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Severity</div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={selectedRcaDetail.severity === "Critical" ? "rose" : selectedRcaDetail.severity === "High" ? "amber" : "cyan"}>
                      {selectedRcaDetail.severity || "High"}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Investigation Status</div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={selectedRcaDetail.status?.includes("Validated") ? "emerald" : "amber"}>
                      {selectedRcaDetail.status || "Open"} • {selectedRcaDetail.currentPhase || "Event"}
                    </Badge>
                  </div>
                </div>
              </div>

              {/* 2. Problem Description */}
              <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "12px", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Problem Description</div>
                <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "4px" }}>
                  {selectedRcaDetail.problemStatement || "No problem description provided."}
                </div>
              </div>

              {/* 6. Evidence & Files (Single Source of Truth from Evidence DB) */}
              <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <h3 style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Evidence &amp; Files ({linkedEvidence.length})
                  </h3>
                  <Button variant="secondary" size="sm" onClick={() => { setSelectedRcaDetail(null); navigate("/ci/rca/evidence"); }} style={{ fontSize: "11px", padding: "4px 10px" }}>
                    + Add Evidence
                  </Button>
                </div>
                {linkedEvidence.length === 0 ? (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "8px 0" }}>
                    No evidence attached to this investigation yet.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {linkedEvidence.map((ev) => (
                      <div key={ev.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", fontSize: "12px", gap: "8px" , flexWrap: "wrap" }}>
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{ev.id} — {ev.title} <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>({ev.type})</span></div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{ev.details}</div>
                        </div>
                        {ev.fileUrl && (
                          <a href={ev.fileUrl} target="_blank" rel="noreferrer" style={{ fontSize: "11px", fontWeight: 700, color: "#0284C7", whiteSpace: "nowrap" }}>
                            View File
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 7. Test Possible Causes (Hypothesis Testing inside Investigation Workspace) */}
              <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
                <h3 style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 8px 0" }}>
                  Test Possible Causes ({linkedHypotheses.length})
                </h3>
                {linkedHypotheses.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "10px" }}>
                    {linkedHypotheses.map((h) => (
                      <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", padding: "8px 10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", fontSize: "12px" , flexWrap: "wrap" }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{h.statement}</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Test Method: {h.testMethod}</div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <Badge variant={h.validationStatus === "Confirmed Root Cause" ? "emerald" : h.validationStatus === "Refuted" ? "rose" : "amber"}>
                            {h.validationStatus}
                          </Badge>
                          {h.validationStatus === "In Progress" && validateRootCause && (
                            <>
                              <Button variant="secondary" size="sm" onClick={() => validateRootCause(selectedRcaDetail.id, h.id, true)} style={{ fontSize: "10px", padding: "3px 8px" }}>
                                Confirm
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => validateRootCause(selectedRcaDetail.id, h.id, false)} style={{ fontSize: "10px", padding: "3px 8px" }}>
                                Rule Out
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {addHypothesis && (
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <input
                      type="text"
                      placeholder="Possible cause..."
                      value={detailHypForm.statement}
                      onChange={(e) => setDetailHypForm((p) => ({ ...p, statement: e.target.value }))}
                      className="form-input"
                      style={{ flex: 1, minWidth: "160px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
                    />
                    <input
                      type="text"
                      placeholder="How to test..."
                      value={detailHypForm.testMethod}
                      onChange={(e) => setDetailHypForm((p) => ({ ...p, testMethod: e.target.value }))}
                      className="form-input"
                      style={{ flex: 1, minWidth: "140px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        if (!detailHypForm.statement.trim() || !detailHypForm.testMethod.trim()) {
                          addToast("Enter both a possible cause and test method.", "warning");
                          return;
                        }
                        await addHypothesis({ rcaId: selectedRcaDetail.id, statement: detailHypForm.statement.trim(), testMethod: detailHypForm.testMethod.trim() });
                        setDetailHypForm({ statement: "", testMethod: "" });
                      }}
                      style={{ fontSize: "11px" }}
                    >
                      + Add Cause
                    </Button>
                  </div>
                )}
              </div>

              {/* 8. 5-Why Analysis */}
              <div>
                <h3 style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "8px" }}>
                  5-Why Analysis
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {selectedRcaDetail.whyTree && selectedRcaDetail.whyTree.length > 0 ? selectedRcaDetail.whyTree.map((w, idx) => (
                    <div key={w.id || idx} style={{ padding: "8px 12px", borderRadius: "6px", backgroundColor: idx === 4 ? "rgba(5, 150, 105, 0.08)" : "var(--bg-card-subtle)", border: idx === 4 ? "1px solid rgba(5, 150, 105, 0.3)" : "1px solid var(--border-subtle)" }}>
                      <div style={{ fontSize: "11px", fontWeight: 800, color: idx === 4 ? "#059669" : "#8C5B23" }}>
                        Why #{idx + 1}: {w.question}
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-primary)", marginTop: "2px" }}>
                        <strong>Answer:</strong> {w.answer || "Pending"}
                      </div>
                    </div>
                  )) : (
                    <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No 5-Why entries recorded yet.</div>
                  )}
                </div>
              </div>

              {/* 9. 8D Investigation Progress & 10. Confirmed Root Cause */}
              {selectedRcaDetail.eightD && (
                <div>
                  <h3 style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "8px" }}>
                    8D Investigation Progress &amp; Confirmed Root Cause
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px", fontSize: "12px" }}>
                    <div style={{ padding: "8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px" }}>
                      <strong style={{ color: "#8C5B23" }}>Containment Action:</strong>
                      <div style={{ color: "var(--text-secondary)", marginTop: "2px" }}>{selectedRcaDetail.eightD.d3Containment || "Pending"}</div>
                    </div>
                    <div style={{ padding: "8px", backgroundColor: "rgba(5, 150, 105, 0.08)", borderRadius: "6px", border: "1px solid rgba(5, 150, 105, 0.25)" }}>
                      <strong style={{ color: "#059669" }}>Confirmed Root Cause:</strong>
                      <div style={{ color: "var(--text-primary)", marginTop: "2px", fontWeight: 700 }}>
                        {selectedRcaDetail.eightD?.d4RootCause || "Under investigation"}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 11. Related Action Plans */}
              <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                  <h3 style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Related Action Plans ({linkedActions.length})
                  </h3>
                  <Button variant="secondary" size="sm" onClick={() => { setSelectedRcaDetail(null); navigate("/ci/capa/corrective"); }} style={{ fontSize: "11px", padding: "4px 10px" }}>
                    Open Action Plans
                  </Button>
                </div>
                {linkedActions.length === 0 ? (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No action plans linked to this investigation yet.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {linkedActions.map((act) => (
                      <div key={act.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", fontSize: "12px" , flexWrap: "wrap", gap: "10px" }}>
                        <span><strong>{act.id}</strong> — {act.description}</span>
                        <Badge variant={act.status === "Verified" || act.status === "Closed" ? "emerald" : "amber"}>{act.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <Button variant="secondary" onClick={() => setSelectedRcaDetail(null)}>
                  Close
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSelectedRcaDetail(null);
                    navigate("/ci/rca/occurrence");
                  }}
                >
                  Edit 5-Why Analysis
                </Button>
                <Button variant="primary" onClick={() => { setSelectedRcaDetail(null); navigate("/ci/capa/corrective"); }}>
                  View Action Plans
                </Button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
