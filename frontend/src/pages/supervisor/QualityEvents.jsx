import React, { useState, useEffect, useCallback } from "react";
import { useQuality } from "../../context/QualityContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import qualityService from "../../services/qualityService";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import {
  ShieldCheck,
  ClipboardList,
  AlertTriangle,
  User,
  Clock,
  Plus,
  CheckCircle2,
  Lock
} from "lucide-react";

function formatSpecLimits(spec) {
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
}

export function QualityEvents() {
  const { qualityChecks = [], deviations = [], syncWithBackend } = useQuality() || {};
  const { currentRole } = useRole() || {};
  const { addToast } = useApp();
  const currentUserName = currentRole?.user?.name || currentRole?.user?.email || "—";

  const [activeTab, setActiveTab] = useState("logs"); // "logs" | "holds" | "log-new"

  // CCP context from GET /quality/ccp/context
  const [ccpSpecs, setCcpSpecs] = useState([]);
  const [ctxBatches, setCtxBatches] = useState([]);
  const [contextLoading, setContextLoading] = useState(false);

  // Form State (empty defaults — no sample readings)
  const [selectedSpecId, setSelectedSpecId] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [actualValue, setActualValue] = useState("");
  const [signaturePin, setSignaturePin] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const selectedSpec = ccpSpecs.find((s) => String(s.id) === String(selectedSpecId)) || null;
  const selectedBatch = ctxBatches.find((b) => String(b.id) === String(selectedBatchId)) || null;

  const loadCcpContext = useCallback(async () => {
    setContextLoading(true);
    try {
      const res = await qualityService.getCcpContext();
      const ctx = res?.specs ? res : (res?.data?.specs ? res.data : res?.data || {});
      const specsList = Array.isArray(ctx?.specs) ? ctx.specs : [];
      const batchesList = Array.isArray(ctx?.batches) ? ctx.batches : [];
      setCcpSpecs(specsList);
      setCtxBatches(batchesList);
      setSelectedSpecId((prev) =>
        prev && specsList.some((s) => String(s.id) === String(prev))
          ? prev
          : (specsList[0]?.id ? String(specsList[0].id) : "")
      );
      setSelectedBatchId((prev) =>
        prev && batchesList.some((b) => String(b.id) === String(prev))
          ? prev
          : (batchesList[0]?.id ? String(batchesList[0].id) : "")
      );
    } catch (err) {
      console.warn("CCP context fetch error:", err.message);
      setCcpSpecs([]);
      setCtxBatches([]);
    } finally {
      setContextLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCcpContext();
  }, [loadCcpContext]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSpec) {
      addToast("Select a CCP specification first.", "warning");
      return;
    }
    if (!selectedBatch) {
      addToast("Select a production batch.", "warning");
      return;
    }

    const trimmedVal = String(actualValue || "").trim();
    const numericVal = Number(trimmedVal);
    if (!trimmedVal || !/^-?\d+(\.\d+)?$/.test(trimmedVal) || !Number.isFinite(numericVal)) {
      addToast("Please enter a valid numeric sensor reading.", "error");
      return;
    }

    const cleanPin = String(signaturePin || "").trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      addToast("Enter your 4-6 digit electronic signature PIN.", "warning");
      return;
    }

    setIsSubmitting(true);
    setLastResult(null);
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
      const backendStatus = String(saved.status || "").toUpperCase() || "LOGGED";
      setLastResult({
        status: backendStatus,
        actualValue: saved.actualValue ?? numericVal,
        uom: saved.uom || selectedSpec.uom || "",
        batchNumber: saved.batchNumber || selectedBatch.batchNumber,
        specName: selectedSpec.parameterName || selectedSpec.parameter,
        operator: saved.operator || currentUserName,
        deviationId: saved.deviationId || "",
        holdId: saved.holdId || "",
      });

      if (typeof syncWithBackend === "function") {
        await syncWithBackend();
      }

      if (backendStatus === "PASS") {
        addToast(
          `CCP check PASS (${saved.actualValue ?? numericVal} ${saved.uom || selectedSpec.uom || ""}) recorded & e-signed by ${saved.operator || currentUserName}.`,
          "success"
        );
      } else if (backendStatus === "FAIL") {
        addToast(
          `CRITICAL CCP FAILURE (${saved.actualValue ?? numericVal} ${saved.uom || selectedSpec.uom || ""})! Deviation ${saved.deviationId || ""} & Quality Hold ${saved.holdId || ""} created for batch ${saved.batchNumber || selectedBatch.batchNumber}.`,
          "error"
        );
      } else {
        addToast(`CCP check recorded (${backendStatus}).`, "info");
      }

      setActualValue("");
      setSignaturePin("");
      setNotes("");
    } catch (err) {
      const errMsg = err?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to record CCP check.";
      addToast(errMsg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      {/* Title Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Departmental Quality Logs
          </h1>

        </div>

        {/* Tab Controls */}
        <div style={{ display: "flex", gap: "8px" }}>
          <Button
            variant={activeTab === "logs" ? "primary" : "secondary"}
            icon={ClipboardList}
            onClick={() => setActiveTab("logs")}
          >
            CCP Quality Logs ({qualityChecks.length})
          </Button>
          <Button
            variant={activeTab === "holds" ? "primary" : "secondary"}
            icon={AlertTriangle}
            onClick={() => setActiveTab("holds")}
          >
            Holds & Deviations ({deviations.length})
          </Button>
          <Button
            variant={activeTab === "log-new" ? "primary" : "secondary"}
            icon={Plus}
            onClick={() => setActiveTab("log-new")}
          >
            Log Quality Event
          </Button>
        </div>
      </div>

      {/* Main Tab Content */}
      {activeTab === "logs" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {qualityChecks.length === 0 ? (
            <Card style={{ textAlign: "center", padding: "40px 20px" }}>
              <ShieldCheck size={48} color="var(--text-muted)" style={{ margin: "0 auto 12px auto" }} />
              <h3 style={{ color: "#FFFFFF", fontWeight: 700 }}>No Quality Event Logs Found</h3>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Use the Log Quality Event tab to record CCP audits.</p>
            </Card>
          ) : (
            qualityChecks.map((check) => (
              <Card key={check.id} style={{ display: "flex", flexDirection: "column", gap: "14px", borderLeft: check.status === "PASS" || check.status === "RELEASED" ? "4px solid #10B981" : "4px solid #EF4444" }}>
                {/* Check Summary Line */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "14px", fontWeight: 800, color: "#FFFFFF" }}>{check.id}</span>
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>•</span>
                      <span style={{ fontSize: "13px", fontWeight: 700, color: "#38BDF8" }}>{check.checkType}</span>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                      Product: <strong>{check.productName}</strong> | Batch ID: <code>{check.batchId}</code>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Badge variant={check.status === "PASS" || check.status === "RELEASED" ? "emerald" : check.status === "HOLD" ? "amber" : "danger"}>
                      {check.status}
                    </Badge>
                  </div>
                </div>

                {/* Parameters List */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px", padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  {Array.isArray(check.parameters) && check.parameters.length > 0 ? (
                    check.parameters.map((p, idx) => (
                      <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600 }}>{p.name}</div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "13px", fontWeight: 700, color: p.status === "PASS" ? "#34D399" : "#F87171" }}>{p.actual}</span>
                          <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>Target: {p.target}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600 }}>
                        {check.ccpName || check.parameterName || check.ccpCode || "CCP Reading"}
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                        <span style={{ fontSize: "13px", fontWeight: 700, color: check.status === "PASS" || check.status === "RELEASED" ? "#34D399" : "#F87171" }}>
                          {check.actualValue ?? "—"}{check.uom ? ` ${check.uom}` : ""}
                        </span>
                        <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                          Limits: {check.criticalLimitMin ?? "—"} – {check.criticalLimitMax ?? "—"}{check.uom ? ` ${check.uom}` : ""}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Details */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", fontSize: "11px", color: "var(--text-muted)", borderTop: "1px solid var(--border-subtle)", paddingTop: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <User size={13} />
                    <span>Auditor: <strong>{check.inspector}</strong></span>
                    <span style={{ margin: "0 4px" }}>|</span>
                    <span>Sample Point: <strong>{check.samplePoint}</strong></span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <Clock size={13} />
                    <span>{check.timestamp}</span>
                  </div>
                </div>
                {check.notes && (
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", fontStyle: "italic", marginTop: "2px" }}>
                    Notes: "{check.notes}"
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {activeTab === "holds" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {deviations.length === 0 ? (
            <Card style={{ textAlign: "center", padding: "40px 20px" }}>
              <CheckCircle2 size={48} color="#10B981" style={{ margin: "0 auto 12px auto" }} />
              <h3 style={{ color: "#FFFFFF", fontWeight: 700 }}>No Quality Holds Registered</h3>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>All product lines and buffering tanks are fully released and cleared.</p>
            </Card>
          ) : (
            deviations.map((dev) => (
              <Card key={dev.id} style={{ display: "flex", flexDirection: "column", gap: "16px", borderLeft: "4px solid #F59E0B" }}>
                {/* Hold Title and severity */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "14px", fontWeight: 800, color: "#FFFFFF" }}>{dev.id}</span>
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>•</span>
                      <span style={{ fontSize: "13px", fontWeight: 700, color: "#EF4444" }}>{dev.severity}</span>
                    </div>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#FFFFFF", marginTop: "4px" }}>{dev.title}</h3>
                  </div>
                  <Badge variant="amber">{dev.status}</Badge>
                </div>

                {/* Grid Details */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "16px" }}>
                  <div style={{ fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)", display: "block" }}>Quarantined Quantity:</span>
                    <strong style={{ color: "#F59E0B", fontSize: "15px" }}>{dev.holdQuantity}</strong>
                  </div>
                  <div style={{ fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)", display: "block" }}>Storage Tank / Pallets:</span>
                    <strong style={{ color: "#FFFFFF" }}>{dev.tankOrPallet}</strong>
                  </div>
                  <div style={{ fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)", display: "block" }}>Active Lead Investigator:</span>
                    <strong style={{ color: "#FFFFFF" }}>{dev.investigator}</strong>
                  </div>
                  <div style={{ fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)", display: "block" }}>Disposition Due:</span>
                    <strong style={{ color: "#38BDF8" }}>{dev.dispositionDueDate}</strong>
                  </div>
                </div>

                {/* Root Cause Analyses */}
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    <strong style={{ color: "#FFFFFF" }}>Occurrence Cause:</strong> {dev.occurrenceCause}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    <strong style={{ color: "#FFFFFF" }}>Escape Cause:</strong> {dev.escapeCause}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    <strong style={{ color: "#10B981" }}>Authorized Corrective Action Plan:</strong> {dev.correctiveActionSummary}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {activeTab === "log-new" && (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <Card style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "10px" }}>
              Record New CCP Check
            </h3>

            {lastResult && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: lastResult.status === "PASS" ? "1px solid #10B981" : lastResult.status === "FAIL" ? "1px solid #EF4444" : "1px solid var(--border-subtle)",
                  backgroundColor: lastResult.status === "PASS" ? "rgba(16, 185, 129, 0.08)" : lastResult.status === "FAIL" ? "rgba(239, 68, 68, 0.08)" : "var(--bg-card-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {lastResult.specName} — Batch {lastResult.batchNumber}
                  </span>
                  <Badge variant={lastResult.status === "PASS" ? "emerald" : lastResult.status === "FAIL" ? "danger" : "amber"}>
                    {lastResult.status}
                  </Badge>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  Reading: <strong>{lastResult.actualValue}{lastResult.uom ? ` ${lastResult.uom}` : ""}</strong> | Signed by: <strong>{lastResult.operator}</strong>
                </div>
                {lastResult.status === "FAIL" && (lastResult.deviationId || lastResult.holdId) && (
                  <div style={{ fontSize: "12px", color: "#B91C1C", fontWeight: 600 }}>
                    {lastResult.deviationId ? `Deviation: ${lastResult.deviationId}` : ""}
                    {lastResult.deviationId && lastResult.holdId ? " • " : ""}
                    {lastResult.holdId ? `Quality Hold: ${lastResult.holdId}` : ""}
                  </div>
                )}
              </div>
            )}

            {!contextLoading && ccpSpecs.length === 0 && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid #F59E0B",
                  backgroundColor: "rgba(245, 158, 11, 0.08)",
                  fontSize: "12px",
                  color: "var(--text-primary)"
                }}
              >
                No CCP specifications configured — add them in Master Data before logging a check.
              </div>
            )}

            {!contextLoading && ctxBatches.length === 0 && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid #F59E0B",
                  backgroundColor: "rgba(245, 158, 11, 0.08)",
                  fontSize: "12px",
                  color: "var(--text-primary)"
                }}
              >
                No production batches available — create or start a batch first.
              </div>
            )}

            {/* Selection Grid */}
            <div className="grid-2-responsive">
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                  CCP Specification *
                </label>
                <select
                  value={selectedSpecId}
                  onChange={(e) => setSelectedSpecId(e.target.value)}
                  className="input-field"
                  style={{ width: "100%" }}
                  disabled={contextLoading || ccpSpecs.length === 0}
                  required
                >
                  {contextLoading ? (
                    <option value="">Loading CCP specifications...</option>
                  ) : ccpSpecs.length === 0 ? (
                    <option value="">No CCP specifications configured</option>
                  ) : (
                    ccpSpecs.map((spec) => (
                      <option key={spec.id} value={String(spec.id)}>
                        {spec.parameterName || spec.parameter}
                        {spec.specId ? ` (${spec.specId})` : ""}
                      </option>
                    ))
                  )}
                </select>
                {selectedSpec && (
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    Configured limits: <strong>{formatSpecLimits(selectedSpec)}</strong>
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                  Production Batch *
                </label>
                <select
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="input-field"
                  style={{ width: "100%" }}
                  disabled={contextLoading || ctxBatches.length === 0}
                  required
                >
                  {contextLoading ? (
                    <option value="">Loading batches...</option>
                  ) : ctxBatches.length === 0 ? (
                    <option value="">No production batches available</option>
                  ) : (
                    ctxBatches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.batchNumber || b.id}
                        {b.lineName ? ` — ${b.lineName}` : ""}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Single Measured Reading & E-Signature PIN */}
            <div className="grid-2-responsive">
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                  Measured Reading{selectedSpec?.uom ? ` (${selectedSpec.uom})` : ""} *
                </label>
                <input
                  type="number"
                  step="any"
                  value={actualValue}
                  onChange={(e) => setActualValue(e.target.value)}
                  className="input-field"
                  style={{ width: "100%" }}
                  placeholder={selectedSpec?.uom ? `Enter numeric reading (${selectedSpec.uom})` : "Enter numeric reading"}
                  disabled={contextLoading || ccpSpecs.length === 0}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                  <Lock size={13} />
                  Electronic Signature PIN (4–6 digits) *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  value={signaturePin}
                  onChange={(e) => setSignaturePin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="input-field"
                  style={{ width: "100%" }}
                  placeholder="Enter 4–6 digit PIN"
                  required
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Inspector Notes (Optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field"
                style={{ width: "100%", height: "80px", resize: "vertical" }}
                placeholder="Enter inspection observations or corrective notes..."
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              style={{ width: "100%", justifyContent: "center", fontWeight: 700 }}
              disabled={isSubmitting || contextLoading || ccpSpecs.length === 0 || ctxBatches.length === 0}
            >
              {isSubmitting ? "Submitting CCP Check..." : "Submit & E-Sign CCP Check"}
            </Button>
          </Card>
        </form>
      )}
    </div>
  );
}
