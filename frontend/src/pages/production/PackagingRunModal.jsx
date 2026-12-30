import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Play, AlertTriangle, CheckCircle2, History } from "lucide-react";
import { Modal } from "../../components/common/Modal";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { useApp } from "../../context/AppContext";
import productionService from "../../services/productionService";
import warehouseService from "../../services/warehouseService";

export function PackagingRunModal({ isOpen, onClose, order, onCompleted }) {
  const { addToast } = useApp();

  const [verifyForm, setVerifyForm] = useState({
    expectedPackSize: "",
    actualPackSize: "",
    expectedLabelCode: "",
    actualLabelCode: "",
    artworkVersion: "",
    notes: "",
  });
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [verifiedRun, setVerifiedRun] = useState(null);

  const [execForm, setExecForm] = useState({
    packagingMaterialLotNumber: "",
    packagingMaterialConsumed: "",
    sourceWipLotNumber: "",
    sourceWipConsumed: "",
    outputCases: "",
    wasteCases: "0",
    outputUom: "Cases",
    finishedLotNumber: "",
    notes: "",
  });
  const [executing, setExecuting] = useState(false);
  const [execError, setExecError] = useState("");

  const [runsHistory, setRunsHistory] = useState([]);
  const [lots, setLots] = useState([]);
  const [loadingRuns, setLoadingRuns] = useState(false);

  const loadRunsAndLots = useCallback(async () => {
    if (!order?.id) return;
    setLoadingRuns(true);
    try {
      const [runsRes, lotsRes] = await Promise.all([
        productionService.listPackagingRuns(order.id).catch(() => []),
        warehouseService.getLots().catch(() => []),
      ]);
      const rList = Array.isArray(runsRes?.data) ? runsRes.data : (Array.isArray(runsRes) ? runsRes : []);
      const lList = Array.isArray(lotsRes?.data) ? lotsRes.data : (Array.isArray(lotsRes) ? lotsRes : []);
      setRunsHistory(rList);
      setLots(lList);
      const pendingVerified = rList.find((r) => r.setup_verified && String(r.status || "").toUpperCase() === "SETUP_VERIFIED");
      if (pendingVerified) setVerifiedRun(pendingVerified);
    } finally {
      setLoadingRuns(false);
    }
  }, [order?.id]);

  useEffect(() => {
    if (isOpen && order?.id) {
      setVerifyError("");
      setExecError("");
      setVerifiedRun(null);
      loadRunsAndLots();
    }
  }, [isOpen, order?.id, loadRunsAndLots]);

  const packMismatch =
    verifyForm.expectedPackSize.trim() &&
    verifyForm.actualPackSize.trim() &&
    verifyForm.expectedPackSize.trim().toLowerCase() !== verifyForm.actualPackSize.trim().toLowerCase();

  const labelMismatch =
    verifyForm.expectedLabelCode.trim() &&
    verifyForm.actualLabelCode.trim() &&
    verifyForm.expectedLabelCode.trim().toLowerCase() !== verifyForm.actualLabelCode.trim().toLowerCase();

  const handleVerifySetup = async (e) => {
    e.preventDefault();
    if (!order?.id) return;
    setVerifyError("");
    setVerifying(true);
    try {
      const res = await productionService.verifyPackagingSetup({
        productionOrderId: order.id,
        expectedPackSize: verifyForm.expectedPackSize.trim(),
        actualPackSize: verifyForm.actualPackSize.trim(),
        expectedLabelCode: verifyForm.expectedLabelCode.trim(),
        actualLabelCode: verifyForm.actualLabelCode.trim(),
        artworkVersion: verifyForm.artworkVersion.trim() || undefined,
        notes: verifyForm.notes.trim() || undefined,
      });
      const data = res?.data || res;
      setVerifiedRun(data.packagingRun);
      addToast("Packaging setup verified.", "success");
      await loadRunsAndLots();
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Packaging setup blocked.";
      setVerifyError(msg);
      addToast(msg, "error");
    } finally {
      setVerifying(false);
    }
  };

  const handleExecuteRun = async (e) => {
    e.preventDefault();
    if (!order?.id || !verifiedRun?.id) {
      setExecError("Verify packaging setup before executing the run.");
      return;
    }
    setExecError("");
    setExecuting(true);
    try {
      const res = await productionService.executePackagingRun({
        packagingRunId: verifiedRun.id,
        productionOrderId: order.id,
        packagingMaterialLotNumber: execForm.packagingMaterialLotNumber.trim(),
        packagingMaterialConsumed: Number(execForm.packagingMaterialConsumed),
        sourceWipLotNumber: execForm.sourceWipLotNumber.trim() || undefined,
        sourceWipConsumed: execForm.sourceWipConsumed !== "" ? Number(execForm.sourceWipConsumed) : undefined,
        outputCases: Number(execForm.outputCases),
        wasteCases: Number(execForm.wasteCases || 0),
        outputUom: execForm.outputUom.trim() || "Cases",
        finishedLotNumber: execForm.finishedLotNumber.trim() || undefined,
        notes: execForm.notes.trim() || undefined,
      });
      const data = res?.data || res;
      addToast(`Packaging run completed. FG Lot: ${data?.finishedLot?.lotNumber || "Created"}`, "success");
      setVerifiedRun(null);
      setExecForm({
        packagingMaterialLotNumber: "",
        packagingMaterialConsumed: "",
        sourceWipLotNumber: "",
        sourceWipConsumed: "",
        outputCases: "",
        wasteCases: "0",
        outputUom: "Cases",
        finishedLotNumber: "",
        notes: "",
      });
      await loadRunsAndLots();
      if (typeof onCompleted === "function") onCompleted(data);
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Packaging execution failed.";
      setExecError(msg);
      addToast(msg, "error");
    } finally {
      setExecuting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Packaging Setup & Execution (R27) — ${order?.orderNumber || ""}`}
      maxWidth="760px"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        {/* Step 1: Verify Setup */}
        <form onSubmit={handleVerifySetup} style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "14px", borderRadius: "8px", border: "1px solid var(--border-color, #E5E7EB)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "14px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={16} color="#C89547" /> Step 1: Verify Packaging Setup
            </strong>
            {verifiedRun && <Badge variant="emerald">VERIFIED</Badge>}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div>
              <label htmlFor="r27-exp-pack" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Expected Pack Size *</label>
              <input id="r27-exp-pack" value={verifyForm.expectedPackSize} onChange={(e) => setVerifyForm({ ...verifyForm, expectedPackSize: e.target.value })} placeholder="e.g. 10x250g" style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
            <div>
              <label htmlFor="r27-act-pack" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Actual Pack Size *</label>
              <input id="r27-act-pack" value={verifyForm.actualPackSize} onChange={(e) => setVerifyForm({ ...verifyForm, actualPackSize: e.target.value })} placeholder="Scan/enter pack size" style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
            <div>
              <label htmlFor="r27-exp-lbl" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Expected Label Code *</label>
              <input id="r27-exp-lbl" value={verifyForm.expectedLabelCode} onChange={(e) => setVerifyForm({ ...verifyForm, expectedLabelCode: e.target.value })} placeholder="e.g. LBL-BEEF-250" style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
            <div>
              <label htmlFor="r27-act-lbl" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Actual Label Code *</label>
              <input id="r27-act-lbl" value={verifyForm.actualLabelCode} onChange={(e) => setVerifyForm({ ...verifyForm, actualLabelCode: e.target.value })} placeholder="Scan/enter label code" style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
          </div>

          {(packMismatch || labelMismatch) && (
            <div role="alert" style={{ padding: "10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px", display: "flex", flexDirection: "column", gap: "4px" }}>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><AlertTriangle size={14} /> Setup Mismatch — Start Blocked</strong>
              {packMismatch && <span>Pack size: Expected <strong>{verifyForm.expectedPackSize}</strong> vs Actual <strong>{verifyForm.actualPackSize}</strong></span>}
              {labelMismatch && <span>Label code: Expected <strong>{verifyForm.expectedLabelCode}</strong> vs Actual <strong>{verifyForm.actualLabelCode}</strong></span>}
            </div>
          )}

          {verifyError && !packMismatch && !labelMismatch && (
            <div role="alert" style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px" }}>{verifyError}</div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button type="submit" variant="primary" disabled={verifying}>
              {verifying ? "Verifying..." : "Verify Setup"}
            </Button>
          </div>
        </form>

        {/* Step 2: Execute Run */}
        <form onSubmit={handleExecuteRun} style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "14px", borderRadius: "8px", border: "1px solid var(--border-color, #E5E7EB)", opacity: verifiedRun ? 1 : 0.65 }}>
          <strong style={{ fontSize: "14px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Play size={16} color="#10B981" /> Step 2: Execute Packaging Run
          </strong>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div>
              <label htmlFor="r27-pkg-lot" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Packaging Material Lot *</label>
              <input id="r27-pkg-lot" list="r27-lots-list" value={execForm.packagingMaterialLotNumber} onChange={(e) => setExecForm({ ...execForm, packagingMaterialLotNumber: e.target.value })} placeholder="Select packaging lot" disabled={!verifiedRun} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
            <div>
              <label htmlFor="r27-pkg-qty" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Packaging Consumed *</label>
              <input id="r27-pkg-qty" type="number" min="0.0001" step="any" value={execForm.packagingMaterialConsumed} onChange={(e) => setExecForm({ ...execForm, packagingMaterialConsumed: e.target.value })} disabled={!verifiedRun} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
            <div>
              <label htmlFor="r27-wip-lot" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Source WIP / Raw Lot</label>
              <input id="r27-wip-lot" list="r27-lots-list" value={execForm.sourceWipLotNumber} onChange={(e) => setExecForm({ ...execForm, sourceWipLotNumber: e.target.value })} placeholder="Optional source lot" disabled={!verifiedRun} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} />
            </div>
            <div>
              <label htmlFor="r27-wip-qty" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Source Consumed</label>
              <input id="r27-wip-qty" type="number" min="0" step="any" value={execForm.sourceWipConsumed} onChange={(e) => setExecForm({ ...execForm, sourceWipConsumed: e.target.value })} disabled={!verifiedRun} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} />
            </div>
            <div>
              <label htmlFor="r27-out-cases" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Output Cases *</label>
              <input id="r27-out-cases" type="number" min="0.0001" step="any" value={execForm.outputCases} onChange={(e) => setExecForm({ ...execForm, outputCases: e.target.value })} disabled={!verifiedRun} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} required />
            </div>
            <div>
              <label htmlFor="r27-waste" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Waste</label>
              <input id="r27-waste" type="number" min="0" step="any" value={execForm.wasteCases} onChange={(e) => setExecForm({ ...execForm, wasteCases: e.target.value })} disabled={!verifiedRun} style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }} />
            </div>
          </div>
          <datalist id="r27-lots-list">
            {lots.map((l) => (
              <option key={l.id || l.lotNumber} value={l.lotNumber}>{l.lotNumber} ({Number(l.currentQuantity || 0)} {l.uom})</option>
            ))}
          </datalist>

          {execError && (
            <div role="alert" style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px" }}>{execError}</div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
            <Button type="submit" variant="primary" disabled={!verifiedRun || executing}>
              {executing ? "Executing..." : "Execute Packaging Run"}
            </Button>
          </div>
        </form>

        {/* History */}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <strong style={{ fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <History size={15} /> Packaging Run History
          </strong>
          {loadingRuns ? (
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>Loading runs...</div>
          ) : runsHistory.length === 0 ? (
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No packaging runs recorded for this order yet.</div>
          ) : (
            <div style={{ maxHeight: "180px", overflowY: "auto", border: "1px solid #E5E7EB", borderRadius: "6px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#F9FAFB", textAlign: "left" }}>
                    <th style={{ padding: "6px 8px" }}>Status</th>
                    <th style={{ padding: "6px 8px" }}>Pack Size</th>
                    <th style={{ padding: "6px 8px" }}>Label Code</th>
                    <th style={{ padding: "6px 8px" }}>Output</th>
                    <th style={{ padding: "6px 8px" }}>Waste</th>
                    <th style={{ padding: "6px 8px" }}>FG Lot</th>
                  </tr>
                </thead>
                <tbody>
                  {runsHistory.map((r) => (
                    <tr key={r.id} style={{ borderTop: "1px solid #F3F4F6" }}>
                      <td style={{ padding: "6px 8px" }}>{r.status}</td>
                      <td style={{ padding: "6px 8px" }}>{r.actual_pack_size || r.expected_pack_size}</td>
                      <td style={{ padding: "6px 8px" }}>{r.actual_label_code || r.expected_label_code}</td>
                      <td style={{ padding: "6px 8px" }}>{r.output_cases ?? "—"}</td>
                      <td style={{ padding: "6px 8px" }}>{r.waste_cases ?? "—"}</td>
                      <td style={{ padding: "6px 8px" }}>{r.finished_lot_number || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
