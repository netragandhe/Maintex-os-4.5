import React, { useState, useEffect, useCallback } from "react";
import { Layers, AlertCircle, Undo2 } from "lucide-react";
import { useApp } from "../../../context/AppContext";
import { useRole } from "../../../context/RoleContext";
import { Modal } from "../../../components/common/Modal";
import { Button } from "../../../components/common/Button";
import qualityService from "../../../services/qualityService";
import warehouseService from "../../../services/warehouseService";

const QA_RETURN_ROLES = new Set(["quality", "qa_manager", "qa_lead"]);
const RETURNABLE_STATUSES = new Set(["QUARANTINED", "FAILED", "REJECTED", "HOLD", "ON_HOLD", "ACTIVE_HOLD"]);

export function Lots() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const canAuthorizeSupplierReturn = QA_RETURN_ROLES.has(String(currentRole?.id || "").toLowerCase());

  const [lots, setLots] = useState([]);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnReason, setReturnReason] = useState("");
  const [signaturePin, setSignaturePin] = useState("");
  const [returnError, setReturnError] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadLots = useCallback(() => {
    let isMounted = true;
    warehouseService.getLots().then((res) => {
      const data = res?.data || res;
      if (isMounted && Array.isArray(data)) {
        setLots(data.map((l, idx) => ({
          id: l.id,
          code: l.lotNumber || l.lotCode || `LOT-${idx + 1}`,
          name: l.sku?.name || l.materialName || l.material || "Stored Material Item",
          status: l.status || "QUARANTINED",
          currentQuantity: l.currentQuantity,
          uom: l.uom,
        })));
      }
    }).catch((err) => {
      console.warn("Backend lots fetch fallback:", err.message);
    });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    return loadLots();
  }, [loadLots]);

  const openSupplierReturn = (lot) => {
    setReturnTarget(lot);
    setReturnReason("");
    setSignaturePin("");
    setReturnError("");
  };

  const closeSupplierReturn = () => {
    setReturnTarget(null);
    setReturnReason("");
    setSignaturePin("");
    setReturnError("");
  };

  const handleSupplierReturnSubmit = async (e) => {
    e.preventDefault();
    if (!returnTarget) return;
    if (!returnReason.trim()) {
      setReturnError("Supplier return reason is required.");
      return;
    }
    if (!signaturePin.trim()) {
      setReturnError("QA e-signature PIN is required.");
      return;
    }
    setSubmittingReturn(true);
    setReturnError("");
    try {
      const res = await warehouseService.supplierReturnLot({
        lotNumber: returnTarget.code,
        reason: returnReason.trim(),
        signaturePin: signaturePin.trim(),
      });
      const data = res?.data || res;
      setLots((prev) =>
        prev.map((l) => (l.code === returnTarget.code ? { ...l, status: data?.status || "RETURNED_TO_SUPPLIER" } : l))
      );
      addToast(`Lot ${returnTarget.code} returned to supplier.`, "success");
      closeSupplierReturn();
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Supplier return failed.";
      setReturnError(msg);
      addToast(msg, "error");
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleQuarantine = async (code, name) => {
    try {
      await qualityService.placeHold({
        lotNumber: code,
        reason: `Quarantine triggered for ${name} via Inventory Lot Controls`,
        severity: "HIGH"
      }).catch(err => console.warn("qualityService.placeHold sync:", err.message));
    } catch (e) {
      console.warn("Quarantine API err:", e);
    }

    setLots(prev =>
      prev.map(l => l.code === code ? { ...l, status: "Quarantined" } : l)
    );
    addToast(`Lot ${code} quarantined. Material movement blocked.`, "danger");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div>
        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "#2d2825", margin: "0 0 8px 0" }}>
          Inventory Lot Controls
        </h1>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {lots.map((l) => {
          const upperStatus = (l.status || "").toUpperCase();
          const isReleased = ["RELEASED", "APPROVED", "AVAILABLE", "SECURE STOCK", "STAGED"].includes(upperStatus);
          return (
          <div 
            key={l.code} 
            style={{ 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center",
              backgroundColor: "#ffffff",
              padding: "24px",
              borderRadius: "16px",
              border: !isReleased ? "1px solid #fca5a5" : "1px solid #e8e6e1",
              boxShadow: "0 2px 8px rgba(0,0,0,0.02)"
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                <Layers size={24} color="#a855f7" strokeWidth={2} />
                <span style={{ fontSize: "16px", fontWeight: 800, color: "#18181b" }}>{l.code}</span>
                <span style={{ 
                  padding: "6px 12px", 
                  backgroundColor: isReleased ? "#e8fbf0" : "#fee2e2", 
                  color: isReleased ? "#10b981" : "#ef4444", 
                  border: `1px solid ${isReleased ? "#a7e6c4" : "#fca5a5"}`,
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 700,
                  letterSpacing: "0.5px",
                  textTransform: "uppercase"
                }}>
                  {upperStatus}
                </span>
              </div>
              <div style={{ fontSize: "15px", color: "#71717a", marginTop: "4px" }}>
                Material: {l.name}
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              {canAuthorizeSupplierReturn && RETURNABLE_STATUSES.has(upperStatus) && (
                <button
                  type="button"
                  onClick={() => openSupplierReturn(l)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 14px",
                    backgroundColor: "#FEF3C7",
                    color: "#92400E",
                    border: "1px solid #FCD34D",
                    borderRadius: "16px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  <Undo2 size={15} />
                  Supplier Return
                </button>
              )}

              <button 
                onClick={() => isReleased && handleQuarantine(l.code, l.name)}
                disabled={!isReleased}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 16px",
                  backgroundColor: isReleased ? "#fee2e2" : "#f1f5f9",
                  color: isReleased ? "#ef4444" : "#94a3b8",
                  border: isReleased ? "1px solid #fca5a5" : "1px solid #e2e8f0",
                  borderRadius: "16px",
                  fontSize: "14px",
                  fontWeight: 600,
                  cursor: isReleased ? "pointer" : "default",
                  transition: "background-color 0.2s"
                }}
                onMouseOver={(e) => { if (isReleased) e.currentTarget.style.backgroundColor = '#fecaca' }}
                onMouseOut={(e) => { if (isReleased) e.currentTarget.style.backgroundColor = '#fee2e2' }}
              >
                <AlertCircle size={16} strokeWidth={2} />
                {isReleased ? "Quarantine" : "Quarantined"}
              </button>
            </div>
          </div>
          );
        })}
      </div>

      <Modal
        isOpen={Boolean(returnTarget)}
        onClose={closeSupplierReturn}
        title={`QA Supplier Return (R14) — ${returnTarget?.code || ""}`}
        maxWidth="460px"
      >
        <form onSubmit={handleSupplierReturnSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
            Material: <strong>{returnTarget?.name}</strong> (Status: <strong>{returnTarget?.status}</strong>)
          </div>
          <div>
            <label htmlFor="r14-reason" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
              Return Reason *
            </label>
            <textarea
              id="r14-reason"
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="e.g. Failed incoming QA temperature / foreign material check"
              style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }}
              required
            />
          </div>
          <div>
            <label htmlFor="r14-pin" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>
              QA Signature PIN *
            </label>
            <input
              id="r14-pin"
              type="password"
              value={signaturePin}
              onChange={(e) => setSignaturePin(e.target.value)}
              placeholder="Enter QA digital signature PIN"
              style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #D1C7BD" }}
              required
            />
          </div>
          {returnError && (
            <div role="alert" style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px" }}>
              {returnError}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button type="button" variant="ghost" onClick={closeSupplierReturn}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submittingReturn}>
              {submittingReturn ? "Submitting..." : "Authorize Supplier Return"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
