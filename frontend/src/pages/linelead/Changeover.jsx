import React, { useState, useEffect } from "react";
import { Clock, CheckCircle2, Play, Check, AlertTriangle, Send, RefreshCw } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { dashboardService } from "../../services/dashboardService";
import { masterDataService } from "../../services/masterDataService";

export function Changeover() {
  const { addToast } = useApp();
  const { currentRole } = useRole();

  const [lines, setLines] = useState([]);
  const [selectedLineId, setSelectedLineId] = useState("");

  const [activeStep, setActiveStep] = useState(0);
  const [changeoverActive, setChangeoverActive] = useState(false);

  const [isDelayModalOpen, setIsDelayModalOpen] = useState(false);
  const [delayReason, setDelayReason] = useState("Guide Plate Mechanical Adjustment Delay");
  const [exceededMins, setExceededMins] = useState(15);

  const [steps, setSteps] = useState([
    { id: "CO-1", name: "CIP Flushes & Nozzles Clean", duration: "15 min", completed: false },
    { id: "CO-2", name: "Guide Plate Swap", duration: "20 min", completed: false },
    { id: "CO-3", name: "Stock Cap Chute & Barcode Check", duration: "10 min", completed: false },
    { id: "CO-4", name: "Hourly Quality Torque Test", duration: "5 min", completed: false },
  ]);

  // API loading states
  const [startingChangeover, setStartingChangeover] = useState(false);
  const [completingStep, setCompletingStep] = useState(null); // stepId
  const [finishingChangeover, setFinishingChangeover] = useState(false);
  const [loggingDelay, setLoggingDelay] = useState(false);

  const [currentSKU, setCurrentSKU] = useState({ code: "SKU-5001", name: "500ml Sparkling Citrus Soda" });
  const [targetSKU, setTargetSKU] = useState({ code: "PKG-CAN-330", name: "330ml Slimline Aluminum Cans" });

  // Load available lines & current changeover status from API on mount
  useEffect(() => {
    masterDataService.getLines()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setLines(list);
        const userLine = currentRole?.user?.lineId || currentRole?.user?.assignedLineId || currentRole?.user?.assignedLineIds?.[0];
        if (userLine) {
          const matched = list.find((l) => l.id === userLine || l.lineCode === userLine);
          if (matched) setSelectedLineId(matched.id);
        }
      })
      .catch(() => setLines([]));

    dashboardService.getChangeoverStatus()
      .then(data => {
        if (data) {
          setChangeoverActive(!!data.active);
          setActiveStep(data.activeStep ?? 0);
          if (data.steps && Array.isArray(data.steps)) {
            setSteps(data.steps);
          }
          if (data.currentSKU) {
            const parts = data.currentSKU.split(" - ");
            setCurrentSKU({ code: parts[0], name: parts.slice(1).join(" - ") || parts[0] });
          }
          if (data.targetSKU) {
            const parts = data.targetSKU.split(" - ");
            setTargetSKU({ code: parts[0], name: parts.slice(1).join(" - ") || parts[0] });
          }
        }
      })
      .catch(err => console.warn("[Changeover] Failed to load status:", err.message));
  }, []);

  // ─── Start Changeover → POST /api/v1/dashboards/linelead/changeover/start ───
  const handleStartChangeover = async () => {
    if (!selectedLineId) {
      addToast("Please select a production line first.", "warning");
      return;
    }
    setStartingChangeover(true);
    try {
      const res = await dashboardService.startChangeover({ lineId: selectedLineId });
      setChangeoverActive(true);
      setActiveStep(0);
      if (res?.steps) setSteps(res.steps);
      addToast(res?.message || "Changeover sequence initiated. HMI Terminal locked.", "warning");
    } catch (err) {
      addToast(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to start changeover.", "error");
    } finally {
      setStartingChangeover(false);
    }
  };

  // ─── Mark Step Done → PATCH /api/v1/dashboards/linelead/changeover/steps/:stepId/complete
  const handleStepComplete = async (step, idx) => {
    setCompletingStep(step.id);
    try {
      const res = await dashboardService.completeChangeoverStep(step.id);
      setSteps(prev => prev.map((s, sIdx) => sIdx === idx ? { ...s, completed: true } : s));
      setActiveStep(idx + 1);
      addToast(res?.message || `Changeover Step "${step.name}" completed.`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || `Failed to complete step "${step.name}".`, "error");
    } finally {
      setCompletingStep(null);
    }
  };

  // ─── Finish Changeover → POST /api/v1/dashboards/linelead/changeover/finish ─
  const handleFinishChangeover = async () => {
    if (!selectedLineId) {
      addToast("Please select a production line first.", "warning");
      return;
    }
    setFinishingChangeover(true);
    try {
      const res = await dashboardService.finishChangeover({ lineId: selectedLineId });
      setChangeoverActive(false);
      setActiveStep(0);
      setSteps(prev => prev.map(s => ({ ...s, completed: false })));
      addToast(res?.message || "Changeover finished. Line status set to Running.", "success");
    } catch (err) {
      addToast(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to finish changeover.", "error");
    } finally {
      setFinishingChangeover(false);
    }
  };

  // ─── Log Delay → POST /api/v1/dashboards/linelead/changeover/log-delay ──────
  const handleLogDelaySubmit = async (e) => {
    e.preventDefault();
    setLoggingDelay(true);
    try {
      const res = await dashboardService.logChangeoverDelay({
        exceededMins: Number(exceededMins),
        reason: delayReason,
        stepName: steps[activeStep]?.name || "General Changeover Step",
      });
      addToast(res?.message || `Changeover delay of +${exceededMins} mins logged. Reason: ${delayReason}. Sent to Supervisor.`, "danger");
      setIsDelayModalOpen(false);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to log changeover delay.", "error");
    } finally {
      setLoggingDelay(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Line Changeover Control
          </h1>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <select
            className="input-field"
            value={selectedLineId}
            onChange={(e) => setSelectedLineId(e.target.value)}
            style={{ width: "auto", minWidth: "180px" }}
          >
            <option value="">Select Line...</option>
            {lines.map((line) => (
              <option key={line.id} value={line.id}>
                {line.name || line.lineCode}
              </option>
            ))}
          </select>
          {!selectedLineId && (
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Select a line to enable changeover</span>
          )}
          {changeoverActive && (
            <Button
              variant="warning"
              icon={AlertTriangle}
              onClick={() => setIsDelayModalOpen(true)}
            >
              Log Transition Delay
            </Button>
          )}

          {!changeoverActive ? (
            <Button
              variant="primary"
              icon={Play}
              onClick={handleStartChangeover}
              disabled={startingChangeover || !selectedLineId}
            >
              {startingChangeover ? "Starting..." : "Start Changeover"}
            </Button>
          ) : activeStep >= steps.length ? (
            <Button
              variant="success"
              icon={Check}
              onClick={handleFinishChangeover}
              disabled={finishingChangeover || !selectedLineId}
            >
              {finishingChangeover ? "Completing..." : "Complete Changeover"}
            </Button>
          ) : (
            <Badge variant="amber">Changeover In Progress</Badge>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "16px" }}>
        <Card style={{ borderLeft: "3px solid #38BDF8", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
          <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase" }}>Current Product</span>
          <div style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>{currentSKU.code}</div>
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{currentSKU.name}</span>
        </Card>
        <Card style={{ borderLeft: "3px solid #A855F7", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
          <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase" }}>Target Product</span>
          <div style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>{targetSKU.code}</div>
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{targetSKU.name}</span>
        </Card>
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "12px" }}>
          Transition Checklist
        </h3>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {steps.map((step, idx) => {
            const isCompleted = step.completed;
            const isCurrent = changeoverActive && idx === activeStep;

            return (
              <div
                key={step.id || idx}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px",
                  borderRadius: "8px",
                  backgroundColor: isCompleted
                    ? "rgba(16, 185, 129, 0.04)"
                    : isCurrent
                    ? "rgba(56, 189, 248, 0.06)"
                    : "#FAF8F5",
                  border: isCompleted
                    ? "1px solid #10B981"
                    : isCurrent
                    ? "2px solid #38BDF8"
                    : "1px solid #E2D9CC",
                  opacity: !changeoverActive ? 0.6 : 1,
                  transition: "all 0.2s ease",
                  cursor: changeoverActive && !isCompleted ? "pointer" : "default"
                }}
                className="hover:shadow-sm"
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Clock size={16} color={isCompleted ? "#10B981" : isCurrent ? "#0284C7" : "var(--text-muted)"} />
                  <div>
                    <span style={{ fontSize: "13px", fontWeight: 600, color: isCompleted ? "#059669" : "var(--text-primary)", textDecoration: isCompleted ? "line-through" : "none" }}>
                      {step.name}
                    </span>
                    <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Duration: {step.duration}</span>
                  </div>
                </div>

                {changeoverActive && !isCompleted && (
                  <Button
                    variant={isCurrent ? "success" : "secondary"}
                    size="sm"
                    icon={CheckCircle2}
                    onClick={() => handleStepComplete(step, idx)}
                    disabled={completingStep === step.id}
                  >
                    {completingStep === step.id ? "Saving..." : "Mark Done"}
                  </Button>
                )}
                {isCompleted && (
                  <Badge variant="emerald">Done ✓</Badge>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Log Changeover Delay Modal */}
      <Modal
        isOpen={isDelayModalOpen}
        onClose={() => setIsDelayModalOpen(false)}
        title="Log SKU Changeover Delay"
        subtitle="Record Exceeded Duration & Reason for Loss Audit"
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsDelayModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Send}
              onClick={handleLogDelaySubmit}
              disabled={loggingDelay}
            >
              {loggingDelay ? "Logging..." : "Log Delay Event"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleLogDelaySubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Exceeded Time (Minutes)
            </label>
            <input
              type="number"
              value={exceededMins}
              onChange={(e) => setExceededMins(e.target.value)}
              className="input-field"
              min={5}
              max={120}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Delay Root Cause Reason
            </label>
            <input
              type="text"
              value={delayReason}
              onChange={(e) => setDelayReason(e.target.value)}
              className="input-field"
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
