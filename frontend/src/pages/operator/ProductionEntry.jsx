import { useSearchParams, useNavigate } from "react-router-dom";
import React, { useState, useEffect } from "react";
import {
  Plus,
  Minus,
  Send,
  CheckCircle2,
  AlertOctagon,
  TrendingUp,
  FlaskConical,
  Scale,
  ShieldCheck,
  Boxes,
  Barcode,
  ArrowRight,
  ArrowLeft,
  ClipboardList,
  Briefcase,
  FileText
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useProduction } from "../../context/ProductionContext";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function ProductionEntry() {
  const navigate = useNavigate();
  const { setProductionOrders } = useProduction();
  const { addToast, user } = useApp();
  const operatorDisplayName = user?.firstName
    ? `${user.firstName} ${user.lastName || ""}`.trim()
    : (user?.name || "Line Operator");
  const [searchParams] = useSearchParams();
  const orderNumberParam = searchParams.get("orderNumber");

  // Stage Switcher: 'PACKAGING' vs 'PROCESSING'
  const [operatorStage, setOperatorStage] = useState("PROCESSING");
  // Guided sub-step wizard index (prevents mixing all steps together on one screen)
  const [processingPanelStep, setProcessingPanelStep] = useState(1);
  const [packagingPanelStep, setPackagingPanelStep] = useState(1);

  const [serverData, setServerData] = useState(null);

  const fallbackOrder = {
    id: "",
    orderNumber: "No Active Order",
    productName: "No Assigned Order",
    line: "—",
    targetQuantity: 0,
    producedQuantity: 0,
    scrapQuantity: 0,
    reworkQuantity: 0,
    unit: "Units"
  };

  const getSafeString = (val, fallback = "") => {
    if (!val) return fallback;
    if (typeof val === "string") return val;
    if (typeof val === "object") return val.name || val.code || val.skuCode || val.orderNumber || val.id || fallback;
    return String(val);
  };

  const activeOrder = {
    id: getSafeString(serverData?.orderId || fallbackOrder.id, ""),
    orderNumber: getSafeString(serverData?.activeOrderNumber || serverData?.orderNumber || fallbackOrder.orderNumber, "No Active Order"),
    productName: getSafeString(serverData?.productName || fallbackOrder.productName, "No Assigned Order"),
    line: getSafeString(serverData?.lineName || fallbackOrder.line, "—"),
    status: getSafeString(serverData?.status || "IDLE"),
    targetQuantity: serverData?.targetQuantity !== undefined ? serverData.targetQuantity : fallbackOrder.targetQuantity,
    producedQuantity: serverData?.producedQuantity !== undefined ? serverData.producedQuantity : fallbackOrder.producedQuantity,
    scrapQuantity: serverData?.scrapQuantity !== undefined ? serverData.scrapQuantity : fallbackOrder.scrapQuantity,
    reworkQuantity: serverData?.reworkQuantity !== undefined ? serverData.reworkQuantity : fallbackOrder.reworkQuantity,
    unit: getSafeString(serverData?.unit || fallbackOrder.unit, "Units")
  };

  // Packaging Stepper & Scrap
  const [producedAdd, setProducedAdd] = useState(250);
  const [scrapAdd, setScrapAdd] = useState(5);
  const [reworkAdd, setReworkAdd] = useState(0);
  const [lastLoggedMessage, setLastLoggedMessage] = useState(null);

  // Loading states
  const [submittingLog, setSubmittingLog] = useState(false);
  const [loggingScrap, setLoggingScrap] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Ledger & Modals
  const [recentLogs, setRecentLogs] = useState([]);
  const [isScrapModalOpen, setIsScrapModalOpen] = useState(false);
  const [defectCode, setDefectCode] = useState("Vacuum Seal Leak / Leaker Pouch");
  const [scrapNotes, setScrapNotes] = useState("Found during exit inspection");

  // Processing Operator States
  const [selectedIngredient, setSelectedIngredient] = useState("");
  const [targetKg, setTargetKg] = useState(0);
  const [actualKg, setActualKg] = useState(0);
  const [ingredientLot, setIngredientLot] = useState("");
  const [vesselTemp, setVesselTemp] = useState(0);
  const [vesselRpm, setVesselRpm] = useState(0);
  const [vesselPressure, setVesselPressure] = useState(0);
  const [isCcpModalOpen, setIsCcpModalOpen] = useState(false);
  const [digitalPin, setDigitalPin] = useState("");
  const [wipVolume, setWipVolume] = useState(0);
  const [targetVesselTank, setTargetVesselTank] = useState("");
  const [activeRecipeStep, setActiveRecipeStep] = useState(1);

  // Packaging Operator States
  const [selectedWipLot, setSelectedWipLot] = useState("");
  const [cappingTorque, setCappingTorque] = useState(0);
  const [totalCases, setTotalCases] = useState(0);
  const [targetFgBin, setTargetFgBin] = useState("");

  const targetQty = Number(activeOrder.targetQuantity) || 0;
  const currentProduced = Number(activeOrder.producedQuantity) || 0;
  const pctComplete = targetQty > 0 ? Math.min(100, Math.round((currentProduced / targetQty) * 100)) : 0;

  const fetchLiveStatus = () => {
    dashboardService.getProductionEntryStatus(orderNumberParam)
      .then(data => {
        if (data) {
          const resObj = data.data || data;
          setServerData(resObj);
          const ordNum = String(resObj.activeOrderNumber || resObj.orderNumber || "").toUpperCase();
          const ordType = String(resObj.orderType || "").toUpperCase();
          if (ordType === "PACKAGING" || ordNum.startsWith("PKG-")) {
            setOperatorStage("PACKAGING");
          } else if (ordType === "PROCESSING" || ordNum.startsWith("PO-PROC-")) {
            setOperatorStage("PROCESSING");
          }
          if (Array.isArray(resObj.recentLogs)) {
            setRecentLogs(resObj.recentLogs);
          }
          if (resObj.ingredients && resObj.ingredients.length > 0) {
            setSelectedIngredient(resObj.ingredients[0].name);
            setTargetKg(Number(resObj.ingredients[0].quantity));
            setActualKg(Number(resObj.ingredients[0].quantity));
            setIngredientLot(`LOT-${resObj.ingredients[0].skuCode || 'RM-MEAT-2026'}`);
          }
          if (resObj.batch) {
            if (resObj.batch.currentStep) setActiveRecipeStep(resObj.batch.currentStep);
            if (resObj.batch.tankNumber) setTargetVesselTank(resObj.batch.tankNumber);
            if (resObj.batch.actualVolume) setWipVolume(Number(resObj.batch.actualVolume));
            if (resObj.batch.batchNumber) setSelectedWipLot(resObj.batch.batchNumber);
          }
          if (resObj.wipLots && resObj.wipLots.length > 0) {
            setSelectedWipLot(resObj.wipLots[0].lotNumber);
          }
          if (resObj.locationBins && resObj.locationBins.length > 0) {
            setTargetFgBin(resObj.locationBins[0].binCode);
          }
        }
      })
      .catch(err => console.warn("[ProductionEntry] Failed to fetch live status:", err.message));
  };

  useEffect(() => {
    fetchLiveStatus();
  }, [orderNumberParam]);

  // ─── Submit Packaging Good Output Log
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeOrder.id) {
      addToast("No active order selected. Cannot log production output.", "error");
      return;
    }

    const addGood = Number(producedAdd) || 0;
    const addScrap = Number(scrapAdd) || 0;
    const addRework = Number(reworkAdd) || 0;
    const newTotal = currentProduced + addGood;
    const unitLabel = activeOrder.unit || "Units";

    setSubmittingLog(true);

    try {
      const res = await dashboardService.submitProductionLog({
        goodUnits: addGood,
        scrapUnits: addScrap,
        reworkUnits: addRework,
        orderId: activeOrder.id,
        orderNumber: activeOrder.orderNumber
      });

      fetchLiveStatus();

      setProductionOrders((prev) =>
        prev.map((o) => {
          if (o.id === activeOrder.id) {
            return {
              ...o,
              producedQuantity: newTotal,
              scrapQuantity: (Number(o.scrapQuantity) || 0) + addScrap,
              reworkQuantity: (Number(o.reworkQuantity) || 0) + addRework
            };
          }
          return o;
        })
      );

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const newLogEntry = {
        id: res?.logId || res?.id,
        time: timeStr,
        operator: operatorDisplayName,
        goodUnits: addGood,
        scrapUnits: addScrap,
        runningTotal: newTotal,
        notes: `Logged +${addGood} good units, +${addScrap} scrap`
      };

      setRecentLogs([newLogEntry, ...recentLogs]);
      setLastLoggedMessage(res?.message || `+${addGood.toLocaleString()} ${unitLabel} Successfully Added! Total is now ${newTotal.toLocaleString()} / ${targetQty.toLocaleString()}`);

      addToast(res?.message || `Successfully logged +${addGood} ${unitLabel} produced! Current Total: ${newTotal.toLocaleString()}`, "success");
    } catch (err) {
      addToast(`Failed to log production output: ${err.message}`, "error");
    } finally {
      setSubmittingLog(false);
    }
  };

  // ─── Log Scrap Defect
  const handleLogScrapSubmit = async (e) => {
    e.preventDefault();
    if (!activeOrder.id) {
      addToast("No active order selected. Cannot log scrap.", "error");
      return;
    }
    const addScrap = Number(scrapAdd) || 0;
    setLoggingScrap(true);

    try {
      const res = await dashboardService.logScrapDefect({
        defectCode,
        scrapAdd,
        notes: scrapNotes,
        orderNumber: activeOrder.orderNumber
      });

      fetchLiveStatus();
      addToast(res?.message || `Scrap reject of +${addScrap} ${activeOrder.unit || "Units"} logged under defect category: "${defectCode}".`, "warning");
      setIsScrapModalOpen(false);
    } catch (err) {
      addToast(`Failed to log scrap defect: ${err.message}`, "error");
    } finally {
      setLoggingScrap(false);
    }
  };

  // ─── Processing Operator Handlers
  const stepNames = {
    1: "1. Raw Material Prep & Weighing",
    2: "2. Mixing & Formulation",
    3: "3. Thermal / Process Cycle (CCP)",
    4: "4. Cooling & Staging Prep"
  };

  const handleSelectRecipeStep = async (stepNumber) => {
    if (!activeOrder.id) {
      addToast("No active order selected. Open My Jobs to start an order first.", "error");
      return;
    }
    const prevStep = activeRecipeStep;
    setActiveRecipeStep(stepNumber);
    try {
      await dashboardService.advanceProcessingRecipeStep({
        stepNumber,
        stepName: stepNames[stepNumber],
        batchNumber: serverData?.batch?.batchNumber || ""
      });
      addToast(`Switched active batch step to "${stepNames[stepNumber]}".`, "info");
      fetchLiveStatus();
    } catch (err) {
      setActiveRecipeStep(prevStep);
      addToast(`Failed to update batch step: ${err.message}`, "error");
    }
  };

  const handleWeighIngredient = async () => {
    setActionLoading(true);
    try {
      const res = await dashboardService.weighProcessingIngredient({
        batchNumber: serverData?.batch?.batchNumber || "",
        orderNumber: activeOrder.orderNumber,
        ingredient: selectedIngredient,
        targetLbs: Number(targetKg),
        actualLbs: Number(actualKg),
        lotBarcode: ingredientLot
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || `Raw ingredient '${selectedIngredient}' scale verified: ${actualKg} lbs (${resObj?.status || 'PASS'}).`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to verify ingredient weight.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogParameters = async () => {
    setActionLoading(true);
    try {
      const res = await dashboardService.logProcessingParameters({
        batchNumber: serverData?.batch?.batchNumber || "",
        orderNumber: activeOrder.orderNumber,
        coreTempC: Number(vesselTemp),
        smokehouseHumidity: Number(vesselRpm)
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || "Smokehouse thermal parameters logged to eBR batch ledger.", "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to log thermal parameters.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCcpSignoff = async () => {
    if (!digitalPin || digitalPin.trim().length < 4) {
      addToast("Please enter at least a 4-digit Operator PIN.", "error");
      return;
    }
    setActionLoading(true);
    try {
      const res = await dashboardService.signoffCcp({
        batchNumber: serverData?.batch?.batchNumber || "",
        orderNumber: activeOrder.orderNumber,
        ccpCode: "CCP-1 (Core Lethality ≥ 71.1°C)",
        actualValue: `${vesselTemp}°C`,
        digitalPin: digitalPin.trim()
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || "CCP Lethality Step (CCP-1) signed off with Digital Operator PIN verification.", "success");
      setDigitalPin("");
      setIsCcpModalOpen(false);
    } catch (err) {
      addToast(`Failed to sign off CCP: ${err.message}`, "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCompleteBatchWip = async () => {
    setActionLoading(true);
    try {
      const res = await dashboardService.completeBatchAndCreateWip({
        batchNumber: serverData?.batch?.batchNumber || "",
        orderNumber: activeOrder.orderNumber,
        volumeLbs: Number(wipVolume),
        targetTank: targetVesselTank
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || `Batch ${serverData?.batch?.batchNumber || 'BAT-MEAT-2026-01'} completed. WIP Cured Meat Staging Lot registered in PostgreSQL.`, "success");
      fetchLiveStatus();
    } catch (err) {
      addToast(`Failed to complete batch: ${err.message}`, "error");
    } finally {
      setActionLoading(false);
    }
  };

  // ─── Packaging Operator Handlers
  const handleSelectWipLot = async () => {
    setActionLoading(true);
    try {
      const res = await dashboardService.selectWipLotForPackaging({
        wipLotNumber: selectedWipLot,
        orderNumber: activeOrder.orderNumber
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || `Upstream WIP Cured Meat Lot ${selectedWipLot} linked to Packaging Run.`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to link WIP lot to packaging run.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifySeal = async () => {
    setActionLoading(true);
    try {
      const res = await dashboardService.verifySealAndLabel({
        orderNumber: activeOrder.orderNumber,
        cappingTorqueNm: Number(cappingTorque),
        sealStatus: "INTACT_HERMETIC",
        barcodeScan: "VERIFIED_PASS",
        metalDetectorStatus: "PASS"
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || "Variovac hermetic seal, metal detector rejection & GS1-128 barcode scan verified.", "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to verify seal & barcode.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleFinishRunFgPallet = async () => {
    setActionLoading(true);
    try {
      const res = await dashboardService.finishRunAndCreateFgPallet({
        orderNumber: activeOrder.orderNumber,
        totalCases: Number(totalCases),
        targetBin: targetFgBin
      });
      const resObj = res?.data || res;
      addToast(resObj?.message || `Packaging Run completed. Finished Goods Pallet ${resObj?.palletNumber || 'FG-PALLET-01'} (${totalCases} Cases) received into cold storage.`, "success");
      fetchLiveStatus();
    } catch (err) {
      addToast(`Failed to create FG pallet: ${err.message}`, "error");
    } finally {
      setActionLoading(false);
    }
  };

  const processingStepsList = [
    { id: 1, label: "1. Recipe & CCP" },
    { id: 2, label: "2. Weigh Ingredients" },
    { id: 3, label: "3. Machine Readings" },
    { id: 4, label: "4. Finish & WIP Lot" }
  ];

  const packagingStepsList = [
    { id: 1, label: "1. Good & Scrap Output" },
    { id: 2, label: "2. WIP Link & Seal Check" },
    { id: 3, label: "3. Create FG Pallet" }
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px", width: "100%", maxWidth: "1100px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Production Entry (Batch &amp; Output)
          </h1>
          <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: "4px 0 0 0" }}>
            {activeOrder.id
              ? "Choose your stage and follow each step one by one."
              : "Start an assigned job first to unlock batch and output entry."}
          </p>
        </div>

        {/* STAGE SWITCHER CONTROL TOOLBAR */}
        {activeOrder.id && (
          <div style={{ display: "flex", gap: "6px", backgroundColor: "#F3ECE2", padding: "5px", borderRadius: "12px", border: "1px solid #E8DDCF" }}>
            <button
              type="button"
              onClick={() => setOperatorStage("PROCESSING")}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                gap: "6px",
                border: operatorStage === "PROCESSING" ? "1px solid #E8C182" : "1px solid transparent",
                cursor: "pointer",
                background: operatorStage === "PROCESSING" ? "linear-gradient(180deg, #E2B670 0%, #C89547 50%, #B27E33 100%)" : "transparent",
                color: operatorStage === "PROCESSING" ? "#261603" : "#6B5B4E",
                boxShadow: operatorStage === "PROCESSING" ? "0 3px 8px rgba(178, 126, 51, 0.35)" : "none",
                transition: "all 0.2s ease"
              }}
            >
              <FlaskConical size={16} /> 1. Processing (Make Batch)
            </button>

            <button
              type="button"
              onClick={() => setOperatorStage("PACKAGING")}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                gap: "6px",
                border: operatorStage === "PACKAGING" ? "1px solid #E8C182" : "1px solid transparent",
                cursor: "pointer",
                background: operatorStage === "PACKAGING" ? "linear-gradient(180deg, #E2B670 0%, #C89547 50%, #B27E33 100%)" : "transparent",
                color: operatorStage === "PACKAGING" ? "#261603" : "#6B5B4E",
                boxShadow: operatorStage === "PACKAGING" ? "0 3px 8px rgba(178, 126, 51, 0.35)" : "none",
                transition: "all 0.2s ease"
              }}
            >
              <Boxes size={16} /> 2. Packaging (Pack &amp; Count Output)
            </button>
          </div>
        )}
      </div>

      {/* NO ACTIVE ORDER — CLEAN ONBOARDING STATE (NO CLUTTERED FORMS) */}
      {!activeOrder.id ? (
        <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "28px 24px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", paddingBottom: "16px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ width: "42px", height: "42px", borderRadius: "10px", backgroundColor: "#FDF8F0", border: "1px solid #E8C182", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
                  <ClipboardList size={22} />
                </div>
                <div>
                  <h2 style={{ fontSize: "17px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    No Active Production Order Selected
                  </h2>
                  <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Follow these 3 quick steps to start your run before logging batch or output data.
                  </span>
                </div>
              </div>

              <Badge variant="amber">IDLE — WAITING FOR JOB</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "14px" }}>
              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "#FDFBF8", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase", marginBottom: "6px" }}>Step 1</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Acknowledge SOP</div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                  Open Work Instructions and sign off the safety &amp; operating SOP for your order.
                </p>
              </div>

              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "#FDFBF8", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase", marginBottom: "6px" }}>Step 2</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Start Job in My Jobs</div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                  Select your assigned order, pick your line machine, and enter your 4-digit PIN to start.
                </p>
              </div>

              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "#FDFBF8", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase", marginBottom: "6px" }}>Step 3</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Log Processing / Packaging</div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                  Return here to record batch recipe steps, good/scrap output, WIP lots, and FG pallets.
                </p>
              </div>
            </div>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", paddingTop: "4px" }}>
              <Button variant="secondary" icon={FileText} onClick={() => navigate("/operator/work-instructions")}>
                1. View Work Instructions
              </Button>
              <Button variant="primary" icon={Briefcase} onClick={() => navigate("/operator/my-jobs")}>
                2. Open My Jobs →
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* ACTIVE RUN BANNER */}
          <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px 20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "12px" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 800, letterSpacing: "0.05em" }}>
                    ACTIVE ORDER:
                  </span>
                  <select
                    value={activeOrder.orderNumber}
                    onChange={(e) => navigate(`/operator/production-entry?orderNumber=${encodeURIComponent(e.target.value)}`)}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      border: "1px solid #E8DDCF",
                      backgroundColor: "#FDFBF8",
                      fontSize: "13px",
                      fontWeight: 800,
                      color: "var(--text-primary)",
                      cursor: "pointer"
                    }}
                  >
                    {serverData?.allOrders && serverData.allOrders.length > 0 ? (
                      serverData.allOrders.map((ord) => (
                        <option key={ord.id || ord.orderNumber} value={ord.orderNumber}>
                          {getSafeString(ord.orderNumber)} — {getSafeString(ord.productName || ord.skuName, "Product")} ({getSafeString(ord.status, "IDLE")})
                        </option>
                      ))
                    ) : (
                      <option value={activeOrder.orderNumber}>{activeOrder.orderNumber}</option>
                    )}
                  </select>
                  <Badge variant={activeOrder.status === "RUNNING" || activeOrder.status === "Running" ? "emerald" : "amber"}>
                    {getSafeString(activeOrder.status, "IDLE")}
                  </Badge>
                  <Badge variant="amber">
                    STAGE: {operatorStage}
                  </Badge>
                </div>
                <div style={{ fontWeight: 900, color: "var(--text-primary)", fontSize: "17px", margin: "4px 0" }}>
                  {getSafeString(activeOrder.orderNumber)} — {getSafeString(activeOrder.productName)} ({getSafeString(activeOrder.line, "Assigned Line")})
                </div>
              </div>

              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>
                  Running Total Output
                </div>
                <div style={{ fontSize: "22px", fontWeight: 900, color: "#B27E33", fontFamily: "var(--font-mono)" }}>
                  {currentProduced.toLocaleString()}{" "}
                  <span style={{ fontSize: "14px", color: "var(--text-muted)", fontWeight: 500 }}>/ {targetQty.toLocaleString()} {activeOrder.unit || "Units"}</span>
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-secondary)" }}>
                  Progress: <strong style={{ color: "var(--text-primary)" }}>{pctComplete}%</strong> Completed
                </span>
                <span style={{ color: "var(--text-secondary)" }}>
                  Remaining: <strong style={{ color: "#B27E33" }}>{Math.max(0, targetQty - currentProduced).toLocaleString()} {activeOrder.unit || "Units"}</strong>
                </span>
              </div>
              <div style={{ width: "100%", height: "10px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", overflow: "hidden" }}>
                <div
                  style={{
                    width: `${pctComplete}%`,
                    height: "100%",
                    background: pctComplete >= 100 ? "#C89547" : "linear-gradient(90deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
                    transition: "width 0.4s ease"
                  }}
                />
              </div>
            </div>

            {lastLoggedMessage && (
              <div style={{ marginTop: "12px", padding: "10px 14px", backgroundColor: "#FDF8F0", borderRadius: "8px", border: "1px solid #E2B670", display: "flex", alignItems: "center", gap: "8px", color: "#8C5B23", fontSize: "13px", fontWeight: 700 }}>
                <CheckCircle2 size={16} color="#C89547" />
                {lastLoggedMessage}
              </div>
            )}
          </Card>

          {/* GUIDED STEP BAR — SHOWS ONE CLEAN STEP AT A TIME */}
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${operatorStage === "PROCESSING" ? 4 : 3}, minmax(0, 1fr))`, gap: "10px" }}>
            {(operatorStage === "PROCESSING" ? processingStepsList : packagingStepsList).map((step) => {
              const currentStep = operatorStage === "PROCESSING" ? processingPanelStep : packagingPanelStep;
              const isSelected = currentStep === step.id;
              const isDone = step.id < currentStep;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() =>
                    operatorStage === "PROCESSING"
                      ? setProcessingPanelStep(step.id)
                      : setPackagingPanelStep(step.id)
                  }
                  style={{
                    padding: "11px 14px",
                    borderRadius: "10px",
                    border: isSelected ? "2px solid #C89547" : isDone ? "1px solid #10B981" : "1px solid var(--border-subtle)",
                    backgroundColor: isSelected ? "#FDF8F0" : "#FFFFFF",
                    color: isSelected ? "#8C5B23" : isDone ? "#059669" : "var(--text-secondary)",
                    fontWeight: isSelected ? 800 : 700,
                    fontSize: "13px",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    cursor: "pointer",
                    boxShadow: isSelected ? "0 2px 8px rgba(200, 149, 71, 0.18)" : "none"
                  }}
                >
                  <span>{step.label}</span>
                  {isDone && <CheckCircle2 size={15} color="#10B981" />}
                </button>
              );
            })}
          </div>

          {/* ─── DUAL-STAGE OPERATOR WORKFLOWS (ONE FOCUSED PANEL AT A TIME) ─── */}
          {operatorStage === "PROCESSING" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {processingPanelStep === 1 && (
                <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "22px", borderTop: "4px solid #C89547" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <FlaskConical color="#C89547" size={22} />
                      <div>
                        <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                          Step 1: Batch Recipe Steps{serverData?.recipeName ? ` (${serverData.recipeName})` : ""}
                        </h3>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {serverData?.batch?.batchNumber
                            ? `Batch: ${serverData.batch.batchNumber} • Recipe: ${serverData.batch.recipeVersion || "v1.0"}${serverData.batch.tankNumber ? ` • Station: ${serverData.batch.tankNumber}` : ""}`
                            : "Click a recipe stage below to update batch progress"}
                        </span>
                      </div>
                    </div>
                    <Button variant="primary" icon={ShieldCheck} onClick={() => setIsCcpModalOpen(true)} disabled={actionLoading}>
                      Sign-off Safety Check (CCP)
                    </Button>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                    {(Array.isArray(serverData?.recipeSteps) && serverData.recipeSteps.length > 0 ? serverData.recipeSteps : [
                      { step: 1, title: "1. Raw Material Prep & Weighing", detail: "Stage and weigh raw materials & verify lot traceability" },
                      { step: 2, title: "2. Mixing & Formulation", detail: "Blend ingredients per active batch BOM & target parameters" },
                      { step: 3, title: "3. Thermal / Process Cycle (CCP)", detail: "Monitor critical control point limits & sign off safety check" },
                      { step: 4, title: "4. Cooling & Staging Prep", detail: "Stabilize batch temperature prior to downstream packaging" }
                    ]).map((s) => {
                      const isCurrent = s.step === activeRecipeStep;
                      const isCompleted = s.step < activeRecipeStep;
                      const statusStr = isCompleted ? "COMPLETED" : isCurrent ? "IN_PROGRESS" : "PENDING";

                      return (
                        <div
                          key={s.step}
                          onClick={() => handleSelectRecipeStep(s.step)}
                          style={{
                            padding: "14px",
                            borderRadius: "10px",
                            cursor: "pointer",
                            border: isCurrent ? "2px solid #C89547" : isCompleted ? "1px solid #E2B670" : "1px solid #E5E7EB",
                            backgroundColor: isCurrent ? "#FDF8F0" : isCompleted ? "#FFFDF9" : "#F9FAFB",
                            boxShadow: isCurrent ? "0 4px 14px rgba(200, 149, 71, 0.2)" : "none",
                            transition: "all 0.2s ease"
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", gap: "6px" , flexWrap: "wrap" }}>
                            <span style={{ fontSize: "13px", fontWeight: 800, color: isCurrent ? "#B27E33" : "#111827" }}>{s.title}</span>
                            <Badge variant={isCompleted || isCurrent ? "amber" : "subtle"}>{statusStr}</Badge>
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{s.detail}</div>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "18px", paddingTop: "14px", borderTop: "1px solid var(--border-subtle)" }}>
                    <Button variant="secondary" onClick={() => setProcessingPanelStep(2)}>
                      Next: Weigh Ingredients <ArrowRight size={15} />
                    </Button>
                  </div>
                </Card>
              )}

              {processingPanelStep === 2 && (
                <Card style={{ backgroundColor: "#FFFFFF", padding: "22px", border: "1px solid var(--border-subtle)", borderTop: "4px solid #C89547" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
                    <Scale color="#C89547" size={22} />
                    <div>
                      <h4 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Step 2: Weigh &amp; Add Ingredients</h4>
                      <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Verify BOM ingredient weight and raw material lot code</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Select Recipe BOM Ingredient</label>
                      <select
                        value={selectedIngredient}
                        onChange={(e) => {
                          const ingName = e.target.value;
                          setSelectedIngredient(ingName);
                          const found = serverData?.ingredients?.find(i => i.name === ingName);
                          if (found) {
                            setTargetKg(Number(found.quantity));
                            setActualKg(Number(found.quantity));
                            setIngredientLot(`LOT-${found.skuCode || 'RM-MEAT-2026'}`);
                          }
                        }}
                        className="input-field"
                        style={{ width: "100%", marginTop: "4px" }}
                      >
                        {serverData?.ingredients && serverData.ingredients.length > 0 ? (
                          serverData.ingredients.map((ing) => (
                            <option key={ing.name} value={ing.name}>
                              {ing.name} ({Number(ing.quantity).toLocaleString()} {ing.uom} - Stage: {ing.stage || 'PROCESSING'})
                            </option>
                          ))
                        ) : (
                          <option value="">No ingredients linked</option>
                        )}
                      </select>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Target Scale ({activeOrder.unit || "lbs"})</label>
                        <input type="number" value={targetKg} onChange={(e) => setTargetKg(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                      </div>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Weighed Scale ({activeOrder.unit || "lbs"})</label>
                        <input type="number" value={actualKg} onChange={(e) => setActualKg(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                      </div>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Raw Lot Barcode Scan</label>
                        <input type="text" value={ingredientLot} onChange={(e) => setIngredientLot(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                      </div>
                    </div>

                    <Button variant="primary" icon={Scale} onClick={handleWeighIngredient} disabled={actionLoading} style={{ alignSelf: "flex-start" }}>
                      {actionLoading ? "Saving Weight..." : "Save Ingredient Weight"}
                    </Button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "18px", paddingTop: "14px", borderTop: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                    <Button variant="secondary" onClick={() => setProcessingPanelStep(1)}>
                      <ArrowLeft size={15} /> Back: Recipe &amp; CCP
                    </Button>
                    <Button variant="secondary" onClick={() => setProcessingPanelStep(3)}>
                      Next: Machine Readings <ArrowRight size={15} />
                    </Button>
                  </div>
                </Card>
              )}

              {processingPanelStep === 3 && (
                <Card style={{ backgroundColor: "#FFFFFF", padding: "22px", border: "1px solid var(--border-subtle)", borderTop: "4px solid #C89547" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
                    <TrendingUp color="#C89547" size={22} />
                    <div>
                      <h4 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Step 3: Machine Temp &amp; Humidity</h4>
                      <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>Record smokehouse / cooker thermal readings</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Core Meat Temp (°C)</label>
                        <input type="number" value={vesselTemp} onChange={(e) => setVesselTemp(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                      </div>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Chamber Humidity (% RH)</label>
                        <input type="number" value={vesselRpm} onChange={(e) => setVesselRpm(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                      </div>
                      <div>
                        <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Smoke Generator Pressure (Bar)</label>
                        <input type="number" value={vesselPressure} onChange={(e) => setVesselPressure(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                      </div>
                    </div>

                    <Button variant="primary" icon={TrendingUp} onClick={handleLogParameters} disabled={actionLoading} style={{ alignSelf: "flex-start" }}>
                      {actionLoading ? "Saving Readings..." : "Save Machine Readings"}
                    </Button>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "18px", paddingTop: "14px", borderTop: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                    <Button variant="secondary" onClick={() => setProcessingPanelStep(2)}>
                      <ArrowLeft size={15} /> Back: Weigh Ingredients
                    </Button>
                    <Button variant="secondary" onClick={() => setProcessingPanelStep(4)}>
                      Next: Finish &amp; WIP Lot <ArrowRight size={15} />
                    </Button>
                  </div>
                </Card>
              )}

              {processingPanelStep === 4 && (
                <Card style={{ backgroundColor: "#FDF8F0", border: "2px solid #C89547", padding: "22px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
                    <div>
                      <h4 style={{ fontSize: "16px", fontWeight: 800, color: "#A36B1C", margin: 0 }}>
                        Step 4: Finish Batch &amp; Save WIP Lot
                      </h4>
                      <p style={{ fontSize: "12px", color: "#8C5B23", margin: "4px 0 0 0" }}>
                        Save finished batch weight so it is registered in inventory and ready for Packaging.
                      </p>
                    </div>

                    <div style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>
                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#8C5B23", display: "block", marginBottom: "4px" }}>
                          Final Batch Weight ({activeOrder.unit || "lbs"})
                        </label>
                        <input type="number" value={wipVolume} onChange={(e) => setWipVolume(e.target.value)} className="input-field" style={{ width: "100%", maxWidth: "140px" }} />
                      </div>
                      <Button variant="primary" icon={CheckCircle2} onClick={handleCompleteBatchWip} disabled={actionLoading}>
                        {actionLoading ? "Saving WIP Lot..." : "Finish Batch & Save WIP Lot"}
                      </Button>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-start", marginTop: "18px", paddingTop: "14px", borderTop: "1px solid #E8DDCF" }}>
                    <Button variant="secondary" onClick={() => setProcessingPanelStep(3)}>
                      <ArrowLeft size={15} /> Back: Machine Readings
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          ) : (
            /* 📦 PACKAGING OPERATOR MODE (ONE FOCUSED STEP AT A TIME) */
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {packagingPanelStep === 1 && (
                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "16px" }}>
                    {/* Produced Quantity Card */}
                    <Card style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "20px", borderTop: "4px solid #C89547", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <CheckCircle2 size={18} color="#C89547" />
                          <div>
                            <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Add Good Output</h4>
                            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>+Units to add to total</span>
                          </div>
                        </div>
                        <span style={{ fontSize: "11px", fontWeight: 800, color: "#A36B1C", backgroundColor: "#FDF8F0", padding: "3px 9px", borderRadius: "12px", border: "1px solid #E8C182" }}>
                          +Add Qty
                        </span>
                      </div>

                      <div style={{ display: "flex", margin: "0 auto", width: "fit-content", alignItems: "center", gap: "12px", backgroundColor: "var(--bg-card-subtle)", padding: "6px 12px", borderRadius: "32px", border: "1px solid #E8DDCF" }}>
                        <button type="button" onClick={() => setProducedAdd((p) => Math.max(0, p - 100))} style={stepperBtnStyle}>
                          <Minus size={16} />
                        </button>
                        <input
                          type="number"
                          value={producedAdd}
                          onChange={(e) => setProducedAdd(Math.max(0, parseInt(e.target.value) || 0))}
                          style={{ textAlign: "center", backgroundColor: "transparent", border: "none", color: "#B27E33", fontFamily: "var(--font-mono)", fontSize: "22px", fontWeight: 900, outline: "none", width: "80px", padding: "0" }}
                          required
                        />
                        <button type="button" onClick={() => setProducedAdd((p) => p + 100)} style={stepperBtnStyle}>
                          <Plus size={16} />
                        </button>
                      </div>

                      <div style={{ display: "flex", justifyContent: "center", gap: "6px" }}>
                        {[100, 250, 500, 1000].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setProducedAdd(val)}
                            style={{
                              padding: "3px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: producedAdd === val ? "#C89547" : "var(--bg-card-subtle)",
                              color: producedAdd === val ? "#FFFFFF" : "var(--text-secondary)",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer"
                            }}
                          >
                            +{val}
                          </button>
                        ))}
                      </div>
                    </Card>

                    {/* Scrap Count Card */}
                    <Card style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "20px", borderTop: "4px solid #EF4444", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <AlertOctagon size={18} color="#DC2626" />
                          <div>
                            <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Scrap / Defect Rejects</h4>
                            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Logged for quality analysis</span>
                          </div>
                        </div>
                        <Button type="button" variant="danger" style={{ fontSize: "11px", padding: "3px 8px" }} onClick={() => setIsScrapModalOpen(true)}>
                          Categorize
                        </Button>
                      </div>

                      <div style={{ display: "flex", margin: "0 auto", width: "fit-content", alignItems: "center", gap: "12px", backgroundColor: "var(--bg-card-subtle)", padding: "6px 12px", borderRadius: "32px", border: "1px solid #E8DDCF" }}>
                        <button type="button" onClick={() => setScrapAdd((p) => Math.max(0, p - 5))} style={stepperBtnStyle}>
                          <Minus size={16} />
                        </button>
                        <input
                          type="number"
                          value={scrapAdd}
                          onChange={(e) => setScrapAdd(Math.max(0, parseInt(e.target.value) || 0))}
                          style={{ textAlign: "center", backgroundColor: "transparent", border: "none", color: "#DC2626", fontFamily: "var(--font-mono)", fontSize: "22px", fontWeight: 900, outline: "none", width: "80px", padding: "0" }}
                        />
                        <button type="button" onClick={() => setScrapAdd((p) => p + 5)} style={stepperBtnStyle}>
                          <Plus size={16} />
                        </button>
                      </div>

                      <div style={{ display: "flex", justifyContent: "center", gap: "6px" }}>
                        {[5, 10, 25, 50].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setScrapAdd(val)}
                            style={{
                              padding: "3px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: scrapAdd === val ? "#EF4444" : "var(--bg-card-subtle)",
                              color: scrapAdd === val ? "#FFFFFF" : "var(--text-secondary)",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer"
                            }}
                          >
                            +{val}
                          </button>
                        ))}
                      </div>
                    </Card>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <Button type="submit" variant="primary" icon={Send} disabled={submittingLog} style={{ padding: "12px 22px", fontSize: "14px", fontWeight: 800 }}>
                      {submittingLog ? "Submitting Log..." : `Confirm & Log +${producedAdd.toLocaleString()} ${activeOrder.unit || "Units"} Produced`}
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => setPackagingPanelStep(2)}>
                      Next: WIP Link &amp; Seal Check <ArrowRight size={15} />
                    </Button>
                  </div>
                </form>
              )}

              {packagingPanelStep === 2 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "16px" }}>
                    {/* Upstream WIP Link Card */}
                    <Card style={{ backgroundColor: "#FFFFFF", padding: "20px", border: "1px solid var(--border-subtle)", borderTop: "4px solid #C89547" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                        <FlaskConical color="#C89547" size={22} />
                        <h4 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Upstream WIP Meat Lot Link</h4>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                        <div>
                          <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Select Staged Cured Meat Lot</label>
                          <select value={selectedWipLot} onChange={(e) => setSelectedWipLot(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }}>
                            {!(serverData?.wipLots && serverData.wipLots.length > 0) && <option value="">No released lots available</option>}
                            {(serverData?.wipLots || []).map((lot) => (
                              <option key={lot.lotNumber || lot.id} value={lot.lotNumber}>
                                {lot.lotNumber} ({Number(lot.currentQuantity || 0).toLocaleString()} {lot.uom || ''} - {lot.status || ''})
                              </option>
                            ))}
                          </select>
                        </div>

                        <Button variant="primary" icon={CheckCircle2} onClick={handleSelectWipLot} disabled={actionLoading} style={{ width: "100%" }}>
                          {actionLoading ? "Linking Lot..." : "Link WIP Lot to Packaging Run"}
                        </Button>
                      </div>
                    </Card>

                    {/* Seal & Barcode Verification Card */}
                    <Card style={{ backgroundColor: "#FFFFFF", padding: "20px", border: "1px solid var(--border-subtle)", borderTop: "4px solid #C89547" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                        <Barcode color="#C89547" size={22} />
                        <h4 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Variovac Vacuum Seal &amp; Metal Detector</h4>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                        <div>
                          <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Vacuum Chamber Pressure (mbar)</label>
                          <input type="number" value={cappingTorque} onChange={(e) => setCappingTorque(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
                        </div>

                        <Button variant="primary" icon={Barcode} onClick={handleVerifySeal} disabled={actionLoading} style={{ width: "100%" }}>
                          {actionLoading ? "Verifying..." : "Verify Vacuum Seal, Metal Detector & GS1-128"}
                        </Button>
                      </div>
                    </Card>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <Button variant="secondary" onClick={() => setPackagingPanelStep(1)}>
                      <ArrowLeft size={15} /> Back: Good &amp; Scrap Output
                    </Button>
                    <Button variant="secondary" onClick={() => setPackagingPanelStep(3)}>
                      Next: Create FG Pallet <ArrowRight size={15} />
                    </Button>
                  </div>
                </div>
              )}

              {packagingPanelStep === 3 && (
                <Card style={{ backgroundColor: "#FDF8F0", border: "2px solid #C89547", padding: "22px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px" }}>
                    <div>
                      <h4 style={{ fontSize: "16px", fontWeight: 800, color: "#A36B1C", margin: 0 }}>
                        Finish Packaging Run &amp; Create Finished Goods Pallet (FG)
                      </h4>
                      <p style={{ fontSize: "12px", color: "#8C5B23", margin: "4px 0 0 0" }}>
                        Receives final pallet into cold storage bin and completes order lifecycle.
                      </p>
                    </div>

                    <div style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>
                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#8C5B23", display: "block", marginBottom: "4px" }}>
                          Total Cases
                        </label>
                        <input type="number" value={totalCases} onChange={(e) => setTotalCases(e.target.value)} className="input-field" style={{ width: "110px" }} />
                      </div>
                      <div>
                        <label style={{ fontSize: "11px", fontWeight: 700, color: "#8C5B23", display: "block", marginBottom: "4px" }}>
                          Target Storage Bin
                        </label>
                        <select value={targetFgBin} onChange={(e) => setTargetFgBin(e.target.value)} className="input-field" style={{ width: "100%", maxWidth: "160px" }}>
                          {(serverData?.locationBins && serverData.locationBins.length > 0 ? serverData.locationBins : [
                            { binCode: "COLD-BAY-02" }, { binCode: "FREEZER-01" }, { binCode: "STAGING-OUT-01" }
                          ]).map((bin) => (
                            <option key={bin.binCode} value={bin.binCode}>{bin.binCode}</option>
                          ))}
                        </select>
                      </div>
                      <Button variant="primary" icon={Boxes} onClick={handleFinishRunFgPallet} disabled={actionLoading}>
                        {actionLoading ? "Creating Pallet..." : "Finish Run & Create FG Pallet"}
                      </Button>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-start", marginTop: "18px", paddingTop: "14px", borderTop: "1px solid #E8DDCF" }}>
                    <Button variant="secondary" onClick={() => setPackagingPanelStep(2)}>
                      <ArrowLeft size={15} /> Back: WIP Link &amp; Seal Check
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* RECENT LOGS LEDGER (SHOWN ONLY WHEN AN ORDER IS ACTIVE) */}
          <Card style={{ backgroundColor: "#FFFFFF", padding: "20px", border: "1px solid var(--border-subtle)" }}>
            <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "12px" }}>
              Recent Shift Production Logs (Ledger)
            </h4>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #E5E7EB", textAlign: "left", color: "var(--text-muted)" }}>
                    <th style={{ padding: "8px" }}>Time</th>
                    <th style={{ padding: "8px" }}>Operator</th>
                    <th style={{ padding: "8px" }}>Good Output</th>
                    <th style={{ padding: "8px" }}>Scrap Rejects</th>
                    <th style={{ padding: "8px" }}>Running Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLogs.length > 0 ? (
                    recentLogs.map((log) => (
                      <tr key={log.id} style={{ borderBottom: "1px solid #F3F4F6" }}>
                        <td style={{ padding: "8px", fontWeight: 700 }}>{log.time}</td>
                        <td style={{ padding: "8px" }}>{getSafeString(log.operator, "—")}</td>
                        <td style={{ padding: "8px", color: "#B27E33", fontWeight: 800 }}>+{log.goodUnits}</td>
                        <td style={{ padding: "8px", color: "#DC2626", fontWeight: 700 }}>+{log.scrapUnits}</td>
                        <td style={{ padding: "8px", fontWeight: 900 }}>{log.runningTotal?.toLocaleString()} {activeOrder.unit || "lbs"}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} style={{ padding: "12px", textAlign: "center", color: "var(--text-muted)" }}>
                        No recent shift logs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* CCP Kill Step PIN Modal */}
      <Modal
        isOpen={isCcpModalOpen}
        onClose={() => setIsCcpModalOpen(false)}
        title="Sign-off Smokehouse Thermal Lethality Kill Step (CCP-1)"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsCcpModalOpen(false)}>Cancel</Button>
            <Button variant="primary" icon={ShieldCheck} onClick={handleCcpSignoff} disabled={actionLoading}>
              {actionLoading ? "Signing..." : "Confirm PIN & Sign-Off CCP"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
            Smokehouse internal core lethality temperature must reach ≥ 71.1°C (160°F) to ensure biological pathogen destruction.
          </p>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700 }}>Core Lethality Temp (°C)</label>
            <input type="number" value={vesselTemp} onChange={(e) => setVesselTemp(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700 }}>Digital Operator PIN</label>
            <input type="password" value={digitalPin} onChange={(e) => setDigitalPin(e.target.value)} className="input-field" style={{ width: "100%", marginTop: "4px" }} maxLength={4} />
          </div>
        </div>
      </Modal>

      {/* Scrap Defect Modal */}
      <Modal
        isOpen={isScrapModalOpen}
        onClose={() => setIsScrapModalOpen(false)}
        title="Log Categorized Scrap Defect"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsScrapModalOpen(false)}>Cancel</Button>
            <Button variant="danger" icon={Send} onClick={handleLogScrapSubmit} disabled={loggingScrap}>
              {loggingScrap ? "Logging..." : "Confirm Defect Log"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleLogScrapSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Defect Category / Reason Code
            </label>
            <select value={defectCode} onChange={(e) => setDefectCode(e.target.value)} className="input-field">
              <option value="Vacuum Seal Leak / Leaker Pouch">Vacuum Seal Leak / Leaker Pouch</option>
              <option value="Metal Detector Rejection (Fe/Non-Fe/SS)">Metal Detector Rejection (Fe/Non-Fe/SS)</option>
              <option value="Slicing Thickness / Weight Underfill">Slicing Thickness / Weight Underfill</option>
              <option value="Bone / Cartilage Spec Foreign Material">Bone / Cartilage Spec Foreign Material</option>
              <option value="Date Code Barcode Smudge / Unreadable">Date Code Barcode Smudge / Unreadable</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Scrap Reject Quantity
            </label>
            <input type="number" value={scrapAdd} onChange={(e) => setScrapAdd(Number(e.target.value))} className="input-field" min={1} required />
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Operator Notes
            </label>
            <input type="text" value={scrapNotes} onChange={(e) => setScrapNotes(e.target.value)} className="input-field" required />
          </div>
        </form>
      </Modal>
    </div>
  );
}

const stepperBtnStyle = {
  width: "32px",
  height: "32px",
  borderRadius: "50%",
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2D7C7",
  color: "var(--text-primary)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  boxShadow: "0 2px 4px rgba(70, 45, 15, 0.05)",
  transition: "all 0.2s ease",
  flexShrink: 0
};
