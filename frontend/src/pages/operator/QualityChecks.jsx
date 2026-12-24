import React, { useState, useEffect } from "react";
import { CheckSquare, ShieldCheck, AlertTriangle, Send, AlertOctagon } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function QualityChecks() {
  const { addToast } = useApp();

  const toSafeText = (val, fallback = "") => {
    if (!val) return fallback;
    if (typeof val === "string") return val;
    if (typeof val === "object") return val.name || val.value || fallback;
    return String(val);
  };

  const [brix, setBrix] = useState("");
  const [ph, setPh] = useState("");
  const [torque, setTorque] = useState("");
  const [sealPassed, setSealPassed] = useState(true);

  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [ccpParameter, setCcpParameter] = useState("Core Temp (°C) Below Lethality Limit (< 71.1°C)");
  const [holdReason, setHoldReason] = useState("");

  // Loading states
  const [submittingChecklist, setSubmittingChecklist] = useState(false);
  const [triggeringHold, setTriggeringHold] = useState(false);

  const [checkHistory, setCheckHistory] = useState([]);

  const refreshQualityHistory = () => {
    dashboardService.getOperatorQualityChecks()
      .then(data => {
        if (Array.isArray(data)) {
          setCheckHistory(data);
        }
      })
      .catch(err => console.warn("[QualityChecks] Failed to fetch quality logs:", err.message));
  };

  // Fetch quality history from backend on mount
  useEffect(() => {
    refreshQualityHistory();
  }, []);

  // ─── Submit Quality Checklist -> POST /api/v1/dashboards/operator/quality-checks/submit
  const handleSubmit = async (e) => {
    e.preventDefault();

    const isCoreValid = parseFloat(brix) >= 71.1 && parseFloat(brix) <= 76.0;
    const isChillValid = parseFloat(ph) >= 0.0 && parseFloat(ph) <= 4.0;
    const isVacuumValid = parseFloat(torque) >= 10 && parseFloat(torque) <= 20;

    setSubmittingChecklist(true);

    try {
      const res = await dashboardService.submitQualityChecklist({
        brix,
        ph,
        torque,
        sealPassed
      });

      refreshQualityHistory();
      setBrix("");
      setPh("");
      setTorque("");

      if (!isCoreValid || !isChillValid || !isVacuumValid || !sealPassed) {
        addToast(res?.message || "Quality check failed limits! CCP Deviation logged.", "danger");
      } else {
        addToast(res?.message || "Hourly quality parameter checklist saved.", "success");
      }
    } catch (err) {
      addToast(`Failed to submit quality check: ${err.message}`, "error");
    } finally {
      setSubmittingChecklist(false);
    }
  };

  // ─── Trigger Quality Hold -> POST /api/v1/dashboards/operator/quality-checks/trigger-hold
  const handleHoldSubmit = async (e) => {
    e.preventDefault();
    setTriggeringHold(true);

    try {
      const res = await dashboardService.triggerQualityHold({
        ccpParameter,
        holdReason
      });
      addToast(res?.message || `Quality Hold raised for "${ccpParameter}".`, "warning");
      setHoldReason("");
      setIsHoldModalOpen(false);
    } catch (err) {
      addToast(`Failed to trigger Quality Hold: ${err.message}`, "error");
    } finally {
      setTriggeringHold(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Hourly Operator Quality & CCP Checks
          </h1>
        </div>

        <Button variant="danger" icon={AlertOctagon} onClick={() => setIsHoldModalOpen(true)}>
          Trigger Quality Hold
        </Button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "18px", padding: "24px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "12px" }}>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", backgroundColor: "rgba(16, 185, 129, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#059669" }}>
              <ShieldCheck size={16} />
            </div>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Hourly Parameter Checklist
              </h3>
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                Audited against USDA / HACCP Meat Processing Quality Limits
              </span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "16px" }}>
            {/* Core Temp Check */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Core Temp (°C)</label>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>71.1 - 76.0</span>
              </div>
              <input
                type="number"
                step="0.1"
                value={brix}
                onChange={(e) => setBrix(e.target.value)}
                placeholder="e.g. 72.5"
                className="input-field"
                required
              />
            </div>

            {/* Chill Temp Check */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Chill Temp (°C)</label>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>0.0 - 4.0</span>
              </div>
              <input
                type="number"
                step="0.1"
                value={ph}
                onChange={(e) => setPh(e.target.value)}
                placeholder="e.g. 2.5"
                className="input-field"
                required
              />
            </div>

            {/* Vacuum Seal Check */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Vacuum Seal (mbar)</label>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>10 - 20</span>
              </div>
              <input
                type="number"
                step="0.1"
                value={torque}
                onChange={(e) => setTorque(e.target.value)}
                placeholder="e.g. 15"
                className="input-field"
                required
              />
            </div>

            {/* Metal Detector & Visual Check */}
            <div>
              <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Metal &amp; Seal Check
              </label>
              <div style={{ display: "flex", gap: "8px", height: "42px" }}>
                <button
                  type="button"
                  onClick={() => setSealPassed(true)}
                  style={{
                    flex: 1,
                    borderRadius: "8px",
                    border: sealPassed ? "2px solid #10B981" : "1px solid var(--border-subtle)",
                    backgroundColor: sealPassed ? "rgba(16, 185, 129, 0.15)" : "#FFFFFF",
                    color: sealPassed ? "#059669" : "var(--text-secondary)",
                    cursor: "pointer",
                    fontWeight: 800,
                    fontSize: "12px",
                    transition: "all 0.15s ease"
                  }}
                >
                  PASS
                </button>
                <button
                  type="button"
                  onClick={() => setSealPassed(false)}
                  style={{
                    flex: 1,
                    borderRadius: "8px",
                    border: !sealPassed ? "2px solid #EF4444" : "1px solid var(--border-subtle)",
                    backgroundColor: !sealPassed ? "rgba(239, 68, 68, 0.15)" : "#FFFFFF",
                    color: !sealPassed ? "#DC2626" : "var(--text-secondary)",
                    cursor: "pointer",
                    fontWeight: 800,
                    fontSize: "12px",
                    transition: "all 0.15s ease"
                  }}
                >
                  FAIL
                </button>
              </div>
            </div>
          </div>
        </Card>

        <Button type="submit" variant="primary" icon={Send} disabled={submittingChecklist} style={{ width: "fit-content", padding: "10px 28px", alignSelf: "center" }}>
          {submittingChecklist ? "Submitting..." : "Submit"}
        </Button>
      </form>

      {/* History Log - Single Row Strips matching reference image */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "12px", margin: "0 0 12px 0" }}>
          Shift Quality Log History
        </h3>

        <div style={{ overflowX: "auto", width: "100%" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: "min(100%, 340px)" }}>
            {checkHistory.length === 0 ? (
              <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "12px 0", textAlign: "center" }}>
                No quality checks recorded in this shift yet.
              </div>
            ) : checkHistory.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: "grid",
                  gridTemplateColumns: "70px 1fr 1fr 1fr auto",
                  fontSize: "12px",
                  padding: "10px 16px",
                  borderRadius: "8px",
                  backgroundColor: "var(--bg-card-subtle)",
                  border: "1px solid var(--border-subtle)",
                  alignItems: "center",
                  gap: "10px"
                }}
              >
                <span style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontWeight: 600 }}>{item.time}</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.brix}</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.ph}</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.torque}</span>
                <Badge variant={item.seal === "PASS" ? "emerald" : "danger"}>
                  {toSafeText(item.seal, "PASS")}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Log CCP Deviation & Trigger Quality Hold Modal */}
      <Modal
        isOpen={isHoldModalOpen}
        onClose={() => setIsHoldModalOpen(false)}
        title="Log CCP Deviation & Trigger Quality Hold"
        subtitle="PDF QA Release Gate Rule: Locks Batch Finished Goods"
        maxWidth="500px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsHoldModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" icon={Send} onClick={handleHoldSubmit} disabled={triggeringHold}>
              {triggeringHold ? "Triggering..." : "Confirm Quality Hold Trigger"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleHoldSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              CCP Parameter Violation
            </label>
            <select
              value={ccpParameter}
              onChange={(e) => setCcpParameter(e.target.value)}
              className="input-field"
            >
              <option value="Core Temp (°C) Below Lethality Limit (< 71.1°C)">Core Temp (°C) Below Lethality Limit (&lt; 71.1°C)</option>
              <option value="Chill Temp (°C) Above Limit (> 4.0°C)">Chill Temp (°C) Above Limit (&gt; 4.0°C)</option>
              <option value="Vacuum Seal Pressure Out-of-Range">Vacuum Seal Pressure Out-of-Range</option>
              <option value="Metal Detector / Visual Seal Failure">Metal Detector / Visual Seal Failure</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Deviation Notes & Measured Values
            </label>
            <textarea
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              className="input-field"
              rows={3}
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
