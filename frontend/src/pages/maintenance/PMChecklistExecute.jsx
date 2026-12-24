import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  FileCheck,
  CheckCircle2,
  XCircle,
  AlertOctagon,
  AlertTriangle,
  Clock,
  Wrench,
  Camera,
  Save,
  ArrowLeft,
  ShieldCheck,
  RotateCcw,
  Sparkles,
  Info
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { maintenanceService } from "../../services/maintenanceService";

export function PMChecklistExecute() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const assetParam = searchParams.get("asset");
  const scheduleIdParam = searchParams.get("scheduleId");
  const returnUrl = searchParams.get("returnUrl") || "/maintenance/pm";

  const {
    checklistTemplates = [],
    pmSchedules = [],
    handleFailedPMCheck,
    assets,
    updateAssetStatus,
    completeChecklistExecution,
    completeWorkOrder,
    refreshPMSchedules
  } = useCMMS();
  const { addToast } = useApp();
  const { currentRole } = useRole();

  const matchedSchedule = pmSchedules.find(
    (s) =>
      s.dbId === scheduleIdParam ||
      s.id === scheduleIdParam ||
      s.scheduleCode === scheduleIdParam
  );

  const matchedAsset = assets.find(
    (a) => a.id === assetParam || a.assetCode === assetParam || a.dbId === assetParam
  );

  const defaultFallbackTemplate = {
    id: id || "CHK-001",
    name: matchedSchedule?.templateName || matchedSchedule?.title || "Preventive Maintenance Inspection Checklist",
    version: "v2.0",
    frequency: matchedSchedule?.frequency || "Scheduled",
    assetId: assetParam || matchedSchedule?.assetId || "",
    assetName: matchedAsset?.name || matchedSchedule?.assetName || "Plant Equipment",
    sections:
      Array.isArray(matchedSchedule?.sections) && matchedSchedule.sections.length > 0
        ? matchedSchedule.sections
        : [
            {
              id: "sec-1",
              title: "Safety, Guarding & Integrity Verification",
              items: [
                { id: "chk-1", label: "Verify safety interlocks, e-stops, and guarding integrity", type: "PASS_FAIL" },
                { id: "chk-2", label: "Inspect seals, hoses, and manifolds for zero leaks", type: "PASS_FAIL" },
              ],
            },
            {
              id: "sec-2",
              title: "Mechanical, Thermal & Operating Checks",
              items: [
                { id: "chk-3", label: "Main drive bearing RMS vibration", type: "NUMERICAL", unit: "mm/s", limitText: "< 3.0 mm/s", min: 0, max: 3.0 },
                { id: "chk-4", label: "Housing / gearbox temperature", type: "NUMERICAL", unit: "°C", limitText: "< 75.0 °C", min: 15, max: 75 },
                { id: "chk-5", label: "Verify lubrication level and drive belt tension", type: "PASS_FAIL" },
              ],
            },
          ],
  };

  const foundTemplate = checklistTemplates.find((t) => t.id === id) || checklistTemplates[0];
  const template = matchedSchedule?.sections?.length
    ? { ...defaultFallbackTemplate, ...(foundTemplate || {}), sections: matchedSchedule.sections, name: matchedSchedule.title || foundTemplate?.name || defaultFallbackTemplate.name }
    : (foundTemplate || defaultFallbackTemplate);

  // Helper to ensure clean sections without any leftover dummy readings
  const sanitizeSections = (rawSections) => {
    return (rawSections || []).map((sec) => ({
      ...sec,
      items: (sec.items || []).map((item) => ({
        ...item,
        status: item.status === "PASS" || item.status === "FAIL" || item.status === "N/A" ? item.status : null,
        actualValue:
          item.actualValue !== undefined &&
          item.actualValue !== null &&
          item.actualValue !== 4.8 &&
          item.actualValue !== 61.5
            ? item.actualValue
            : "",
        comment: item.comment || ""
      }))
    }));
  };

  // Editable sections and item states (clean initial inputs)
  const [sections, setSections] = useState(() => sanitizeSections(template?.sections));
  const [failedCheckModalData, setFailedCheckModalData] = useState(null); // When a check fails
  const [technicianNotes, setTechnicianNotes] = useState("");
  const [supervisorName, setSupervisorName] = useState(() => currentRole?.user?.name || currentRole?.user?.email || "");

  useEffect(() => {
    if (template?.sections) {
      setSections(sanitizeSections(template.sections));
    }
  }, [id, template]);

  // Handle PASS / FAIL / N/A state toggle
  const handleItemStatusChange = (sectionId, itemId, newStatus) => {
    let triggeredFailure = null;

    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id === sectionId) {
          return {
            ...sec,
            items: sec.items.map((item) => {
              if (item.id === itemId) {
                const updated = { ...item, status: newStatus };
                if (newStatus === "FAIL") {
                  triggeredFailure = {
                    assetId: assetParam || template.assetId,
                    assetName: template.assetName,
                    checklistName: template.name,
                    checkItemLabel: item.label,
                    actualValue: item.actualValue,
                    unit: item.unit,
                    limitText: item.limitText || item.limit || "< Tolerable Spec",
                    severity: item.criticality || "Critical"
                  };
                }
                return updated;
              }
              return item;
            })
          };
        }
        return sec;
      })
    );

    if (newStatus === "FAIL" && triggeredFailure) {
      setFailedCheckModalData(triggeredFailure);
    }
  };

  // Handle Numeric value change
  const handleItemValueChange = (sectionId, itemId, val) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id === sectionId) {
          return {
            ...sec,
            items: sec.items.map((item) => {
              if (item.id === itemId) {
                if (val === "" || val === null || val === undefined) {
                  return { ...item, actualValue: "", status: null };
                }
                const numVal = parseFloat(val);
                let status = item.status;
                if (!isNaN(numVal)) {
                  if (item.maxLimit !== undefined && numVal > item.maxLimit) {
                    status = "FAIL";
                  } else if (item.minLimit !== undefined && numVal < item.minLimit) {
                    status = "FAIL";
                  } else if (item.maxLimit !== undefined || item.minLimit !== undefined) {
                    status = "PASS";
                  }
                }
                return { ...item, actualValue: val, status };
              }
              return item;
            })
          };
        }
        return sec;
      })
    );
  };

  // Handle comment input change
  const handleItemCommentChange = (sectionId, itemId, comment) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id === sectionId) {
          return {
            ...sec,
            items: sec.items.map((item) => {
              if (item.id === itemId) {
                return { ...item, comment };
              }
              return item;
            })
          };
        }
        return sec;
      })
    );
  };

  // Failed check action: Auto-create corrective work order
  const handleCreateCorrectiveWO = async () => {
    if (!failedCheckModalData) return;
    const activeWoId = searchParams.get("woId");

    let wo;
    try {
      wo = await handleFailedPMCheck({
        ...failedCheckModalData,
        originalWoId: activeWoId
      });
    } catch (err) {
      addToast(`Corrective work order was not created: ${err?.message || "server error"}`, "error");
      return;
    }
    addToast(`Corrective Work Order ${wo.id} auto-created with priority P1!`, "warning");
    setFailedCheckModalData(null);
    navigate(`/maintenance/work-orders/${wo.id}`);
  };

  // Failed check action: Mark asset out of service
  const handleMarkOutOfService = () => {
    if (!failedCheckModalData) return;
    updateAssetStatus(failedCheckModalData.assetId, "Out of Service", -30);
    addToast(`Asset ${failedCheckModalData.assetId} tagged OUT OF SERVICE!`, "warning");
    setFailedCheckModalData(null);
  };

  const handleSaveDraft = async () => {
    try {
      await maintenanceService.savePMChecklistDraft({
        scheduleId: scheduleIdParam,
        templateId: template.id,
        templateName: template.name,
        assetId: assetParam || template.assetId,
        sections,
        supervisorName,
        technicianNotes
      });
      addToast("PM Checklist draft saved to PostgreSQL database!", "success");
    } catch (err) {
      addToast(`Draft was not saved: ${err?.message || "server error"}`, "error");
    }
  };

  const handleSubmitChecklist = async () => {
    const hasFailures = sections.some((s) => s.items && s.items.some((i) => i.status === "FAIL"));

    const execData = {
      scheduleId: scheduleIdParam,
      templateId: template.id,
      templateName: template.name,
      assetId: assetParam || template.assetId,
      assetName: template.assetName,
      technician: supervisorName,
      status: hasFailures ? "Failed" : "Completed",
      hasFailures,
      sections,
      technicianNotes
    };

    let backendResult = null;
    try {
      const res = await maintenanceService.executePMChecklist(execData);
      backendResult = res?.data || res;
    } catch (err) {
      // Nothing was recorded: do not mark the PM or work order complete.
      addToast(`PM checklist was not submitted: ${err?.message || "server error"}`, "error");
      return;
    }

    // Save execution record in local CMMS state
    if (completeChecklistExecution) {
      completeChecklistExecution({
        id: backendResult?.id || backendResult?.execution?.id,
        templateId: template.id,
        templateName: template.name,
        assetId: assetParam || template.assetId,
        assetName: template.assetName,
        technician: supervisorName,
        status: hasFailures ? "Failed" : "Completed"
      });
    }

    const activeWoId = searchParams.get("woId");
    if (activeWoId && completeWorkOrder) {
      completeWorkOrder(activeWoId, { completionNotes: "PM Checklist Executed successfully." });
    }

    if (hasFailures) {
      if (backendResult?.workOrder) {
        addToast(
          `PM Checklist completed with Non-Conformances. Corrective Work Order ${backendResult.workOrder.id} auto-created in database!`,
          "warning"
        );
      } else {
        addToast("PM Checklist submitted with Non-Conformances. Create a corrective work order for the failed items.", "warning");
      }
    } else {
      addToast("PM Checklist successfully submitted & completed in PostgreSQL database!", "success");
    }

    if (refreshPMSchedules) {
      try {
        await refreshPMSchedules();
      } catch (e) {}
    }

    navigate(returnUrl);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "1100px", margin: "0 auto", width: "100%" }}>
      {/* Header */}
      <div>
        <button
          onClick={() => navigate(returnUrl)}
          className="btn btn-ghost"
          style={{ padding: "4px 8px", fontSize: "12px", marginBottom: "8px", display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <ArrowLeft size={14} /> Back to PM Schedules
        </button>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <h1 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)" }}>
                {template.name}
              </h1>
              <Badge variant="cyan">{template.version}</Badge>
              <Badge variant="emerald">{template.frequency}</Badge>
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <Button variant="secondary" icon={Save} onClick={handleSaveDraft}>
              Save Draft
            </Button>
            <Button variant="primary" icon={FileCheck} onClick={handleSubmitChecklist}>
              Submit Checklist
            </Button>
          </div>
        </div>
      </div>

      {/* Sections and Items List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {sections.map((section) => (
          <Card key={section.id} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ borderBottom: "1px solid var(--border-subtle)", paddingBottom: "10px" }}>
              <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                {section.title}
              </h3>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {section.items.map((item) => {
                const isPass = item.status === "PASS";
                const isFail = item.status === "FAIL";
                const isNA = item.status === "N/A";

                return (
                  <div
                    key={item.id}
                    style={{
                      padding: "16px",
                      borderRadius: "10px",
                      backgroundColor: isFail ? "rgba(239, 68, 68, 0.08)" : "var(--bg-card-subtle)",
                      border: `1px solid ${isFail ? "rgba(239, 68, 68, 0.4)" : "var(--border-subtle)"}`,
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px"
                    }}
                  >
                    {/* Item Header & Instruction */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>
                            {item.label}
                          </span>
                          {item.required && <Badge variant="rose">Required</Badge>}
                          {item.limitText && <Badge variant="slate">{item.limitText}</Badge>}
                        </div>
                      </div>

                      {/* PASS / FAIL / N/A Button Group */}
                      <div style={{ display: "flex", gap: "4px" }}>
                        <button
                          type="button"
                          onClick={() => handleItemStatusChange(section.id, item.id, "PASS")}
                          style={{
                            padding: "6px 14px",
                            borderRadius: "6px",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: "pointer",
                            backgroundColor: isPass ? "rgba(16, 185, 129, 0.25)" : "var(--bg-card)",
                            color: isPass ? "#34D399" : "var(--text-muted)",
                            border: isPass ? "1px solid #10B981" : "1px solid var(--border-subtle)",
                            transition: "all 0.15s ease"
                          }}
                        >
                          PASS
                        </button>
                        <button
                          type="button"
                          onClick={() => handleItemStatusChange(section.id, item.id, "FAIL")}
                          style={{
                            padding: "6px 14px",
                            borderRadius: "6px",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: "pointer",
                            backgroundColor: isFail ? "rgba(239, 68, 68, 0.25)" : "var(--bg-card)",
                            color: isFail ? "#F87171" : "var(--text-muted)",
                            border: isFail ? "1px solid #EF4444" : "1px solid var(--border-subtle)",
                            transition: "all 0.15s ease"
                          }}
                        >
                          FAIL
                        </button>
                        <button
                          type="button"
                          onClick={() => handleItemStatusChange(section.id, item.id, "N/A")}
                          style={{
                            padding: "6px 14px",
                            borderRadius: "6px",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                            backgroundColor: isNA ? "rgba(100, 116, 139, 0.25)" : "var(--bg-card)",
                            color: isNA ? "#CBD5E1" : "var(--text-muted)",
                            border: isNA ? "1px solid #64748B" : "1px solid var(--border-subtle)",
                            transition: "all 0.15s ease"
                          }}
                        >
                          N/A
                        </button>
                      </div>
                    </div>

                    {/* Numeric Measurement Input (If applicable) */}
                    {item.type === "NUMERIC_LIMIT" && (
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", padding: "10px 12px", borderRadius: "8px", backgroundColor: "var(--bg-main)" }}>
                        <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)" }}>
                          Actual Measurement:
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <input
                            type="number"
                            step="0.1"
                            className="form-input"
                            style={{ width: "100px", height: "32px", fontFamily: "var(--font-mono)", fontWeight: 700 }}
                            value={item.actualValue}
                            onChange={(e) => handleItemValueChange(section.id, item.id, e.target.value)}
                          />
                          <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
                            {item.unit}
                          </span>
                        </div>
                        {item.maxLimit && (
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                            Acceptable Range: {item.minLimit || 0} - {item.maxLimit} {item.unit}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Failure Warning Card */}
                    {isFail && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderRadius: "8px", backgroundColor: "rgba(239, 68, 68, 0.15)", border: "1px solid rgba(239, 68, 68, 0.4)", color: "#FCA5A5", fontSize: "12px" , flexWrap: "wrap", gap: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <AlertOctagon size={16} color="#EF4444" />
                          <span>Check Failed! Value {item.actualValue} {item.unit} violates limit {item.limitText}.</span>
                        </div>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            setFailedCheckModalData({
                              assetId: assetParam || template.assetId,
                              assetName: template.assetName,
                              checklistName: template.name,
                              checkItemLabel: item.label,
                              actualValue: item.actualValue,
                              unit: item.unit,
                              limitText: item.limitText,
                              severity: item.criticality || "Critical"
                            })
                          }
                        >
                          Resolve Non-Conformance
                        </Button>
                      </div>
                    )}

                    {/* Comment Field */}
                    <div>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Add inspection comment, bearing noise observation, or instrument serial..."
                        style={{ height: "34px", fontSize: "12px" }}
                        value={item.comment || ""}
                        onChange={(e) => handleItemCommentChange(section.id, item.id, e.target.value)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </div>

      {/* Supervisor Sign-Off Card */}
      <Card>
        <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "12px" }}>
          Supervisor PM Sign-Off & Change Log
        </h3>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "16px" }}>
          <div className="form-group">
            <label className="form-label">Reviewing Supervisor</label>
            <input
              type="text"
              className="form-input"
              value={supervisorName}
              onChange={(e) => setSupervisorName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Technician Closing Notes</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. All checks passed. Rotary filler returned to Line 1 production."
              value={technicianNotes}
              onChange={(e) => setTechnicianNotes(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* FAILED PM CHECK WORKFLOW CONFIRMATION MODAL (Requirements #18 & #19) */}
      <Modal
        isOpen={!!failedCheckModalData}
        onClose={() => setFailedCheckModalData(null)}
        title="⚠️ NON-CONFORMANCE: PM CHECK FAILED"
        subtitle="Automated Failure Resolution Workflow"
        maxWidth="580px"
      >
        {failedCheckModalData && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ padding: "14px 16px", borderRadius: "10px", backgroundColor: "rgba(239, 68, 68, 0.12)", border: "1px solid rgba(239, 68, 68, 0.4)" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#FFFFFF" }}>
                Asset: {failedCheckModalData.assetId} ({failedCheckModalData.assetName})
              </div>
              <div style={{ fontSize: "13px", color: "#FCA5A5", marginTop: "4px" }}>
                Failed Item: <strong>{failedCheckModalData.checkItemLabel}</strong>
              </div>
              <div style={{ display: "flex", gap: "16px", marginTop: "8px", fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                <span>Actual Value: <strong style={{ color: "#EF4444" }}>{failedCheckModalData.actualValue} {failedCheckModalData.unit}</strong></span>
                <span>Tolerance Limit: <strong style={{ color: "#34D399" }}>{failedCheckModalData.limitText}</strong></span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <Button
                variant="primary"
                icon={Wrench}
                style={{ justifyContent: "flex-start", padding: "12px 16px" }}
                onClick={handleCreateCorrectiveWO}
              >
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 700 }}>1. Create Corrective Work Order (P1 Critical)</div>
                  <div style={{ fontSize: "11px", opacity: 0.8 }}>Auto-generate dispatch ticket & notify senior reliability technician</div>
                </div>
              </Button>

              <Button
                variant="danger"
                icon={AlertOctagon}
                style={{ justifyContent: "flex-start", padding: "12px 16px" }}
                onClick={handleMarkOutOfService}
              >
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 700 }}>2. Tag Asset OUT OF SERVICE</div>
                  <div style={{ fontSize: "11px", opacity: 0.8 }}>Halt production line & apply safety lockout protocol</div>
                </div>
              </Button>

              <Button
                variant="secondary"
                style={{ justifyContent: "flex-start", padding: "12px 16px" }}
                onClick={() => {
                  setFailedCheckModalData(null);
                  navigate("/maintenance/troubleshooting");
                }}
              >
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 700 }}>3. Launch Guided Troubleshooting Wizard</div>
                  <div style={{ fontSize: "11px", opacity: 0.8 }}>Execute 7-step diagnostic checks to isolate root cause</div>
                </div>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

