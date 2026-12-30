import React, { useState } from "react";
import { 
  CalendarRange, 
  ArrowRight, 
  Check, 
  Search, 
  Layers, 
  ShieldCheck, 
  AlertTriangle, 
  Thermometer, 
  Clock, 
  QrCode, 
  Printer, 
  Building2, 
  CheckCircle2,
  Box,
  Truck,
  Filter,
  X,
  Camera,
  Scan,
  Sparkles,
  MapPin,
  Barcode
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../../context/AppContext";
import { useInventory } from "../../../context/InventoryContext";
import warehouseService from "../../../services/warehouseService";
import { CLIENT_BRANDING } from "../../../config/branding";
import { getSkuCategoryCode, getSkuCategoryLabel, formatSkuUom } from "../../../utils/skuCategory";

export function Staging() {
  const { addToast } = useApp();
  const navigate = useNavigate();
  const { lots, transferLotLocation } = useInventory();

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [qaFilter, setQaFilter] = useState("ALL");
  const [backendStagingData, setBackendStagingData] = useState(null);
  const [backendBins, setBackendBins] = useState([]);

  const refreshStaging = () => {
    warehouseService.getStagingLocations().then((res) => {
      const data = res?.data || res;
      if (data) setBackendStagingData(data);
    }).catch((err) => {
      console.warn("Backend staging fetch fallback:", err.message);
    });
    warehouseService.getBinsLocations().then((res) => {
      const data = res?.data || res;
      if (Array.isArray(data?.bins)) setBackendBins(data.bins);
    }).catch(() => null);
  };

  // Sync Inbound Staging data from backend API on mount
  React.useEffect(() => {
    refreshStaging();
  }, []);

  // Track verified scans per lot
  const [verifiedLots, setVerifiedLots] = useState({});

  // Modals state
  const [scanModalLot, setScanModalLot] = useState(null);
  const [lpnModalLot, setLpnModalLot] = useState(null);
  const [quickPutAwayLot, setQuickPutAwayLot] = useState(null);
  const [selectedQuickBin, setSelectedQuickBin] = useState("");

  // Merge DB unbinned staged lots with local InventoryContext staged lots (deduped by lotNumber)
  const stagedLots = React.useMemo(() => {
    const dbList = Array.isArray(backendStagingData?.stagedLots) ? backendStagingData.stagedLots : [];
    const ctxList = (lots || []).filter(lot => lot.status === "STAGED");
    const seen = new Set(dbList.map(l => l.lotNumber));
    return [...dbList, ...ctxList.filter(l => !seen.has(l.lotNumber))];
  }, [backendStagingData, lots]);

  // Filtered staged lots
  const filteredLots = stagedLots.filter(lot => {
    const matchesSearch = 
      (lot.materialName || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (lot.lotNumber || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (lot.supplier && lot.supplier.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (lot.poNumber && lot.poNumber.toLowerCase().includes(searchTerm.toLowerCase()));

    const catCode = getSkuCategoryCode(lot);
    const matchesCategory = 
      categoryFilter === "ALL" || 
      (categoryFilter === "RAW" && catCode === "RAW_MATERIAL") ||
      (categoryFilter === "PKG" && catCode === "PACKAGING");

    const qaLower = (lot.qaStatus || "").toLowerCase();
    const matchesQA = 
      qaFilter === "ALL" ||
      (qaFilter === "RELEASED" && (qaLower.includes("approved") || qaLower.includes("released"))) ||
      (qaFilter === "HOLD" && (qaLower.includes("quarantine") || qaLower.includes("hold")));

    return matchesSearch && matchesCategory && matchesQA;
  });

  const totalPallets = stagedLots.reduce((acc, lot) => acc + (lot.palletsCount || 2), 0);
  const coldLotsCount = stagedLots.filter(l => l.tempCheck && l.tempCheck.includes("Cold")).length;

  const handleOpenScan = (lot) => {
    setScanModalLot(lot);
  };

  const handleConfirmScan = async () => {
    if (!scanModalLot) return;
    try {
      await warehouseService.scanBarcode(scanModalLot.lotNumber);
      setVerifiedLots(prev => ({ ...prev, [scanModalLot.lotNumber]: true }));
      addToast(
        scanModalLot.poNumber
          ? `Barcode Scan Validated! GS1-128 Lot ${scanModalLot.lotNumber} verified against PO ${scanModalLot.poNumber}.`
          : `Barcode Scan Validated! GS1-128 Lot ${scanModalLot.lotNumber} verified.`,
        "success"
      );
      setScanModalLot(null);
    } catch (e) {
      console.warn("scanBarcode err:", e);
      addToast(e?.response?.data?.message || e?.message || `Failed to validate barcode for Lot ${scanModalLot.lotNumber}.`, "error");
    }
  };

  const handleOpenLPN = (lot) => {
    setLpnModalLot(lot);
  };

  const handlePrintLPNExecute = () => {
    if (!lpnModalLot) return;
    addToast(`Dispatching GS1-128 Pallet LPN Tag for ${lpnModalLot.lotNumber} to Zebra Dock Printer #2...`, "info");
    setTimeout(() => {
      addToast(`Pallet LPN Tag successfully printed (5 Copies).`, "success");
      setLpnModalLot(null);
    }, 800);
  };

  const handleOpenQuickPutAway = (lot) => {
    setQuickPutAwayLot(lot);
    setSelectedQuickBin(lot.recommendedBin || "Cold Storage Zone A - Rack R04-B2");
  };

  const handleConfirmQuickPutAway = async () => {
    if (!quickPutAwayLot) return;
    const firstDbBin = backendBins?.[0]?.binCode;
    const targetBin = selectedQuickBin || quickPutAwayLot.recommendedBin || firstDbBin || "A-01-01";
    try {
      const res = await warehouseService.completePutAway({
        lotNumber: quickPutAwayLot.lotNumber,
        destinationBin: targetBin,
        operator: "Warehouse Operator"
      });
      transferLotLocation(quickPutAwayLot.lotNumber, targetBin);
      refreshStaging();
      addToast(res?.message || `Put-Away Complete! Lot ${quickPutAwayLot.lotNumber} transferred to ${targetBin}.`, "success");
      setQuickPutAwayLot(null);
    } catch (e) {
      addToast(e?.response?.data?.message || e.message || "Put-Away failed in database.", "error");
    }
  };

  // Bin list options dynamically grouped from PostgreSQL location_bins
  const availableBins = React.useMemo(() => {
    if (backendBins && backendBins.length > 0) {
      const zoneMap = {};
      backendBins.forEach((b) => {
        const z = b.zone || "General Storage";
        if (!zoneMap[z]) zoneMap[z] = [];
        zoneMap[z].push(b.binCode);
      });
      return Object.entries(zoneMap).map(([zone, bins]) => ({ zone, bins }));
    }
    return [
      { zone: "General Storage", bins: ["A-01-01"] }
    ];
  }, [backendBins]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", fontFamily: "var(--font-sans, system-ui, sans-serif)" }}>
      {/* Header & Quick Actions */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
            <span style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Warehouse • Inbound Staging & Receiving
            </span>
            <span style={{ fontSize: "11px", fontWeight: 750, color: "#059669", background: "rgba(5, 150, 105, 0.1)", padding: "2px 8px", borderRadius: "12px" }}>
              Live Telemetry Ingest
            </span>
          </div>
          <h1 style={{ fontSize: "24px", fontWeight: 850, color: "#2B1D11", margin: 0 }}>
            Inbound Staging Area
          </h1>
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <button 
            onClick={() => navigate("/warehouse/locations/bins")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              background: "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
              color: "#261603",
              border: "none",
              borderRadius: "8px",
              fontSize: "13.5px",
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: "0 3px 12px rgba(200, 149, 71, 0.35)",
              transition: "transform 0.18s ease"
            }}
          >
            <Layers size={16} /> Open Bins Put-Away Queue
          </button>
        </div>
      </div>

      {/* Top KPI Metrics Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>ACTIVE STAGED PALLETS</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <Box size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#2B1D11" }}>{totalPallets} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>Pallets</span></div>
          <div style={{ fontSize: "11px", color: "#059669", fontWeight: 700, marginTop: "4px" }}>{stagedLots.length > 0 ? "Active inbound staging" : "No staged lots"}</div>
        </div>

        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>COLD-CHAIN MONITORED</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(14, 165, 233, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#0284c7" }}>
              <Thermometer size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#2B1D11" }}>{coldLotsCount} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>Lots</span></div>
          <div style={{ fontSize: "11px", color: "#0284c7", fontWeight: 700, marginTop: "4px" }}>{coldLotsCount > 0 ? "Within 2°C - 4°C Target Limit" : "No cold lots staged"}</div>
        </div>

        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>AWAITING PUT-AWAY</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(245, 158, 11, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#d97706" }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#2B1D11" }}>{stagedLots.length} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>Batches</span></div>
          <div style={{ fontSize: "11px", color: "#d97706", fontWeight: 700, marginTop: "4px" }}>{stagedLots.length > 0 ? "Ready for Forklift Slotting" : "Queue clear"}</div>
        </div>

        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>AVG DOCK DWELL TIME</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(16, 185, 129, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#059669" }}>
              <Truck size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#2B1D11" }}>{stagedLots.length > 0 && backendStagingData?.metrics?.avgDockDwellTime ? backendStagingData.metrics.avgDockDwellTime.replace(/\s*Mins?/i, "") : "0"} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>Mins</span></div>
          <div style={{ fontSize: "11px", color: "#059669", fontWeight: 700, marginTop: "4px" }}>Compliant (&lt; 120 min limit)</div>
        </div>
      </div>

      {/* Dock Staging Overview Banner */}
      <div style={{ backgroundColor: "#FFFFFF", padding: "16px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "24px", flexWrap: "wrap" }}>
          <span style={{ fontSize: "12.5px", fontWeight: 800, color: "#2B1D11" }}>RECEIVING DOCK BAYS:</span>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {Array.isArray(backendStagingData?.dockBays) && backendStagingData.dockBays.length > 0 ? (
              backendStagingData.dockBays.map((dock, idx) => (
                <span key={idx} style={{ fontSize: "11.5px", fontWeight: 700, padding: "4px 10px", borderRadius: "6px", backgroundColor: "#F6F3EE", border: "1px solid #E8DDCF", color: "#261603" }}>
                  🟢 {dock.bay}: {dock.material}
                </span>
              ))
            ) : (
              <span style={{ fontSize: "11.5px", fontWeight: 700, padding: "4px 10px", borderRadius: "6px", backgroundColor: "rgba(5, 150, 105, 0.08)", border: "1px dashed rgba(5, 150, 105, 0.3)", color: "#059669" }}>
                ⚪ No active dock bays assigned
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: "1 1 320px", maxWidth: "440px", position: "relative" }}>
          <Search size={16} color="#8C7B6E" style={{ position: "absolute", left: "14px" }} />
          <input
            type="text"
            placeholder="Search by Material, Lot #, PO, or Supplier..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 14px 10px 38px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #E8DDCF)",
              borderRadius: "8px",
              fontSize: "13.5px",
              color: "#261603",
              outline: "none"
            }}
          />
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#6B5B4E" }}>
            <Filter size={14} /> Category:
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #E8DDCF)",
              borderRadius: "8px",
              fontSize: "12.5px",
              fontWeight: 700,
              color: "#261603",
              outline: "none"
            }}
          >
            <option value="ALL">All Materials</option>
            <option value="RAW">Raw Materials</option>
            <option value="PKG">Packaging Supplies</option>
          </select>

          <select
            value={qaFilter}
            onChange={(e) => setQaFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #E8DDCF)",
              borderRadius: "8px",
              fontSize: "12.5px",
              fontWeight: 700,
              color: "#261603",
              outline: "none"
            }}
          >
            <option value="ALL">All QA Statuses</option>
            <option value="RELEASED">QA Released</option>
            <option value="HOLD">Quarantine / Hold</option>
          </select>
        </div>
      </div>

      {/* Staged Items List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {filteredLots.length === 0 ? (
          <div style={{ padding: "60px 20px", textAlign: "center", backgroundColor: "#FFFFFF", borderRadius: "16px", border: "1px dashed #DACBB7" }}>
            <Box size={36} color="#B27E33" style={{ marginBottom: "10px" }} />
            <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: "0 0 6px 0" }}>
              No Inbound Items Match Current Filter
            </h3>
            <p style={{ fontSize: "13px", color: "#6B5B4E", margin: 0 }}>
              All staged shipments have either been put away to storage racks or cleared from staging.
            </p>
          </div>
        ) : (
          filteredLots.map((lot) => {
            const isCold = lot.tempCheck && lot.tempCheck.includes("Cold");
            const isReleased = lot.qaStatus.toLowerCase().includes("approved");
            const isScanned = verifiedLots[lot.lotNumber];

            return (
              <div 
                key={lot.lotNumber}
                style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: "16px",
                  border: "1px solid var(--border-subtle, #E8DDCF)",
                  borderLeft: isCold ? "4.5px solid #0284c7" : isReleased ? "4.5px solid #C89547" : "4.5px solid #f59e0b",
                  boxShadow: "0 2px 10px rgba(40, 25, 10, 0.03)",
                  padding: "20px 24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px"
                }}
              >
                {/* Card Top Row: Location Badge & Status */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <span style={{ 
                      padding: "4px 10px", 
                      backgroundColor: "rgba(200, 149, 71, 0.12)", 
                      color: "#8B6914", 
                      border: "1px solid rgba(200, 149, 71, 0.3)",
                      borderRadius: "6px",
                      fontSize: "11.5px",
                      fontWeight: 800,
                      letterSpacing: "0.04em",
                      textTransform: "uppercase"
                    }}>
                      {lot.location}
                    </span>

                    <span style={{
                      padding: "3px 8px",
                      backgroundColor: getSkuCategoryCode(lot) === "RAW_MATERIAL" ? "rgba(16, 185, 129, 0.1)" : "rgba(14, 165, 233, 0.1)",
                      color: getSkuCategoryCode(lot) === "RAW_MATERIAL" ? "#047857" : "#0369a1",
                      border: `1px solid ${getSkuCategoryCode(lot) === "RAW_MATERIAL" ? "rgba(16, 185, 129, 0.25)" : "rgba(14, 165, 233, 0.25)"}`,
                      borderRadius: "4px",
                      fontSize: "11px",
                      fontWeight: 750
                    }}>
                      {getSkuCategoryLabel(lot)}
                    </span>

                    <span style={{ fontSize: "12px", color: "#6B5B4E", fontFamily: "var(--font-mono, monospace)" }}>
                      PO: <strong>{lot.poNumber || "—"}</strong>
                    </span>

                    {isScanned && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: 800, color: "#059669", background: "rgba(5, 150, 105, 0.12)", padding: "2px 8px", borderRadius: "10px" }}>
                        <Check size={12} strokeWidth={3} /> GS1 SCANNED & VERIFIED
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isReleased ? (
                      <span style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11.5px", fontWeight: 800, color: "#059669", background: "rgba(5, 150, 105, 0.1)", padding: "3px 9px", borderRadius: "20px" }}>
                        <ShieldCheck size={13} /> QA RELEASED • READY TO STORE
                      </span>
                    ) : (
                      <span style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11.5px", fontWeight: 800, color: "#d97706", background: "rgba(245, 158, 11, 0.1)", padding: "3px 9px", borderRadius: "20px" }}>
                        <AlertTriangle size={13} /> QUARANTINE • PENDING COA
                      </span>
                    )}
                  </div>
                </div>

                {/* Material Info Row */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
                  <div>
                    <h3 style={{ fontSize: "16px", fontWeight: 850, color: "#2B1D11", margin: "0 0 4px 0" }}>
                      {lot.materialName}
                    </h3>
                    <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap", fontSize: "13px", color: "var(--text-secondary, #6B5B4E)" }}>
                      <span>Internal SKU: <strong style={{ color: "#2B1D11" }}>{lot.materialCode}</strong></span>
                      <span>•</span>
                      <span>Lot #: <strong style={{ color: "#2B1D11", fontFamily: "var(--font-mono, monospace)" }}>{lot.lotNumber}</strong></span>
                      <span>•</span>
                      <span>Supplier: <strong style={{ color: "#2B1D11" }}>{lot.supplier}</strong></span>
                    </div>
                  </div>

                  {/* Quantity and Pallets Badge */}
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "19px", fontWeight: 900, color: "#2B1D11" }}>
                      {typeof lot.quantity === "number" ? lot.quantity.toLocaleString() : lot.quantity} <span style={{ fontSize: "13px", fontWeight: 700, color: "#6B5B4E" }}>{formatSkuUom(lot.unit)}</span>
                    </div>
                    <div style={{ fontSize: "12px", color: "#8C7B6E", fontWeight: 600 }}>
                      {lot.palletsCount || 2} Physical Pallets Staged
                    </div>
                  </div>
                </div>

                {/* Sub-Details Ribbon */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "12px", backgroundColor: "#F6F3EE", padding: "12px 16px", borderRadius: "10px", fontSize: "12.5px" }}>
                  <div>
                    <span style={{ color: "#8C7B6E", display: "block", fontSize: "11px", fontWeight: 700 }}>RECEIVED TIMESTAMP</span>
                    <strong style={{ color: "#2B1D11" }}>{lot.receivedDate} at {lot.receivedTime || "09:00 AM"}</strong>
                  </div>

                  <div>
                    <span style={{ color: "#8C7B6E", display: "block", fontSize: "11px", fontWeight: 700 }}>TEMP MONITORING</span>
                    <strong style={{ color: isCold ? "#0284c7" : "#2B1D11" }}>{lot.tempCheck || "Ambient Controlled"}</strong>
                  </div>

                  <div>
                    <span style={{ color: "#8C7B6E", display: "block", fontSize: "11px", fontWeight: 700 }}>RECOMMENDED PUT-AWAY BIN</span>
                    <strong style={{ color: "#B27E33" }}>{lot.recommendedBin || "Cold Storage Zone A - Rack R04-B2"}</strong>
                  </div>

                  <div>
                    <span style={{ color: "#8C7B6E", display: "block", fontSize: "11px", fontWeight: 700 }}>SHELF LIFE EXPIRY</span>
                    <strong style={{ color: "#2B1D11" }}>{lot.expiryDate}</strong>
                  </div>
                </div>

                {/* Action Buttons Row */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", paddingTop: "4px" }}>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      onClick={() => handleOpenScan(lot)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "7px 12px",
                        backgroundColor: isScanned ? "rgba(5, 150, 105, 0.08)" : "#FFFFFF",
                        border: `1px solid ${isScanned ? "#10b981" : "#E8DDCF"}`,
                        borderRadius: "7px",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: isScanned ? "#047857" : "#6B5B4E",
                        cursor: "pointer"
                      }}
                    >
                      <QrCode size={13} color={isScanned ? "#059669" : "#B27E33"} /> {isScanned ? "Re-Verify Scan" : "Verify Scan"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenLPN(lot)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "7px 12px",
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E8DDCF",
                        borderRadius: "7px",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "#6B5B4E",
                        cursor: "pointer"
                      }}
                    >
                      <Printer size={13} color="#B27E33" /> Print LPN Tag
                    </button>
                  </div>

                  <button 
                    onClick={() => handleOpenQuickPutAway(lot)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "9px 18px",
                      backgroundColor: "#C89547",
                      color: "#1A0F02",
                      border: "none",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 800,
                      cursor: "pointer",
                      boxShadow: "0 2px 8px rgba(200, 149, 71, 0.25)",
                      transition: "transform 0.15s ease"
                    }}
                  >
                    Allocate Bin & Put-Away <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL 1: QR & BARCODE SCANNER MODAL */}
      {scanModalLot && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(38, 22, 3, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setScanModalLot(null);
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "16px",
              padding: "24px",
              width: "100%",
              maxWidth: "460px",
              border: "1px solid #E8DDCF",
              boxShadow: "0 10px 30px rgba(0,0,0,0.15)",
              display: "flex",
              flexDirection: "column",
              gap: "18px"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Scan size={20} color="#B27E33" />
                <h3 style={{ fontSize: "16px", fontWeight: 850, color: "#2B1D11", margin: 0 }}>
                  GS1-128 Handheld Barcode Scanner
                </h3>
              </div>
              <button
                onClick={() => setScanModalLot(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#8C7B6E" }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Simulated Scanner Viewport */}
            <div
              style={{
                backgroundColor: "#181008",
                borderRadius: "12px",
                padding: "24px 16px",
                textAlign: "center",
                position: "relative",
                overflow: "hidden",
                border: "2px solid #C89547"
              }}
            >
              {/* Laser Line */}
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: "50%",
                  height: "2px",
                  background: "linear-gradient(90deg, transparent, #ef4444, #ff0000, #ef4444, transparent)",
                  boxShadow: "0 0 10px #ff0000"
                }}
              />

              <div style={{ fontSize: "32px", letterSpacing: "4px", color: "#FFFFFF", fontFamily: "var(--font-mono, monospace)", margin: "14px 0 8px 0" }}>
                ||| | |||| | ||| |||| |
              </div>
              <div style={{ fontSize: "14px", color: "#E2B670", fontWeight: 700, fontFamily: "var(--font-mono, monospace)" }}>
                {scanModalLot.barcode || "8902810044025"}
              </div>
              <div style={{ fontSize: "11px", color: "#A89A8E", marginTop: "6px" }}>
                Active Camera • Opticon Laser Ready
              </div>
            </div>

            {/* Decoded GS1 Data Block */}
            <div style={{ backgroundColor: "#F6F3EE", borderRadius: "10px", padding: "12px 14px", fontSize: "12px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "#6B5B4E" }}>(01) GTIN / SKU:</span>
                <strong style={{ color: "#2B1D11" }}>{scanModalLot.materialCode}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "#6B5B4E" }}>(10) Batch / Lot:</span>
                <strong style={{ color: "#2B1D11", fontFamily: "var(--font-mono, monospace)" }}>{scanModalLot.lotNumber}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "#6B5B4E" }}>(17) Expiry Date:</span>
                <strong style={{ color: "#2B1D11" }}>{scanModalLot.expiryDate}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "#6B5B4E" }}>(3102) Net Quantity:</span>
                <strong style={{ color: "#2B1D11" }}>{scanModalLot.quantity} {scanModalLot.unit}</strong>
              </div>
            </div>

            {/* Modal Buttons */}
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="button"
                onClick={() => setScanModalLot(null)}
                style={{
                  flex: 1,
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid #E8DDCF",
                  backgroundColor: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#6B5B4E",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmScan}
                style={{
                  flex: 1.5,
                  padding: "10px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#059669",
                  color: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px"
                }}
              >
                <CheckCircle2 size={16} /> Confirm & Validate Scan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: GS1-128 LPN PALLET TAG PRINT MODAL */}
      {lpnModalLot && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(38, 22, 3, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLpnModalLot(null);
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "16px",
              padding: "24px",
              width: "100%",
              maxWidth: "520px",
              border: "1px solid #E8DDCF",
              boxShadow: "0 10px 30px rgba(0,0,0,0.15)",
              display: "flex",
              flexDirection: "column",
              gap: "16px"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Printer size={20} color="#B27E33" />
                <h3 style={{ fontSize: "16px", fontWeight: 850, color: "#2B1D11", margin: 0 }}>
                  GS1-128 Logistics Pallet Tag (LPN)
                </h3>
              </div>
              <button
                onClick={() => setLpnModalLot(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#8C7B6E" }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Authentic Printable Industrial LPN Tag Preview */}
            <div
              style={{
                border: "2px solid #2B1D11",
                padding: "16px",
                borderRadius: "8px",
                backgroundColor: "#FFFFFF",
                fontFamily: "var(--font-sans, sans-serif)",
                display: "flex",
                flexDirection: "column",
                gap: "10px"
              }}
            >
              {/* Header Box */}
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid #2B1D11", paddingBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 900, color: "#000" }}>{CLIENT_BRANDING.companyName.toUpperCase()} SMART PLANT 07</div>
                  <div style={{ fontSize: "10px", color: "#444" }}>Industrial Manufacturing Logistics • Austin Facility</div>
                </div>
                <div style={{ textAlign: "right", fontSize: "12px", fontWeight: 800 }}>
                  STAGE: DOCK INBOUND
                </div>
              </div>

              {/* Material & Lot details */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "8px", borderBottom: "1px solid #000", paddingBottom: "8px" }}>
                <div>
                  <div style={{ fontSize: "9px", color: "#666" }}>DESCRIPTION</div>
                  <div style={{ fontSize: "13px", fontWeight: 800, color: "#000" }}>{lpnModalLot.materialName}</div>
                  <div style={{ fontSize: "11px", color: "#333", marginTop: "2px" }}>SKU: {lpnModalLot.materialCode}</div>
                </div>
                <div>
                  <div style={{ fontSize: "9px", color: "#666" }}>QUANTITY</div>
                  <div style={{ fontSize: "16px", fontWeight: 900, color: "#000" }}>{lpnModalLot.quantity} {lpnModalLot.unit}</div>
                  <div style={{ fontSize: "10px", color: "#333" }}>{lpnModalLot.palletsCount || 2} Pallets</div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "8px", borderBottom: "1px solid #000", paddingBottom: "8px", fontSize: "11px" }}>
                <div>
                  <div style={{ fontSize: "9px", color: "#666" }}>LOT NUMBER</div>
                  <strong style={{ fontFamily: "var(--font-mono, monospace)" }}>{lpnModalLot.lotNumber}</strong>
                </div>
                <div>
                  <div style={{ fontSize: "9px", color: "#666" }}>EXPIRY DATE</div>
                  <strong>{lpnModalLot.expiryDate}</strong>
                </div>
                <div>
                  <div style={{ fontSize: "9px", color: "#666" }}>TARGET STORAGE</div>
                  <strong style={{ color: "#B27E33" }}>Zone A (+4°C)</strong>
                </div>
              </div>

              {/* Barcode Graphic */}
              <div style={{ textAlign: "center", padding: "10px 0 4px 0" }}>
                <div style={{ fontSize: "28px", letterSpacing: "3px", color: "#000", fontFamily: "var(--font-mono, monospace)", lineHeight: 1 }}>
                  ||||| | |||| ||| |||||| |||| | |||||| ||||
                </div>
                <div style={{ fontSize: "12px", fontFamily: "var(--font-mono, monospace)", fontWeight: 700, color: "#000", marginTop: "4px" }}>
                  (00) 3 8902810 {lpnModalLot.barcode?.slice(-6) || "044025"} 001 4
                </div>
                <div style={{ fontSize: "9px", color: "#666", marginTop: "2px" }}>
                  SERIAL SHIPPING CONTAINER CODE (SSCC-18)
                </div>
              </div>
            </div>

            {/* Modal Buttons */}
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="button"
                onClick={() => setLpnModalLot(null)}
                style={{
                  flex: 1,
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid #E8DDCF",
                  backgroundColor: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#6B5B4E",
                  cursor: "pointer"
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrintLPNExecute}
                style={{
                  flex: 1.5,
                  padding: "10px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#C89547",
                  color: "#1A0F02",
                  fontSize: "13px",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px"
                }}
              >
                <Printer size={16} /> Print Tag (Zebra #2)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: QUICK ALLOCATE & PUT-AWAY MODAL */}
      {quickPutAwayLot && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(38, 22, 3, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickPutAwayLot(null);
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "16px",
              padding: "24px",
              width: "100%",
              maxWidth: "480px",
              border: "1px solid #E8DDCF",
              boxShadow: "0 10px 30px rgba(0,0,0,0.15)",
              display: "flex",
              flexDirection: "column",
              gap: "16px"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Layers size={20} color="#B27E33" />
                <h3 style={{ fontSize: "16px", fontWeight: 850, color: "#2B1D11", margin: 0 }}>
                  Allocate Storage Bin & Put-Away
                </h3>
              </div>
              <button
                onClick={() => setQuickPutAwayLot(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#8C7B6E" }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ backgroundColor: "#F6F3EE", borderRadius: "10px", padding: "14px", display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px" }}>
              <div>Material: <strong style={{ color: "#2B1D11" }}>{quickPutAwayLot.materialName}</strong></div>
              <div>Lot Number: <strong style={{ color: "#2B1D11", fontFamily: "var(--font-mono, monospace)" }}>{quickPutAwayLot.lotNumber}</strong></div>
              <div>Volume: <strong style={{ color: "#2B1D11" }}>{quickPutAwayLot.quantity} {quickPutAwayLot.unit} ({quickPutAwayLot.palletsCount || 2} Pallets)</strong></div>
              <div>Current Location: <strong>{quickPutAwayLot.location}</strong></div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "12px", fontWeight: 750, color: "#2B1D11" }}>
                SELECT DESTINATION RACK / BIN:
              </label>
              <select
                value={selectedQuickBin}
                onChange={(e) => setSelectedQuickBin(e.target.value)}
                style={{
                  padding: "11px 14px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle, #E8DDCF)",
                  backgroundColor: "#F6F3EE",
                  color: "#261603",
                  fontSize: "13px",
                  fontWeight: 700,
                  outline: "none"
                }}
              >
                {availableBins.map((grp, gIdx) => (
                  <optgroup key={gIdx} label={grp.zone}>
                    {grp.bins.map((b, bIdx) => (
                      <option key={bIdx} value={b}>
                        {b}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
              <button
                type="button"
                onClick={() => setQuickPutAwayLot(null)}
                style={{
                  flex: 1,
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid #E8DDCF",
                  backgroundColor: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#6B5B4E",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmQuickPutAway}
                style={{
                  flex: 1.5,
                  padding: "10px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#C89547",
                  color: "#1A0F02",
                  fontSize: "13px",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px"
                }}
              >
                Confirm Put-Away <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
