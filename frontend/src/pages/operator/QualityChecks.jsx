import React, { useState, useEffect } from "react";
import { ShieldCheck, Send, AlertOctagon } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";
import { masterDataService } from "../../services/masterDataService";

export function QualityChecks() {
  const { addToast } = useApp();

  const toSafeText = (val, fallback = "") => {
    if (!val) return fallback;
    if (typeof val === "string") return val;
    if (typeof val === "object") return val.name || val.value || fallback;
    return String(val);
  };

  const [qualitySpecs, setQualitySpecs] = useState([]);
  const [specsLoading, setSpecsLoading] = useState(true);
  const [readings, setReadings] = useState({});
  const [manualReading, setManualReading] = useState("");
  const [manualParamName, setManualParamName] = useState("");
  const [sealPassed, setSealPassed] = useState(true);

  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [ccpParameter, setCcpParameter] = useState("");
  const [holdReason, setHoldReason] = useState("");

  // Loading states
  const [submittingChecklist, setSubmittingChecklist] = useState(false);
  const [triggeringHold, setTriggeringHold] = useState(false);

  const [checkHistory, setCheckHistory] = useState([]);

  const refreshQualityHistory = () => {
    dashboardService.getOperatorQualityChecks()
      .then((data) => {
        if (Array.isArray(data)) {
          setCheckHistory(data);
        }
      })
      .catch((err) => console.warn("[QualityChecks] Failed to fetch quality logs:", err.message));
  };

  // Fetch quality history & tenant quality specs from backend on mount
  useEffect(() => {
    refreshQualityHistory();
    setSpecsLoading(true);
    masterDataService.getQualitySpecs()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setQualitySpecs(list);
        if (list.length > 0) {
          const first = list[0];
          setCcpParameter(first.parameterName || first.parameter || first.specId || "");
        }
      })
      .catch((err) => {
        console.warn("[QualityChecks] Failed to fetch quality specs:", err.message);
        setQualitySpecs([]);
      })
      .finally(() => setSpecsLoading(false));
  }, []);

  const getSpecLimitsText = (spec) => {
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
    return "Limits not set";
  };

  const evaluateSpecReading = (spec, rawVal) => {
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === "") return null;
    const num = parseFloat(rawVal);
    if (!Number.isFinite(num)) return null;
    const min = spec.minTolerance ?? spec.min;
    const max = spec.maxTolerance ?? spec.max;
    const hasMin = min !== null && min !== undefined && min !== "";
    const hasMax = max !== null && max !== undefined && max !== "";
    if (!hasMin && !hasMax) return null;
    if (hasMin && num < Number(min)) return false;
    if (hasMax && num > Number(max)) return false;
    return true;
  };

  // ─── Submit Quality Checklist -> POST /api/v1/dashboards/operator/quality-checks/submit
  const handleSubmit = async (e) => {
    e.preventDefault();

    const hasSpecs = qualitySpecs.length > 0;
    let outOfSpec = false;
    let hasAnyLimit = false;

    const evaluatedReadings = qualitySpecs.map((spec, idx) => {
      const key = String(spec.id || spec.specId || idx);
      const val = readings[key];
      const passed = evaluateSpecReading(spec, val);
      if (passed !== null) {
        hasAnyLimit = true;
        if (!passed) outOfSpec = true;
      }
      return {
        specId: spec.id,
        parameter: spec.parameterName || spec.parameter || spec.specId,
        value: val,
        uom: spec.uom || "",
        passed
      };
    });

    const payload = hasSpecs
      ? {
          brix: evaluatedReadings[0]?.value ?? "",
          ph: evaluatedReadings[1]?.value ?? "",
          torque: evaluatedReadings[2]?.value ?? "",
          readings: evaluatedReadings,
          sealPassed: hasAnyLimit ? (!outOfSpec && sealPassed) : null
        }
      : {
          brix: manualReading,
          ph: "",
          torque: "",
          parameterName: manualParamName || undefined,
          sealPassed: null
        };

    setSubmittingChecklist(true);

    try {
      const res = await dashboardService.submitQualityChecklist(payload);

      refreshQualityHistory();
      setReadings({});
      setManualReading("");
      setManualParamName("");

      if (!hasSpecs) {
        addToast(res?.message || "Reading saved without pass/fail result (no quality specification configured).", "info");
      } else if (outOfSpec || (hasAnyLimit && !sealPassed)) {
        addToast(res?.message || "Quality check failed configured specification limits! CCP Deviation logged.", "danger");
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
    if (!ccpParameter.trim()) {
      addToast("Please specify the CCP parameter violation.", "warning");
      return;
    }
    setTriggeringHold(true);

    try {
      const res = await dashboardService.triggerQualityHold({
        ccpParameter: ccpParameter.trim(),
        holdReason
      });
      addToast(res?.message || `Quality Hold raised for "${ccpParameter.trim()}".`, "warning");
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
                Validated against your organization&apos;s Master Data quality specifications
              </span>
            </div>
          </div>

          {specsLoading ? (
            <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "12px 0" }}>
              Loading quality specifications...
            </div>
          ) : qualitySpecs.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "rgba(217, 119, 6, 0.08)", border: "1px solid rgba(217, 119, 6, 0.25)", color: "#92400E", fontSize: "13px", fontWeight: 600 }}>
                No quality specification set for this product. You can still record a reading below without a pass/fail result.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                    Parameter Name
                  </label>
                  <input
                    type="text"
                    value={manualParamName}
                    onChange={(e) => setManualParamName(e.target.value)}
                    placeholder="Enter parameter name"
                    className="input-field"
                  />
                </div>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                    Measured Reading *
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={manualReading}
                    onChange={(e) => setManualReading(e.target.value)}
                    placeholder="Enter reading"
                    className="input-field"
                    required
                  />
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
              {qualitySpecs.map((spec, idx) => {
                const key = String(spec.id || spec.specId || idx);
                const val = readings[key] ?? "";
                const evalResult = evaluateSpecReading(spec, val);
                return (
                  <div key={key}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px", flexWrap: "wrap", gap: "6px" }}>
                      <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                        {spec.parameterName || spec.parameter || spec.specId}{spec.uom ? ` (${spec.uom})` : ""}
                      </label>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                        {getSpecLimitsText(spec)}
                      </span>
                    </div>
                    <input
                      type="number"
                      step="any"
                      value={val}
                      onChange={(e) => setReadings((prev) => ({ ...prev, [key]: e.target.value }))}
                      placeholder={spec.uom ? `Enter value (${spec.uom})` : "Enter value"}
                      className="input-field"
                      style={{
                        borderColor: evalResult === false ? "#DC2626" : evalResult === true ? "#10B981" : undefined
                      }}
                      required
                    />
                    {evalResult === false && (
                      <div style={{ fontSize: "11px", color: "#DC2626", fontWeight: 600, marginTop: "4px" }}>
                        Out of spec ({getSpecLimitsText(spec)})
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Visual / Seal Check */}
              <div>
                <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                  Visual &amp; Seal Check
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
          )}
        </Card>

        <Button type="submit" variant="primary" icon={Send} disabled={submittingChecklist} style={{ width: "fit-content", padding: "10px 28px", alignSelf: "center" }}>
          {submittingChecklist ? "Submitting..." : "Submit"}
        </Button>
      </form>

      {/* History Log */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 12px 0" }}>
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
                <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.brix || "—"}</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.ph || "—"}</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.torque || "—"}</span>
                <Badge variant={item.seal === "PASS" ? "emerald" : item.seal === "FAIL" ? "danger" : "neutral"}>
                  {toSafeText(item.seal, "—")}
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
        subtitle="Locks Batch Finished Goods"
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
            {qualitySpecs.length > 0 ? (
              <select
                value={ccpParameter}
                onChange={(e) => setCcpParameter(e.target.value)}
                className="input-field"
              >
                {qualitySpecs.map((spec, idx) => {
                  const label = `${spec.parameterName || spec.parameter || spec.specId} (${getSpecLimitsText(spec)})`;
                  return (
                    <option key={spec.id || idx} value={label}>{label}</option>
                  );
                })}
              </select>
            ) : (
              <input
                type="text"
                value={ccpParameter}
                onChange={(e) => setCcpParameter(e.target.value)}
                placeholder="Enter parameter violation"
                className="input-field"
                required
              />
            )}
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

