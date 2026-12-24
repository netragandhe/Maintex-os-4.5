import React, { useState, useEffect } from "react";
import { AlertOctagon, Send, ShieldAlert, Users, Paperclip, Camera, Image, Upload, FileText, CheckCircle2, Trash2, X } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useExceptions } from "../../context/ExceptionContext";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function Escalations() {
  const { exceptions, addException } = useExceptions();
  const { addToast } = useApp();

  const [activeEscalations, setActiveEscalations] = useState([]);

  const [targetRole, setTargetRole] = useState("Plant Manager");
  const [severity, setSeverity] = useState("P1");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");

  const [isEvidenceModalOpen, setIsEvidenceModalOpen] = useState(false);
  const [evidenceNote, setEvidenceNote] = useState("Photo attachment: Photo_Nozzle_Leak_1420.jpg");
  const [selectedFile, setSelectedFile] = useState(null);
  const [attachedFiles, setAttachedFiles] = useState({});
  const [activeEsc, setActiveEsc] = useState(null);

  // Loading states
  const [dispatching, setDispatching] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  // Fetch escalations from backend on mount
  const fetchEscalations = () => {
    dashboardService.getEscalations()
      .then(data => {
        if (data && Array.isArray(data)) {
          setActiveEscalations(data);
        }
      })
      .catch(err => console.warn("[Escalations] Failed to load backend escalations:", err.message));
  };

  useEffect(() => {
    fetchEscalations();
  }, []);

  const getSeverityStyle = (sev) => {
    switch ((sev || "P1").toUpperCase()) {
      case "P1":
        return { bg: "#FEE2E2", text: "#DC2626", border: "#FCA5A5" };
      case "P2":
        return { bg: "#FEF3C7", text: "#B45309", border: "#FCD34D" };
      case "P3":
        return { bg: "#DBEAFE", text: "#1D4ED8", border: "#93C5FD" };
      default:
        return { bg: "#F3F4F6", text: "#4B5563", border: "#D1D5DB" };
    }
  };

  // ─── Dispatch Escalation -> POST /api/v1/dashboards/linelead/escalations
  const handleSubmit = async (e) => {
    e.preventDefault();
    setDispatching(true);

    const fallbackItem = {
      severity,
      title: `Escalation to ${targetRole}: ${subject}`,
      owner: targetRole,
      details,
    };

    try {
      const res = await dashboardService.dispatchEscalation({ targetRole, severity, subject, details });
      if (!res?.id) throw new Error(res?.message || "The server did not confirm the escalation.");
      const created = {
        id: res.id,
        severity: res?.severity || severity,
        title: res?.title || fallbackItem.title,
        owner: res?.owner || targetRole,
        details: res?.details || details,
      };

      setActiveEscalations((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      addToast(res?.message || `${severity} Escalation dispatched to ${targetRole}.`, severity === "P1" ? "danger" : "warning");
      setSubject("");
      setDetails("");

      dashboardService.getEscalations()
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            setActiveEscalations(data);
          }
        })
        .catch(() => {});
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to dispatch the escalation.", "error");
    } finally {
      setDispatching(false);
    }
  };

  const handleDeleteEscalation = async (id) => {
    try {
      await dashboardService.deleteEscalation(id);
      setActiveEscalations((prev) => prev.filter((item) => item.id !== id));
      setAttachedFiles((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      addToast(`Escalation #${id} deleted successfully.`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || `Failed to delete escalation #${id}.`, "error");
    }
  };

  const handleRemoveAttachment = (escalationId, index) => {
    setAttachedFiles((prev) => {
      const updatedList = (prev[escalationId] || []).filter((_, i) => i !== index);
      const next = { ...prev, [escalationId]: updatedList };
      if (updatedList.length === 0) delete next[escalationId];
      return next;
    });
    addToast("Attached evidence removed.", "info");
  };

  const handleOpenEvidence = (ex) => {
    setActiveEsc(ex);
    setSelectedFile(null);
    setIsEvidenceModalOpen(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setEvidenceNote(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
  };

  // ─── Attach Evidence -> POST /api/v1/dashboards/linelead/escalations/:id/evidence
  const handleSaveEvidence = async (e) => {
    e.preventDefault();
    if (!activeEsc) return;

    setUploadingEvidence(true);
    const attachmentRecord = {
      fileName: selectedFile?.name || evidenceNote,
      fileSize: selectedFile ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB` : null,
      note: evidenceNote,
      uploadedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    try {
      const res = await dashboardService.attachEscalationEvidence(activeEsc.id, {
        evidenceNote,
        fileName: selectedFile?.name,
        fileType: selectedFile?.type,
        fileSize: selectedFile?.size,
      });
      setAttachedFiles((prev) => ({
        ...prev,
        [activeEsc.id]: [...(prev[activeEsc.id] || []), attachmentRecord],
      }));
      addToast(res?.message || `RCA 2.0 Evidence file attached to Escalation #${activeEsc?.id}.`, "success");
      setSelectedFile(null);
      setIsEvidenceModalOpen(false);
    } catch (err) {
      addToast(err?.response?.data?.message || "Failed to attach evidence to backend.", "error");
    } finally {
      setUploadingEvidence(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      <div>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Line Issues & Escalations
        </h1>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {/* Active Escalations */}
        <Card style={{ display: "flex", flexDirection: "column", gap: "12px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
            Active Escalation Records
          </h3>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {activeEscalations.length === 0 ? (
              <p style={{ fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic", padding: "12px 0" }}>
                No active escalations found. Fill out the "Dispatch New Escalation" form below to create one.
              </p>
            ) : (
              activeEscalations.map((ex) => (
                <div
                  key={ex.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)",
                    fontSize: "12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{ex.id}</span>
                    <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                      {(() => {
                        const sev = (ex.severity || "P1").toUpperCase();
                        const s = getSeverityStyle(sev);
                        return (
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 800,
                              backgroundColor: s.bg,
                              color: s.text,
                              border: `1px solid ${s.border}`,
                            }}
                          >
                            {sev}
                          </span>
                        );
                      })()}
                      <Button variant="secondary" size="xs" icon={Paperclip} onClick={() => handleOpenEvidence(ex)}>
                        Attach Evidence
                      </Button>
                      <Button variant="danger" size="xs" icon={Trash2} onClick={() => handleDeleteEscalation(ex.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, color: getSeverityStyle(ex.severity).text }}>{ex.title}</div>
                  <div style={{ color: "var(--text-secondary)" }}>Escalated To: {ex.owner}</div>
                  <div style={{ fontStyle: "italic", color: "var(--text-secondary)", marginTop: "4px" }}>"{ex.details || ex.impactDescription}"</div>
                  {attachedFiles[ex.id]?.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
                      {attachedFiles[ex.id].map((att, idx) => (
                        <span
                          key={idx}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            backgroundColor: "#DCFCE7",
                            color: "#15803D",
                            fontSize: "11px",
                            fontWeight: 600,
                          }}
                        >
                          <CheckCircle2 size={12} /> {att.fileName}
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(ex.id, idx)}
                            title="Remove file"
                            style={{
                              background: "none",
                              border: "none",
                              padding: 0,
                              marginLeft: "4px",
                              cursor: "pointer",
                              color: "#15803D",
                              display: "inline-flex",
                              alignItems: "center",
                            }}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        {/* New Escalation Form */}
        <form onSubmit={handleSubmit}>
          <Card style={{ display: "flex", flexDirection: "column", gap: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Dispatch New Escalation
            </h3>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "16px", alignItems: "flex-end" }}>
              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Escalate Target Role
                </label>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="input-field"
                  style={{ width: "100%" }}
                >
                  <option value="Plant Manager">Plant Manager</option>
                  <option value="Maintenance Lead / Planner">Maintenance Lead / Planner</option>
                  <option value="Warehouse & Logistics Lead">Warehouse & Logistics Lead</option>
                  <option value="Quality QA Manager">Quality QA Manager</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Priority / Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="input-field"
                  style={{ width: "100%" }}
                >
                  <option value="P1">P1 - Critical (Immediate Stop)</option>
                  <option value="P2">P2 - High Urgency</option>
                  <option value="P3">P3 - Medium Priority</option>
                  <option value="P4">P4 - Low / Informational</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Escalation Subject
                </label>
                <input
                  type="text"
                  placeholder="E.g. Safety hazard near filler..."
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="input-field"
                  style={{ width: "100%" }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Details & Justification
                </label>
                <textarea
                  placeholder="Provide details for why this is escalated..."
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  className="input-field"
                  style={{ width: "100%", height: "38px", minHeight: "38px", resize: "vertical" }}
                  required
                />
              </div>

              <div style={{ display: "flex", gap: "8px" }}>
                <Button type="submit" variant="danger" icon={Send} style={{ flex: 1, height: "38px" }} disabled={dispatching}>
                  {dispatching ? "Dispatching..." : "Dispatch Escalation"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  style={{ height: "38px" }}
                  onClick={() => {
                    setSubject("");
                    setDetails("");
                    setSeverity("P1");
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>
          </Card>
        </form>
      </div>

      {/* Attach RCA 2.0 Evidence Modal */}
      <Modal
        isOpen={isEvidenceModalOpen}
        onClose={() => setIsEvidenceModalOpen(false)}
        title="Attach RCA 2.0 Breakdown Evidence / Photo"
        subtitle={`Escalation ID: ${activeEsc?.id}`}
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEvidenceModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Send} onClick={handleSaveEvidence} disabled={uploadingEvidence}>
              {uploadingEvidence ? "Uploading..." : "Upload & Attach Evidence"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveEvidence} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Select Document / Photo File
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1.5px dashed var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              <Upload size={16} color="#B27E33" />
              <span>{selectedFile ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)` : "Click to choose PDF, Image, or Document..."}</span>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                onChange={handleFileChange}
                style={{ display: "none" }}
              />
            </label>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Evidence Note / File Reference
            </label>
            <input
              type="text"
              value={evidenceNote}
              onChange={(e) => setEvidenceNote(e.target.value)}
              className="input-field"
              required
            />
          </div>

          <div style={{ padding: "10px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", fontSize: "12px", color: "var(--text-secondary)" }}>
            Attaching failure photos or sensor telemetry logs provides immediate evidence for Maintenance Techs and RCA 2.0 root-cause investigations.
          </div>
        </form>
      </Modal>
    </div>
  );
}
