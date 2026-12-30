import React, { useState, useEffect, useCallback } from "react";
import { CheckCircle2, XCircle, FilePlus2, RefreshCw, AlertCircle } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import planningService from "../../services/planningService";
import warehouseService from "../../services/warehouseService";

const APPROVER_ROLES = new Set([
  "planner",
  "plant_manager",
  "warehouse",
  "admin",
  "company_admin",
  "system_admin",
  "super_admin",
  "master_admin",
]);

const PO_CREATOR_ROLES = new Set([
  "warehouse",
  "planner",
  "plant_manager",
  "admin",
  "company_admin",
  "system_admin",
  "super_admin",
  "master_admin",
]);

function extractError(err, fallback) {
  const data = err?.response?.data || err?.data;
  return (
    data?.error?.message ||
    data?.message ||
    (typeof data?.error === "string" ? data.error : null) ||
    err?.message ||
    fallback
  );
}

export function RequisitionsPanel({ suppliers = [], onPoCreated }) {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const roleCode = String(currentRole?.id || "").toLowerCase();
  const currentUserId = currentRole?.user?.id || currentRole?.user?.userId || "";

  const canApprove = APPROVER_ROLES.has(roleCode);
  const canCreatePo = PO_CREATOR_ROLES.has(roleCode);

  const [requisitions, setRequisitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState(null);

  // Reject Modal
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");

  // Convert to PO Modal
  const [convertTarget, setConvertTarget] = useState(null);
  const [poForm, setPoForm] = useState({
    supplierName: "",
    unitPrice: "",
    orderedQty: "",
    deliveryDueDate: "",
  });
  const [convertError, setConvertError] = useState("");
  const [isConverting, setIsConverting] = useState(false);

  const loadRequisitions = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await planningService.getPurchaseRequisitions();
      setRequisitions(Array.isArray(list) ? list : []);
    } catch (err) {
      setLoadError(extractError(err, "Failed to load purchase requisitions."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequisitions();
  }, [loadRequisitions]);

  const handleApprove = async (req) => {
    setBusyId(req.id);
    try {
      await planningService.approvePurchaseRequisition(req.id);
      addToast(`Requisition ${req.reqNumber} approved.`, "success");
      await loadRequisitions();
    } catch (err) {
      addToast(extractError(err, "Failed to approve requisition."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const openRejectModal = (req) => {
    setRejectTarget(req);
    setRejectReason("");
    setRejectError("");
  };

  const closeRejectModal = () => {
    setRejectTarget(null);
    setRejectReason("");
    setRejectError("");
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError("Rejection reason is required.");
      return;
    }
    setBusyId(rejectTarget.id);
    setRejectError("");
    try {
      await planningService.rejectPurchaseRequisition(rejectTarget.id, rejectReason.trim());
      addToast(`Requisition ${rejectTarget.reqNumber} rejected.`, "success");
      closeRejectModal();
      await loadRequisitions();
    } catch (err) {
      const msg = extractError(err, "Failed to reject requisition.");
      setRejectError(msg);
      addToast(msg, "error");
    } finally {
      setBusyId(null);
    }
  };

  const openConvertModal = (req) => {
    const initialSupplier =
      req.suggestedVendor ||
      req.vendorName ||
      (suppliers.length > 0 ? suppliers[0].name : "");
    setConvertTarget(req);
    setPoForm({
      supplierName: initialSupplier,
      unitPrice: req.unitPrice ? String(req.unitPrice) : "",
      orderedQty: req.quantity ? String(req.quantity) : "",
      deliveryDueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    setConvertError("");
  };

  const closeConvertModal = () => {
    setConvertTarget(null);
    setConvertError("");
  };

  const handleConfirmConvert = async (e) => {
    e.preventDefault();
    if (!convertTarget) return;

    const sup = String(poForm.supplierName || "").trim();
    const price = Number(poForm.unitPrice);
    const qty = Number(poForm.orderedQty);

    if (!sup || sup.toLowerCase() === "approved supplier") {
      setConvertError("Please select or enter a real supplier.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setConvertError("Unit price must be greater than zero.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setConvertError("Ordered quantity must be greater than zero.");
      return;
    }

    setIsConverting(true);
    setConvertError("");
    try {
      const res = await warehouseService.convertRequisitionToPo(convertTarget.id, {
        supplierName: sup,
        unitPrice: price,
        orderedQty: qty,
        deliveryDueDate: poForm.deliveryDueDate || undefined,
      });
      const createdPo = res?.data || res;
      addToast(`Purchase Order ${createdPo?.poNumber || ""} created from ${convertTarget.reqNumber}.`, "success");
      closeConvertModal();
      await loadRequisitions();
      if (typeof onPoCreated === "function") onPoCreated(createdPo);
    } catch (err) {
      const msg = extractError(err, "Failed to convert requisition to Purchase Order.");
      setConvertError(msg);
      addToast(msg, "error");
    } finally {
      setIsConverting(false);
    }
  };

  const statusBadge = (status) => {
    const s = String(status || "PENDING_APPROVAL").toUpperCase();
    if (s === "APPROVED") return <Badge variant="emerald">APPROVED</Badge>;
    if (s === "PO_CREATED" || s === "CONVERTED") return <Badge variant="blue">PO CREATED</Badge>;
    if (s === "REJECTED") return <Badge variant="danger">REJECTED</Badge>;
    return <Badge variant="warning">PENDING APPROVAL</Badge>;
  };

  return (
    <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--text-primary)" }}>
            Purchase Requisitions (R12 Approval & PO Conversion)
          </h2>
          <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "var(--text-secondary)" }}>
            Requisitions require approval by a different authorized user before converting to a Purchase Order.
          </p>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={loadRequisitions} disabled={loading}>
          {loading ? "Loading..." : "Refresh PRs"}
        </Button>
      </div>

      {loadError && (
        <div role="alert" style={{ padding: "12px", borderRadius: "8px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px" }}>
          <AlertCircle size={16} />
          <span>{loadError}</span>
        </div>
      )}

      {!loading && requisitions.length === 0 && !loadError ? (
        <div style={{ padding: "24px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
          No purchase requisitions found.
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-color, #E5E7EB)", textAlign: "left", color: "var(--text-secondary)" }}>
                <th style={{ padding: "10px 8px" }}>Req #</th>
                <th style={{ padding: "10px 8px" }}>Material / SKU</th>
                <th style={{ padding: "10px 8px" }}>Qty</th>
                <th style={{ padding: "10px 8px" }}>Suggested Supplier</th>
                <th style={{ padding: "10px 8px" }}>Status</th>
                <th style={{ padding: "10px 8px", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requisitions.map((req) => {
                const st = String(req.status || "PENDING_APPROVAL").toUpperCase();
                const isSelf = Boolean(currentUserId && req.createdBy && String(req.createdBy) === String(currentUserId));
                return (
                  <tr key={req.id} style={{ borderBottom: "1px solid var(--border-subtle, #F3F4F6)" }}>
                    <td style={{ padding: "10px 8px", fontWeight: 700 }}>{req.reqNumber}</td>
                    <td style={{ padding: "10px 8px" }}>
                      {req.materialName || req.skuCode || "Material"}
                      {req.skuCode ? <span style={{ color: "var(--text-muted)", marginLeft: "6px" }}>({req.skuCode})</span> : null}
                    </td>
                    <td style={{ padding: "10px 8px" }}>{Number(req.quantity || 0)} {req.uom}</td>
                    <td style={{ padding: "10px 8px" }}>{req.suggestedVendor || req.vendorName || "—"}</td>
                    <td style={{ padding: "10px 8px" }}>{statusBadge(st)}</td>
                    <td style={{ padding: "10px 8px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        {st === "PENDING_APPROVAL" && canApprove && (
                          <>
                            <Button
                              variant="primary"
                              icon={CheckCircle2}
                              disabled={busyId === req.id || isSelf}
                              title={isSelf ? "You cannot approve your own requisition" : "Approve requisition"}
                              onClick={() => handleApprove(req)}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="ghost"
                              icon={XCircle}
                              disabled={busyId === req.id}
                              onClick={() => openRejectModal(req)}
                            >
                              Reject
                            </Button>
                          </>
                        )}
                        {canCreatePo && (st === "APPROVED" || st === "PO_CREATED") && (
                          <Button
                            variant={st === "APPROVED" ? "primary" : "secondary"}
                            icon={FilePlus2}
                            onClick={() => openConvertModal(req)}
                          >
                            {st === "PO_CREATED" ? "Convert Again (Test 409)" : "Create PO"}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={closeRejectModal}
        title={`Reject Requisition ${rejectTarget?.reqNumber || ""}`}
        maxWidth="460px"
      >
        <form onSubmit={handleConfirmReject} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label htmlFor="pr-reject-reason" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
              Rejection Reason *
            </label>
            <textarea
              id="pr-reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
              required
            />
          </div>
          {rejectError && (
            <div role="alert" style={{ color: "#B91C1C", fontSize: "12px", fontWeight: 600 }}>{rejectError}</div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button type="button" variant="ghost" onClick={closeRejectModal}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busyId === rejectTarget?.id}>Confirm Reject</Button>
          </div>
        </form>
      </Modal>

      {/* Convert to PO Modal */}
      <Modal
        isOpen={Boolean(convertTarget)}
        onClose={closeConvertModal}
        title={`Create Purchase Order from ${convertTarget?.reqNumber || ""}`}
        maxWidth="500px"
      >
        <form onSubmit={handleConfirmConvert} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label htmlFor="pr-po-supplier" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
              Supplier *
            </label>
            {suppliers.length > 0 ? (
              <select
                id="pr-po-supplier"
                value={poForm.supplierName}
                onChange={(e) => setPoForm({ ...poForm, supplierName: e.target.value })}
                style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
                required
              >
                <option value="">Select approved supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id || s.name} value={s.name}>{s.name} ({s.supplierCode || "SUP"})</option>
                ))}
              </select>
            ) : (
              <input
                id="pr-po-supplier"
                type="text"
                value={poForm.supplierName}
                onChange={(e) => setPoForm({ ...poForm, supplierName: e.target.value })}
                placeholder="e.g. Midwest Box Co"
                style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
                required
              />
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <label htmlFor="pr-po-qty" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
                Ordered Quantity ({convertTarget?.uom || "Units"}) *
              </label>
              <input
                id="pr-po-qty"
                type="number"
                min="0.0001"
                step="any"
                value={poForm.orderedQty}
                onChange={(e) => setPoForm({ ...poForm, orderedQty: e.target.value })}
                style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
                required
              />
            </div>

            <div>
              <label htmlFor="pr-po-price" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
                Unit Price (USD) *
              </label>
              <input
                id="pr-po-price"
                type="number"
                min="0.01"
                step="0.01"
                value={poForm.unitPrice}
                onChange={(e) => setPoForm({ ...poForm, unitPrice: e.target.value })}
                style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="pr-po-due" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
              Delivery Due Date
            </label>
            <input
              id="pr-po-due"
              type="date"
              value={poForm.deliveryDueDate}
              onChange={(e) => setPoForm({ ...poForm, deliveryDueDate: e.target.value })}
              style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            />
          </div>

          {convertError && (
            <div role="alert" style={{ padding: "10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px", fontWeight: 600 }}>
              {convertError}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button type="button" variant="ghost" onClick={closeConvertModal}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isConverting}>
              {isConverting ? "Creating PO..." : "Create Purchase Order"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
