import React, { useState, useEffect } from "react";
import { Users, Send, Clipboard, ShieldCheck, Lock } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useProduction } from "../../context/ProductionContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import masterDataService from "../../services/masterDataService";
import productionService from "../../services/productionService";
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
  const { shiftHandoffs, addShiftHandoff } = useProduction();
  const { currentRole } = useRole() || {};
  const { addToast } = useApp();
  const currentUserName = currentRole?.user?.name || "—";

  const [shifts, setShifts] = useState([]);
  const [shiftFrom, setShiftFrom] = useState("");
  const [shiftTo, setShiftTo] = useState("");
  const [isNextDayWrap, setIsNextDayWrap] = useState(false);
  const [incomingOp, setIncomingOp] = useState("");
  const [notes, setNotes] = useState("");

  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [leadPin, setLeadPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [logs, setLogs] = useState([]);

  const loadHandoffHistory = () => {
    productionService.getShiftHandoffs()
      .then((res) => {
        const list = res?.data?.data || res?.data || res;
        if (Array.isArray(list)) {
          setLogs(list);
        }
      })
      .catch(() => {
        setLogs(Array.isArray(shiftHandoffs) ? shiftHandoffs : []);
      });
  };

  useEffect(() => {
    loadHandoffHistory();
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
    if (!shiftFrom || !shiftTo) {
      addToast("Please select both outgoing and incoming shifts.", "warning");
      return;
    }
    if (shiftFrom === shiftTo) {
      addToast("Incoming shift must be different from the outgoing shift.", "warning");
      return;
    }
    if (!incomingOp.trim()) {
      addToast("Please enter the incoming shift lead name.", "warning");
      return;
    }
    if (!notes.trim()) {
      addToast("Please enter shift performance notes before signing off.", "warning");
      return;
    }
    setIsSignModalOpen(true);
  };

  const handleConfirmSignature = async (e) => {
    e.preventDefault();
    const cleanPin = String(leadPin || "").trim();
    if (cleanPin.length < 4) {
      addToast("Please enter your 4+ digit Digital PIN to verify and lock this shift handoff.", "warning");
      return;
    }
    setSubmitting(true);
    try {
      const saved = await addShiftHandoff({
        shiftFrom,
        shiftTo,
        handedOverBy: currentUserName,
        receivedBy: incomingOp.trim(),
        notes: notes.trim(),
        pin: cleanPin,
        requirePin: true,
      });
      setLogs((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      addToast(`Line Lead Shift handoff electronically signed & locked with PIN verification.`, "success");
      setNotes("");
      setLeadPin("");
      setIsSignModalOpen(false);
      loadHandoffHistory();
    } catch (err) {
      addToast(extractApiError(err, "Failed to save the shift handoff."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      <div>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Line Lead Shift Handoff
        </h1>
      </div>

      <form onSubmit={handleOpenSignModal} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "14px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Current Shift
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

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Incoming Shift {isNextDayWrap && shifts.length > 0 ? "(Next Day)" : ""}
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

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Incoming Lead Name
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

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Handoff Notes & Performance Summary
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
              style={{ width: "100%", minHeight: "85px" }}
              placeholder="Detail hourly targets, downtime causes, open work orders, and schedule recovery status..."
              required
            />
          </div>
        </Card>

        <Button type="submit" variant="primary" icon={Lock}>
          Sign & Submit Line Lead Handoff
        </Button>
      </form>

      {/* Handoff logs list */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "12px" }}>
          Line Handoff Logs History & Audit Trail
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {(logs.length > 0 ? logs : shiftHandoffs).length === 0 ? (
            <div style={{ padding: "16px", textAlign: "center", fontSize: "13px", color: "var(--text-secondary)" }}>
              No shift handoff records logged yet.
            </div>
          ) : (logs.length > 0 ? logs : shiftHandoffs).map((ho) => (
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
                Signed Out By: <strong style={{ color: "var(--text-primary)" }}>{ho.handedOverBy}</strong> | Incoming Lead: <strong style={{ color: "var(--text-primary)" }}>{ho.receivedBy}</strong>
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

      {/* Digital Signature Verification Modal */}
      <Modal
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        title="Electronic Signature & Handoff Lock"
        subtitle={`Signee: ${currentUserName}`}
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsSignModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="success" icon={ShieldCheck} onClick={handleConfirmSignature} disabled={submitting}>
              {submitting ? "Verifying & Signing..." : "Confirm Electronic Signature"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleConfirmSignature} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Line Lead Digital PIN Verification
            </label>
            <input
              type="password"
              value={leadPin}
              onChange={(e) => setLeadPin(e.target.value)}
              className="input-field"
              required
            />
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-secondary)", padding: "10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px" }}>
            By entering your Digital PIN, you certify that all line downtime logs, H/B counts, and scrap records for this shift are true and complete.
          </div>
        </form>
      </Modal>
    </div>
  );
}
