import React, { useState, useEffect } from "react";
import {
  FileCheck,
  ShieldCheck,
  Lock,
  RefreshCw,
  X
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import qualityService from "../../services/qualityService";

export function QAReleasePage() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const navigate = useNavigate();

  const signedInName =
    currentRole?.user?.name ||
    currentRole?.user?.email ||
    currentRole?.label ||
    "";

  const [releaseQueue, setReleaseQueue] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedLotForSignoff, setSelectedLotForSignoff] = useState(null);
  const [dossier, setDossier] = useState(null);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [disposition, setDisposition] = useState("RELEASED");
  const [signaturePin, setSignaturePin] = useState("");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchQueue = async () => {
    setIsLoading(true);
    try {
      const res = await qualityService.getReleaseQueue();
      const data = Array.isArray(res) ? res : (res?.data?.data ?? res?.data ?? []);
      setReleaseQueue(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn("Release queue fetch:", err.message);
      setReleaseQueue([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const openSignoffModal = async (lot) => {
    setSelectedLotForSignoff(lot);
    setDossier(null);
    setDisposition("RELEASED");
    setSignaturePin("");
    setComments("");
    setLoadingDossier(true);
    try {
      const res = await qualityService.getReleaseDossier(lot.batchNumber || lot.dbId);
      const data = res?.data?.data ?? res?.data ?? res;
      if (data && typeof data === "object") {
        setDossier(data);
      }
    } catch (err) {
      console.warn("Could not load dossier details:", err.message);
    } finally {
      setLoadingDossier(false);
    }
  };

  const handleSignoff = async (e) => {
    e.preventDefault();
    if (!selectedLotForSignoff) return;

    const cleanPin = String(signaturePin || "").trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      addToast("Please enter your 4-6 digit electronic signature PIN.", "warning");
      return;
    }

    setSubmitting(true);
    try {
      await qualityService.authorizeRelease({
        batchId: selectedLotForSignoff.dbId || selectedLotForSignoff.batchNumber,
        disposition,
        signaturePin: cleanPin,
        comments: comments.trim() || undefined,
      });
      addToast(
        `Batch ${selectedLotForSignoff.batchNumber} disposition "${disposition}" e-signed by ${signedInName}.`,
        "success"
      );
      setSelectedLotForSignoff(null);
      setSignaturePin("");
      setComments("");
      await fetchQueue();
    } catch (err) {
      const msg = err?.data?.error?.message || err?.message || "Release authorization failed.";
      addToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              QA Batch Release &amp; Certificate of Analysis (CoA)
            </h1>
            <Badge variant="emerald">21 CFR Part 11 Compliant</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Digital batch disposition, CCP &amp; hold verification, and electronic signature sign-off for completed and QA Pending batches.
          </p>
        </div>

        <Button variant="outline" size="sm" icon={RefreshCw} onClick={fetchQueue} disabled={isLoading}>
          {isLoading ? "Refreshing..." : "Refresh Queue"}
        </Button>
      </div>

      {/* Release Queue Table */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>
            QA Batch Release Sign-Off Queue ({releaseQueue.length})
          </h3>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Release Ref</th>
                <th>Batch #</th>
                <th>Product SKU</th>
                <th>Batch Qty</th>
                <th>CCP Status</th>
                <th>Pre-Op / Allergen</th>
                <th>Holds &amp; Deviations</th>
                <th>Batch Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {releaseQueue.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "32px 16px", color: "var(--text-secondary)" }}>
                    {isLoading
                      ? "Loading QA release candidates..."
                      : "No batches pending QA release. Completed or 'QA Pending' production batches appear here once ready for QA disposition."}
                  </td>
                </tr>
              ) : (
                releaseQueue.map((r) => {
                  const batchStatus = r.batchStatus || r.status || "QA Pending";
                  const normalizedStatus = String(r.releaseStatus || "Pending Release").toUpperCase();
                  const isPending = normalizedStatus !== "RELEASED" && normalizedStatus !== "SHIPPED READY";
                  const unitsNum = Number(r.units ?? r.actualVolume ?? 0);

                  return (
                    <tr key={r.dbId || r.id || r.batchNumber}>
                      <td>
                        <span style={{ fontWeight: 700, color: "#0284C7", fontFamily: "var(--font-mono)" }}>
                          {r.requestId || r.id}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                          {r.batchNumber || r.batch}
                        </div>
                        {r.lineName && (
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{r.lineName}</div>
                        )}
                      </td>
                      <td>
                        <span style={{ color: "var(--text-primary)", fontSize: "12.5px", fontWeight: 600 }}>
                          {r.skuName || r.productName || "—"}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                          {unitsNum.toLocaleString()} {r.uom || "Units"}
                        </span>
                      </td>
                      <td>
                        <Badge variant={r.ccpStatus === "IN SPEC" ? "emerald" : r.ccpStatus === "CCP FAILURE" ? "rose" : "amber"}>
                          {r.ccpStatus || "NO CCP CHECKS"}
                        </Badge>
                      </td>
                      <td>
                        <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          Pre-Op: <strong>{r.preopCheck || "Not recorded"}</strong>
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          Allergen: {r.allergenStatus || "Not recorded"}
                        </div>
                      </td>
                      <td>
                        <span style={{ fontSize: "12px", fontWeight: 700, color: (r.openHoldsCount || 0) + (r.openDeviationsCount || 0) > 0 ? "#DC2626" : "#059669" }}>
                          {r.openDeviations || "0 Open"}
                        </span>
                      </td>
                      <td>
                        <Badge variant="amber">{batchStatus}</Badge>
                      </td>
                      <td>
                        {isPending ? (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={ShieldCheck}
                            onClick={() => openSignoffModal(r)}
                          >
                            Sign Off
                          </Button>
                        ) : (
                          <span style={{ fontSize: "11px", color: "#10B981", fontWeight: 700 }}>● Released</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ELECTRONIC SIGNOFF MODAL */}
      {selectedLotForSignoff && (
        <div className="modal-backdrop">
          <div role="dialog" aria-modal="true" aria-labelledby="qa-release-modal-title" className="modal-content" style={{ maxWidth: "560px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 id="qa-release-modal-title" style={{ fontSize: "18px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Authorize QA Batch Release
                </h2>
                <div style={{ fontSize: "12px", color: "#B27E33", fontWeight: 700, marginTop: "2px" }}>
                  Batch: {selectedLotForSignoff.batchNumber} — {selectedLotForSignoff.skuName || selectedLotForSignoff.productName || "Product"}
                </div>
              </div>
              <button type="button" aria-label="Close" onClick={() => setSelectedLotForSignoff(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSignoff} style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "13px" }}>
              <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
                  {loadingDossier ? "Loading Batch Quality Evidence..." : "Batch Quality Evidence (Live DB):"}
                </div>
                <ul style={{ paddingLeft: "18px", margin: 0, display: "flex", flexDirection: "column", gap: "4px", color: "var(--text-secondary)", fontSize: "12px" }}>
                  <li>Line: <strong>{dossier?.line || selectedLotForSignoff.lineName || "—"}</strong></li>
                  <li>CCP Checks: <strong>{dossier?.ccpTemp || selectedLotForSignoff.ccpStatus || "Not recorded"}</strong></li>
                  <li>Pre-Op Clearance: <strong>{dossier?.preOp || selectedLotForSignoff.preopCheck || "Not recorded"}</strong></li>
                  <li>Allergen Verification: <strong>{dossier?.allergen || selectedLotForSignoff.allergenStatus || "Not recorded"}</strong></li>
                  <li>Open Holds / Deviations: <strong>{dossier?.deviations || selectedLotForSignoff.openDeviations || "None"}</strong></li>
                </ul>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label htmlFor="qa-rel-signer" style={{ display: "block", fontSize: "11.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "4px", textTransform: "uppercase" }}>
                    Authenticated QA Signer (Read-Only)
                  </label>
                  <input
                    id="qa-rel-signer"
                    type="text"
                    value={signedInName || "Authenticated User"}
                    readOnly
                    disabled
                    className="form-input"
                    style={{ width: "100%", cursor: "not-allowed", opacity: 0.85 }}
                  />
                </div>
                <div>
                  <label htmlFor="qa-rel-disposition" style={{ display: "block", fontSize: "11.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "4px", textTransform: "uppercase" }}>
                    QA Disposition
                  </label>
                  <select
                    id="qa-rel-disposition"
                    value={disposition}
                    onChange={(e) => setDisposition(e.target.value)}
                    className="form-input"
                    style={{ width: "100%" }}
                  >
                    <option value="RELEASED">RELEASED (Approve for Shipment)</option>
                    <option value="REWORK">REWORK (Hold for Rework)</option>
                    <option value="QUARANTINED">QUARANTINED (Active Hold)</option>
                    <option value="REJECTED">REJECTED (Scrap)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="qa-rel-pin" style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "4px", textTransform: "uppercase" }}>
                  <Lock size={12} color="#B27E33" aria-hidden="true" /> E-Signature PIN (4–6 Digits) *
                </label>
                <input
                  id="qa-rel-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  aria-required="true"
                  placeholder="Enter your PIN"
                  value={signaturePin}
                  onChange={(e) => setSignaturePin(e.target.value.replace(/\D/g, ""))}
                  className="form-input"
                  style={{ width: "100%" }}
                />
              </div>

              <div>
                <label htmlFor="qa-rel-comments" style={{ display: "block", fontSize: "11.5px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "4px", textTransform: "uppercase" }}>
                  Release Comments / Deviation Review Notes
                </label>
                <textarea
                  id="qa-rel-comments"
                  rows={2}
                  placeholder="Document QA review comments (required if batch had prior CCP deviations)..."
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  className="form-input"
                  style={{ width: "100%", resize: "vertical" }}
                />
              </div>

              <div style={{ fontSize: "11px", color: "var(--text-muted)", lineHeight: 1.4 }}>
                By clicking Authorize, you legally certify that this manufacturing lot complies with 21 CFR Part 11 and HACCP standards. Need to configure your PIN? Visit{" "}
                <button
                  type="button"
                  onClick={() => { setSelectedLotForSignoff(null); navigate("/quality/profile"); }}
                  style={{ background: "none", border: "none", padding: 0, color: "#B27E33", fontWeight: 700, cursor: "pointer", textDecoration: "underline", fontSize: "11px" }}
                >
                  Quality Profile
                </button>.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
                <Button type="button" variant="secondary" onClick={() => setSelectedLotForSignoff(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" icon={FileCheck} disabled={submitting}>
                  {submitting ? "Signing..." : "Sign & Authorize"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
