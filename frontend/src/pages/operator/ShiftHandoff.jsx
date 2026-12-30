import React, { useState, useEffect } from "react";
import { Users, Send, CheckSquare, ShieldCheck, Lock } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";
import masterDataService from "../../services/masterDataService";
import { normalizeShiftsResponse, getNextShiftInfo } from "../../utils/shiftHelper";

const extractApiError = (err, fallback) => {
  const data = err?.response?.data || err?.data;
  return (
    data?.error?.message ||
    data?.message ||
    (typeof data?.error === "string" ? data.error : null) ||
    err?.message ||
    fallback
  );
};

export function ShiftHandoff() {
  const { addToast, user } = useApp();
  const operatorDisplayName = user?.firstName
    ? `${user.firstName} ${user.lastName || ""}`.trim()
    : (user?.name || "Operator");

  const [shifts, setShifts] = useState([]);
  const [shiftFrom, setShiftFrom] = useState("");
  const [shiftTo, setShiftTo] = useState("");
  const [isNextDayWrap, setIsNextDayWrap] = useState(false);
  const [incomingOp, setIncomingOp] = useState("");
  const [notes, setNotes] = useState("");

  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [operatorPin, setOperatorPin] = useState("");
  const [submittingHandoff, setSubmittingHandoff] = useState(false);

  const [handoffLogs, setHandoffLogs] = useState([]);

  // Fetch shift handoffs & tenant shifts on mount
  useEffect(() => {
    dashboardService.getShiftHandoffs()
      .then(res => {
        const list = res?.data?.data || res?.data || res;
        if (list && Array.isArray(list) && list.length > 0) {
          setHandoffLogs(list);
        }
      })
      .catch(err => console.warn("[ShiftHandoff] Failed to fetch logs:", err.message));

    masterDataService.getShifts()
      .then((res) => {
        const normalized = normalizeShiftsResponse(res);
        setShifts(normalized);
        if (normalized.length > 0) {
          const initialFrom = normalized[0].name;
          const next = getNextShiftInfo(normalized, initialFrom);
          setShiftFrom(initialFrom);
          setShiftTo(next.shift?.name || "");
          setIsNextDayWrap(next.nextDay);
        }
      })
      .catch(() => setShifts([]));
  }, []);

  const handleShiftFromChange = (val) => {
    setShiftFrom(val);
    const next = getNextShiftInfo(shifts, val);
    setShiftTo(next.shift?.name || "");
    setIsNextDayWrap(next.nextDay);
  };

  const handleOpenSignModal = (e) => {
    e.preventDefault();
    if (!notes.trim()) {
      addToast("Please enter shift handoff notes before signing.", "warning");
      return;
    }
    setIsSignModalOpen(true);
  };

  // ─── Submit Shift Handoff -> POST /api/v1/dashboards/operator/shift-handoff/submit
  const handleConfirmSignature = async (e) => {
    e.preventDefault();
    setSubmittingHandoff(true);

    try {
      const res = await dashboardService.submitShiftHandoff({
        shiftFrom,
        shiftTo,
        receivedBy: incomingOp,
        notes,
        pin: operatorPin
      });

      const newLog = {
        id: res?.id,
        shiftFrom,
        shiftTo,
        handedOverBy: res?.handedOverBy || operatorDisplayName,
        receivedBy: incomingOp,
        notes,
        status: "SIGNED OFF",
        timestamp: res?.timestamp || new Date().toISOString().replace("T", " ").substring(0, 16)
      };

      setHandoffLogs(prev => [newLog, ...prev]);
      addToast(res?.message || `Shift handoff signed off. Session transferred to ${incomingOp}.`, "success");
      setNotes("");
      setOperatorPin("");
      setIsSignModalOpen(false);
    } catch (err) {
      addToast(`Failed to submit shift handoff: ${extractApiError(err, "Request failed")}`, "error");
    } finally {
      setSubmittingHandoff(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Shift Handoff HMI Console
        </h1>
      </div>

      <form onSubmit={handleOpenSignModal} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "14px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px" }}>
            {/* Shift From */}
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                My Current Shift
              </label>
              <select
                value={shiftFrom}
                onChange={(e) => handleShiftFromChange(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                required
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts configured - add them in Admin &gt; Shifts</option>
                ) : (
                  shifts.map((s) => (
                    <option key={s.id || s.name} value={s.name}>
                      {s.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Shift To */}
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Next Incoming Shift {isNextDayWrap && shifts.length > 0 ? "(Next Day)" : ""}
              </label>
              <select
                value={shiftTo}
                onChange={(e) => setShiftTo(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                required
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts configured - add them in Admin &gt; Shifts</option>
                ) : (
                  (() => {
                    const nextInfo = getNextShiftInfo(shifts, shiftFrom);
                    if (!nextInfo?.shift) return <option value="">No valid next shift</option>;
                    return (
                      <option value={nextInfo.shift.name}>
                        {nextInfo.nextDay ? `${nextInfo.shift.label} (Next Day)` : nextInfo.shift.label}
                      </option>
                    );
                  })()
                )}
              </select>
            </div>

            {/* Incoming Operator */}
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Incoming Operator Name
              </label>
              <input
                type="text"
                value={incomingOp}
                onChange={(e) => setIncomingOp(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                required
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Handoff Notes & Work Status Summary
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
              style={{ width: "100%", minHeight: "85px" }}
              placeholder="Detail line performance, component switches, sanitation runs, and open downtime logs..."
              required
            />
          </div>
        </Card>

        <Button type="submit" variant="primary" icon={Lock} style={{ width: "fit-content", padding: "10px 28px" }}>
          Sign Off & Handover Shift
        </Button>
      </form>

      {/* History list */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "12px" }}>
          Previous Shift Handoff Log History
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {handoffLogs.map((ho) => (
            <div
              key={ho.id}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                padding: "12px 14px",
                borderRadius: "6px",
                backgroundColor: "var(--bg-card-subtle)",
                border: "1px solid var(--border-subtle)",
                fontSize: "13px"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                  {ho.shiftFrom} ➔ {ho.shiftTo}
                </span>
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                  {ho.timestamp}
                </span>
              </div>
              <div style={{ color: "var(--text-secondary)" }}>
                Handed Over By: <strong style={{ color: "var(--text-primary)" }}>{ho.handedOverBy}</strong> | Received By: <strong style={{ color: "var(--text-primary)" }}>{ho.receivedBy}</strong>
              </div>
              <p style={{ fontStyle: "italic", fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                "{ho.notes}"
              </p>
              <div style={{ marginTop: "4px" }}>
                <Badge variant="emerald">{ho.status}</Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Digital Signature Modal */}
      <Modal
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        title="Electronic Signature & Shift Handoff Lock"
        subtitle="Operator Signee Verification"
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsSignModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="success" icon={ShieldCheck} onClick={handleConfirmSignature} disabled={submittingHandoff}>
              {submittingHandoff ? "Signing..." : "Confirm Electronic Signature"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmSignature} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Operator Digital PIN Code
            </label>
            <input
              type="password"
              value={operatorPin}
              onChange={(e) => setOperatorPin(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-secondary)", padding: "10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px" }}>
            By entering your Digital PIN, you certify that all good counts, scrap defect logs, and micro-stop entries for this shift are true and complete.
          </div>
        </form>
      </Modal>
    </div>
  );
}
