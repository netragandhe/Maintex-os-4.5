import React, { useState } from "react";
import { RotateCcw, Scale, AlertCircle, CheckCircle2 } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { useApp } from "../../context/AppContext";
import warehouseService from "../../services/warehouseService";

export function RawMaterialReturnPanel({ rawMaterials = [], batches = [], onReturnSuccess }) {
  const { addToast } = useApp();
  const [form, setForm] = useState({
    lotNumber: "",
    batchNumber: "",
    quantity: "",
    reason: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [reconcileLot, setReconcileLot] = useState("");
  const [reconcileLoading, setReconcileLoading] = useState(false);
  const [reconciliation, setReconciliation] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const fetchReconciliation = async (lotNum) => {
    const target = String(lotNum || "").trim();
    if (!target) {
      setErrorMsg("Enter a lot number to reconcile.");
      return;
    }
    setReconcileLoading(true);
    setErrorMsg("");
    try {
      const res = await warehouseService.reconcileLotConsumption(target);
      setReconciliation(res?.data || res);
    } catch (err) {
      setReconciliation(null);
      setErrorMsg(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to reconcile lot.");
    } finally {
      setReconcileLoading(false);
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    const qty = Number(form.quantity);
    if (!form.lotNumber.trim() || !form.batchNumber.trim()) {
      setErrorMsg("Lot number and batch number are required.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMsg("Return quantity must be greater than zero.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await warehouseService.returnUnusedRawMaterial({
        lotNumber: form.lotNumber.trim(),
        batchNumber: form.batchNumber.trim(),
        quantity: qty,
        reason: form.reason.trim() || undefined,
      });
      const data = res?.data || res;
      addToast(`Returned ${qty} to lot ${data.lotNumber}.`, "success");
      setReconcileLot(data.lotNumber);
      await fetchReconciliation(data.lotNumber);
      setForm({ lotNumber: data.lotNumber, batchNumber: "", quantity: "", reason: "" });
      if (typeof onReturnSuccess === "function") onReturnSuccess();
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to return unused raw material.";
      setErrorMsg(msg);
      addToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
            <RotateCcw size={18} color="#C89547" />
            Return Unused Raw Material & Reconcile Consumption (R22)
          </h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
            Return unused raw stock back to its lot and view issued, returned, and net consumed quantities.
          </p>
        </div>
      </div>

      <form onSubmit={handleReturnSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", alignItems: "end" }}>
        <div>
          <label htmlFor="r22-lot" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
            Raw Material Lot *
          </label>
          <input
            id="r22-lot"
            list="r22-lot-list"
            value={form.lotNumber}
            onChange={(e) => setForm({ ...form, lotNumber: e.target.value })}
            placeholder="e.g. LOT-RM-BEEF-01"
            style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            required
          />
          <datalist id="r22-lot-list">
            {rawMaterials.map((rm) => (
              <option key={rm.id || rm.lotNumber} value={rm.lotNumber}>
                {rm.lotNumber} ({rm.materialName || rm.skuCode || "Raw"})
              </option>
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="r22-batch" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
            Batch / Order Reference *
          </label>
          <input
            id="r22-batch"
            list="r22-batch-list"
            value={form.batchNumber}
            onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
            placeholder="e.g. BAT-001"
            style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            required
          />
          <datalist id="r22-batch-list">
            {batches.map((b) => (
              <option key={b.id || b.batchNumber} value={b.batchNumber}>{b.batchNumber}</option>
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="r22-qty" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
            Return Quantity *
          </label>
          <input
            id="r22-qty"
            type="number"
            min="0.0001"
            step="any"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            required
          />
        </div>

        <div>
          <label htmlFor="r22-reason" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
            Reason
          </label>
          <input
            id="r22-reason"
            type="text"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="Unused trim returned"
            style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
          />
        </div>

        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? "Returning..." : "Return Raw Material"}
        </Button>
      </form>

      <div style={{ display: "flex", gap: "10px", alignItems: "end", flexWrap: "wrap", borderTop: "1px solid var(--border-subtle, #EFECE6)", paddingTop: "12px" }}>
        <div style={{ flex: "1 1 220px" }}>
          <label htmlFor="r22-reconcile-lot" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
            Reconcile Lot Number
          </label>
          <input
            id="r22-reconcile-lot"
            list="r22-lot-list"
            value={reconcileLot}
            onChange={(e) => setReconcileLot(e.target.value)}
            placeholder="Enter lot number to reconcile"
            style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
          />
        </div>
        <Button type="button" variant="secondary" icon={Scale} disabled={reconcileLoading} onClick={() => fetchReconciliation(reconcileLot)}>
          {reconcileLoading ? "Reconciling..." : "Check Reconciliation"}
        </Button>
      </div>

      {errorMsg && (
        <div role="alert" style={{ padding: "10px 12px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {reconciliation && (
        <div role="status" style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "#F8FAFC", border: "1px solid #E2E8F0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px", fontSize: "13px" }}>
          <div><div style={{ color: "var(--text-muted)", fontSize: "11px" }}>Lot</div><strong>{reconciliation.lotNumber}</strong></div>
          <div><div style={{ color: "var(--text-muted)", fontSize: "11px" }}>Issued</div><strong>{reconciliation.totalIssued} {reconciliation.uom}</strong></div>
          <div><div style={{ color: "var(--text-muted)", fontSize: "11px" }}>Returned</div><strong>{reconciliation.totalReturned} {reconciliation.uom}</strong></div>
          <div><div style={{ color: "var(--text-muted)", fontSize: "11px" }}>Net Consumed</div><strong style={{ color: "#059669" }}>{reconciliation.netConsumed} {reconciliation.uom}</strong></div>
          <div><div style={{ color: "var(--text-muted)", fontSize: "11px" }}>Current Balance</div><strong>{reconciliation.currentQuantity} {reconciliation.uom}</strong></div>
        </div>
      )}
    </Card>
  );
}
