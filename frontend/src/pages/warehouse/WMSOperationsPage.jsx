import React, { useState, useEffect } from "react";
import {
  Truck,
  ArrowDownToLine,
  ArrowRightLeft,
  Share2,
  CheckSquare,
  Box,
  Send,
  Search,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Barcode,
  X,
  MapPin,
  Download,
  Edit2,
  Trash2
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import warehouseService from "../../services/warehouseService";

export function WMSOperationsPage() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  // Sign-off / actor fields use the signed-in person, never a placeholder name.
  const signedInName = currentRole?.user?.name || "";
  const [activeTab, setActiveTab] = useState("receiving"); // receiving, putaway, movement, transfer, picking, staging, dispatch

  // Modal State for Dock Check-In
  const initialDockFormState = {
    poNumber: "",
    supplier: "",
    item: "",
    qty: "",
    dock: "Dock Bay 01",
    carrier: "",
    trailerNo: "",
    tempCheck: "",
    bolNumber: "",
    status: "Dock Arrived"
  };
  const [isDockCheckInModalOpen, setIsDockCheckInModalOpen] = useState(false);
  const [dockForm, setDockForm] = useState(initialDockFormState);

  // Modal State for Internal Stock Movement
  const initialMoveStockState = {
    lot: "",
    material: "",
    qty: "",
    fromBin: "",
    toBin: "",
    operator: signedInName,
    reason: ""
  };
  const [isMoveStockModalOpen, setIsMoveStockModalOpen] = useState(false);
  const [moveStockForm, setMoveStockForm] = useState(initialMoveStockState);

  // Modal State for Inter-Facility Transfer
  const initialTransferState = {
    fromFacility: "Main Plant WH-01",
    toFacility: "Distribution Center WH-02",
    item: "Finished Goods Packaged Stock",
    qty: "1,200 Cases (10 Plts)",
    carrier: "Titan Logistics Freight",
    eta: "Today 16:30"
  };
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState(initialTransferState);

  const [pendingPOs, setPendingPOs] = useState([]);

  // Tab 1: Receiving Data (Connected directly to PostgreSQL table wms_receiving)
  const [receivingTasks, setReceivingTasks] = useState([]);

  // Tab 2: Put Away Data
  const [putAwayTasks, setPutAwayTasks] = useState([]);

  // Tab 3: Stock Movement Data
  const [movementLogs, setMovementLogs] = useState([]);

  // Tab 4: Transfers Data
  const [transfers, setTransfers] = useState([]);

  // Tab 5: Picking Data
  const [pickOrders, setPickOrders] = useState([]);

  // Tab 6: Staging Data
  const [stagingBays, setStagingBays] = useState([]);

  // Tab 7: Dispatch Data
  const [dispatchOrders, setDispatchOrders] = useState([]);

  // Modal State for Action Execution
  const [activeModal, setActiveModal] = useState(null); // 'RECEIVE' | 'PUTAWAY' | 'MOVE' | 'TRANSFER' | 'PICK' | 'STAGE' | 'DISPATCH'
  const [selectedItem, setSelectedItem] = useState(null);

  const tabs = [
    { id: "receiving", label: "Goods Receiving", icon: ArrowDownToLine, count: receivingTasks.length },
    { id: "putaway", label: "Rack Storage", icon: Box, count: putAwayTasks.length },
    { id: "movement", label: "Stock Moves", icon: ArrowRightLeft, count: movementLogs.length },
    { id: "transfer", label: "Plant Transfers", icon: Share2, count: transfers.length },
    { id: "picking", label: "Order Picking", icon: CheckSquare, count: pickOrders.length },
    { id: "staging", label: "Loading Prep", icon: MapPin, count: stagingBays.length },
    { id: "dispatch", label: "Outbound Dispatch", icon: Send, count: dispatchOrders.length }
  ];

  // Fetch live WMS operations from PostgreSQL via Fastify Backend
  const fetchWmsOperations = async () => {
    try {
      const res = await warehouseService.getWmsOperations();
      const data = res?.data || res;
      if (data) {
        if (Array.isArray(data.receivingTasks)) setReceivingTasks(data.receivingTasks);
        if (Array.isArray(data.putAwayTasks)) setPutAwayTasks(data.putAwayTasks);
        if (Array.isArray(data.movementLogs)) setMovementLogs(data.movementLogs);
        if (Array.isArray(data.transfers)) setTransfers(data.transfers);
        if (Array.isArray(data.pickOrders)) setPickOrders(data.pickOrders);
        if (Array.isArray(data.stagingBays)) setStagingBays(data.stagingBays);
        if (Array.isArray(data.dispatchOrders)) setDispatchOrders(data.dispatchOrders);
        if (Array.isArray(data.pendingPurchaseOrders)) setPendingPOs(data.pendingPurchaseOrders);
      }
    } catch (err) {
      console.warn("Backend WMS sync fallback:", err.message);
    }
  };

  useEffect(() => {
    fetchWmsOperations();
  }, []);

  // Edit Receiving Modal State
  const [isEditReceivingModalOpen, setIsEditReceivingModalOpen] = useState(false);
  const [editingReceivingTask, setEditingReceivingTask] = useState(null);

  const handleUpdateReceivingTask = async (e) => {
    e.preventDefault();
    if (!editingReceivingTask) return;
    try {
      await warehouseService.updateWmsReceiving(editingReceivingTask.id, editingReceivingTask);
      await fetchWmsOperations();
      addToast(`Receiving task ${editingReceivingTask.id} updated in database!`, "success");
      setIsEditReceivingModalOpen(false);
      setEditingReceivingTask(null);
    } catch (err) {
      console.error("Failed to update receiving task:", err);
      addToast("Failed to update receiving task in database", "error");
    }
  };

  const handleDeleteReceivingTask = async (task) => {
    if (!window.confirm(`Are you sure you want to delete inbound receiving record ${task.id}?`)) return;
    try {
      await warehouseService.deleteWmsReceiving(task.id);
      await fetchWmsOperations();
      addToast(`Inbound record ${task.id} deleted from database!`, "success");
    } catch (err) {
      console.error("Failed to delete receiving record:", err);
      addToast("Failed to delete receiving record from database", "error");
    }
  };

  // Actions
  // Every WMS action below is persisted by the backend first; the screen is then
  // refreshed from the database. A failed API call shows the real error and leaves
  // the screen unchanged (no locally-invented records or success messages).
  const apiErrorMessage = (err, fallback) =>
    err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || fallback;

  const handleSaveDockCheckIn = async (e) => {
    e.preventDefault();
    if (!dockForm.poNumber || !dockForm.supplier || !dockForm.item) {
      addToast("Please fill in required fields", "warning");
      return;
    }

    const newTask = {
      poNumber: dockForm.poNumber,
      supplier: dockForm.supplier,
      item: dockForm.item,
      qty: dockForm.qty,
      dock: dockForm.dock,
      carrier: dockForm.carrier,
      trailerNo: dockForm.trailerNo,
      tempCheck: dockForm.tempCheck,
      bolNumber: dockForm.bolNumber,
      status: dockForm.status || "Dock Arrived"
    };

    try {
      const res = await warehouseService.dockCheckIn(newTask);
      await fetchWmsOperations();
      const savedId = res?.data?.id || res?.id || "";
      addToast(`Inbound shipment ${savedId} (PO ${dockForm.poNumber}) checked in.`, "success");
      setIsDockCheckInModalOpen(false);
      setDockForm(initialDockFormState);
    } catch (apiErr) {
      addToast(`Dock check-in was NOT saved: ${apiErrorMessage(apiErr, "server error")}`, "error");
    }
  };

  const handleSaveStockMovement = async (e) => {
    e.preventDefault();
    if (!moveStockForm.material || !moveStockForm.qty) {
      addToast("Please fill in required fields", "warning");
      return;
    }
    const movement = {
      lot: moveStockForm.lot,
      material: moveStockForm.material,
      qty: moveStockForm.qty,
      fromBin: moveStockForm.fromBin,
      toBin: moveStockForm.toBin,
      operator: moveStockForm.operator,
      reason: moveStockForm.reason || "Internal Relocation"
    };

    try {
      await warehouseService.recordWmsMovement(movement);
      await fetchWmsOperations();
      addToast("Internal stock movement recorded.", "success");
      setIsMoveStockModalOpen(false);
      setMoveStockForm(initialMoveStockState);
    } catch (err) {
      addToast(`Stock movement was NOT recorded: ${apiErrorMessage(err, "server error")}`, "error");
    }
  };

  const handleSaveTransfer = async (e) => {
    e.preventDefault();
    if (!transferForm.item || !transferForm.qty) {
      addToast("Please fill in required fields", "warning");
      return;
    }
    const transfer = {
      fromFacility: transferForm.fromFacility,
      toFacility: transferForm.toFacility,
      item: transferForm.item,
      qty: transferForm.qty,
      carrier: transferForm.carrier,
      eta: transferForm.eta,
      status: "Scheduled"
    };

    try {
      const res = await warehouseService.createTransfer(transfer);
      await fetchWmsOperations();
      addToast(`Transfer order ${res?.data?.id || res?.id || ""} created.`, "success");
      setIsTransferModalOpen(false);
      setTransferForm(initialTransferState);
    } catch (err) {
      addToast(`Transfer order was NOT created: ${apiErrorMessage(err, "server error")}`, "error");
    }
  };

  const handleInspectAndAccept = async (task) => {
    try {
      // Clicking "Inspect & Accept" is an explicit release decision for this lot.
      await warehouseService.inspectAndAccept({ taskId: task.id, ...task, lotNumber: task.lotNumber || task.lot, qaStatus: "Released" });
      await fetchWmsOperations();
      addToast(`Shipment ${task.id} inspected and accepted.`, "success");
    } catch (apiErr) {
      addToast(`Inspection was NOT recorded: ${apiErrorMessage(apiErr, "server error")}`, "error");
    }
  };

  const handleCompletePutAway = async (task) => {
    try {
      await warehouseService.completePutAway({ putAwayId: task.id, ...task });
      await fetchWmsOperations();
      addToast(`Lot ${task.lot} put away into ${task.targetBin}.`, "success");
    } catch (apiErr) {
      addToast(`Put-away was NOT recorded: ${apiErrorMessage(apiErr, "server error")}`, "error");
    }
  };

  const handleConfirmPick = async (order) => {
    try {
      await warehouseService.confirmPick({ orderId: order.id, ...order });
      await fetchWmsOperations();
      addToast(`Pick order ${order.id} confirmed. Ready for production issue.`, "success");
    } catch (apiErr) {
      addToast(`Pick confirmation was NOT recorded: ${apiErrorMessage(apiErr, "server error")}`, "error");
    }
  };

  const handleReleaseStaging = async (bay) => {
    try {
      await warehouseService.releaseStaging({ bay: bay.bay, ...bay });
      await fetchWmsOperations();
      addToast(`${bay.stagedItem} released to ${bay.destination}.`, "success");
    } catch (apiErr) {
      addToast(`Staging release was NOT recorded: ${apiErrorMessage(apiErr, "server error")}`, "error");
    }
  };

  const handleDispatchShipment = async (dsp) => {
    try {
      await warehouseService.dispatchShipment({ dispatchId: dsp.id, ...dsp });
      await fetchWmsOperations();
      addToast(`Trailer ${dsp.trailerNo} dispatched to ${dsp.customer}.`, "success");
    } catch (apiErr) {
      addToast(`Dispatch was NOT recorded: ${apiErrorMessage(apiErr, "server error")}`, "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Warehouse Management System (WMS Operations)
            </h1>
          </div>
        </div>
      </div>

      {/* KPI Overview */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Incoming Deliveries"
          value={receivingTasks.length.toString()}
          unit="Waiting to Receive"
          icon={ArrowDownToLine}
          colorVariant="blue"
        />
        <StatCard
          title="Waiting to Store"
          value={putAwayTasks.length.toString()}
          unit="Items to Store"
          icon={Box}
          colorVariant="amber"
        />
        <StatCard
          title="Orders Being Picked"
          value={pickOrders.filter((p) => p.status.includes("Pick")).length.toString()}
          unit="Active Orders"
          icon={CheckSquare}
          colorVariant="cyan"
        />
        <StatCard
          title="Ready to Ship"
          value={dispatchOrders.filter((d) => d.status.includes("Loading") || d.status.includes("Complete")).length.toString()}
          unit="Shipments Ready"
          icon={Send}
          colorVariant="emerald"
        />
      </div>

      {/* Operation Tabs Navigation */}
      <div style={{ display: "flex", gap: "8px", overflowX: "auto", paddingBottom: "4px", borderBottom: "1px solid var(--border-subtle)" }}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 16px",
                borderRadius: "10px 10px 0 0",
                border: "none",
                borderBottom: isActive ? "3px solid #C89547" : "3px solid transparent",
                backgroundColor: isActive ? "var(--bg-card)" : "transparent",
                color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                fontWeight: isActive ? 700 : 500,
                fontSize: "13px",
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.2s"
              }}
            >
              <Icon size={16} color={isActive ? "#8C5B23" : "currentColor"} />
              <span>{tab.label}</span>
              <span
                style={{
                  fontSize: "10px",
                  padding: "2px 6px",
                  borderRadius: "10px",
                  backgroundColor: isActive ? "rgba(200, 149, 71, 0.15)" : "var(--bg-card-subtle)",
                  color: isActive ? "#8C5B23" : "inherit"
                }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT CARDS */}

      {/* 1. RECEIVING */}
      {activeTab === "receiving" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
            <div style={{ flex: 1, minWidth: "220px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Inbound Receiving & Dock Pre-Inspection
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)", display: "block", marginTop: "4px" }}>
                Verify incoming bill of lading, temperature SLAs, and scan material barcode labels.
              </span>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <Button
                variant="primary"
                icon={Plus}
                size="sm"
                onClick={() => setIsDockCheckInModalOpen(true)}
              >
                + Add Inbound Receiving (Form)
              </Button>
            </div>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "900px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Receiving ID</th>
                  <th style={{ whiteSpace: "nowrap" }}>PO Number</th>
                  <th style={{ whiteSpace: "nowrap" }}>Supplier</th>
                  <th style={{ whiteSpace: "nowrap" }}>Material Item</th>
                  <th style={{ whiteSpace: "nowrap" }}>Quantity</th>
                  <th style={{ whiteSpace: "nowrap" }}>Dock Location</th>
                  <th style={{ whiteSpace: "nowrap" }}>Temp Check</th>
                  <th style={{ whiteSpace: "nowrap" }}>Status</th>
                  <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {receivingTasks.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: "center", padding: "40px 16px", color: "var(--text-secondary)" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                        <Truck size={36} style={{ opacity: 0.35, color: "var(--brand-primary, #C88A2E)" }} />
                        <div style={{ fontWeight: 700, fontSize: "15px", color: "var(--text-primary)" }}>
                          No Inbound Shipments Found in Database
                        </div>
                        <div style={{ fontSize: "13px", maxWidth: "420px", lineHeight: "1.5" }}>
                          Database table <code>wms_receiving</code> is completely empty. Click below to open the form and add your first inbound receiving record.
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          icon={Plus}
                          onClick={() => setIsDockCheckInModalOpen(true)}
                          style={{ marginTop: "10px" }}
                        >
                          + Open Form to Add Inbound Data
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  receivingTasks.map((task) => (
                    <tr key={task.id}>
                      <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>{task.id}</td>
                      <td style={{ fontFamily: "var(--font-mono)" }}>{task.poNumber}</td>
                      <td style={{ fontWeight: 600 }}>{task.supplier}</td>
                      <td>{task.item}</td>
                      <td style={{ fontWeight: 700 }}>{task.qty}</td>
                      <td><Badge variant="blue">{task.dock}</Badge></td>
                      <td><span style={{ color: "#10B981", fontWeight: 600 }}>{task.tempCheck}</span></td>
                      <td><Badge variant={task.status === "Inspected" ? "emerald" : "amber"}>{task.status}</Badge></td>
                      <td style={{ textAlign: "center" }}>
                        <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                          <Button
                            variant={task.status === "Inspected" ? "ghost" : "secondary"}
                            size="sm"
                            disabled={task.status === "Inspected"}
                            onClick={() => handleInspectAndAccept(task)}
                            style={{ fontSize: "11px", padding: "4px 8px" }}
                          >
                            {task.status === "Inspected" ? "Inspected ✓" : "Inspect & Accept"}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={Edit2}
                            onClick={() => {
                              setEditingReceivingTask({ ...task });
                              setIsEditReceivingModalOpen(true);
                            }}
                            style={{ fontSize: "11px", padding: "4px 8px", color: "#8C5B23" }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            icon={Trash2}
                            onClick={() => handleDeleteReceivingTask(task)}
                            style={{ fontSize: "11px", padding: "4px 8px" }}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 2. PUT AWAY */}
      {activeTab === "putaway" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Directed Put Away Tasks
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Direct pallets from inbound receiving bays into optimized rack locations based on zoning rules.
              </span>
            </div>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "920px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Task ID</th>
                  <th style={{ whiteSpace: "nowrap" }}>Lot Number</th>
                  <th style={{ whiteSpace: "nowrap" }}>Material Description</th>
                  <th style={{ whiteSpace: "nowrap" }}>Quantity</th>
                  <th style={{ whiteSpace: "nowrap" }}>Source Bay</th>
                  <th style={{ whiteSpace: "nowrap" }}>Target Rack / Bin</th>
                  <th style={{ whiteSpace: "nowrap" }}>Priority</th>
                  <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {putAwayTasks.map((task) => (
                  <tr key={task.id}>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{task.id}</td>
                    <td style={{ fontFamily: "var(--font-mono)", color: "#8C5B23", fontWeight: 700 }}>{task.lot}</td>
                    <td style={{ fontWeight: 600 }}>{task.material}</td>
                    <td style={{ fontWeight: 700 }}>{task.qty}</td>
                    <td><Badge variant="slate">{task.source}</Badge></td>
                    <td><Badge variant="emerald">{task.targetBin}</Badge></td>
                    <td><Badge variant={task.priority === "High" ? "rose" : "blue"}>{task.priority}</Badge></td>
                    <td style={{ textAlign: "center" }}>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleCompletePutAway(task)}
                        style={{ fontSize: "11px", padding: "4px 10px" }}
                      >
                        Confirm Put-Away
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 3. STOCK MOVEMENT */}
      {activeTab === "movement" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Internal Stock Movement Ledger
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Full audit trail of all bin-to-bin and station-to-station relocations.
              </span>
            </div>
            <Button
              variant="secondary"
              icon={Plus}
              size="sm"
              onClick={() => setIsMoveStockModalOpen(true)}
            >
              + Move Stock
            </Button>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "900px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Movement ID</th>
                  <th style={{ whiteSpace: "nowrap" }}>Lot Number</th>
                  <th style={{ whiteSpace: "nowrap" }}>Material</th>
                  <th style={{ whiteSpace: "nowrap" }}>Quantity</th>
                  <th style={{ whiteSpace: "nowrap" }}>From Location</th>
                  <th style={{ whiteSpace: "nowrap" }}>To Location</th>
                  <th style={{ whiteSpace: "nowrap" }}>Operator</th>
                  <th style={{ whiteSpace: "nowrap" }}>Time</th>
                  <th style={{ whiteSpace: "nowrap" }}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {movementLogs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{log.id}</td>
                    <td style={{ fontFamily: "var(--font-mono)", color: "#8C5B23", fontWeight: 700 }}>{log.lot}</td>
                    <td style={{ fontWeight: 600 }}>{log.material}</td>
                    <td style={{ fontWeight: 700 }}>{log.qty}</td>
                    <td><span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{log.fromBin}</span></td>
                    <td><Badge variant="cyan">{log.toBin}</Badge></td>
                    <td>{log.operator}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontSize: "11px" }}>{log.time}</td>
                    <td><Badge variant="slate">{log.reason}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 4. TRANSFER */}
      {activeTab === "transfer" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Inter-Facility & Inter-Zone Transfers
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Manage bulk transfer orders between Main Plant WH-01 and Distribution Center WH-02.
              </span>
            </div>
            <Button
              variant="primary"
              icon={Plus}
              size="sm"
              onClick={() => setIsTransferModalOpen(true)}
            >
              + Create Transfer Order
            </Button>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "900px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Transfer ID</th>
                  <th style={{ whiteSpace: "nowrap" }}>Origin Facility</th>
                  <th style={{ whiteSpace: "nowrap" }}>Destination Facility</th>
                  <th style={{ whiteSpace: "nowrap" }}>Item Transferred</th>
                  <th style={{ whiteSpace: "nowrap" }}>Quantity</th>
                  <th style={{ whiteSpace: "nowrap" }}>Logistics Carrier</th>
                  <th style={{ whiteSpace: "nowrap" }}>ETA</th>
                  <th style={{ whiteSpace: "nowrap" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>{t.id}</td>
                    <td style={{ fontWeight: 600 }}>{t.fromFacility}</td>
                    <td style={{ fontWeight: 600, color: "#0284C7" }}>{t.toFacility}</td>
                    <td>{t.item}</td>
                    <td style={{ fontWeight: 700 }}>{t.qty}</td>
                    <td>{t.carrier}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontSize: "11px" }}>{t.eta}</td>
                    <td><Badge variant={t.status === "In Transit" ? "blue" : "emerald"}>{t.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 5. PICKING */}
      {activeTab === "picking" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Order Picking & Kitting Execution
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Pick lists generated for work orders, batch blending, and customer dispatch waves.
              </span>
            </div>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "900px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Pick Order</th>
                  <th style={{ whiteSpace: "nowrap" }}>Reference Order</th>
                  <th style={{ whiteSpace: "nowrap" }}>Ingredients / Materials</th>
                  <th style={{ whiteSpace: "nowrap" }}>Target Work Center</th>
                  <th style={{ whiteSpace: "nowrap" }}>Pick Progress</th>
                  <th style={{ whiteSpace: "nowrap" }}>Status</th>
                  <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pickOrders.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>{p.id}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{p.orderRef}</td>
                    <td>{p.lineItem}</td>
                    <td><Badge variant="blue">{p.targetWorkCenter}</Badge></td>
                    <td>
                      <span style={{ fontWeight: 700 }}>{p.pickedItems} / {p.itemsCount} Items</span>
                    </td>
                    <td><Badge variant={p.status === "Pick Complete" ? "emerald" : "amber"}>{p.status}</Badge></td>
                    <td style={{ textAlign: "center" }}>
                      {p.status !== "Pick Complete" ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleConfirmPick(p)}
                          style={{ fontSize: "11px", padding: "4px 8px" }}
                        >
                          Confirm Pick
                        </Button>
                      ) : (
                        <span style={{ fontSize: "11px", color: "#10B981", fontWeight: 700 }}>Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 6. STAGING */}
      {activeTab === "staging" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Production & Dock Staging Buffers
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Materials pre-allocated and verified in staging lanes before feeding production lines.
              </span>
            </div>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "900px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Staging Bay</th>
                  <th style={{ whiteSpace: "nowrap" }}>Destination Line</th>
                  <th style={{ whiteSpace: "nowrap" }}>Staged Item</th>
                  <th style={{ whiteSpace: "nowrap" }}>Lot Number</th>
                  <th style={{ whiteSpace: "nowrap" }}>Pallets</th>
                  <th style={{ whiteSpace: "nowrap" }}>Staged By</th>
                  <th style={{ whiteSpace: "nowrap" }}>Status</th>
                  <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {stagingBays.map((bay, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 700, color: "#8C5B23" }}>{bay.bay}</td>
                    <td><Badge variant="cyan">{bay.destination}</Badge></td>
                    <td style={{ fontWeight: 600 }}>{bay.stagedItem}</td>
                    <td style={{ fontFamily: "var(--font-mono)" }}>{bay.lot}</td>
                    <td style={{ fontWeight: 700 }}>{bay.pallets} Plts</td>
                    <td>{bay.stagedBy}</td>
                    <td><Badge variant={bay.status === "Released to Line" ? "emerald" : "amber"}>{bay.status}</Badge></td>
                    <td style={{ textAlign: "center" }}>
                      {bay.status !== "Released to Line" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleReleaseStaging(bay)}
                          style={{ fontSize: "11px", padding: "4px 8px" }}
                        >
                          Release to Line
                        </Button>
                      ) : (
                        <span style={{ fontSize: "11px", color: "#10B981", fontWeight: 700 }}>Issued</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 7. DISPATCH */}
      {activeTab === "dispatch" && (
        <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                Outbound Shipping & Trailer Dispatch
              </h3>
              <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                Final outbound carrier check, security bolt seal verification, and electronic bill of lading issuance.
              </span>
            </div>
          </div>

          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "960px" }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: "nowrap" }}>Dispatch ID</th>
                  <th style={{ whiteSpace: "nowrap" }}>Shipment Ref</th>
                  <th style={{ whiteSpace: "nowrap" }}>Customer Destination</th>
                  <th style={{ whiteSpace: "nowrap" }}>Logistics Carrier</th>
                  <th style={{ whiteSpace: "nowrap" }}>Trailer Number</th>
                  <th style={{ whiteSpace: "nowrap" }}>Security Seal</th>
                  <th style={{ whiteSpace: "nowrap" }}>Pallets</th>
                  <th style={{ whiteSpace: "nowrap" }}>Status</th>
                  <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {dispatchOrders.map((dsp) => (
                  <tr key={dsp.id}>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>{dsp.id}</td>
                    <td style={{ fontFamily: "var(--font-mono)" }}>{dsp.shipmentId}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{dsp.customer}</div>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{dsp.destination}</span>
                    </td>
                    <td>{dsp.carrier}</td>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{dsp.trailerNo}</td>
                    <td style={{ fontFamily: "var(--font-mono)", color: "#10B981", fontWeight: 700 }}>{dsp.sealNo}</td>
                    <td style={{ fontWeight: 700 }}>{dsp.pallets} Plts</td>
                    <td><Badge variant={dsp.status === "Dispatched" ? "emerald" : "blue"}>{dsp.status}</Badge></td>
                    <td style={{ textAlign: "center" }}>
                      {dsp.status !== "Dispatched" ? (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={Send}
                          onClick={() => handleDispatchShipment(dsp)}
                          style={{ fontSize: "11px", padding: "4px 8px" }}
                        >
                          Dispatch Carrier
                        </Button>
                      ) : (
                        <span style={{ fontSize: "11px", color: "#10B981", fontWeight: 700 }}>Dispatched</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Dock Check-In Modal */}
      <Modal
        isOpen={isDockCheckInModalOpen}
        onClose={() => setIsDockCheckInModalOpen(false)}
        title="Inbound Receiving & Dock Check-In Form (Add to Database)"
        subtitle="Fill this form to register and insert a new inbound shipment into PostgreSQL table wms_receiving."
        maxWidth="720px"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", width: "100%" }}>
            <Button variant="ghost" onClick={() => setIsDockCheckInModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={handleSaveDockCheckIn}
              style={{ padding: "8px 18px", fontWeight: 700 }}
            >
              Confirm & Save to Database
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveDockCheckIn} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Quick preset selector */}
          <div style={{ padding: "12px 16px", borderRadius: "8px", background: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Quick Preset (Optional: Load sample data or enter manually below)
            </label>
            <select
              value={dockForm.poNumber || ""}
              onChange={(e) => {
                if (!e.target.value) {
                  setDockForm(initialDockFormState);
                  return;
                }
                const selected = pendingPOs.find((p) => p.po === e.target.value);
                if (selected) {
                  setDockForm({
                    poNumber: selected.po,
                    supplier: selected.supplier,
                    item: selected.item,
                    qty: selected.defaultQty,
                    dock: selected.dock,
                    carrier: "Titan Freight Lines",
                    trailerNo: "TR-9420",
                    tempCheck: selected.temp,
                    bolNumber: "BOL-88491",
                    status: "Dock Arrived"
                  });
                }
              }}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "6px",
                border: "1px solid rgba(0, 0, 0, 0.28)",
                background: "var(--bg-input, #fff)",
                color: "var(--text-primary)",
                fontSize: "13px"
              }}
            >
              <option value="">-- Manual Entry (Type Details Manually) --</option>
              {pendingPOs.map((p) => (
                <option key={p.po} value={p.po}>
                  {p.po} — {p.supplier} ({p.item})
                </option>
              ))}
            </select>
          </div>

          {/* Section 1: Shipment & Material Details */}
          <div>
            <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--brand-primary, #C88A2E)", marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              1. Shipment & Material Details
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  PO Number *
                </label>
                <input
                  type="text"
                  required
                  value={dockForm.poNumber}
                  onChange={(e) => setDockForm({ ...dockForm, poNumber: e.target.value })}
                  placeholder="e.g. PO-SUP-2026-445"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Supplier / Vendor Name *
                </label>
                <input
                  type="text"
                  required
                  value={dockForm.supplier}
                  onChange={(e) => setDockForm({ ...dockForm, supplier: e.target.value })}
                  placeholder="e.g. Citrus Valley Farms Co."
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div style={{ gridColumn: "span 2" }}>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Material / Item Description *
                </label>
                <input
                  type="text"
                  required
                  value={dockForm.item}
                  onChange={(e) => setDockForm({ ...dockForm, item: e.target.value })}
                  placeholder="e.g. Valencia Orange Concentrate"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Quantity *
                </label>
                <input
                  type="text"
                  required
                  value={dockForm.qty}
                  onChange={(e) => setDockForm({ ...dockForm, qty: e.target.value })}
                  placeholder="e.g. 4,500 kg (6 Plts)"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Dock Bay Assignment
                </label>
                <select
                  value={dockForm.dock}
                  onChange={(e) => setDockForm({ ...dockForm, dock: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                >
                  <option value="Dock Bay 01">Dock Bay 01 (Refrigerated)</option>
                  <option value="Dock Bay 02">Dock Bay 02 (Dry Bulk / Liquids)</option>
                  <option value="Dock Bay 03">Dock Bay 03 (Packaging Materials)</option>
                  <option value="Dock Bay 04">Dock Bay 04 (General Inbound)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Logistics & Inspection Details */}
          <div>
            <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--brand-primary, #C88A2E)", marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              2. Logistics & Inspection Details
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Freight Carrier Name
                </label>
                <input
                  type="text"
                  value={dockForm.carrier}
                  onChange={(e) => setDockForm({ ...dockForm, carrier: e.target.value })}
                  placeholder="e.g. Titan Freight Lines"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Trailer / Truck Plate No.
                </label>
                <input
                  type="text"
                  value={dockForm.trailerNo}
                  onChange={(e) => setDockForm({ ...dockForm, trailerNo: e.target.value })}
                  placeholder="e.g. TR-9420"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Initial Temp SLA Check
                </label>
                <input
                  type="text"
                  value={dockForm.tempCheck}
                  onChange={(e) => setDockForm({ ...dockForm, tempCheck: e.target.value })}
                  placeholder="e.g. 3.2°C or Ambient"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Bill of Lading (BOL) #
                </label>
                <input
                  type="text"
                  value={dockForm.bolNumber}
                  onChange={(e) => setDockForm({ ...dockForm, bolNumber: e.target.value })}
                  placeholder="e.g. BOL-88491"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Inbound Receiving Task Modal */}
      <Modal
        isOpen={isEditReceivingModalOpen}
        onClose={() => {
          setIsEditReceivingModalOpen(false);
          setEditingReceivingTask(null);
        }}
        title={`Edit Inbound Receiving (${editingReceivingTask?.id || ""})`}
        maxWidth="720px"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
            <Button
              variant="secondary"
              onClick={() => {
                setIsEditReceivingModalOpen(false);
                setEditingReceivingTask(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleUpdateReceivingTask}
            >
              Update Record
            </Button>
          </div>
        }
      >
        {editingReceivingTask && (
          <form onSubmit={handleUpdateReceivingTask}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  PO Number
                </label>
                <input
                  type="text"
                  value={editingReceivingTask.poNumber || ""}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, poNumber: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Supplier Name
                </label>
                <input
                  type="text"
                  value={editingReceivingTask.supplier || ""}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, supplier: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                  required
                />
              </div>

              <div style={{ gridColumn: "span 2" }}>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Material Description / Item
                </label>
                <input
                  type="text"
                  value={editingReceivingTask.item || ""}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, item: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Quantity
                </label>
                <input
                  type="text"
                  value={editingReceivingTask.qty || ""}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, qty: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Dock Location
                </label>
                <select
                  value={editingReceivingTask.dock || ""}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, dock: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                >
                  <option value="Dock Bay 01">Dock Bay 01 (Refrigerated)</option>
                  <option value="Dock Bay 02">Dock Bay 02 (Dry Bulk)</option>
                  <option value="Dock Bay 03">Dock Bay 03 (General / Spares)</option>
                  <option value="Dock Bay 04">Dock Bay 04 (Packaging Materials)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Temp Check / SLA
                </label>
                <input
                  type="text"
                  value={editingReceivingTask.tempCheck || ""}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, tempCheck: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Status
                </label>
                <select
                  value={editingReceivingTask.status || "Dock Arrived"}
                  onChange={(e) => setEditingReceivingTask({ ...editingReceivingTask, status: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid rgba(0, 0, 0, 0.28)",
                    background: "var(--bg-input, #fff)",
                    color: "var(--text-primary)",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                >
                  <option value="Dock Arrived">Dock Arrived</option>
                  <option value="Pending Arrival">Pending Arrival</option>
                  <option value="Inspected">Inspected</option>
                </select>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Internal Stock Movement Modal */}
      <Modal
        isOpen={isMoveStockModalOpen}
        onClose={() => setIsMoveStockModalOpen(false)}
        title="Record Internal Stock Movement"
        subtitle="Log an auditable bin-to-bin or station relocation within the facility."
        maxWidth="640px"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", width: "100%" }}>
            <Button variant="ghost" onClick={() => setIsMoveStockModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={handleSaveStockMovement}
              style={{ padding: "8px 18px", fontWeight: 700 }}
            >
              Confirm Movement
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveStockMovement} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Lot Number *
              </label>
              <input
                type="text"
                required
                value={moveStockForm.lot}
                onChange={(e) => setMoveStockForm({ ...moveStockForm, lot: e.target.value })}
                placeholder="e.g. LOT-RM-GNG-0092"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Material Description *
              </label>
              <input
                type="text"
                required
                value={moveStockForm.material}
                onChange={(e) => setMoveStockForm({ ...moveStockForm, material: e.target.value })}
                placeholder="e.g. Organic Ginger Root Extract"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Quantity & UOM *
              </label>
              <input
                type="text"
                required
                value={moveStockForm.qty}
                onChange={(e) => setMoveStockForm({ ...moveStockForm, qty: e.target.value })}
                placeholder="e.g. 50 kg"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Reason for Movement
              </label>
              <select
                value={moveStockForm.reason}
                onChange={(e) => setMoveStockForm({ ...moveStockForm, reason: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              >
                <option value="Batch Kitting & Line Feeding">Batch Kitting & Line Feeding</option>
                <option value="Line Replenishment">Line Replenishment</option>
                <option value="Warehouse Optimization / Relocation">Warehouse Optimization / Relocation</option>
                <option value="Quality Inspection Staging">Quality Inspection Staging</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Source Bin / Location *
              </label>
              <input
                type="text"
                required
                value={moveStockForm.fromBin}
                onChange={(e) => setMoveStockForm({ ...moveStockForm, fromBin: e.target.value })}
                placeholder="e.g. Ambient Bay 2 - Bin G-12"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Destination Bin / Station *
              </label>
              <input
                type="text"
                required
                value={moveStockForm.toBin}
                onChange={(e) => setMoveStockForm({ ...moveStockForm, toBin: e.target.value })}
                placeholder="e.g. Weighing Station Aisle 1"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Inter-Facility Transfer Order Modal */}
      <Modal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        title="Create Inter-Facility Transfer Order"
        subtitle="Schedule a bulk inventory transfer between manufacturing plant and distribution centers."
        maxWidth="640px"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", width: "100%" }}>
            <Button variant="ghost" onClick={() => setIsTransferModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={handleSaveTransfer}
              style={{ padding: "8px 18px", fontWeight: 700 }}
            >
              Issue Transfer Order
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveTransfer} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Origin Facility *
              </label>
              <select
                value={transferForm.fromFacility}
                onChange={(e) => setTransferForm({ ...transferForm, fromFacility: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              >
                <option value="Main Plant WH-01">Main Plant WH-01 (Manufacturing)</option>
                <option value="Distribution Center WH-02">Distribution Center WH-02</option>
                <option value="Cold Storage Facility WH-03">Cold Storage Facility WH-03</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Destination Facility *
              </label>
              <select
                value={transferForm.toFacility}
                onChange={(e) => setTransferForm({ ...transferForm, toFacility: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              >
                <option value="Distribution Center WH-02">Distribution Center WH-02 (Central Hub)</option>
                <option value="Main Plant WH-01">Main Plant WH-01</option>
                <option value="Cold Storage Facility WH-03">Cold Storage Facility WH-03</option>
              </select>
            </div>

            <div style={{ gridColumn: "span 2" }}>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Item / Finished Goods Transferred *
              </label>
              <input
                type="text"
                required
                value={transferForm.item}
                onChange={(e) => setTransferForm({ ...transferForm, item: e.target.value })}
                placeholder="e.g. Hickory Smoked Sliced Bacon (Formula #82B)"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Transfer Quantity *
              </label>
              <input
                type="text"
                required
                value={transferForm.qty}
                onChange={(e) => setTransferForm({ ...transferForm, qty: e.target.value })}
                placeholder="e.g. 1,200 Cases (10 Plts)"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Logistics Carrier
              </label>
              <input
                type="text"
                value={transferForm.carrier}
                onChange={(e) => setTransferForm({ ...transferForm, carrier: e.target.value })}
                placeholder="e.g. Titan Logistics Freight"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div style={{ gridColumn: "span 2" }}>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                Estimated Arrival (ETA)
              </label>
              <input
                type="text"
                value={transferForm.eta}
                onChange={(e) => setTransferForm({ ...transferForm, eta: e.target.value })}
                placeholder="e.g. Today 16:30"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(0, 0, 0, 0.28)",
                  background: "var(--bg-input, #fff)",
                  color: "var(--text-primary)",
                  fontSize: "13px",
                  boxSizing: "border-box"
                }}
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
