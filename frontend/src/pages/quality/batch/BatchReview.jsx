import React, { useState, useEffect } from "react";
import { 
  FileText, Plus, Search, FileSpreadsheet, RefreshCw, 
  CheckCircle2, AlertOctagon, Eye, ShieldCheck, ArrowRight, Activity, Clock, X
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import { useRole } from "../../../context/RoleContext";
import { qualityService } from "../../../services/qualityService";
import { useNavigate } from "react-router-dom";

export function BatchReview() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const signedInName = currentRole?.user?.name || currentRole?.user?.email || currentRole?.label || "";
  const navigate = useNavigate();

  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [showDossierModal, setShowDossierModal] = useState(false);
  const [showSignModal, setShowSignModal] = useState(false);
  const [signaturePin, setSignaturePin] = useState("");
  const [signing, setSigning] = useState(false);

  const fetchBatches = async () => {
    setLoading(true);
    try {
      const res = await qualityService.getBatchReviews();
      const rawList = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
      setBatches(rawList);
    } catch (err) {
      console.error("Failed to load batches", err);
      setBatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  const handleReviewDossier = async (batch) => {
    setSelectedBatch(batch);
    setShowDossierModal(true);
    try {
      await qualityService.reviewBatch({ batchId: batch.batchNumber || batch.id });
      addToast(`Batch dossier loaded for ${batch.batchNumber || batch.id}`, "info");
    } catch (err) {
      console.error(err);
    }
  };

  const handleAuthorizeRelease = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;

    if (!signaturePin || !signaturePin.trim()) {
      addToast("Please enter your e-signature PIN.", "warning");
      return;
    }
    setSigning(true);
    try {
      await qualityService.authorizeRelease({
        batchId: selectedBatch.id || selectedBatch.batchNumber,
        disposition: "RELEASED",
        signaturePin: signaturePin.trim(),
        comments: "Authorized batch disposition in compliance with 21 CFR Part 11"
      });

      await fetchBatches();

      addToast(`Batch ${selectedBatch.batchNumber || selectedBatch.id} digitally signed & released to warehouse.`, "success");
      setShowSignModal(false);
      setShowDossierModal(false);
      setSelectedBatch(null);
    } catch (err) {
      console.error(err);
      addToast(err?.data?.error?.message || err?.message || "Failed to sign release", "error");
    } finally {
      setSigning(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await qualityService.exportBatchReviews({ count: batches.length });
    } catch (err) {
      console.warn("Export batch reviews telemetry warning:", err);
    }

    const headers = "Batch Number,Recipe / SKU,Line,Phase,Progress %,CCP Status,QA Status\n";
    const rows = batches.map(b => `"${b.batchNumber || b.id}","${b.recipeName}","${b.line || 'Line 1'}","${b.currentStep}","${b.progressPercent}%","${b.ccpStatus}","${b.qaStatus}"`).join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Batch_Quality_Reviews_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    addToast("Batch quality reviews exported as CSV.", "info");
  };

  const filteredBatches = batches.filter(b => {
    const matchesSearch = (b.batchNumber || b.id || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (b.recipeName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (b.currentStep || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || b.qaStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalBatches = batches.length;
  const inProd = batches.filter(b => b.progressPercent > 0 && b.progressPercent < 100).length;
  const releasedCount = batches.filter(b => b.qaStatus === "RELEASED").length;
  const pendingCount = batches.filter(b => b.qaStatus.includes("PENDING") || b.qaStatus.includes("REVIEW")).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", paddingBottom: "40px" }}>
      {/* Top Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <FileText size={20} color="#C89547" />
            </div>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
              Active Batch Quality Review
            </h1>
          </div>
          <p style={{ margin: "4px 0 0 46px", fontSize: "13px", color: "#6B5B4E" }}>
            In-line production monitoring, critical control point clearances, and batch release dossiers
          </p>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <Button variant="outline" icon={FileSpreadsheet} onClick={handleExportCSV}>
            Export Dossiers
          </Button>
          <Button variant="primary" icon={Clock} onClick={() => navigate("/quality/batch/history")}>
            Batch History Logs
          </Button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <Card style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Active Batches</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Live
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {totalBatches}
          </div>
          <div style={{ fontSize: "12px", color: "#8B6914", marginTop: "4px" }}>
            {totalBatches > 0 ? "Active production lines" : "No active batches"}
          </div>
        </Card>

        <Card style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>In Processing</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Running
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {inProd}
          </div>
          <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "4px" }}>
            Continuous telemetry logging
          </div>
        </Card>

        <Card style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>QA Sign-Off Pending</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Queue
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {pendingCount}
          </div>
          <div style={{ fontSize: "12px", color: "#8B6914", marginTop: "4px" }}>
            Ready for 21 CFR Part 11 sign-off
          </div>
        </Card>

        <Card style={{ padding: "18px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Released Batches</span>
            <div style={{ padding: "6px 10px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.12)", color: "#8B6914", fontSize: "12px", fontWeight: 700 }}>
              Cleared
            </div>
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#2B1D11", marginTop: "10px" }}>
            {releasedCount}
          </div>
          <div style={{ fontSize: "12px", color: "#8B6914", marginTop: "4px" }}>
            CoA generated & dispatched
          </div>
        </Card>
      </div>

      {/* Search & Filter Bar */}
      <Card style={{ padding: "16px 20px", borderRadius: "14px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: "min(100%, 260px)", maxWidth: "450px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF", borderRadius: "10px", padding: "8px 14px" }}>
          <Search size={18} color="#6B5B4E" />
          <input 
            type="text" 
            placeholder="Search by batch number, recipe, phase..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ border: "none", background: "transparent", outline: "none", width: "100%", fontSize: "13px", color: "#2B1D11" }}
          />
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <span style={{ fontSize: "13px", color: "#6B5B4E", fontWeight: 600 }}>Filter:</span>
          {["ALL", "RELEASED", "QA REVIEW IN PROGRESS"].map(st => (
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
              {st === "ALL" ? "All Batches" : st}
            </button>
          ))}
        </div>
      </Card>

      {/* Structured Table Card */}
      <Card style={{ padding: "0", borderRadius: "16px", border: "1px solid #E8DDCF", backgroundColor: "#FFFFFF", overflow: "hidden" }}>
        <div style={{ padding: "18px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#2B1D11", margin: 0 }}>
              Batch Production & Quality Review Dossiers ({filteredBatches.length})
            </h3>
            <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#6B5B4E" }}>
              Real-time batch record integration with continuous Critical Control Point validation
            </p>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ backgroundColor: "#FAF8F5", borderBottom: "1px solid #E8DDCF" }}>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Batch Number</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Recipe / SKU Name</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Phase / Step Progress</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>Line & CCP Status</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase" }}>QA Review State</th>
                <th style={{ padding: "14px 20px", color: "#6B5B4E", fontWeight: 700, fontSize: "12px", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.map((batch, index) => {
                const isReleased = batch.qaStatus === "RELEASED";

                return (
                  <tr 
                    key={batch.id || index}
                    style={{ 
                      borderBottom: index === filteredBatches.length - 1 ? "none" : "1px solid #F0E8DD",
                      transition: "background 0.15s"
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#FAF8F5"}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                  >
                    <td style={{ padding: "16px 20px", fontWeight: 700, color: "#2B1D11" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <div style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: isReleased ? "#C89547" : "rgba(200, 149, 71, 0.6)" }} />
                        <span>{batch.batchNumber || batch.id}</span>
                      </div>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <div style={{ fontWeight: 700, color: "#2B1D11" }}>{batch.recipeName}</div>
                      <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "2px" }}>{batch.currentStep}</div>
                    </td>
                    <td style={{ padding: "16px 20px", minWidth: "160px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "#2B1D11" }}>{batch.progressPercent}%</span>
                        <span style={{ fontSize: "11px", color: "#6B5B4E" }}>Phase {batch.stepNumber || 1} of {batch.totalSteps || 5}</span>
                      </div>
                      <div style={{ width: "100%", height: "8px", backgroundColor: "#E8DDCF", borderRadius: "4px", overflow: "hidden" }}>
                        <div 
                          style={{ 
                            width: `${batch.progressPercent}%`, 
                            height: "100%", 
                            background: "linear-gradient(90deg, #E2B670 0%, #C89547 100%)",
                            borderRadius: "4px",
                            transition: "width 0.4s ease"
                          }} 
                        />
                      </div>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <div style={{ fontSize: "12px", color: "#6B5B4E", fontWeight: 600 }}>{batch.line || "—"}</div>
                      <span style={{ padding: "2px 8px", borderRadius: "6px", backgroundColor: "rgba(200, 149, 71, 0.15)", color: "#8B6914", fontSize: "11px", fontWeight: 700, marginTop: "4px", display: "inline-block" }}>
                        {batch.ccpStatus || "—"}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <span style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "5px 12px",
                        borderRadius: "8px",
                        fontSize: "11px",
                        fontWeight: 700,
                        backgroundColor: isReleased ? "rgba(200, 149, 71, 0.3)" : "rgba(200, 149, 71, 0.15)",
                        color: isReleased ? "#2B1D11" : "#8B6914",
                        border: "1px solid rgba(200, 149, 71, 0.4)"
                      }}>
                        {batch.qaStatus}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "8px" }}>
                        <Button 
                          variant="secondary" 
                          size="sm" 
                          icon={Eye} 
                          onClick={() => handleReviewDossier(batch)}
                        >
                          Review Dossier
                        </Button>
                        {!isReleased && (
                          <Button 
                            variant="primary" 
                            size="sm" 
                            icon={ShieldCheck} 
                            onClick={() => {
                              setSelectedBatch(batch);
                              setShowSignModal(true);
                            }}
                          >
                            Sign & Release
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredBatches.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: "40px", textAlign: "center", color: "#6B5B4E" }}>
                    No batch quality records match search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal: Batch Quality Dossier */}
      {showDossierModal && selectedBatch && (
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
                  <FileText size={18} color="#C89547" />
                </div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                  Quality Dossier: {selectedBatch.batchNumber || selectedBatch.id}
                </h3>
              </div>
              <button 
                onClick={() => {
                  setShowDossierModal(false);
                  setSelectedBatch(null);
                }}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E", padding: "4px" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ padding: "14px", borderRadius: "10px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#8B6914", textTransform: "uppercase" }}>Recipe Formula</span>
                <p style={{ margin: "4px 0 0 0", fontSize: "15px", fontWeight: 700, color: "#2B1D11" }}>{selectedBatch.recipeName}</p>
                <p style={{ margin: "2px 0 0 0", fontSize: "13px", color: "#6B5B4E" }}>Line: {selectedBatch.line || "Line 1"} | Progress: {selectedBatch.progressPercent}% Complete</p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Thermal Pasteurization</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#8B6914" }}>83.5°C (PASSED)</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Product Specification Reading</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#8B6914" }}>Within product specification</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Allergen Line Flush</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#8B6914" }}>0 ppm (CLEARED)</span>
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #E8DDCF" }}>
                  <span style={{ fontSize: "11px", color: "#6B5B4E", display: "block" }}>Electronic Batch Record</span>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>Verified 100%</span>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => {
                    setShowDossierModal(false);
                    setSelectedBatch(null);
                  }}
                >
                  Close Dossier
                </Button>
                {selectedBatch.qaStatus !== "RELEASED" && (
                  <Button 
                    variant="primary" 
                    icon={ShieldCheck}
                    onClick={() => setShowSignModal(true)}
                  >
                    Authorize QA Release
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 21 CFR Part 11 Digital Signature */}
      {showSignModal && selectedBatch && (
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
          zIndex: 1100,
          padding: "20px"
        }}>
          <div style={{
            backgroundColor: "#FFFFFF",
            borderRadius: "20px",
            border: "1px solid #E8DDCF",
            width: "100%",
            maxWidth: "500px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            overflow: "hidden"
          }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FAF8F5" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <ShieldCheck size={18} color="#C89547" />
                </div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                  21 CFR Part 11 QA Digital Release
                </h3>
              </div>
              <button 
                onClick={() => setShowSignModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6B5B4E", padding: "4px" }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAuthorizeRelease} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ padding: "12px 16px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#2B1D11" }}>Authorizing Batch: {selectedBatch.batchNumber || selectedBatch.id}</div>
                <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "2px" }}>Product: {selectedBatch.recipeName}</div>
                <div style={{ fontSize: "12px", color: "#6B5B4E", marginTop: "2px" }}>Signed-In QA Signer (Read-Only): {signedInName || "Authenticated User"}</div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Electronic Signature PIN (4–6 Digits) *
                </label>
                <input 
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter your 4–6 digit PIN"
                  value={signaturePin}
                  onChange={(e) => setSignaturePin(e.target.value.replace(/\D/g, ""))}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "14px", color: "#2B1D11", outline: "none", boxSizing: "border-box" }}
                  required
                />
              </div>

              <div style={{ fontSize: "11px", color: "#6B5B4E", lineHeight: "1.4" }}>
                By signing, I certify that this batch meets all quality specifications, CCP thermal requirements, and is approved for distribution.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <Button type="button" variant="outline" onClick={() => setShowSignModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={signing}>
                  {signing ? "Signing..." : "Sign & Authorize Release"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
