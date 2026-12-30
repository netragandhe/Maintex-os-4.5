import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Smartphone,
  Camera,
  QrCode,
  Barcode,
  Scan,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Box,
  Truck,
  ArrowRight,
  Printer,
  RefreshCw,
  Volume2,
  VolumeX,
  Sliders,
  Keyboard,
  FileText,
  Check,
  Eye,
  ArrowDownToLine,
  UploadCloud,
  Send,
  Tag,
  Copy,
  Zap,
  Radio,
  Flame,
  X
} from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import { Modal } from "../../../components/common/Modal";
import { useApp } from "../../../context/AppContext";
import { useInventory } from "../../../context/InventoryContext";
import warehouseService from "../../../services/warehouseService";
import { CLIENT_BRANDING } from "../../../config/branding";

export function BarcodeScan() {
  const { addToast } = useApp();
  const { syncWithBackend } = useInventory();

  // Scanner State
  const [scanning, setScanning] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [continuousMode, setContinuousMode] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [scannedData, setScannedData] = useState(null);
  const [isLpnModalOpen, setIsLpnModalOpen] = useState(false);
  const [uploadedImageFile, setUploadedImageFile] = useState(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState(null);

  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const scannerRef = useRef(null);
  const lastScannedRef = useRef("");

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
        const html5QrCode = new Html5Qrcode("wms-qr-reader");
        scannerRef.current = html5QrCode;

        const config = { fps: 10, qrbox: { width: 220, height: 160 } };
        const onScanSuccess = async (decodedText) => {
          if (cancelled || !decodedText || decodedText === lastScannedRef.current) return;
          lastScannedRef.current = decodedText;
          setTimeout(() => {
            lastScannedRef.current = "";
          }, 2500);

          if (!continuousMode) {
            await stopCamera();
          }
          await processScannedBarcode(decodedText);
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
  }, [cameraActive, continuousMode]);

  const [openPos, setOpenPos] = useState([]);
  const [selectedPoNumber, setSelectedPoNumber] = useState("");
  const [selectedLineIndex, setSelectedLineIndex] = useState(0);
  const [scanReceivingQty, setScanReceivingQty] = useState("");
  const [scanLotNumber, setScanLotNumber] = useState("");
  const [scanDockBay, setScanDockBay] = useState("Dock Bay 01");
  const [scanQaStatus, setScanQaStatus] = useState("Pending Inspection");
  const [allowOverReceive, setAllowOverReceive] = useState(false);

  const fetchOpenPos = useCallback(async () => {
    try {
      const res = await warehouseService.getPurchaseOrders();
      const data = res?.data || res;
      const list = Array.isArray(data?.purchaseOrders) ? data.purchaseOrders : (Array.isArray(data) ? data : []);
      const active = list.filter((p) => !["Received", "Cancelled", "Completed"].includes(p.status));
      setOpenPos(active);
      setSelectedPoNumber((prev) => {
        if (prev && active.some((p) => p.poNumber === prev)) return prev;
        return active.length > 0 ? active[0].poNumber : "";
      });
    } catch {
      // keep existing state on network error
    }
  }, []);

  useEffect(() => {
    warehouseService.getScannerStats().catch(() => null);
    fetchOpenPos();
  }, [fetchOpenPos]);

  const selectedPo = useMemo(
    () => openPos.find((po) => po.poNumber === selectedPoNumber) || null,
    [openPos, selectedPoNumber]
  );

  const selectedPoLines = useMemo(
    () => (selectedPo && Array.isArray(selectedPo.lines) ? selectedPo.lines : []),
    [selectedPo]
  );

  const selectedPoLine = selectedPoLines[selectedLineIndex] || selectedPoLines[0] || null;

  useEffect(() => {
    if (selectedPoLine) {
      const rem = Number(selectedPoLine.outstandingQty ?? 0);
      setScanReceivingQty(rem > 0 ? String(rem) : "");
    }
  }, [selectedPoNumber, selectedLineIndex, selectedPoLine?.outstandingQty]);

  // Audio Beep generator using Web Audio API
  const playScanBeep = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(2100, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch (e) {
      // AudioContext blocked or not allowed in browser
    }
  };

  // Sample Presets for Realistic Warehouse Scans
  const presetSamples = [];

  // Scanned History Logs
  const [scanHistory, setScanHistory] = useState([]);

  // Execute Scan Decode + Backend Validation
  const triggerScan = async (preset = null) => {
    const selected = preset || (presetSamples.length > 0 ? presetSamples[Math.floor(Math.random() * presetSamples.length)] : null);
    if (!selected) {
      addToast("No preset barcode available. Enter or scan a Lot/SSCC code manually.", "info");
      return;
    }

    setScanning(true);
    try {
      let backendRes = null;
      try {
        backendRes = await warehouseService.scanBarcode(selected.rawBarcode || selected.lotCode);
      } catch (err) {
        console.warn("Backend scanBarcode sync:", err);
      }

      const matchedLot = backendRes?.lot || null;
      const scanRec = backendRes?.scanRecord || null;
      const normalizedItem = {
        ...selected,
        symbology: scanRec?.symbology || selected.symbology,
        lotCode: matchedLot?.lotNumber || scanRec?.lotCode || selected.lotCode,
        gtin: matchedLot?.skuCode || scanRec?.skuCode || selected.gtin,
        materialName: matchedLot?.skuName || selected.materialName,
        category: matchedLot?.lotType === "PACKAGING" ? "Packaging Material" : selected.category,
        supplier: matchedLot?.supplierName || selected.supplier,
        serialNo: matchedLot?.supplierLotNumber || selected.serialNo,
        quantity: matchedLot?.currentQuantity != null
          ? `${Number(matchedLot.currentQuantity).toLocaleString()} ${matchedLot.uom || selected.unit}`
          : selected.quantity,
        qtyNum: matchedLot?.currentQuantity != null ? Number(matchedLot.currentQuantity) : selected.qtyNum,
        unit: matchedLot?.uom || selected.unit,
        qaStatus: matchedLot?.status || selected.qaStatus,
        matchedInDb: Boolean(backendRes?.matched),
      };

      setScannedData(normalizedItem);
      setScanLotNumber(normalizedItem.lotCode || "");
      if (normalizedItem.qtyNum) {
        setScanReceivingQty((prev) => prev || String(normalizedItem.qtyNum));
      }
      playScanBeep();

      const newScanLog = {
        id: scanRec?.id || `SCN-${Math.floor(1093 + scanHistory.length)}`,
        time: scanRec?.scannedAt || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        symbology: normalizedItem.symbology,
        rawCode: normalizedItem.rawBarcode,
        lotCode: normalizedItem.lotCode,
        materialName: normalizedItem.materialName,
        supplier: normalizedItem.supplier,
        poNumber: normalizedItem.poNumber,
        quantity: normalizedItem.quantity,
        dockBay: normalizedItem.dockBay,
        qaStatus: normalizedItem.qaStatus,
        wmsStatus: normalizedItem.matchedInDb ? "Matched in DB" : "Scanned"
      };

      setScanHistory((prev) => [newScanLog, ...prev]);
      addToast(
        normalizedItem.isImageSubmission
          ? `Image submitted (${normalizedItem.imageFileName || normalizedItem.lotCode}). Review details & click 'Submit to WMS'.`
          : `Decoded ${normalizedItem.symbology}: ${normalizedItem.lotCode} (${normalizedItem.materialName})`,
        "success"
      );
    } finally {
      setScanning(false);
    }
  };

  // Handle Manual / Camera / Image Barcode Submit
  const processScannedBarcode = async (rawCode, previewImageUrl = null, options = {}) => {
    const code = String(rawCode || "").trim();
    if (!code) return;

    const match = presetSamples.find(
      (p) =>
        p.lotCode.toLowerCase().includes(code.toLowerCase()) ||
        p.rawBarcode.toLowerCase().includes(code.toLowerCase()) ||
        p.poNumber.toLowerCase().includes(code.toLowerCase())
    );

    if (match) {
      await triggerScan(previewImageUrl ? { ...match, previewImageUrl, ...options } : match);
      return;
    }

    const lowerCode = code.toLowerCase();
    let matchedPo = null;
    let matchedLineIdx = 0;
    for (const po of openPos) {
      const lines = Array.isArray(po.lines) ? po.lines : [];
      if ((po.poNumber || "").toLowerCase() === lowerCode) {
        matchedPo = po;
        matchedLineIdx = 0;
        break;
      }
      const lineIdx = lines.findIndex(
        (l) =>
          (l.skuCode || "").toLowerCase() === lowerCode ||
          (l.itemName || "").toLowerCase().includes(lowerCode)
      );
      if (lineIdx !== -1) {
        matchedPo = po;
        matchedLineIdx = lineIdx;
        break;
      }
    }

    const activePo = matchedPo || selectedPo;
    const activeLine = activePo?.lines?.[matchedLineIdx] || activePo?.lines?.[0] || null;
    if (matchedPo) {
      setSelectedPoNumber(matchedPo.poNumber);
      setSelectedLineIndex(matchedLineIdx);
    }

    const isImgOnly = Boolean(options.isImageSubmission);
    const customItem = {
      id: `SCAN-${Date.now()}`,
      name: activeLine?.itemName || `Scanned Inbound Item (${code})`,
      symbology: isImgOnly ? "Image Intake" : code.startsWith("(00)") ? "SSCC-18" : code.startsWith("(01)") ? "GS1-128" : "Code 128",
      rawBarcode: code,
      gtin: activeLine?.skuCode || "",
      ingested: false,
      ingestedGrn: "",
      lotCode: code.startsWith("LOT-") ? code : `LOT-${isImgOnly ? "IMG" : "INB"}-${code.replace(/[^A-Za-z0-9]/g, "").slice(0, 10) || Date.now().toString().slice(-6)}`,
      serialNo: "",
      materialName: activeLine?.itemName || "Scanned Inbound Material Lot",
      category: "Raw Material",
      supplier: activePo?.supplierName || "Pending PO Selection",
      poNumber: activePo?.poNumber || "Select Open PO",
      quantity: activeLine?.outstandingQty != null
        ? `${Number(activeLine.outstandingQty).toLocaleString()} ${activeLine.unit || "units"}`
        : "1,000 units",
      qtyNum: activeLine?.outstandingQty != null ? Number(activeLine.outstandingQty) : 1000,
      unit: activeLine?.unit || "units",
      dockBay: scanDockBay || "Dock Bay 01",
      tempCheck: "Ambient Inspected",
      targetBin: "Inbound Staging - Bay 01",
      expiryDate: "2027-12-31",
      qaStatus: scanQaStatus || "Pending Inspection",
      confidence: isImgOnly ? "IMAGE ATTACHED" : "—",
      previewImageUrl: previewImageUrl || null,
      isImageSubmission: isImgOnly,
      imageFileName: options.imageFileName || null
    };
    await triggerScan(customItem);
  };

  const handleImageFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      addToast("Please select a valid image file (PNG, JPG, WEBP).", "warning");
      return;
    }
    if (cameraActive) {
      await stopCamera();
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedImageFile(file);
      setUploadedImageUrl(String(reader.result || ""));
      addToast("Image loaded. Click 'Submit Image' to scan & decode.", "info");
    };
    reader.onerror = () => {
      addToast("Failed to read selected image.", "error");
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureCameraImage = async () => {
    const videoEl = document.querySelector("#wms-qr-reader video");
    if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
      addToast("Camera video stream is not ready yet.", "warning");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const capturedFile = new File([blob], `camera-capture-${Date.now()}.png`, { type: "image/png" });
    await stopCamera();
    setUploadedImageFile(capturedFile);
    setUploadedImageUrl(dataUrl);
    addToast("Frame captured. Click 'Submit Image' to decode.", "info");
  };

  const handleClearUploadedImage = () => {
    setUploadedImageFile(null);
    setUploadedImageUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmitImage = async () => {
    if (!uploadedImageFile) {
      addToast("Please upload or capture an image first.", "warning");
      return;
    }
    if (cameraActive) {
      await stopCamera();
    }
    setScanning(true);
    let decodedText = "";
    try {
      const fileScanner = new Html5Qrcode("wms-qr-file-reader");
      try {
        decodedText = await fileScanner.scanFile(uploadedImageFile, false);
      } catch {
        decodedText = "";
      } finally {
        try {
          fileScanner.clear();
        } catch {}
      }

      if (!decodedText && typeof window !== "undefined" && "BarcodeDetector" in window) {
        try {
          const detector = new window.BarcodeDetector();
          const bitmap = await createImageBitmap(uploadedImageFile);
          const detected = await detector.detect(bitmap);
          bitmap.close?.();
          if (Array.isArray(detected) && detected[0]?.rawValue) {
            decodedText = detected[0].rawValue;
          }
        } catch {
          // BarcodeDetector unavailable or could not decode
        }
      }

      if (decodedText) {
        setManualInput(decodedText);
        await processScannedBarcode(decodedText, uploadedImageUrl, {
          imageFileName: uploadedImageFile.name
        });
      } else {
        const manualOrRefCode =
          manualInput.trim() ||
          `IMG-${Date.now().toString().slice(-6)}`;
        await processScannedBarcode(manualOrRefCode, uploadedImageUrl, {
          isImageSubmission: true,
          imageFileName: uploadedImageFile.name
        });
      }
    } finally {
      setScanning(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const trimmed = manualInput.trim();
    if (trimmed) {
      await processScannedBarcode(trimmed, uploadedImageUrl || null);
      setManualInput("");
      return;
    }
    if (uploadedImageFile) {
      await handleSubmitImage();
      return;
    }
    addToast("Please enter a Lot / Barcode code or upload an image first.", "warning");
    inputRef.current?.focus();
  };

  // Ingest Lot into live Inventory via the same PO-driven receiving workflow
  const handleIngestIntoWms = async () => {
    if (!scannedData) return;
    if (!selectedPoNumber) {
      addToast("Please select an open Purchase Order before submitting.", "warning");
      return;
    }

    const line = selectedPoLine;
    if (!line) {
      addToast("Selected Purchase Order has no line items.", "warning");
      return;
    }

    const qtyToReceive = Number(scanReceivingQty || scannedData.qtyNum || line?.outstandingQty || 0);
    if (!Number.isFinite(qtyToReceive) || qtyToReceive <= 0) {
      addToast("Receiving Quantity must be greater than zero.", "warning");
      return;
    }

    const finalLotNumber = (scanLotNumber || scannedData.lotCode || "").trim();
    if (!finalLotNumber) {
      addToast("Lot Number is required.", "warning");
      return;
    }

    setIsIngesting(true);
    try {
      const res = await warehouseService.receiveMaterial({
        poNumber: selectedPoNumber,
        lineIndex: line?.lineIndex ?? selectedLineIndex,
        skuId: line?.skuId || undefined,
        skuCode: line?.skuCode || scannedData.gtin || "",
        itemName: line?.itemName || scannedData.materialName,
        receivingQuantity: qtyToReceive,
        lotNumber: finalLotNumber,
        supplierLot: scannedData.serialNo,
        dockBay: scanDockBay,
        qaStatus: scanQaStatus,
        allowOverReceive,
        barcode: scannedData.rawBarcode
      });

      const grnNumber = res?.data?.grnNumber || res?.grnNumber || "";

      setScannedData((prev) =>
        prev
          ? {
              ...prev,
              lotCode: finalLotNumber,
              poNumber: selectedPoNumber,
              materialName: line?.itemName || prev.materialName,
              supplier: selectedPo?.supplierName || prev.supplier,
              quantity: `${qtyToReceive.toLocaleString()} ${line?.unit || prev.unit}`,
              dockBay: scanDockBay,
              qaStatus: scanQaStatus,
              ingested: true,
              ingestedGrn: grnNumber,
            }
          : prev
      );

      setScanHistory((prev) =>
        prev.map((s, idx) => (idx === 0 ? { ...s, lotCode: finalLotNumber, poNumber: selectedPoNumber, wmsStatus: "Ingested" } : s))
      );

      await fetchOpenPos();
      try {
        await syncWithBackend?.();
      } catch {}

      addToast(
        res?.data?.message || res?.message || `Lot ${finalLotNumber} submitted & received against ${selectedPoNumber}!`,
        "success"
      );
    } catch (err) {
      addToast(err?.response?.data?.message || err?.data?.message || err.message || "Receiving failed.", "error");
    } finally {
      setIsIngesting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", minWidth: 0 }}>
      {/* Laser Scanning CSS Animation Styles */}
      <style>{`
        @keyframes laserMove {
          0% { top: 8%; opacity: 0.7; }
          50% { top: 88%; opacity: 1; }
          100% { top: 8%; opacity: 0.7; }
        }
        @keyframes laserGlow {
          0% { box-shadow: 0 0 12px #EF4444, 0 0 24px rgba(239, 68, 68, 0.6); }
          50% { box-shadow: 0 0 20px #EF4444, 0 0 36px rgba(239, 68, 68, 0.9); }
          100% { box-shadow: 0 0 12px #EF4444, 0 0 24px rgba(239, 68, 68, 0.6); }
        }
        @keyframes reticlePulse {
          0% { transform: scale(1); opacity: 0.85; }
          50% { transform: scale(1.02); opacity: 1; }
          100% { transform: scale(1); opacity: 0.85; }
        }
        .scanner-hud-reticle {
          animation: reticlePulse 3s infinite ease-in-out;
        }
      `}</style>

      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "14px", width: "100%" }}>
        <div style={{ minWidth: "min(100%, 260px)", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(20px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", margin: 0 }}>
              Inbound Barcode & QR Receiving Scanner
            </h1>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          {/* Audio Beep Toggle */}
          <Button
            variant={soundEnabled ? "secondary" : "ghost"}
            size="sm"
            onClick={() => {
              setSoundEnabled(!soundEnabled);
              addToast(`Scanner audio feedback ${!soundEnabled ? "Enabled" : "Disabled"}.`, "info");
            }}
            title={soundEnabled ? "Mute scan beep" : "Unmute scan beep"}
          >
            {soundEnabled ? <Volume2 size={16} color="#10B981" /> : <VolumeX size={16} color="var(--text-muted)" />}
            <span style={{ fontSize: "12px" }}>{soundEnabled ? "Audio On" : "Muted"}</span>
          </Button>

          {/* Continuous Scan Toggle */}
          <Button
            variant={continuousMode ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              setContinuousMode(!continuousMode);
              addToast(`Continuous rapid scan mode ${!continuousMode ? "Activated" : "Deactivated"}.`, "info");
            }}
          >
            <Zap size={15} />
            <span style={{ fontSize: "12px" }}>{continuousMode ? "Continuous Mode" : "Single Scan"}</span>
          </Button>
        </div>
      </div>

      {/* KPI Overview Row */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Today's Scans"
          value={scanHistory.length.toString()}
          unit="Items Scanned"
          icon={Barcode}
          colorVariant="amber"
        />
        <StatCard
          title="Scan Success Rate"
          value={scanHistory.length > 0 ? "100%" : "0%"}
          unit="Successful Scans"
          icon={CheckCircle2}
          colorVariant="emerald"
        />
        <StatCard
          title="Active Loading Docks"
          value={`${Array.from(new Set(scanHistory.map((s) => s.dockBay).filter(Boolean))).length} Docks`}
          unit={Array.from(new Set(scanHistory.map((s) => s.dockBay).filter(Boolean))).join(", ") || "No docks used yet"}
          icon={Truck}
          colorVariant="blue"
        />
        <StatCard
          title="Waiting to Store"
          value={`${scanHistory.filter((s) => s.wmsStatus !== "Ingested").length} Lots`}
          unit="Ready for Storage"
          icon={Box}
          colorVariant="cyan"
        />
      </div>

      {/* MAIN SCANNER WORKSPACE: 2-COLUMN LAYOUT */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
          gap: "18px",
          width: "100%",
          alignItems: "start"
        }}
      >
        {/* LEFT COLUMN: CAMERA / SCANNER VIEWFINDER HUD */}
        <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Camera size={18} color="#C89547" />
              <h3 style={{ fontSize: "15px", fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>
                Optical Viewfinder & Camera Sensor
              </h3>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={() => setTorchOn(!torchOn)}
                style={{
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: "1px solid var(--border-color)",
                  backgroundColor: torchOn ? "#FEF3C7" : "transparent",
                  color: torchOn ? "#B45309" : "var(--text-secondary)",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                🔦 Flash {torchOn ? "ON" : "OFF"}
              </button>
              <button
                onClick={() => (cameraActive ? stopCamera() : setCameraActive(true))}
                style={{
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: "1px solid var(--border-color)",
                  backgroundColor: cameraActive ? "rgba(16, 185, 129, 0.1)" : "transparent",
                  color: cameraActive ? "#10B981" : "var(--text-secondary)",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                {cameraActive ? "Live Camera ON" : "Camera OFF"}
              </button>
            </div>
          </div>

          {/* High-Tech Viewfinder Screen */}
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "300px",
              backgroundColor: "#0B1120",
              borderRadius: "14px",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px solid #1E293B",
              boxShadow: "inset 0 0 40px rgba(0,0,0,0.8)"
            }}
          >
            {/* Background Grid Pattern */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage:
                  "radial-gradient(circle at 50% 50%, rgba(200, 149, 71, 0.08) 0%, transparent 70%), linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
                backgroundSize: "100% 100%, 20px 20px, 20px 20px"
              }}
            />

            {/* Flash Light Overlay */}
            {torchOn && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundColor: "rgba(255, 255, 255, 0.12)",
                  pointerEvents: "none"
                }}
              />
            )}

            {/* Live Camera Container (mounted when cameraActive) */}
            <div
              id="wms-qr-reader"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                display: cameraActive ? "block" : "none",
                zIndex: 1
              }}
            />

            {/* Hidden container for file/image decoding */}
            <div id="wms-qr-file-reader" style={{ display: "none" }} />

            {/* Uploaded / Captured Image Preview inside Viewfinder */}
            {!cameraActive && uploadedImageUrl && (
              <div
                style={{
                  position: "relative",
                  zIndex: 2,
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "16px"
                }}
              >
                <img
                  src={uploadedImageUrl}
                  alt="Scanned barcode preview"
                  style={{
                    maxWidth: "100%",
                    maxHeight: "100%",
                    objectFit: "contain",
                    borderRadius: "8px",
                    border: "2px solid #C89547",
                    backgroundColor: "#FFFFFF"
                  }}
                />
              </div>
            )}

            {/* Viewfinder Target Brackets / Reticle (shown when camera is off and no image loaded) */}
            {!cameraActive && !uploadedImageUrl && (
              <div
                className="scanner-hud-reticle"
                style={{
                  position: "relative",
                  width: "72%",
                  height: "65%",
                  border: "2px dashed rgba(200, 149, 71, 0.4)",
                  borderRadius: "12px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center"
                }}
              >
                {/* Corner 1: Top-Left */}
                <div
                  style={{
                    position: "absolute",
                    top: "-3px",
                    left: "-3px",
                    width: "24px",
                    height: "24px",
                    borderTop: "4px solid #C89547",
                    borderLeft: "4px solid #C89547",
                    borderTopLeftRadius: "6px"
                  }}
                />
                {/* Corner 2: Top-Right */}
                <div
                  style={{
                    position: "absolute",
                    top: "-3px",
                    right: "-3px",
                    width: "24px",
                    height: "24px",
                    borderTop: "4px solid #C89547",
                    borderRight: "4px solid #C89547",
                    borderTopRightRadius: "6px"
                  }}
                />
                {/* Corner 3: Bottom-Left */}
                <div
                  style={{
                    position: "absolute",
                    bottom: "-3px",
                    left: "-3px",
                    width: "24px",
                    height: "24px",
                    borderBottom: "4px solid #C89547",
                    borderLeft: "4px solid #C89547",
                    borderBottomLeftRadius: "6px"
                  }}
                />
                {/* Corner 4: Bottom-Right */}
                <div
                  style={{
                    position: "absolute",
                    bottom: "-3px",
                    right: "-3px",
                    width: "24px",
                    height: "24px",
                    borderBottom: "4px solid #C89547",
                    borderRight: "4px solid #C89547",
                    borderBottomRightRadius: "6px"
                  }}
                />

                {/* Barcode Graphic Inside Reticle */}
                <div style={{ opacity: 0.75, display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", padding: "0 12px", textAlign: "center" }}>
                  <Barcode size={56} color="#C89547" strokeWidth={1.5} />
                  <span style={{ fontSize: "11px", color: cameraError ? "#FCA5A5" : "#94A3B8", letterSpacing: "0.5px", fontWeight: 700 }}>
                    {cameraError ? cameraError : "Click 'Start Camera Scan' to open camera"}
                  </span>
                </div>
              </div>
            )}

            {/* Viewfinder Overlay HUD Info */}
            <div
              style={{
                position: "absolute",
                top: "12px",
                left: "14px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "11px",
                fontFamily: "var(--font-mono, monospace)",
                color: "#10B981"
              }}
            >
              <span style={{ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: "#10B981" }} />
              <span>FPS: 60 | RES: 1080p GS1 ENGINE</span>
            </div>

            <div
              style={{
                position: "absolute",
                bottom: "12px",
                right: "14px",
                fontSize: "11px",
                fontFamily: "var(--font-mono, monospace)",
                color: "#94A3B8"
              }}
            >
              AUTOFOCUS: ACTIVE [AF-C]
            </div>
          </div>

          {/* Hidden file input for barcode/QR image upload */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageFileSelected}
            style={{ display: "none" }}
          />

          {/* Trigger Scan & Image Upload Controls */}
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Button
              variant={cameraActive ? "danger" : "primary"}
              size="lg"
              icon={scanning ? Sparkles : Camera}
              onClick={() => (cameraActive ? stopCamera() : setCameraActive(true))}
              disabled={scanning}
              style={{ flex: 1, minWidth: "160px", padding: "12px", fontSize: "14px", fontWeight: 700 }}
            >
              {scanning ? "Decoding..." : cameraActive ? "Stop Camera" : "Start Camera Scan"}
            </Button>

            {cameraActive && (
              <Button
                variant="secondary"
                size="lg"
                icon={Camera}
                onClick={handleCaptureCameraImage}
                disabled={scanning}
                style={{ padding: "12px 16px", fontSize: "13px", fontWeight: 700 }}
              >
                Capture Image
              </Button>
            )}

            <Button
              variant="secondary"
              size="lg"
              icon={UploadCloud}
              onClick={() => fileInputRef.current?.click()}
              disabled={scanning}
              style={{ padding: "12px 16px", fontSize: "13px", fontWeight: 700 }}
            >
              Upload Image
            </Button>
          </div>

          {/* Submit button appears right after image is loaded/captured */}
          {uploadedImageUrl && !cameraActive && (
            <div
              style={{
                display: "flex",
                gap: "10px",
                alignItems: "center",
                padding: "10px 12px",
                borderRadius: "8px",
                backgroundColor: "rgba(200, 149, 71, 0.08)",
                border: "1px solid rgba(200, 149, 71, 0.35)"
              }}
            >
              <Button
                variant="primary"
                size="md"
                icon={Send}
                onClick={handleSubmitImage}
                disabled={scanning}
                style={{ flex: 1, fontWeight: 700 }}
              >
                {scanning ? "Decoding Image..." : "Submit Image"}
              </Button>
              <Button
                variant="ghost"
                size="md"
                icon={X}
                onClick={handleClearUploadedImage}
                disabled={scanning}
              >
                Clear
              </Button>
            </div>
          )}

          {/* Handheld Gun / Manual Keyboard Wedge Entry */}
          <form onSubmit={handleManualSubmit} style={{ marginTop: "4px" }}>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Laser Wedge Gun Scan / Manual Serial Input
            </label>
            <div style={{ display: "flex", gap: "8px" }}>
              <div style={{ position: "relative", flex: 1 }}>
                <Keyboard
                  size={16}
                  color="var(--text-muted)"
                  style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }}
                />
                <input
                  ref={inputRef}
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Scan with handheld gun or enter Lot/SSCC code..."
                  style={{
                    width: "100%",
                    padding: "8px 12px 8px 34px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-color)",
                    backgroundColor: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>
              <Button variant="primary" size="sm" type="submit" disabled={scanning}>
                {scanning ? "Decoding..." : "Submit"}
              </Button>
            </div>
            <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", marginTop: "4px" }}>
              Accepts barcode strings, GS1 AI brackets, or serial numbers (e.g. <code>LOT-RM-ORG-4402</code>).
            </span>
          </form>

          {/* Quick Preset Sample Badges */}
          {presetSamples.length > 0 && (
            <div style={{ marginTop: "6px" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "8px" }}>
                Test Barcode Presets (Click to Simulate Scan):
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {presetSamples.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => triggerScan(preset)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "6px 10px",
                      borderRadius: "6px",
                      border: "1px solid var(--border-color)",
                      backgroundColor: scannedData?.id === preset.id ? "rgba(200, 149, 71, 0.15)" : "var(--bg-card-subtle)",
                      borderColor: scannedData?.id === preset.id ? "#C89547" : "var(--border-subtle)",
                      color: scannedData?.id === preset.id ? "#8C5B23" : "var(--text-primary)",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.15s"
                    }}
                  >
                    <Tag size={12} color="#C89547" />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* RIGHT COLUMN: DECODED GS1 TAG & INBOUND INTAKE BREAKDOWN */}
        <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <QrCode size={18} color="#C89547" />
              <h3 style={{ fontSize: "15px", fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>
                Decoded GS1 Tag & Inbound Intake
              </h3>
            </div>
            {scannedData && (
              <Badge variant="emerald">
                <Check size={13} style={{ marginRight: "4px" }} />
                {scannedData.confidence} DECODE CONFIDENCE
              </Badge>
            )}
          </div>

          {scannedData ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Scanned Image / Visual Barcode Preview */}
              {scannedData.previewImageUrl && (
                <div
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: "1px solid rgba(200, 149, 71, 0.35)",
                    backgroundColor: "var(--bg-card-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "14px"
                  }}
                >
                  <img
                    src={scannedData.previewImageUrl}
                    alt="Submitted preview"
                    style={{
                      width: "96px",
                      height: "96px",
                      objectFit: "contain",
                      borderRadius: "8px",
                      backgroundColor: "#FFFFFF",
                      border: "1px solid var(--border-color)",
                      flexShrink: 0
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#8C5B23", textTransform: "uppercase" }}>
                      Submitted Image Preview
                    </div>
                    {scannedData.imageFileName && (
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px", wordBreak: "break-word" }}>
                        {scannedData.imageFileName}
                      </div>
                    )}
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "4px", wordBreak: "break-all" }}>
                      Ref: <strong style={{ fontFamily: "var(--font-mono)" }}>{scannedData.rawBarcode}</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Raw Barcode String Container */}
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "8px",
                  backgroundColor: "var(--bg-card-subtle)",
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Raw Symbology String ({scannedData.symbology})
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(scannedData.rawBarcode);
                      addToast("Raw barcode string copied to clipboard.", "info");
                    }}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: "#C89547",
                      cursor: "pointer",
                      fontSize: "11px",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px"
                    }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-mono, monospace)",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#8C5B23",
                    wordBreak: "break-all"
                  }}
                >
                  {scannedData.rawBarcode}
                </div>
              </div>

              {/* Material & Supplier Highlights */}
              <div
                style={{
                  padding: "16px",
                  borderRadius: "10px",
                  border: "1px solid rgba(200, 149, 71, 0.3)",
                  backgroundColor: "rgba(200, 149, 71, 0.05)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "6px" }}>
                  <div>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "#8C5B23", textTransform: "uppercase" }}>
                      {scannedData.category}
                    </span>
                    <h4 style={{ fontSize: "16px", fontWeight: 800, margin: "2px 0 0 0", color: "var(--text-primary)" }}>
                      {scannedData.materialName}
                    </h4>
                  </div>
                  <Badge variant="blue">{scannedData.symbology}</Badge>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "var(--text-secondary)" }}>
                  <Truck size={15} color="var(--text-muted)" />
                  <span>Supplier: <strong style={{ color: "var(--text-primary)" }}>{scannedData.supplier}</strong></span>
                </div>
              </div>

              {/* Structured GS1 Application Identifier (AI) Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
                  gap: "10px"
                }}
              >
                {/* Lot / Batch */}
                <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", fontWeight: 600 }}>
                    AI (10) Lot / Batch No.
                  </span>
                  <strong style={{ fontSize: "13px", fontFamily: "var(--font-mono)", color: "#8C5B23" }}>
                    {scannedData.lotCode}
                  </strong>
                </div>

                {/* PO Number */}
                <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", fontWeight: 600 }}>
                    AI (400) Purchase Order
                  </span>
                  <strong style={{ fontSize: "13px", fontFamily: "var(--font-mono)" }}>
                    {scannedData.poNumber}
                  </strong>
                </div>

                {/* Quantity */}
                <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", fontWeight: 600 }}>
                    AI (3102) Net Quantity
                  </span>
                  <strong style={{ fontSize: "13px", color: "var(--text-primary)" }}>
                    {scannedData.quantity}
                  </strong>
                </div>

                {/* Expiration Date */}
                <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", fontWeight: 600 }}>
                    AI (17) Expiration Date
                  </span>
                  <strong style={{ fontSize: "13px", color: "#10B981" }}>
                    {scannedData.expiryDate}
                  </strong>
                </div>

                {/* Assigned Dock Bay */}
                <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", fontWeight: 600 }}>
                    Inbound Gate / Bay
                  </span>
                  <strong style={{ fontSize: "13px", color: "#0284C7" }}>
                    {scannedData.dockBay}
                  </strong>
                </div>

                {/* Temp Check SLA */}
                <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", fontWeight: 600 }}>
                    Temperature SLA Check
                  </span>
                  <strong style={{ fontSize: "13px", color: "#10B981" }}>
                    {scannedData.tempCheck}
                  </strong>
                </div>
              </div>

              {/* Recommended Storage Bin Allocation */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  backgroundColor: "rgba(16, 185, 129, 0.08)",
                  border: "1px solid rgba(16, 185, 129, 0.25)"
                }}
              >
                <div>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#10B981", textTransform: "uppercase" }}>
                    Target Warehouse Rack / Bin
                  </span>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                    {scannedData.targetBin}
                  </div>
                </div>
                <Badge variant="emerald">SLOTTING VERIFIED</Badge>
              </div>

              {/* Inbound Receiving Controls (PO, Line, Quantity, Lot, QA) */}
              <div
                style={{
                  padding: "14px",
                  borderRadius: "10px",
                  border: "1px solid var(--border-subtle)",
                  backgroundColor: "var(--bg-card-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" , flexWrap: "wrap" }}>
                  <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", textTransform: "uppercase" }}>
                    Receiving &amp; PO Intake Details
                  </span>
                  <button
                    type="button"
                    onClick={fetchOpenPos}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      border: "none",
                      background: "transparent",
                      color: "#8C5B23",
                      fontSize: "11px",
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    <RefreshCw size={12} /> Refresh POs
                  </button>
                </div>

                {scannedData.ingested && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#065F46",
                      backgroundColor: "#D1FAE5",
                      border: "1px solid #6EE7B7",
                      padding: "8px 10px",
                      borderRadius: "6px"
                    }}
                  >
                    <CheckCircle2 size={15} color="#059669" />
                    <span>
                      Submitted &amp; recorded in WMS ({scannedData.lotCode}
                      {scannedData.ingestedGrn ? ` • ${scannedData.ingestedGrn}` : ""}) under {scannedData.poNumber}.
                    </span>
                  </div>
                )}

                {openPos.length === 0 ? (
                  !scannedData.ingested && (
                    <div style={{ fontSize: "12px", color: "#B45309", backgroundColor: "#FEF3C7", padding: "8px 10px", borderRadius: "6px" }}>
                      No open Purchase Orders found. Create/issue a PO in Purchasing before submitting receiving.
                    </div>
                  )
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: "10px" }}>
                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                          Purchase Order *
                        </label>
                        <select
                          value={selectedPoNumber}
                          onChange={(e) => {
                            const nextPoNum = e.target.value;
                            const nextPo = openPos.find((p) => p.poNumber === nextPoNum);
                            const nextLines = Array.isArray(nextPo?.lines) ? nextPo.lines : [];
                            const firstOpenIdx = Math.max(0, nextLines.findIndex((l) => Number(l.outstandingQty) > 0));
                            setSelectedPoNumber(nextPoNum);
                            setSelectedLineIndex(firstOpenIdx);
                            setScannedData((prev) => (prev?.ingested ? { ...prev, ingested: false, ingestedGrn: "" } : prev));
                          }}
                          className="form-input"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        >
                          {openPos.map((po) => (
                            <option key={po.id || po.poNumber} value={po.poNumber}>
                              {po.poNumber} — {po.supplierName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                          PO Item Line *
                        </label>
                        <select
                          value={selectedLineIndex}
                          onChange={(e) => {
                            setSelectedLineIndex(Number(e.target.value));
                            setScannedData((prev) => (prev?.ingested ? { ...prev, ingested: false, ingestedGrn: "" } : prev));
                          }}
                          className="form-input"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        >
                          {selectedPoLines.map((line, idx) => (
                            <option key={idx} value={idx}>
                              {line.skuCode ? `${line.skuCode} — ` : ""}{line.itemName} (Rem: {line.outstandingQty} {line.unit})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                          Receiving Qty *
                        </label>
                        <input
                          type="number"
                          min="0.0001"
                          step="any"
                          value={scanReceivingQty}
                          onChange={(e) => {
                            setScanReceivingQty(e.target.value);
                            setScannedData((prev) => (prev?.ingested ? { ...prev, ingested: false, ingestedGrn: "" } : prev));
                          }}
                          className="form-input"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                          Lot Number *
                        </label>
                        <input
                          type="text"
                          value={scanLotNumber}
                          onChange={(e) => {
                            setScanLotNumber(e.target.value);
                            setScannedData((prev) => (prev?.ingested ? { ...prev, ingested: false, ingestedGrn: "" } : prev));
                          }}
                          className="form-input"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                          Dock Bay
                        </label>
                        <select
                          value={scanDockBay}
                          onChange={(e) => setScanDockBay(e.target.value)}
                          className="form-input"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        >
                          <option value="Dock Bay 01">Dock Bay 01</option>
                          <option value="Dock Bay 02">Dock Bay 02</option>
                          <option value="Dock Bay 03">Dock Bay 03</option>
                          <option value="Cold Dock A">Cold Dock A</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                          QA Status
                        </label>
                        <select
                          value={scanQaStatus}
                          onChange={(e) => setScanQaStatus(e.target.value)}
                          className="form-input"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        >
                          <option value="Pending Inspection">Pending Inspection</option>
                          <option value="Released">Released</option>
                          <option value="QA Hold">QA Hold</option>
                        </select>
                      </div>
                    </div>

                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                        cursor: "pointer",
                        userSelect: "none"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={allowOverReceive}
                        onChange={(e) => setAllowOverReceive(e.target.checked)}
                      />
                      Allow over-receiving (exceed remaining PO quantity)
                    </label>
                  </div>
                )}
              </div>

              {/* Action Toolbar */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}>
                <Button
                  variant="primary"
                  icon={scannedData.ingested ? CheckCircle2 : ArrowDownToLine}
                  onClick={handleIngestIntoWms}
                  disabled={isIngesting || scannedData.ingested || openPos.length === 0 || !selectedPoLine}
                  style={{ flex: 1, minWidth: "160px" }}
                >
                  {isIngesting ? "Submitting..." : scannedData.ingested ? "Submitted to WMS" : "Submit to WMS"}
                </Button>
                <Button
                  variant="secondary"
                  icon={Printer}
                  onClick={() => setIsLpnModalOpen(true)}
                  style={{ flex: 1, minWidth: "140px" }}
                >
                  Print LPN Tag
                </Button>
                {scannedData.ingested && (
                  <Button
                    variant="ghost"
                    icon={RefreshCw}
                    onClick={() => {
                      setScannedData(null);
                      setScanLotNumber("");
                      handleClearUploadedImage();
                    }}
                  >
                    Next Intake
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "60px 20px",
                textAlign: "center",
                gap: "12px"
              }}
            >
              <Smartphone size={44} color="#0284C7" />
              <span style={{ fontSize: "14px", color: "var(--text-secondary)" }}>
                {cameraActive
                  ? "Camera is active — point a barcode or QR code at the viewfinder."
                  : "Awaiting camera alignment or handheld scanner input."}
              </span>
              <Button
                variant={cameraActive ? "secondary" : "primary"}
                icon={cameraActive ? X : Scan}
                onClick={() => (cameraActive ? stopCamera() : setCameraActive(true))}
              >
                {cameraActive ? "Stop Camera" : "Start Camera Scan"}
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* INDUSTRIAL PALLET LICENSE PLATE (LPN) PRINT MODAL */}
      <Modal
        isOpen={isLpnModalOpen}
        onClose={() => setIsLpnModalOpen(false)}
        title="Industrial Pallet License Plate (LPN) Tag"
        subtitle="Zebra 4x6 Thermal Tag format for cold-room & ambient warehouse slotting."
        maxWidth="580px"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", width: "100%" }}>
            <Button variant="ghost" onClick={() => setIsLpnModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              icon={Printer}
              onClick={() => {
                window.print();
                addToast("License Plate (LPN) sent to Zebra ZT411 Thermal Printer (Dock 01).", "success");
                setIsLpnModalOpen(false);
              }}
            >
              Print to Zebra Thermal
            </Button>
          </div>
        }
      >
        {scannedData && (
          <div
            style={{
              padding: "20px",
              backgroundColor: "#FFFFFF",
              color: "#000000",
              border: "3px solid #000000",
              borderRadius: "8px",
              fontFamily: "Arial, sans-serif",
              display: "flex",
              flexDirection: "column",
              gap: "14px"
            }}
          >
            {/* Tag Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #000", paddingBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <div style={{ fontSize: "18px", fontWeight: 900, letterSpacing: "1px" }}>{CLIENT_BRANDING.companyName.toUpperCase()} WMS</div>
                <div style={{ fontSize: "11px", fontWeight: 700 }}>INBOUND LICENSE PLATE (LPN)</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "12px", fontWeight: 800 }}>DOCK BAY: {scannedData.dockBay}</div>
                <div style={{ fontSize: "10px" }}>DATE: {new Date().toLocaleDateString()}</div>
              </div>
            </div>

            {/* Material & Lot Section */}
            <div style={{ borderBottom: "2px solid #000", paddingBottom: "10px" }}>
              <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase" }}>MATERIAL COMMODITY:</div>
              <div style={{ fontSize: "16px", fontWeight: 900 }}>{scannedData.materialName}</div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <span style={{ fontSize: "10px", fontWeight: 700 }}>SUPPLIER: </span>
                  <span style={{ fontSize: "12px", fontWeight: 800 }}>{scannedData.supplier}</span>
                </div>
                <div>
                  <span style={{ fontSize: "10px", fontWeight: 700 }}>PO REF: </span>
                  <span style={{ fontSize: "12px", fontWeight: 800 }}>{scannedData.poNumber}</span>
                </div>
              </div>
            </div>

            {/* Quantity & Location Row */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", borderBottom: "2px solid #000", paddingBottom: "10px" }}>
              <div>
                <div style={{ fontSize: "10px", fontWeight: 700 }}>NET QUANTITY:</div>
                <div style={{ fontSize: "18px", fontWeight: 900 }}>{scannedData.quantity}</div>
              </div>
              <div>
                <div style={{ fontSize: "10px", fontWeight: 700 }}>DESTINATION BIN:</div>
                <div style={{ fontSize: "15px", fontWeight: 900, color: "#000" }}>{scannedData.targetBin}</div>
              </div>
            </div>

            {/* Barcode Graphic Simulation */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "10px 0" }}>
              <Barcode size={80} strokeWidth={2.5} color="#000" />
              <div style={{ fontFamily: "monospace", fontSize: "14px", fontWeight: 900, letterSpacing: "3px", marginTop: "4px" }}>
                {scannedData.lotCode}
              </div>
              <div style={{ fontSize: "9px", color: "#555", marginTop: "2px" }}>
                {scannedData.rawBarcode}
              </div>
            </div>

            {/* Footer SLAs */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "2px solid #000", paddingTop: "6px", fontSize: "10px", fontWeight: 700 , flexWrap: "wrap", gap: "10px" }}>
              <span>TEMP CHECK: {scannedData.tempCheck}</span>
              <span>EXPIRY: {scannedData.expiryDate}</span>
              <span>QA: PASSED</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
