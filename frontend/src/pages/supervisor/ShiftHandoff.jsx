import React, { useState, useEffect } from "react";
import { useProduction } from "../../context/ProductionContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { Users, Send, ShieldCheck, Lock, AlertTriangle } from "lucide-react";
import { dashboardService } from "../../services/dashboardService";
import masterDataService from "../../services/masterDataService";
import productionService from "../../services/productionService";
import { normalizeShiftsResponse, getNextShiftInfo, getCurrentShift } from "../../utils/shiftHelper";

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
  const userPlantId = currentRole?.user?.plantId || "";

  const [stage, setStage] = useState("PROCESSING"); // PROCESSING | PACKAGING | UNIFIED
  const [shifts, setShifts] = useState([]);
  const [shiftsLoaded, setShiftsLoaded] = useState(false);
  const [plantTimezone, setPlantTimezone] = useState("");
  const [shiftFrom, setShiftFrom] = useState("");
  const [shiftTo, setShiftTo] = useState("");
  const [isNextDayWrap, setIsNextDayWrap] = useState(false);
  const [incomingSuper, setIncomingSuper] = useState("");
  const [notes, setNotes] = useState("");

  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [supervisorPin, setSupervisorPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [logs, setLogs] = useState([]);

  const loadSupervisorHandoffs = () => {
    productionService.getShiftHandoffs(userPlantId || undefined)
      .then((res) => {
        const data = res?.data?.data || res?.data || res;
        if (Array.isArray(data)) {
          setLogs(data);
        }
      })
      .catch(() => {
        dashboardService.getShiftHandoffs()
          .then((data) => {
            if (Array.isArray(data)) setLogs(data);
            else setLogs(shiftHandoffs);
          })
          .catch(() => setLogs(shiftHandoffs));
      });
  };

  useEffect(() => {
    loadSupervisorHandoffs();
  }, [userPlantId]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      masterDataService.getPlants(),
      masterDataService.getShifts(userPlantId || undefined),
    ]).then(([plantsRes, shiftsRes]) => {
      if (cancelled) return;
      const plantsList = plantsRes.status === "fulfilled"
        ? (Array.isArray(plantsRes.value) ? plantsRes.value : (Array.isArray(plantsRes.value?.data) ? plantsRes.value.data : []))
        : [];
      const userPlant = plantsList.find((p) => p.id === userPlantId || p.plantId === userPlantId) || plantsList[0] || null;
      const tz = userPlant?.timezone || "";
      setPlantTimezone(tz);

      const normalized = shiftsRes.status === "fulfilled" ? normalizeShiftsResponse(shiftsRes.value) : [];
      setShifts(normalized);
      if (normalized.length > 0) {
        const currentShift = getCurrentShift(normalized, tz);
        const initialFrom = currentShift?.name || normalized[0].name;
        const next = getNextShiftInfo(normalized, initialFrom);
        setShiftFrom(initialFrom);
        setShiftTo(next.shift?.name || "");
        setIsNextDayWrap(next.nextDay);
      } else {
        setShiftFrom("");
        setShiftTo("");
        setIsNextDayWrap(false);
      }
      setShiftsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userPlantId]);

  const handleShiftFromChange = (val) => {
    setShiftFrom(val);
    const next = getNextShiftInfo(shifts, val);
    setShiftTo(next.shift?.name || "");
    setIsNextDayWrap(next.nextDay);
  };

  const handleOpenSignModal = (e) => {
    e.preventDefault();
    if (shifts.length === 0 || !shiftFrom || !shiftTo) {
      addToast("No shifts configured – add shifts in Admin → Organization → Shifts", "warning");
      return;
    }
    if (shiftFrom === shiftTo) {
      addToast("Incoming shift must be different from the outgoing shift.", "warning");
      return;
    }
    if (!incomingSuper.trim()) {
      addToast("Please enter the incoming supervisor name.", "warning");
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
    const cleanPin = String(supervisorPin || "").trim();
    if (cleanPin.length < 4) {
      addToast("Please enter your 4+ digit Supervisor Digital PIN to lock this handoff.", "warning");
      return;
    }

    const stagePrefix = stage === "PROCESSING" ? "[⚡ PROCESSING STAGE] " : (stage === "PACKAGING" ? "[📦 PACKAGING STAGE] " : "[🌐 UNIFIED STAGE] ");
    const fullNotes = `${stagePrefix}${notes.trim()}`;

    const handoffData = {
      shiftFrom,
      shiftTo,
      handedOverBy: currentUserName,
      receivedBy: incomingSuper.trim(),
      notes: fullNotes,
      stage,
      pin: cleanPin,
      requirePin: true,
    };

    setSubmitting(true);
    try {
      const saved = await addShiftHandoff(handoffData);
      setLogs((prev) => [{ ...saved, status: saved.status || "SIGNED OFF" }, ...prev.filter((item) => item.id !== saved.id)]);
      addToast(`Supervisor ${stage} stage shift handoff signed and locked electronically with PIN verification.`, "success");
      setNotes("");
      setSupervisorPin("");
      setIsSignModalOpen(false);
      loadSupervisorHandoffs();
    } catch (err) {
      addToast(extractApiError(err, "Failed to save the shift handoff."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Supervisor Shift Handoff
        </h1>
      </div>

      <form onSubmit={handleOpenSignModal} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "14px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
          {shiftsLoaded && shifts.length === 0 && (
            <div
              role="alert"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 14px",
                borderRadius: "6px",
                backgroundColor: "rgba(217, 119, 6, 0.1)",
                border: "1px solid rgba(217, 119, 6, 0.3)",
                color: "#92400E",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={16} />
              <span>No shifts configured – add shifts in Admin → Organization → Shifts</span>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px" }}>
            <div>
              <label htmlFor="sup-handoff-stage" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Stage Focus
              </label>
              <select
                id="sup-handoff-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
              >
                <option value="PROCESSING">Processing Stage</option>
                <option value="PACKAGING">Packaging Stage (Vacuum Pack &amp; Boxing)</option>
                <option value="UNIFIED">Complete Unified Shift Handoff</option>
              </select>
            </div>

            <div>
              <label htmlFor="sup-handoff-from" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                My Outgoing Shift{plantTimezone ? ` (${plantTimezone.split(/[\s(]/)[0]})` : ""}
              </label>
              <select
                id="sup-handoff-from"
                value={shiftFrom}
                onChange={(e) => handleShiftFromChange(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                disabled={!shiftsLoaded || shifts.length === 0}
                aria-required="true"
                required
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts configured – add shifts in Admin → Organization → Shifts</option>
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
              <label htmlFor="sup-handoff-to" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Incoming Shift {isNextDayWrap && shifts.length > 0 ? "(Next Day)" : ""}
              </label>
              <select
                id="sup-handoff-to"
                value={shiftTo}
                onChange={(e) => {
                  const val = e.target.value;
                  setShiftTo(val);
                  const fromIdx = shifts.findIndex((s) => s.name === shiftFrom);
                  const toIdx = shifts.findIndex((s) => s.name === val);
                  setIsNextDayWrap(fromIdx !== -1 && toIdx !== -1 && toIdx <= fromIdx);
                }}
                className="input-field"
                style={{ width: "100%" }}
                disabled={!shiftsLoaded || shifts.length === 0}
                aria-required="true"
                required
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts configured – add shifts in Admin → Organization → Shifts</option>
                ) : (
                  shifts.map((s) => {
                    const fromIdx = shifts.findIndex((item) => item.name === shiftFrom);
                    const sIdx = shifts.findIndex((item) => item.name === s.name);
                    const wraps = fromIdx !== -1 && sIdx !== -1 && sIdx <= fromIdx;
                    return (
                      <option key={s.id || s.name} value={s.name}>
                        {wraps ? `${s.label} (Next Day)` : s.label}
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div>
              <label htmlFor="sup-handoff-incoming" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Incoming Supervisor Name
              </label>
              <input
                id="sup-handoff-incoming"
                type="text"
                value={incomingSuper}
                onChange={(e) => setIncomingSuper(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                placeholder="Enter incoming supervisor name"
                aria-required="true"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="sup-handoff-notes" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              {stage === "PROCESSING" ? "⚡ Processing Vessel & Batch Handoff Notes" : (stage === "PACKAGING" ? "📦 Packaging Line & Yield Handoff Notes" : "Unified Shift Performance Notes")}
            </label>
            <textarea
              id="sup-handoff-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field"
              style={{ width: "100%", minHeight: "90px" }}
              placeholder={
                "Record grinder/smokehouse status, core temperatures, sanitation clearance, and packaging line progress..."
              }
              aria-required="true"
              required
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              type="submit"
              variant="primary"
              icon={Lock}
              disabled={!shiftsLoaded || shifts.length === 0}
            >
              Sign & Lock {stage} Stage Handoff
            </Button>
          </div>
        </Card>
      </form>

      {/* Handoff logs list */}
      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "12px" }}>
          Shift Handoff History & Audit Trail
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {(logs || []).length === 0 ? (
            <div style={{ padding: "16px", textAlign: "center", fontSize: "13px", color: "var(--text-secondary)" }}>
              No shift handoff records logged yet.
            </div>
          ) : (logs || []).map((ho) => {
            const isProc = ho.notes && (ho.notes.includes("PROCESSING") || ho.notes.toLowerCase().includes("vessel"));
            return (
              <div
                key={ho.id}
                style={{
                  padding: "12px 16px",
                  borderRadius: "6px",
                  backgroundColor: "var(--bg-card-subtle)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "13px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                      {ho.shiftFrom} ➔ {ho.shiftTo}
                    </span>
                    <Badge variant={isProc ? "purple" : "blue"}>
                      {isProc ? "⚡ Processing Stage" : "📦 Packaging Stage"}
                    </Badge>
                  </div>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {ho.timestamp || ho.createdAt}
                  </span>
                </div>
                <div style={{ color: "var(--text-secondary)", marginTop: "4px" }}>
                  Signed Out: <strong style={{ color: "var(--text-primary)" }}>{ho.handedOverBy}</strong> | Incoming Lead: <strong style={{ color: "var(--text-primary)" }}>{ho.receivedBy}</strong>
                </div>
                <p style={{ fontStyle: "italic", fontSize: "12px", color: "var(--text-secondary)", marginTop: "6px" }}>
                  "{ho.notes}"
                </p>
                <Badge variant="emerald" style={{ marginTop: "6px" }}>{ho.status || "SIGNED OFF"}</Badge>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Signature Verification Modal */}
      <Modal
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        title="Electronic Signature & Handoff Lock"
        subtitle={`Stage: ${stage} | Signee: ${currentUserName}`}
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
            <label htmlFor="sup-handoff-pin" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Supervisor Digital PIN Verification
            </label>
            <input
              id="sup-handoff-pin"
              type="password"
              value={supervisorPin}
              onChange={(e) => setSupervisorPin(e.target.value)}
              className="input-field"
              aria-required="true"
              required
            />
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-secondary)", padding: "10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px" }}>
            By entering your Digital PIN, you certify that all shift data, H/B reconciliations, and quality holds for this shift are true and accurate.
          </div>
        </form>
      </Modal>
    </div>
  );
}
