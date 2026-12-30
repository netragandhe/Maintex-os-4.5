import React, { useState, useEffect, useRef } from "react";
import { QrCode, Camera, ShieldCheck, AlertCircle, Scan, Sparkles, Keyboard, CheckCircle2, Link, Send, Video, VideoOff } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function BarcodeScan() {
  const { addToast } = useApp();
  const [manualCode, setManualCode] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [attachingLot, setAttachingLot] = useState(false);
  const [scannerReady, setScannerReady] = useState(true);
  const [scannerStatus, setScannerStatus] = useState("READY");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const scannerRef = useRef(null);
  const lastScannedRef = useRef("");

  const [isAttachModalOpen, setIsAttachModalOpen] = useState(false);
  const [activeBatchId, setActiveBatchId] = useState("BAT-2026-001 (Smoked Bacon Run - Line 1)");

  const detectCodeType = (code) => {
    const upper = String(code || "").toUpperCase();
    if (upper.startsWith("PAL")) return "pallet";
    if (upper.startsWith("FM-") || upper.startsWith("AST-")) return "asset";
    return "lot";
  };

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch (err) {
        console.warn("[BarcodeScan] Error stopping camera:", err?.message || err);
      }
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    const startScanner = async () => {
      setCameraError(null);
      try {
        const html5QrCode = new Html5Qrcode("qr-reader-container");
        scannerRef.current = html5QrCode;

        const config = { fps: 10, qrbox: { width: 220, height: 220 } };
        const onScanSuccess = async (decodedText) => {
          if (cancelled || !decodedText || decodedText === lastScannedRef.current) return;
          lastScannedRef.current = decodedText;
          setTimeout(() => {
            lastScannedRef.current = "";
          }, 2500);

          await stopCamera();
          await simulateScan(decodedText, detectCodeType(decodedText));
        };

        try {
          await html5QrCode.start({ facingMode: "environment" }, config, onScanSuccess, () => {});
        } catch {
          const cameras = await Html5Qrcode.getCameras();
          if (!cameras || cameras.length === 0) {
            throw new Error("No camera device found on this system.");
          }
          await html5QrCode.start(cameras[0].id, config, onScanSuccess, () => {});
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err?.message || "Camera access denied or unavailable.";
          setCameraError(msg);
          setCameraActive(false);
          addToast(`Camera error: ${msg}`, "error");
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (scannerRef.current) {
        const inst = scannerRef.current;
        scannerRef.current = null;
        if (inst.isScanning) {
          inst.stop().then(() => inst.clear()).catch(() => {});
        }
      }
    };
  }, [cameraActive]);

  // Fetch scanner status on mount
  useEffect(() => {
    dashboardService.getBarcodeScanStatus()
      .then((data) => {
        if (data?.status) setScannerStatus(data.status);
        if (typeof data?.cameraReady === "boolean") setScannerReady(data.cameraReady);
      })
      .catch((err) => console.warn("[BarcodeScan] Failed to fetch scan status:", err.message));
  }, []);

  // ─── Parse Barcode -> POST /api/v1/dashboards/operator/barcode-scan/parse
  const simulateScan = async (code, type, isDemo = false) => {
    setScanning(true);
    try {
      const res = await dashboardService.parseBarcode({ code, type, demo: isDemo });
      const details = res?.data || res;
      setScanResult(details);
      if (details?.scanOutcome === "UNKNOWN") {
        addToast(details?.statusMessage || `Code "${code}" not found.`, "warning");
      } else if (details?.scanOutcome === "HELD" || details?.scanOutcome === "EXPIRED") {
        addToast(details?.statusMessage || `Lot ${code} is ${details.scanOutcome} and cannot be used.`, "error");
      } else if (details?.demo) {
        addToast(`Demo simulation parsed (${code}) — does not change stock.`, "info");
      } else {
        addToast(`Verified barcode: ${code}`, "success");
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || `Failed to parse barcode: ${code}`, "error");
    } finally {
      setScanning(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await simulateScan(manualCode, "lot");
    setManualCode("");
  };

  // ─── Attach Lot -> POST /api/v1/dashboards/operator/barcode-scan/attach-lot
  const handleAttachLotSubmit = async (e) => {
    e.preventDefault();
    if (!scanResult?.id) {
      addToast("Scan a valid lot tag before attaching to a batch.", "warning");
      return;
    }
    setAttachingLot(true);
    try {
      const res = await dashboardService.attachLotToBatch({
        lotId: scanResult.id,
        batchId: activeBatchId
      });
      addToast(res?.message || `Lot Tag ${scanResult?.id} verified and attached to Active Batch ${activeBatchId}. Traceability record updated.`, "success");
      setIsAttachModalOpen(false);
    } catch (err) {
      addToast(`Failed to attach lot to batch: ${err.message}`, "error");
    } finally {
      setAttachingLot(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Barcode & QR Code Scanner (GS1-128 / Traceability)
          </h1>
        </div>

        {scanResult && scanResult.usable && !scanResult.demo && scanResult.type?.includes("Lot") && (
          <Button variant="success" icon={Link} onClick={() => setIsAttachModalOpen(true)}>
            Verify Lot & Attach to Batch
          </Button>
        )}
      </div>

      {/* 1. Scanner Viewfinder Card (Full Width) */}
      <Card
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          alignItems: "center",
          justifyContent: "center",
          padding: "36px 20px",
          backgroundColor: "#FFFFFF",
          border: "1px solid var(--border-subtle)",
          boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)",
          position: "relative",
          overflow: "hidden"
        }}
      >
        {cameraActive ? (
          <div
            id="qr-reader-container"
            style={{
              width: "100%",
              maxWidth: "360px",
              borderRadius: "12px",
              overflow: "hidden",
              border: "2px solid #C89547",
              backgroundColor: "#000000"
            }}
          />
        ) : (
          <div
            style={{
              width: "100%", maxWidth: "200px",
              height: "200px",
              border: "3px solid #C89547",
              borderRadius: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
              backgroundColor: "rgba(200, 149, 71, 0.06)",
              boxShadow: "0 0 20px rgba(200, 149, 71, 0.15)"
            }}
          >
            {scanning && (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  height: "3px",
                  backgroundColor: "#EF4444",
                  boxShadow: "0 0 12px #EF4444",
                  animation: "scanLine 2s linear infinite"
                }}
              />
            )}
            <Camera size={52} color="#C89547" />
          </div>
        )}

        <div style={{ textAlign: "center" }}>
          <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", display: "block" }}>
            {cameraActive
              ? "Live camera active. Hold barcode or QR code inside the frame."
              : scanning
                ? "Aligning laser scanner optical lens..."
                : scannerReady
                  ? "Camera ready. Click Start Live Camera or use manual/simulate scan."
                  : `Scanner status: ${scannerStatus}`}
          </span>
          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            Supports 1D Barcodes, DataMatrix, and GS1-128 QR Standards
          </span>
        </div>

        {cameraError && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 14px",
              borderRadius: "8px",
              backgroundColor: "rgba(239, 68, 68, 0.1)",
              border: "1px solid #EF4444",
              color: "#DC2626",
              fontSize: "12px",
              fontWeight: 600
            }}
          >
            <AlertCircle size={16} />
            <span>{cameraError}</span>
          </div>
        )}

        <Button
          variant={cameraActive ? "secondary" : "primary"}
          icon={cameraActive ? VideoOff : Video}
          onClick={() => (cameraActive ? stopCamera() : setCameraActive(true))}
        >
          {cameraActive ? "Stop Camera" : "Start Live Camera"}
        </Button>
      </Card>

      {/* 2. Quick Scan Actions Card (Full Width Stacked Below) */}
      <Card style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "20px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div style={{ width: "28px", height: "28px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
            <Sparkles size={16} />
          </div>
          <div>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Demo Quick Scan (Simulated — never changes stock)
            </h3>
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Demo preview only; use Manual Code Entry or Live Camera for real inventory lots
            </span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "10px" }}>
          <Button
            variant="secondary"
            icon={Scan}
            onClick={() => simulateScan("PAL-2026-990", "pallet", true)}
            style={{ justifyContent: "center", padding: "10px 14px", fontWeight: 700 }}
          >
            Demo: Finished Pallet Tag
          </Button>
          <Button
            variant="secondary"
            icon={Scan}
            onClick={() => simulateScan("FM-001", "asset", true)}
            style={{ justifyContent: "center", padding: "10px 14px", fontWeight: 700 }}
          >
            Demo: Machine Asset Tag
          </Button>
        </div>
      </Card>

      {/* 3. Manual Code Entry Card (Full Width Stacked Below) */}
      <Card style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "20px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div style={{ width: "28px", height: "28px", borderRadius: "8px", backgroundColor: "rgba(107, 91, 78, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-secondary)" }}>
            <Keyboard size={16} />
          </div>
          <div>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Manual Code Entry
            </h3>
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              Manually type serial identifier or lot barcode number
            </span>
          </div>
        </div>

        <form onSubmit={handleManualSubmit} style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Enter lot, pallet, or asset tag..."
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            className="input-field"
            style={{ flex: "1 1 260px" }}
            required
          />
          <Button type="submit" variant="primary" style={{ padding: "10px 24px" }}>
            Parse Code
          </Button>
        </form>
      </Card>

      {/* 4. Scan Results Card */}
      {scanResult && (
        <Card style={{ borderLeft: "4px solid #10B981", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", boxShadow: "0 2px 8px rgba(16, 185, 129, 0.08)", padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0, display: "flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={18} color="#059669" /> Parser Decoded Information
            </h3>

            {scanResult.usable && !scanResult.demo && scanResult.type?.includes("Lot") && (
              <Button variant="success" size="sm" icon={Link} onClick={() => setIsAttachModalOpen(true)}>
                Verify & Attach to Batch
              </Button>
            )}
          </div>

          {scanResult.statusMessage && (
            <div style={{
              marginBottom: "12px",
              padding: "8px 12px",
              borderRadius: "8px",
              fontSize: "12.5px",
              fontWeight: 700,
              backgroundColor: scanResult.usable ? "#ECFDF5" : (scanResult.scanOutcome === "HELD" || scanResult.scanOutcome === "EXPIRED" ? "#FEF2F2" : "#FFFBEB"),
              color: scanResult.usable ? "#065F46" : (scanResult.scanOutcome === "HELD" || scanResult.scanOutcome === "EXPIRED" ? "#991B1B" : "#92400E")
            }}>
              {scanResult.statusMessage}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-muted)" }}>Parsed Class Type:</span>
              <span style={{ fontWeight: 700, color: "#0284C7" }}>{scanResult.type}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-muted)" }}>Decoded ID Code:</span>
              <span style={{ fontWeight: 800, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{scanResult.id}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
              <span style={{ color: "var(--text-muted)" }}>Linked Master Item:</span>
              <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{scanResult.item}</span>
            </div>
            {scanResult.supplier && (
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Supplier / Origin:</span>
                <span style={{ fontWeight: 600, color: "var(--text-secondary)" }}>{scanResult.supplier}</span>
              </div>
            )}
            {scanResult.expiryDate && (
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Expiry Date:</span>
                <span style={{ fontWeight: 700, fontFamily: "var(--font-mono)", color: "#B27E33" }}>{scanResult.expiryDate}</span>
              </div>
            )}
            {scanResult.qaStatus && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>QA Release Status:</span>
                <Badge variant={scanResult.usable ? "emerald" : (scanResult.scanOutcome === "HELD" || scanResult.scanOutcome === "EXPIRED" ? "rose" : "amber")}>
                  {scanResult.qaStatus}
                </Badge>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Verify Lot Tag & Attach to Active Batch Modal */}
      <Modal
        isOpen={isAttachModalOpen}
        onClose={() => setIsAttachModalOpen(false)}
        title="Verify & Attach Lot Tag to Active Batch"
        subtitle={`Scanned Lot ID: ${scanResult?.id}`}
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAttachModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="success" icon={Send} onClick={handleAttachLotSubmit} disabled={attachingLot}>
              {attachingLot ? "Binding..." : "Confirm Lot Tag Binding"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleAttachLotSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Active Target Production Batch
            </label>
            <select
              value={activeBatchId}
              onChange={(e) => setActiveBatchId(e.target.value)}
              className="input-field"
            >
              <option value="BAT-2026-001 (Smoked Bacon Run - Line 1)">BAT-2026-001 (Smoked Bacon Run - Line 1)</option>
              <option value="BAT-2026-905 (Beef Jerky Pack - Line 2)">BAT-2026-905 (Beef Jerky Pack - Line 2)</option>
            </select>
          </div>

          <div style={{ padding: "10px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", fontSize: "12px", color: "var(--text-secondary)" }}>
            Attaching lot <strong>{scanResult?.id}</strong> binds supplier raw material lots to the active batch for forward & backward 360° traceability audits.
          </div>
        </form>
      </Modal>
    </div>
  );
}
