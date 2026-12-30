import React, { useState, useEffect, useCallback } from "react";
import { QrCode, ArrowRight, RotateCcw, CheckCircle2, AlertCircle } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { useApp } from "../../../context/AppContext";
import warehouseService from "../../../services/warehouseService";

function generateScanId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `SCAN-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  }
  return `SCAN-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function BarcodeTransferPanel({ onTransferComplete }) {
  const { addToast } = useApp();
  const [bins, setBins] = useState([]);
  const [lots, setLots] = useState([]);
  const [form, setForm] = useState({
    barcode: "",
    sourceBinCode: "",
    destinationBinCode: "",
    quantity: "",
  });
  // One scanId per scan; reused on retry so stock moves only once
  const [scanId, setScanId] = useState(() => generateScanId());
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState(null);

  const loadContext = useCallback(async () => {
    try {
      const [binsRes, lotsRes] = await Promise.all([
        warehouseService.getBins().catch(() => null),
        warehouseService.getLots().catch(() => null),
      ]);
      const binList = Array.isArray(binsRes?.data) ? binsRes.data : (Array.isArray(binsRes) ? binsRes : []);
      const lotList = Array.isArray(lotsRes?.data) ? lotsRes.data : (Array.isArray(lotsRes) ? lotsRes : []);
      setBins(binList);
      setLots(lotList);
    } catch {
      // keep existing state
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrorMsg("");
  };

  const handleNewScan = () => {
    setScanId(generateScanId());
    setResult(null);
    setErrorMsg("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.barcode.trim() || !form.sourceBinCode.trim() || !form.destinationBinCode.trim()) {
      setErrorMsg("Barcode, source bin, and destination bin are required.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const payload = {
        barcode: form.barcode.trim(),
        sourceBinCode: form.sourceBinCode.trim(),
        destinationBinCode: form.destinationBinCode.trim(),
        scanId,
        ...(form.quantity !== "" ? { quantity: Number(form.quantity) } : {}),
      };
      const res = await warehouseService.executeBarcodeTransfer(payload);
      const data = res?.data || res;

      // Refresh lots to read updated source and destination balances
      const lotsRes = await warehouseService.getLots().catch(() => null);
      const updatedLots = Array.isArray(lotsRes?.data) ? lotsRes.data : (Array.isArray(lotsRes) ? lotsRes : []);
      setLots(updatedLots);

      const srcLot = updatedLots.find((l) => l.lotNumber === data.sourceLotNumber);
      const dstLot = updatedLots.find((l) => l.lotNumber === data.destinationLotNumber);

      setResult({
        ...data,
        scanIdUsed: scanId,
        sourceRemaining: srcLot ? `${Number(srcLot.currentQuantity || 0)} ${srcLot.uom || ""}` : "0",
        destinationBalance: dstLot ? `${Number(dstLot.currentQuantity || 0)} ${dstLot.uom || ""}` : `${data.quantityTransferred}`,
      });
      addToast(`Transferred ${data.quantityTransferred} from ${data.sourceBin} to ${data.destinationBin}.`, "success");
      // Generate a fresh scanId only after a successful transfer
      setScanId(generateScanId());
      if (typeof onTransferComplete === "function") onTransferComplete();
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Barcode transfer failed.";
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
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
            <QrCode size={20} color="#C89547" />
            Barcode Bin-to-Bin Transfer (R15)
          </h2>
          <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
            Active Scan ID: <code>{scanId}</code> (reused on retry so stock moves once)
          </p>
        </div>
        <Button type="button" variant="ghost" icon={RotateCcw} onClick={handleNewScan}>
          New Scan ID
        </Button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", alignItems: "end" }}>
        <div>
          <label htmlFor="r15-barcode" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
            Lot Barcode *
          </label>
          <input
            id="r15-barcode"
            list="r15-lot-options"
            value={form.barcode}
            onChange={(e) => handleFieldChange("barcode", e.target.value)}
            placeholder="Scan or enter lot number"
            style={{ width: "100%", padding: "9px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            required
          />
          <datalist id="r15-lot-options">
            {lots.map((l) => (
              <option key={l.id || l.lotNumber} value={l.lotNumber}>
                {l.lotNumber} ({Number(l.currentQuantity || 0)} {l.uom})
              </option>
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="r15-src-bin" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
            Source Bin *
          </label>
          <input
            id="r15-src-bin"
            list="r15-bin-options"
            value={form.sourceBinCode}
            onChange={(e) => handleFieldChange("sourceBinCode", e.target.value)}
            placeholder="e.g. CHILL-A1"
            style={{ width: "100%", padding: "9px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            required
          />
        </div>

        <div>
          <label htmlFor="r15-dst-bin" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
            Destination Bin *
          </label>
          <input
            id="r15-dst-bin"
            list="r15-bin-options"
            value={form.destinationBinCode}
            onChange={(e) => handleFieldChange("destinationBinCode", e.target.value)}
            placeholder="e.g. STAGING-01"
            style={{ width: "100%", padding: "9px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
            required
          />
          <datalist id="r15-bin-options">
            {bins.map((b) => (
              <option key={b.id || b.binCode} value={b.binCode}>{b.binCode} ({b.zone || "BIN"})</option>
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="r15-qty" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
            Quantity (optional = full available)
          </label>
          <input
            id="r15-qty"
            type="number"
            min="0.0001"
            step="any"
            value={form.quantity}
            onChange={(e) => handleFieldChange("quantity", e.target.value)}
            placeholder="Full unreserved"
            style={{ width: "100%", padding: "9px 10px", borderRadius: "6px", border: "1px solid var(--border-color, #D1C7BD)" }}
          />
        </div>

        <Button type="submit" variant="primary" icon={ArrowRight} disabled={submitting}>
          {submitting ? "Transferring..." : "Execute Transfer"}
        </Button>
      </form>

      {errorMsg && (
        <div role="alert" style={{ padding: "10px 12px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && (
        <div role="status" style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "#ECFDF5", border: "1px solid #A7F3D0", fontSize: "13px", color: "#065F46", display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 700 }}>
            <CheckCircle2 size={16} /> Transfer Posted ({result.scanIdUsed})
          </span>
          <span>Source ({result.sourceBin} / {result.sourceLotNumber}): <strong>{result.isPartialTransfer ? result.sourceRemaining : "0 (moved)"}</strong></span>
          <span>Destination ({result.destinationBin} / {result.destinationLotNumber}): <strong>{result.destinationBalance}</strong></span>
        </div>
      )}
    </Card>
  );
}
