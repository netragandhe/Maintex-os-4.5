import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Package,
  Boxes,
  Truck,
  MapPin,
  Clipboard,
  Send,
  ChevronRight,
  Plus,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Search,
  FileText,
  Check,
  RefreshCw
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { Button } from "../../components/common/Button";
import { useApp } from "../../context/AppContext";
import { useCurrentPlantName } from "../../hooks/useCurrentPlantName";
import warehouseService from "../../services/warehouseService";
import productionService from "../../services/productionService";
import { masterDataService } from "../../services/masterDataService";
import { RawMaterialReturnPanel } from "./RawMaterialReturnPanel";

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
      <span style={{ color: "#B27E33", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>{eyebrow}</span>
      <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "16px", fontWeight: 800 }}>{title}</h2>
      {description && <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{description}</span>}
    </div>
  );
}

export function WarehouseDashboard() {
  const navigate = useNavigate();
  const { addToast, selectedPlant } = useApp();
  const currentPlantName = useCurrentPlantName();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Original Approved KPIs & Stats
  const [stats, setStats] = useState({
    incomingDeliveries: "0 Deliveries",
    activePickLists: "0 Lists",
    finishedGoodsPallets: "0 Pallets",
    activeLotHolds: "0 Holds",
    activeStage: "",
    sweetenerStageStatus: "",
    rawMaterialsCount: "0 SKUs",
    packagingCount: "0 SKUs",
    shipmentOrdersCount: "0 Orders",
    freightStatus: "No Active Shipments"
  });

  // End-to-End Flow Telemetry State (Real DB)
  const [flowSummary, setFlowSummary] = useState({
    rawMaterials: [],
    processingBatches: [],
    wipLots: [],
    tankLocations: [],
    packagingMaterials: [],
    recentMovements: { processing: [], packaging: [] },
    finishedGoods: []
  });


  const [activeProductionOrders, setActiveProductionOrders] = useState([]);

  // Modals State
  const [isIssueRmModalOpen, setIsIssueRmModalOpen] = useState(false);
  const [isCreateWipModalOpen, setIsCreateWipModalOpen] = useState(false);
  const [isStagePkgModalOpen, setIsStagePkgModalOpen] = useState(false);
  const [isCreateFgModalOpen, setIsCreateFgModalOpen] = useState(false);

  // Modal Form States (Empty until user enters or selects a live DB record)
  const [issueRmForm, setIssueRmForm] = useState({
    lotNumber: "",
    batchNumber: "",
    quantity: "",
    uom: "Units",
    notes: ""
  });

  const [createWipForm, setCreateWipForm] = useState({
    batchNumber: "",
    lotNumber: "",
    tankNumber: "",
    volume: "",
    uom: "Units",
    status: "RELEASED",
    notes: ""
  });

  // Real production lines of this company (for the packaging-line picker).
  const [productionLines, setProductionLines] = useState([]);
  useEffect(() => {
    masterDataService.getLines()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setProductionLines(list);
      })
      .catch(() => setProductionLines([]));
  }, []);

  const [stagePkgForm, setStagePkgForm] = useState({
    lotNumber: "",
    packagingLine: "",
    quantity: "",
    uom: "Units",
    runNumber: "",
    notes: ""
  });

  const [createFgForm, setCreateFgForm] = useState({
    batchNumber: "",
    wipLotNumber: "",
    sku: "",
    productName: "",
    finishedLot: "",
    palletSerial: "",
    quantity: "",
    storageLocation: "",
    qaStatus: "QA Pending",
    parentQuantityUsed: "",
    destination: "",
    notes: ""
  });

  const loadStats = async (showToast = false) => {
    try {
      setLoading(true);
      const [res, flowRes] = await Promise.all([
        warehouseService.getDashboardStats(),
        warehouseService.getFlowSummary().catch(e => {
          console.warn("getFlowSummary fallback:", e);
          return null;
        })
      ]);

      const data = res?.data || res;
      if (data) {
        setStats((prev) => ({
          ...prev,
          incomingDeliveries: data.incomingDeliveries ?? "0 Deliveries",
          activePickLists: data.activePickLists ?? "0 Lists",
          finishedGoodsPallets: data.finishedGoodsPallets ?? "0 Pallets",
          activeLotHolds: data.activeLotHolds ?? "0 Holds",
          activeStage: data.activeStage || prev.activeStage,
          sweetenerStageStatus: data.sweetenerStageStatus || "",
          rawMaterialsCount: data.rawMaterialsCount ?? "0 SKUs",
          packagingCount: data.packagingCount ?? "0 SKUs",
          shipmentOrdersCount: data.shipmentOrdersCount ?? "0 Orders",
          freightStatus: data.freightStatus || "No Active Shipments",
        }));
        setLoadError("");
      } else {
        setLoadError("Warehouse summary returned no live metrics. Showing available empty states.");
      }

      // Fetch live production work orders from Planner
      productionService.getOrders().then(ordersRes => {
        const list = Array.isArray(ordersRes) ? ordersRes : (Array.isArray(ordersRes?.data) ? ordersRes.data : []);
        if (Array.isArray(list) && list.length > 0) {
          setActiveProductionOrders(list);
          const firstOrder = list[0];
          setStagePkgForm(prev => ({
            ...prev,
            packagingLine: firstOrder.line?.name || prev.packagingLine,
            runNumber: firstOrder.orderNumber || prev.runNumber,
            uom: firstOrder.sku?.uom || prev.uom,
          }));
          setCreateFgForm(prev => ({
            ...prev,
            batchNumber: firstOrder.orderNumber || prev.batchNumber,
            sku: firstOrder.sku?.skuCode || prev.sku,
            productName: firstOrder.sku?.name || prev.productName,
          }));
        }
      }).catch(() => null);

      const flow = flowRes?.data || flowRes;
      if (flow) {
        const safeMovements = (flow.recentMovements && typeof flow.recentMovements === 'object' && !Array.isArray(flow.recentMovements))
          ? {
              processing: Array.isArray(flow.recentMovements.processing) ? flow.recentMovements.processing : [],
              packaging: Array.isArray(flow.recentMovements.packaging) ? flow.recentMovements.packaging : []
            }
          : { processing: [], packaging: [] };

        setFlowSummary({
          rawMaterials: Array.isArray(flow.rawMaterials) ? flow.rawMaterials : [],
          processingBatches: Array.isArray(flow.processingBatches) ? flow.processingBatches : [],
          wipLots: Array.isArray(flow.wipLots) ? flow.wipLots : [],
          tankLocations: Array.isArray(flow.tankLocations) ? flow.tankLocations : [],
          packagingMaterials: Array.isArray(flow.packagingMaterials) ? flow.packagingMaterials : [],
          recentMovements: safeMovements,
          finishedGoods: Array.isArray(flow.finishedGoods) ? flow.finishedGoods : []
        });

        // Pre-select first RM lot if not set
        if (flow.rawMaterials?.length > 0 && !issueRmForm.lotNumber) {
          setIssueRmForm(prev => ({
            ...prev,
            lotNumber: flow.rawMaterials[0].lotNumber,
            uom: flow.rawMaterials[0].uom || "Liters"
          }));
        }

        // Pre-select first Packaging lot if not set
        if (flow.packagingMaterials?.length > 0 && !stagePkgForm.lotNumber) {
          setStagePkgForm(prev => ({
            ...prev,
            lotNumber: flow.packagingMaterials[0].lotNumber,
            uom: flow.packagingMaterials[0].uom || "Units"
          }));
        }

        // Pre-select WIP lot for packaging run
        if (flow.wipLots?.length > 0 && !createFgForm.wipLotNumber) {
          setCreateFgForm(prev => ({
            ...prev,
            wipLotNumber: flow.wipLots[0].lotNumber,
            batchNumber: flow.wipLots[0].batchNumber || prev.batchNumber
          }));
        }
      }

      if (showToast) {
        addToast("Warehouse KPIs & live material inventory refreshed from PostgreSQL", "success");
      }
    } catch (err) {
      console.warn("Warehouse dashboard fetch fallback:", err.message);
      setLoadError("Live warehouse data could not be loaded. Showing available empty states.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  // Approved Quick Actions (Navigate cleanly without inserting dummy stock)
  const handleReceive = async () => {
    navigate("/warehouse/receiving/receive");
  };

  const handleCheckInventoryStatus = async () => {
    try {
      await warehouseService.getInventoryStatus();
      addToast("Inventory balances verified with PostgreSQL", "success");
    } catch (err) {
      console.warn("Inventory status API fallback:", err.message);
    }
    navigate("/warehouse/inventory/status");
  };

  const handleInspectDispatch = async () => {
    try {
      await warehouseService.getDispatchSummary();
      addToast("Outbound freight details loaded", "info");
    } catch (err) {
      console.warn("Dispatch summary API fallback:", err.message);
    }
    navigate("/warehouse/shipping/dispatch");
  };

  // =========================================================================
  // FLOW ACTION HANDLERS
  // =========================================================================

  // 1. Raw Material Issue / Consumption
  const handleExecuteIssueRm = async (e) => {
    e.preventDefault();
    if (!issueRmForm.lotNumber || !issueRmForm.quantity) {
      addToast("Please specify a raw material lot and quantity", "warning");
      return;
    }

    const selectedLot = (flowSummary.rawMaterials || []).find(r => r.lotNumber === issueRmForm.lotNumber);
    if (selectedLot && Number(issueRmForm.quantity) > Number(selectedLot.quantity)) {
      addToast(`Cannot issue: available stock is ${selectedLot.quantity} ${selectedLot.uom} (Negative stock prevented)`, "danger");
      return;
    }

    try {
      setActionLoading(true);
      const res = await warehouseService.issueRawMaterialForProcessing(issueRmForm);
      const data = res?.data || res;
      addToast(data.message || `Issued ${issueRmForm.quantity} to Batch ${issueRmForm.batchNumber}`, "success");
      setIsIssueRmModalOpen(false);
      setIssueRmForm(prev => ({ ...prev, quantity: "" }));
      await loadStats();
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to issue raw material", "danger");
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Register WIP Lot
  const handleExecuteCreateWip = async (e) => {
    e.preventDefault();
    if (!createWipForm.batchNumber || !createWipForm.volume) {
      addToast("Please provide batch number and volume", "warning");
      return;
    }

    try {
      setActionLoading(true);
      const res = await warehouseService.createWipLot(createWipForm);
      const data = res?.data || res;
      addToast(data.message || `WIP Lot registered into ${createWipForm.tankNumber}`, "success");
      setIsCreateWipModalOpen(false);
      await loadStats();
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to register WIP lot", "danger");
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Stage Packaging Material
  const handleExecuteStagePkg = async (e) => {
    e.preventDefault();
    if (!stagePkgForm.lotNumber || !stagePkgForm.quantity) {
      addToast("Please specify packaging lot and staging quantity", "warning");
      return;
    }

    const selectedLot = (flowSummary.packagingMaterials || []).find(p => p.lotNumber === stagePkgForm.lotNumber);
    if (selectedLot && Number(stagePkgForm.quantity) > Number(selectedLot.quantity)) {
      addToast(`Cannot stage: available stock is ${selectedLot.quantity} ${selectedLot.uom} (Negative stock prevented)`, "danger");
      return;
    }

    try {
      setActionLoading(true);
      const res = await warehouseService.stagePackagingMaterial(stagePkgForm);
      const data = res?.data || res;
      addToast(data.message || `Staged ${stagePkgForm.quantity} to ${stagePkgForm.packagingLine}`, "success");
      setIsStagePkgModalOpen(false);
      setStagePkgForm(prev => ({ ...prev, quantity: "" }));
      await loadStats();
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to stage packaging material", "danger");
    } finally {
      setActionLoading(false);
    }
  };

  // 5. Packaging Run â†’ Create Finished Goods Lot & Pallet
  const handleExecuteCreateFg = async (e) => {
    e.preventDefault();
    if (!createFgForm.finishedLot || !createFgForm.palletSerial) {
      addToast("Please provide Finished Lot and Pallet Serial numbers", "warning");
      return;
    }

    try {
      setActionLoading(true);
      const payload = {
        ...createFgForm,
        // Only a real source lot is linked; empty means no genealogy link is recorded.
        wipLotNumber: createFgForm.wipLotNumber || ""
      };
      const res = await warehouseService.createPackagingFinishedGoods(payload);
      const data = res?.data || res;
      addToast(data.message || `Finished Goods Pallet ${createFgForm.palletSerial} created with QA Status ${createFgForm.qaStatus}`, "success");
      setIsCreateFgModalOpen(false);
      // Generate new next lot & pallet
      setCreateFgForm(prev => ({
        ...prev,
        finishedLot: "",
        palletSerial: "",
        parentQuantityUsed: ""
      }));
      await loadStats();
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to create finished goods", "danger");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="warehouse-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* 1. Header (PRESERVED) */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ color: "#B27E33", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "5px" }}>Warehouse Operations</div>
          <h1 style={{ fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 850, color: "var(--text-primary)", margin: 0, letterSpacing: "-0.5px" }}>
            Warehouse Overview
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "8px", color: "var(--text-secondary)", fontSize: "12px" }}>
            <span>{currentPlantName || "Plant not assigned"}</span>
            <span style={{ color: "var(--text-muted)" }}>•</span>
            <span>Active stage: {stats.activeStage}</span>
            <span style={{ color: "var(--text-muted)" }}>•</span>
            <span>{stats.freightStatus}</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          <Button variant="secondary" icon={RefreshCw} onClick={() => loadStats(true)} disabled={loading} style={{ fontSize: "12px", padding: "7px 12px" }}>
            {loading ? "Refreshing..." : "Refresh Data"}
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" , flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><AlertTriangle size={15} /><span>{loadError}</span></div>
          <Button variant="secondary" size="sm" onClick={() => loadStats(false)}>Retry</Button>
        </div>
      )}

      {/* 2. KPI Stats (max 6, clickable) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: "14px",
          width: "100%",
          minWidth: 0
        }}
      >
        <div onClick={() => navigate("/warehouse/receiving/incoming")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Incoming Deliveries"
            value={stats.incomingDeliveries}
            description="Due today"
            icon={Truck}
            color="#38BDF8"
          />
        </div>
        <div onClick={() => navigate("/warehouse/picking/lists")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Pending Pick Lists"
            value={stats.activePickLists}
            description="Needed for Production"
            icon={Clipboard}
            color="#A855F7"
          />
        </div>
        <div onClick={() => navigate("/warehouse/pallets-containers")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Ready Pallets"
            value={stats.finishedGoodsPallets}
            description="Ready to Ship"
            icon={Boxes}
            color="#10B981"
          />
        </div>
        <div onClick={() => navigate("/warehouse/inventory/raw")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Material for production"
            value={`${activeProductionOrders.length} Orders`}
            description="Active planner work orders"
            icon={Package}
            color="#8B5CF6"
          />
        </div>
        <div onClick={() => navigate("/warehouse/inventory/status")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Quality holds / shortages"
            value={stats.activeLotHolds}
            description="Lots requiring attention"
            icon={AlertTriangle}
            color="#F59E0B"
          />
        </div>
        <div onClick={() => navigate("/warehouse/shipping/dispatch")} style={{ cursor: "pointer" }}>
          <StatCard
            title="Pending dispatches"
            value={stats.shipmentOrdersCount}
            description={stats.freightStatus}
            icon={Send}
            color="#0EA5E9"
          />
        </div>
      </div>

      {/* Needs Your Action */}
      <Card style={{ padding: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          const num = (v) => parseInt(String(v || "0"), 10) || 0;
          if (num(stats.incomingDeliveries) > 0) actions.push({ label: `${stats.incomingDeliveries} expected at receiving dock`, path: "/warehouse/receiving/incoming" });
          if (num(stats.activePickLists) > 0) actions.push({ label: `${stats.activePickLists} waiting to be picked`, path: "/warehouse/picking/lists" });
          if (num(stats.activeLotHolds) > 0) actions.push({ label: `${stats.activeLotHolds} on hold or below safety stock`, path: "/warehouse/inventory/status" });
          if (num(stats.shipmentOrdersCount) > 0) actions.push({ label: `${stats.shipmentOrdersCount} pending outbound dispatch`, path: "/warehouse/shipping/dispatch" });
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No warehouse actions pending right now.</div>;
          }
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {actions.map((a, idx) => (
                <div
                  key={idx}
                  onClick={() => navigate(a.path)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid var(--border-subtle)", cursor: "pointer", fontSize: "13px", fontWeight: 600, color: "var(--text-primary)" , flexWrap: "wrap", gap: "10px" }}
                >
                  <span>{a.label}</span>
                  <span style={{ fontSize: "12px", color: "#B27E33", fontWeight: 700 }}>Open →</span>
                </div>
              ))}
            </div>
          );
        })()}
      </Card>

      {/* R22: Unused Raw Material Return & Lot Reconciliation */}
      <RawMaterialReturnPanel
        rawMaterials={flowSummary.rawMaterials || []}
        batches={flowSummary.processingBatches || []}
        onReturnSuccess={() => loadStats()}
      />

      <SectionHeading eyebrow="Production requirements" title="Material required for production" description="Active planner work orders linked to warehouse execution." />
      {/* Active Production Orders from Plant Planner Highlight Banner */}
      {activeProductionOrders.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {activeProductionOrders.map((order) => (
            <Card key={order.id} style={{ 
              padding: "16px 20px", 
              backgroundColor: order.status === "RUNNING" ? "rgba(16, 185, 129, 0.06)" : "rgba(56, 189, 248, 0.06)", 
              border: order.status === "RUNNING" ? "1px solid rgba(16, 185, 129, 0.3)" : "1px solid rgba(56, 189, 248, 0.3)",
              borderRadius: "12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "16px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                <div style={{ 
                  width: "42px", 
                  height: "42px", 
                  borderRadius: "10px", 
                  backgroundColor: order.status === "RUNNING" ? "rgba(16, 185, 129, 0.15)" : "rgba(56, 189, 248, 0.15)", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center", 
                  color: order.status === "RUNNING" ? "#10B981" : "#38BDF8" 
                }}>
                  <Boxes size={22} />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ 
                      fontSize: "11px", 
                      fontWeight: 800, 
                      padding: "2px 8px", 
                      backgroundColor: order.status === "RUNNING" ? "#10B981" : "#38BDF8", 
                      color: "#0F172A", 
                      borderRadius: "4px", 
                      letterSpacing: "0.5px" 
                    }}>
                      {order.status === "RUNNING" ? "PRODUCTION LINE RUNNING" : "PLANNER WORK ORDER SCHEDULED"}
                    </span>
                    <strong style={{ fontSize: "16px", color: "var(--text-primary)" }}>
                      {order.orderNumber}
                    </strong>
                    <span style={{ fontSize: "14px", color: order.status === "RUNNING" ? "#10B981" : "#38BDF8", fontWeight: 600 }}>
                      â€” {order.sku?.name || "Unassigned SKU"}{order.sku?.skuCode ? ` (${order.sku.skuCode})` : ""}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    Assigned Production Line: <strong style={{ color: "var(--text-primary)" }}>{order.line?.name || "Unassigned Line"}</strong> &nbsp;|&nbsp; 
                    Target Volume: <strong style={{ color: "var(--text-primary)" }}>{Number(order.targetQuantity).toLocaleString()} {order.sku?.uom || "Units"}</strong>
                    {Number(order.producedQuantity) > 0 && (
                      <> &nbsp;|&nbsp; Produced: <strong style={{ color: "#10B981" }}>{Number(order.producedQuantity).toLocaleString()} ({Math.min(100, Math.round((Number(order.producedQuantity) / Math.max(1, Number(order.targetQuantity))) * 100))}%)</strong></>
                    )}
                    &nbsp;|&nbsp; Status: <span style={{ color: order.status === "RUNNING" ? "#10B981" : "#F59E0B", fontWeight: 700 }}>{order.status}</span>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Boxes}
                  onClick={() => {
                    setStagePkgForm(prev => ({
                      ...prev,
                      packagingLine: order.line?.name || "",
                      runNumber: order.orderNumber,
                      notes: `Staging packaging for Planner Order ${order.orderNumber}`
                    }));
                    setIsStagePkgModalOpen(true);
                  }}
                >
                  Stage Packaging{order.line?.name ? ` for ${order.line.name}` : ""}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={ShieldCheck}
                  style={{ backgroundColor: "#10B981", borderColor: "#10B981" }}
                  onClick={() => {
                    setCreateFgForm(prev => ({
                      ...prev,
                      sku: order.sku?.skuCode || "",
                      productName: order.sku?.name || "",
                      batchNumber: order.orderNumber,
                      wipLotNumber: "",
                      quantity: `${Number(order.targetQuantity).toLocaleString()} ${order.sku?.uom || "Units"}`,
                      notes: `Packaging output for ${order.orderNumber}`
                    }));
                    setIsCreateFgModalOpen(true);
                  }}
                >
                  Receive Finished Goods Pallets
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <SectionHeading eyebrow="Warehouse activity" title="Inbound, inventory and dispatch" description="Open the primary operational actions from one place." />
      {/* 3. Operational Sections (PRESERVED) */}
      <div className="grid-3">
        {/* Receiving Card */}
        <Card style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <h3 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
            Receiving & Staging
          </h3>
          <div style={{ fontSize: "13px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div>Active Stage: <strong style={{ color: "#FFFFFF" }}>{stats.activeStage}</strong></div>
            <div style={{ color: "#F59E0B" }}>{stats.sweetenerStageStatus}</div>
          </div>
          <div style={{ display: "flex", gap: "6px", marginTop: "auto" }}>
            <Button variant="secondary" size="sm" style={{ flex: 1 }} onClick={handleReceive}>
              Receive
            </Button>
          </div>
        </Card>

        {/* Inventory Status Card */}
        <Card style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <h3 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
            Inventory Levels
          </h3>
          <div style={{ fontSize: "13px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div>Raw Materials: <strong style={{ color: "#FFFFFF" }}>{stats.rawMaterialsCount}</strong></div>
            <div>Packaging: <strong style={{ color: "#FFFFFF" }}>{stats.packagingCount}</strong></div>
          </div>
          <Button variant="secondary" size="sm" style={{ marginTop: "auto" }} onClick={handleCheckInventoryStatus}>
            Check Inventory Status
          </Button>
        </Card>

        {/* Dispatch Shipping Card */}
        <Card style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <h3 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
            Outbound Dispatch
          </h3>
          <div style={{ fontSize: "13px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div>Shipment Orders: <strong style={{ color: "#FFFFFF" }}>{stats.shipmentOrdersCount}</strong></div>
            <div style={{ color: "#10B981" }}>Freight: {stats.freightStatus}</div>
          </div>
          <Button variant="secondary" size="sm" style={{ marginTop: "auto" }} onClick={handleInspectDispatch}>
            Inspect Dispatch
          </Button>
        </Card>
      </div>


      {/* ========================================================================= */}
      {/* MODAL 1: ISSUE RAW MATERIAL TO PROCESSING BATCH                           */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isIssueRmModalOpen}
        onClose={() => setIsIssueRmModalOpen(false)}
        title="Issue Raw Material to Processing Batch"
        subtitle="Deducts raw material stock in real-time. Prevents negative stock & logs audit trail."
      >
        <form onSubmit={handleExecuteIssueRm} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Select Raw Material Lot *
            </label>
            <select
              value={issueRmForm.lotNumber}
              onChange={(e) => {
                const selected = (flowSummary.rawMaterials || []).find(r => r.lotNumber === e.target.value);
                setIssueRmForm(prev => ({
                  ...prev,
                  lotNumber: e.target.value,
                  uom: selected?.uom || prev.uom
                }));
              }}
              style={{
                width: "100%",
                padding: "10px",
                backgroundColor: "var(--bg-card, #FFFFFF)",
                border: "1px solid var(--border-color, #D1C7BD)",
                borderRadius: "6px",
                color: "var(--text-primary, #261603)",
                fontSize: "13px"
              }}
              required
            >
              <option value="" disabled>-- Select Lot --</option>
              {(flowSummary.rawMaterials || []).map(r => (
                <option key={r.id} value={r.lotNumber} style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>
                  {r.lotNumber} (Available: {Number(r.quantity).toLocaleString()} {r.uom})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Target Processing Batch *
              </label>
              <input
                type="text"
                value={issueRmForm.batchNumber}
                onChange={(e) => setIssueRmForm({ ...issueRmForm, batchNumber: e.target.value })}
                placeholder="Enter Batch / Lot Number"
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Quantity to Issue ({issueRmForm.uom}) *
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={issueRmForm.quantity}
                onChange={(e) => setIssueRmForm({ ...issueRmForm, quantity: e.target.value })}
                placeholder="e.g. 50"
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Formulation / Dispensing Notes
            </label>
            <input
              type="text"
              value={issueRmForm.notes}
              onChange={(e) => setIssueRmForm({ ...issueRmForm, notes: e.target.value })}
              style={{
                width: "100%",
                padding: "10px",
                backgroundColor: "var(--bg-card, #FFFFFF)",
                border: "1px solid var(--border-color, #D1C7BD)",
                borderRadius: "6px",
                color: "var(--text-primary, #261603)",
                fontSize: "13px"
              }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
            <Button variant="ghost" onClick={() => setIsIssueRmModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={actionLoading}>
              Confirm Issue to Batch
            </Button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: REGISTER WIP LOT & TANK OCCUPANCY                                */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isCreateWipModalOpen}
        onClose={() => setIsCreateWipModalOpen(false)}
        title="Register Semi-Finished / WIP Lot"
        subtitle="Assign blended product from Processing Batch into a holding tank or silo."
      >
        <form onSubmit={handleExecuteCreateWip} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Source Processing Batch *
              </label>
              <input
                type="text"
                value={createWipForm.batchNumber}
                onChange={(e) => setCreateWipForm({
                  ...createWipForm,
                  batchNumber: e.target.value,
                  lotNumber: `LOT-WIP-${e.target.value}`
                })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Target Holding Tank / Silo *
              </label>
              <select
                value={createWipForm.tankNumber}
                onChange={(e) => setCreateWipForm({ ...createWipForm, tankNumber: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
              >
                <option value="Tank T-01" style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>Tank T-01 (10,000L Liquid Bay)</option>
                <option value="Tank T-02" style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>Tank T-02 (10,000L Liquid Bay)</option>
                <option value="Silo S-01" style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>Silo S-01 (25,000L Bulk Yard)</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Volume (Liters) *
              </label>
              <input
                type="number"
                value={createWipForm.volume}
                onChange={(e) => setCreateWipForm({ ...createWipForm, volume: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Initial QA Status
              </label>
              <select
                value={createWipForm.status}
                onChange={(e) => setCreateWipForm({ ...createWipForm, status: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
              >
                <option value="RELEASED" style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>RELEASED (Ready for Packaging)</option>
                <option value="QUARANTINED" style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>QUARANTINED (Lab Hold)</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
            <Button variant="ghost" onClick={() => setIsCreateWipModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={actionLoading}>
              Register WIP Lot
            </Button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 3: STAGE PACKAGING MATERIAL                                         */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isStagePkgModalOpen}
        onClose={() => setIsStagePkgModalOpen(false)}
        title="Stage Packaging Material to Line"
        subtitle="Transfers trays, cartons, labels, or lids to packaging lines. Prevents negative stock."
      >
        <form onSubmit={handleExecuteStagePkg} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Select Packaging Material Lot *
            </label>
            <select
              value={stagePkgForm.lotNumber}
              onChange={(e) => {
                const selected = (flowSummary.packagingMaterials || []).find(p => p.lotNumber === e.target.value);
                setStagePkgForm(prev => ({
                  ...prev,
                  lotNumber: e.target.value,
                  uom: selected?.uom || prev.uom
                }));
              }}
              style={{
                width: "100%",
                padding: "10px",
                backgroundColor: "var(--bg-card, #FFFFFF)",
                border: "1px solid var(--border-color, #D1C7BD)",
                borderRadius: "6px",
                color: "var(--text-primary, #261603)",
                fontSize: "13px"
              }}
              required
            >
              <option value="" disabled>-- Select Packaging Lot --</option>
              {(flowSummary.packagingMaterials || []).map(p => (
                <option key={p.id} value={p.lotNumber} style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>
                  {p.lotNumber} (Available: {Number(p.quantity).toLocaleString()} {p.uom})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Target Packaging Line *
              </label>
              <select
                value={stagePkgForm.packagingLine}
                onChange={(e) => setStagePkgForm({ ...stagePkgForm, packagingLine: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
              >
                <option value="" disabled style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>
                  {productionLines.length ? "Select a production line" : "No production lines set up yet"}
                </option>
                {productionLines.map((ln) => (
                  <option key={ln.id || ln.code || ln.name} value={ln.name} style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>
                    {ln.name}{ln.code ? ` (${ln.code})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Quantity to Stage ({stagePkgForm.uom}) *
              </label>
              <input
                type="number"
                min="1"
                value={stagePkgForm.quantity}
                onChange={(e) => setStagePkgForm({ ...stagePkgForm, quantity: e.target.value })}
                placeholder="e.g. 5000"
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
            <Button variant="ghost" onClick={() => setIsStagePkgModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={actionLoading}>
              Confirm Staging
            </Button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 4: PACKAGING RUN â†’ FINISHED GOODS & PALLET CREATION                 */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isCreateFgModalOpen}
        onClose={() => setIsCreateFgModalOpen(false)}
        title="Packaging Run â†’ Finished Goods Pallet Creation"
        subtitle="Creates Finished Goods lot & pallet serial with full 360Â° parent lot traceability & QA status."
      >
        <form onSubmit={handleExecuteCreateFg} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Source Lot (traceability)
              </label>
              <select
                value={createFgForm.wipLotNumber || ""}
                onChange={(e) => {
                  const selWip = (flowSummary.wipLots || []).find(w => w.lotNumber === e.target.value);
                  setCreateFgForm({
                    ...createFgForm,
                    wipLotNumber: e.target.value,
                    batchNumber: selWip?.batchNumber || createFgForm.batchNumber
                  });
                }}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
              >
                <option value="" style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>
                  No source lot linked
                </option>
                {(flowSummary.wipLots || []).map(w => (
                  <option key={w.id} value={w.lotNumber} style={{ backgroundColor: "#FFFFFF", color: "#261603" }}>
                    {w.lotNumber} ({w.batchNumber} - {Number(w.quantity).toLocaleString()} {w.uom})
                  </option>
                ))}
              </select>
              {createFgForm.wipLotNumber && (
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Quantity of source lot used"
                  value={createFgForm.parentQuantityUsed}
                  onChange={(e) => setCreateFgForm({ ...createFgForm, parentQuantityUsed: e.target.value })}
                  required
                  style={{ marginTop: "8px", width: "100%", padding: "10px", border: "1px solid var(--border-color, #D1C7BD)", borderRadius: "6px", fontSize: "13px" }}
                />
              )}
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Batch Number *
              </label>
              <input
                type="text"
                value={createFgForm.batchNumber}
                onChange={(e) => setCreateFgForm({ ...createFgForm, batchNumber: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                New Finished Goods Lot # *
              </label>
              <input
                type="text"
                value={createFgForm.finishedLot}
                onChange={(e) => setCreateFgForm({ ...createFgForm, finishedLot: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Pallet Barcode / Serial *
              </label>
              <input
                type="text"
                value={createFgForm.palletSerial}
                onChange={(e) => setCreateFgForm({ ...createFgForm, palletSerial: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Quantity Produced *
              </label>
              <input
                type="text"
                value={createFgForm.quantity}
                onChange={(e) => setCreateFgForm({ ...createFgForm, quantity: e.target.value })}
                style={{
                  width: "100%",
                  padding: "10px",
                  backgroundColor: "var(--bg-card, #FFFFFF)",
                  border: "1px solid var(--border-color, #D1C7BD)",
                  borderRadius: "6px",
                  color: "var(--text-primary, #261603)",
                  fontSize: "13px"
                }}
                required
              />
            </div>

            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
                QA Status
              </label>
              {/* Rule D3: the warehouse cannot release stock. New pallets wait for Quality release. */}
              <div style={{ padding: "10px", border: "1px solid var(--border-color, #D1C7BD)", borderRadius: "6px", fontSize: "13px", color: "var(--text-secondary)" }}>
                QA Pending (Quality releases the lot)
              </div>
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Warehouse Storage Location *
            </label>
            <input
              type="text"
              value={createFgForm.storageLocation}
              onChange={(e) => setCreateFgForm({ ...createFgForm, storageLocation: e.target.value })}
              style={{
                width: "100%",
                padding: "10px",
                backgroundColor: "var(--bg-card, #FFFFFF)",
                border: "1px solid var(--border-color, #D1C7BD)",
                borderRadius: "6px",
                color: "var(--text-primary, #261603)",
                fontSize: "13px"
              }}
              required
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
            <Button variant="ghost" onClick={() => setIsCreateFgModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={actionLoading} style={{ backgroundColor: "#10B981", borderColor: "#10B981" }}>
              Generate Pallet & Register Lot
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
