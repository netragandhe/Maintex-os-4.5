import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useProduction } from "../../context/ProductionContext";
import { useMasterData } from "../../context/MasterDataContext";
import { useApp } from "../../context/AppContext";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { StatCard } from "../../components/common/StatCard";
import { Modal } from "../../components/common/Modal";
import { productionService } from "../../services/productionService";
import { masterDataService } from "../../services/masterDataService";
import planningService from "../../services/planningService";
import {
  Factory,
  Plus,
  Search,
  X,
  Layers,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Package,
  TrendingUp,
  ArrowRight,
  Sparkles,
  Filter,
  RefreshCw,
  Play,
  Pause,
  Check,
  Download
} from "lucide-react";

export function ProductionOrders() {
  const { productionOrders: ctxOrders = [], setProductionOrders: setCtxOrders } = useProduction();
  const { skus = [], lines = [] } = useMasterData();
  const { addToast } = useApp();

  const [activeTab, setActiveTab] = useState("PACKAGING"); // PACKAGING | PROCESSING | LINKAGE
  const [orders, setOrders] = useState(ctxOrders || []);
  const [processingBatches, setProcessingBatches] = useState([]);
  const [countMeta, setCountMeta] = useState(null);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [selectedBatchForLink, setSelectedBatchForLink] = useState(null);
  const [targetPackagingOrderId, setTargetPackagingOrderId] = useState("");
  const [orderErrors, setOrderErrors] = useState({});
  const [batchErrors, setBatchErrors] = useState({});

  const emptyBatchForm = () => ({
    batchNumber: "",
    productionOrderId: "",
    skuId: "",
    tankNumber: "",
    targetVolume: "",
    uom: "",
    recipeVersion: "v1.0"
  });

  const [batchFormData, setBatchFormData] = useState(emptyBatchForm);

  const closeBatchModal = () => {
    setIsBatchModalOpen(false);
    setBatchFormData(emptyBatchForm());
    setBatchErrors({});
  };

  const closeLinkModal = () => {
    setIsLinkModalOpen(false);
    setSelectedBatchForLink(null);
    setTargetPackagingOrderId("");
  };

  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Live DB Master Data State
  const [dbSkus, setDbSkus] = useState([]);
  const [dbLines, setDbLines] = useState([]);

  // Fetch live master data (SKUs and Production Lines) from backend DB API
  const loadMasterData = useCallback(async () => {
    try {
      const skuRes = await masterDataService.getSkus();
      const skuList = Array.isArray(skuRes) ? skuRes : (Array.isArray(skuRes?.data) ? skuRes.data : []);
      if (skuList.length > 0) setDbSkus(skuList);
    } catch (err) {
      console.warn("[ProductionOrders] Failed to load live SKUs from DB API:", err.message);
    }

    try {
      const lineRes = await masterDataService.getLines();
      const lineList = Array.isArray(lineRes) ? lineRes : (Array.isArray(lineRes?.data) ? lineRes.data : []);
      if (lineList.length > 0) setDbLines(lineList);
    } catch (err) {
      console.warn("[ProductionOrders] Failed to load live Lines from DB API:", err.message);
    }
  }, []);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  // Available Master SKUs from live DB or context
  // Raw materials and packaging are consumed by orders, never produced: they are not offered here.
  const availableSkus = useMemo(() => {
    const list = dbSkus.length > 0 ? dbSkus : skus;
    const consumed = ["RAW_MATERIAL", "RAW_MATERIALS", "PACKAGING", "PACKAGING_MATERIAL", "INGREDIENT", "INGREDIENTS", "CONSUMABLE", "CONSUMABLES"];
    return (list || []).filter((s) => {
      const cat = String(s?.category || "").toUpperCase().replace(/[^A-Z]+/g, "_").replace(/^_|_$/g, "");
      return !consumed.includes(cat);
    });
  }, [dbSkus, skus]);

  // Available Lines from live DB or context
  const availableLines = useMemo(() => {
    return dbLines.length > 0 ? dbLines : lines;
  }, [dbLines, lines]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    orderNumber: "",
    skuId: "",
    lineId: "",
    targetQuantity: "",
    plannedStartDate: new Date().toISOString().substring(0, 10),
    plannedEndDate: new Date().toISOString().substring(0, 10),
    priority: "NORMAL",
    status: "SCHEDULED"
  });

  const closeOrderModal = () => {
    setIsModalOpen(false);
    setOrderErrors({});
    setFormData({
      orderNumber: "",
      skuId: "",
      lineId: "",
      targetQuantity: "",
      plannedStartDate: new Date().toISOString().substring(0, 10),
      plannedEndDate: new Date().toISOString().substring(0, 10),
      priority: "NORMAL",
      status: "SCHEDULED"
    });
  };

  // Fetch production orders from backend API (strictly tenant-scoped; clear when empty)
  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await productionService.getOrders();
      const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : (Array.isArray(res?.data?.data) ? res.data.data : []));
      setOrders(list);
      if (setCtxOrders) setCtxOrders(list);
    } catch (err) {
      console.warn("Failed to fetch production orders from API:", err.message);
      setOrders([]);
    } finally {
      setIsLoading(false);
    }
  }, [setCtxOrders]);

  const fetchProcessingBatches = useCallback(async () => {
    try {
      const res = await planningService.getProcessingBatches();
      const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setProcessingBatches(list);
    } catch (err) {
      console.warn("Failed to fetch processing batches from API:", err.message);
      setProcessingBatches([]);
    }
  }, []);

  const fetchCountMeta = useCallback(async () => {
    try {
      const res = await planningService.getDashboardSummary();
      const payload = res?.data || res;
      if (payload?.countMeta?.productionOrders) {
        setCountMeta(payload.countMeta.productionOrders);
      }
    } catch {
      // Optional metadata banner; orders table remains authoritative
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    fetchProcessingBatches();
    fetchCountMeta();
    const interval = setInterval(() => {
      fetchOrders();
      fetchProcessingBatches();
      fetchCountMeta();
    }, 4000);
    const handleFocus = () => {
      fetchOrders();
      fetchProcessingBatches();
      fetchCountMeta();
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const extractApiError = (err, fallback) => {
    const data = err?.response?.data || err?.data;
    return (
      data?.error?.message ||
      data?.message ||
      (typeof data?.error === "string" ? data.error : null) ||
      err?.message ||
      fallback
    );
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!batchFormData.productionOrderId) {
      errs.productionOrderId = "Please select a linked production order.";
    }
    if (!String(batchFormData.batchNumber || "").trim()) {
      errs.batchNumber = "Batch number is required.";
    }
    const vol = Number(batchFormData.targetVolume);
    if (!batchFormData.targetVolume || !Number.isFinite(vol) || vol <= 0) {
      errs.targetVolume = "Target batch quantity must be greater than 0.";
    }
    if (Object.keys(errs).length > 0) {
      setBatchErrors(errs);
      addToast("Please fix the highlighted batch fields.", "warning");
      return;
    }
    setBatchErrors({});
    try {
      const res = await planningService.createProcessingBatch({
        ...batchFormData,
        batchNumber: String(batchFormData.batchNumber).trim(),
        tankNumber: String(batchFormData.tankNumber || "").trim(),
        targetVolume: vol
      });
      addToast(res?.message || "Processing Batch created successfully in PostgreSQL DB!", "success");
      closeBatchModal();
      await fetchProcessingBatches();
    } catch (err) {
      addToast(extractApiError(err, "Failed to create processing batch."), "error");
    }
  };

  const handleLinkBatch = async (e) => {
    e.preventDefault();
    if (!selectedBatchForLink || !targetPackagingOrderId) {
      addToast("Please select a Packaging Order to link.", "warning");
      return;
    }
    try {
      const res = await planningService.linkProcessingBatch(selectedBatchForLink.id, targetPackagingOrderId);
      addToast(res?.message || "Batch successfully linked to Packaging Order!", "success");
      closeLinkModal();
      await fetchProcessingBatches();
      await fetchOrders();
    } catch (err) {
      addToast(extractApiError(err, "Failed to link batch."), "error");
    }
  };

  // Update order status via API with transition validation
  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      await productionService.updateOrderStatus(orderId, newStatus);
      await fetchOrders();
      addToast(`Order status updated to ${newStatus}`, "success");
    } catch (err) {
      console.error("Order status update rejected:", err);
      addToast(err?.response?.data?.message || err?.message || `Cannot transition order status to ${newStatus}`, "error");
    }
  };

  // Dynamically resolve SKU details
  const selectedSku = useMemo(() => {
    if (!formData.skuId) return availableSkus[0] || null;
    return (
      availableSkus.find(
        (s) => String(s.skuId || s.id) === String(formData.skuId)
      ) || availableSkus[0] || null
    );
  }, [availableSkus, formData.skuId]);

  // Dynamically resolve Line details
  const selectedLine = useMemo(() => {
    if (!formData.lineId) return availableLines[0] || null;
    return (
      availableLines.find(
        (l) => String(l.lineId || l.id) === String(formData.lineId)
      ) || availableLines[0] || null
    );
  }, [availableLines, formData.lineId]);

  // KPIs
  const totalOrders = orders.length;
  const runningOrders = orders.filter((o) =>
    (typeof o?.status === "string" ? o.status : "").toLowerCase().includes("run")
  ).length;
  const scheduledOrders = orders.filter((o) =>
    (typeof o?.status === "string" ? o.status : "").toLowerCase().includes("sched") ||
    (typeof o?.status === "string" ? o.status : "").toLowerCase().includes("plan")
  ).length;
  const totalVolume = orders.reduce(
    (sum, o) => sum + (Number(o?.targetQuantity) || 0),
    0
  );

  // Filtered list
  const filteredOrders = useMemo(() => {
    return orders.filter((po) => {
      if (!po) return false;
      const statusStr = typeof po.status === "string" ? po.status : "";
      const matchesStatus =
        statusFilter === "ALL" ||
        statusStr.toLowerCase() === statusFilter.toLowerCase();

      const q = searchQuery.toLowerCase().trim();
      const lineStr =
        typeof po.line === "object" ? po.line?.name || "" : po.line || "";
      const prodName =
        typeof po.productName === "string"
          ? po.productName
          : po.sku?.name || "";
      const prodCode =
        typeof po.productCode === "string"
          ? po.productCode
          : po.sku?.skuCode || "";
      const ordNum = typeof po.orderNumber === "string" ? po.orderNumber : "";

      const matchesSearch =
        !q ||
        (ordNum || "").toLowerCase().includes(q) ||
        (prodName || "").toLowerCase().includes(q) ||
        (prodCode || "").toLowerCase().includes(q) ||
        (lineStr || "").toLowerCase().includes(q);

      return matchesStatus && matchesSearch;
    });
  }, [orders, statusFilter, searchQuery]);

  const handleOpenCreateModal = async () => {
    await loadMasterData();
    const currentSkus = availableSkus;
    const currentLines = dbLines.length > 0 ? dbLines : availableLines;
    const firstSkuVal = currentSkus[0]?.id || currentSkus[0]?.skuId || "";
    const firstLineVal = currentLines[0]?.id || currentLines[0]?.lineId || "";
    const todayStr = new Date().toISOString().substring(0, 10);
    setOrderErrors({});
    setFormData({
      orderNumber: "",
      skuId: firstSkuVal,
      lineId: firstLineVal,
      targetQuantity: "",
      plannedStartDate: todayStr,
      plannedEndDate: todayStr,
      priority: "NORMAL",
      status: "SCHEDULED"
    });
    setIsModalOpen(true);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    const errs = {};
    const qtyNum = Number(formData.targetQuantity);
    const uomStr = String(selectedSku?.uom || "Units").toLowerCase();
    const requiresWhole = /\b(pack|packs|unit|units|case|cases|ea|each|box|boxes|tray|trays|pouch|pouches)\b/.test(uomStr);

    if (!formData.targetQuantity || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      errs.targetQuantity = "Target quantity must be greater than 0.";
    } else if (requiresWhole && !Number.isInteger(qtyNum)) {
      errs.targetQuantity = `Quantity must be a whole number for ${selectedSku?.uom || "units"}.`;
    }
    if (formData.plannedEndDate && formData.plannedStartDate && formData.plannedEndDate < formData.plannedStartDate) {
      errs.plannedEndDate = "Planned end date must be on or after the start date.";
    }
    if (Object.keys(errs).length > 0) {
      setOrderErrors(errs);
      addToast("Please correct the highlighted order fields.", "warning");
      return;
    }
    setOrderErrors({});

    setIsSubmitting(true);

    const payload = {
      orderNumber: formData.orderNumber.trim() || undefined,
      skuId: formData.skuId || selectedSku?.id || selectedSku?.skuId,
      lineId: formData.lineId || selectedLine?.id || selectedLine?.lineId,
      orderType: activeTab === "PROCESSING" ? "PROCESSING" : "PACKAGING",
      uom: selectedSku?.uom || "Units",
      quantity: qtyNum,
      targetQuantity: qtyNum,
      plannedStart: `${formData.plannedStartDate}T06:00:00Z`,
      plannedEnd: `${formData.plannedEndDate || formData.plannedStartDate}T18:00:00Z`,
      priority: formData.priority || "NORMAL"
    };

    try {
      const created = await productionService.createOrder(payload);
      const finalPO = created?.order || created;
      if (finalPO) {
        setOrders((prev) => [finalPO, ...prev]);
        if (setCtxOrders) setCtxOrders((prev) => [finalPO, ...(prev || [])]);
      }
      addToast(
        `Production Order ${finalPO?.orderNumber || payload.orderNumber || ""} successfully created and released to MES! (API Connected)`,
        "success"
      );
      closeOrderModal();
      await fetchOrders();
      await fetchCountMeta();
    } catch (err) {
      // Never show a locally-invented order as saved; keep the user's input on failure.
      const reason = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Unknown error";
      addToast(`Production Order was NOT saved: ${reason}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Export CSV handler
  const handleExportCSV = () => {
    addToast("Exporting Production Orders to CSV...", "info");
    const stagePeriodNote = countMeta
      ? `# Stage: ${countMeta.stage || "All"} | Period: ${countMeta.period || "All"} | Exported Rows: ${filteredOrders.length}\n`
      : `# Exported Rows: ${filteredOrders.length}\n`;
    let csv = stagePeriodNote + "Order Number,Product Name,Product Code,Line,Target Quantity,Produced Quantity,Progress %,Planned Start,Status\n";
    filteredOrders.forEach((po) => {
      const target = Number(po.targetQuantity) || 1;
      const produced = Number(po.producedQuantity) || 0;
      const pct = Math.min(100, Math.round((produced / target) * 100));
      const pName = typeof po.productName === "string" ? po.productName : po.sku?.name || "Product";
      const pCode = typeof po.productCode === "string" ? po.productCode : po.sku?.skuCode || "SKU";
      const pLine = typeof po.line === "object" ? po.line?.name || "Not mapped" : po.line || "Not mapped";
      const start = po.startTime ? String(po.startTime).substring(0, 10) : po.plannedStart ? String(po.plannedStart).substring(0, 10) : "";
      csv += `"${po.orderNumber || po.id}","${pName}","${pCode}","${pLine}",${po.targetQuantity || 0},${produced},${pct}%,"${start}","${po.status || "SCHEDULED"}"\n`;
    });

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Production_Orders_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast(`Exported ${filteredOrders.length} production order(s) to CSV.`, "success");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "min(100%, 280px)", flex: "1 1 360px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Supply Planning Production Orders
            </h1>
            <Badge variant="amber">{filteredOrders.length} SHOWN / {totalOrders} TOTAL</Badge>
            {countMeta && (
              <Badge variant="neutral">
                {countMeta.stage || "Production Orders"} • {countMeta.period || "All"}
              </Badge>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button
            variant="secondary"
            icon={RefreshCw}
            onClick={() => { fetchOrders(); fetchProcessingBatches(); }}
            disabled={isLoading}
            style={{ fontSize: "13px", padding: "8px 14px", fontWeight: 700 }}
          >
            {isLoading ? "Refreshing..." : "Refresh"}
          </Button>

          <Button
            variant="secondary"
            icon={Download}
            onClick={handleExportCSV}
            style={{ fontSize: "13px", padding: "8px 14px", fontWeight: 700 }}
          >
            Export CSV
          </Button>

          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => setIsBatchModalOpen(true)}
            style={{ fontSize: "13px", padding: "8px 14px", fontWeight: 700 }}
          >
            + Create Bulk Processing Batch
          </Button>

          <Button
            variant="primary"
            icon={Plus}
            onClick={handleOpenCreateModal}
            style={{ fontSize: "13px", padding: "8px 16px", fontWeight: 700 }}
          >
            + Create Packaging Order
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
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
          title="Total Orders"
          value={totalOrders.toString()}
          unit={`${processingBatches.length} Batches`}
          icon={Factory}
          colorVariant="amber"
        />
        <StatCard
          title="Running In Production"
          value={runningOrders.toString()}
          unit="Active Lines"
          icon={TrendingUp}
          colorVariant="amber"
        />
        <StatCard
          title="Scheduled Queue"
          value={scheduledOrders.toString()}
          unit="Pending Release"
          icon={Clock}
          colorVariant="amber"
        />
        <StatCard
          title="Total Planned Volume"
          value={totalVolume.toLocaleString()}
          unit="Master Units"
          icon={Package}
          colorVariant="amber"
        />
      </div>

      {/* Main Content Card */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        {/* Navigation Tabs */}
        <div style={{ display: "flex", gap: "10px", marginBottom: "16px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "12px", flexWrap: "wrap" }}>
          <button
            onClick={() => setActiveTab("PACKAGING")}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 800,
              backgroundColor: activeTab === "PACKAGING" ? "#C89547" : "var(--bg-card-subtle)",
              color: activeTab === "PACKAGING" ? "#261603" : "var(--text-secondary)",
              border: activeTab === "PACKAGING" ? "1px solid #E8C182" : "1px solid var(--border-subtle)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            <Package size={15} /> Packaging Orders (Line Packing Runs) ({orders.length})
          </button>

          <button
            onClick={() => setActiveTab("PROCESSING")}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 800,
              backgroundColor: activeTab === "PROCESSING" ? "#C89547" : "var(--bg-card-subtle)",
              color: activeTab === "PROCESSING" ? "#261603" : "var(--text-secondary)",
              border: activeTab === "PROCESSING" ? "1px solid #E8C182" : "1px solid var(--border-subtle)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            <Layers size={15} /> Processing Orders (Bulk Vessel Batches) ({processingBatches.length})
          </button>

          <button
            onClick={() => setActiveTab("LINKAGE")}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 800,
              backgroundColor: activeTab === "LINKAGE" ? "#C89547" : "var(--bg-card-subtle)",
              color: activeTab === "LINKAGE" ? "#261603" : "var(--text-secondary)",
              border: activeTab === "LINKAGE" ? "1px solid #E8C182" : "1px solid var(--border-subtle)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            <ArrowRight size={15} /> 1 Processing Batch ➔ Multiple Packaging Runs Tree
          </button>
        </div>

        {/* TAB 1: PACKAGING ORDERS */}
        {activeTab === "PACKAGING" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
              <div style={{ position: "relative", minWidth: "min(100%, 260px)", flex: "1 1 280px" }}>
                <Search
                  size={15}
                  color="var(--text-muted)"
                  style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }}
                />
                <input
                  type="text"
                  placeholder="Search by Order #, SKU Name, Code, or Line..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: "32px", height: "36px", fontSize: "12px" }}
                />
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                {["ALL", "Scheduled", "Running", "Completed", "Paused"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: 700,
                      backgroundColor: statusFilter === st ? "#C89547" : "var(--bg-card-subtle)",
                      color: statusFilter === st ? "#261603" : "var(--text-secondary)",
                      border: statusFilter === st ? "1px solid #E8C182" : "1px solid var(--border-subtle)",
                      cursor: "pointer",
                      transition: "all 0.15s ease"
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
              <table className="data-table" style={{ width: "100%", minWidth: "950px" }}>
                <thead>
                  <tr>
                    <th>Order Number</th>
                    <th>Master SKU & Product</th>
                    <th>Assigned Line</th>
                    <th>Target Quantity</th>
                    <th>Progress</th>
                    <th>Planned Start</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length > 0 ? (
                    filteredOrders.map((po) => {
                      const target = Number(po.targetQuantity) || 1;
                      const produced = Number(po.producedQuantity) || 0;
                      const percent = Math.min(100, Math.round((produced / target) * 100));
                      const status = (po.status || "SCHEDULED").toUpperCase();

                      return (
                        <tr key={po.id || po.orderNumber} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                          <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                            <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                              {po.orderNumber || po.id}
                            </div>
                          </td>
                          <td style={{ padding: "12px 14px" }}>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                              {typeof po.productName === "string" ? po.productName : (po.sku?.name || "Finished Product")}
                            </div>
                            <div style={{ fontSize: "11px", color: "#8C5B23", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                              {typeof po.productCode === "string" ? po.productCode : (po.sku?.skuCode || po.skuId || "—")}
                            </div>
                          </td>
                          <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                            <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>
                              {typeof po.line === "object" ? (po.line?.name || "—") : (po.line || "—")}
                            </div>
                          </td>
                          <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                            <span style={{ fontSize: "13px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                              {Number(po.targetQuantity || 0).toLocaleString()} {typeof po.unit === "object" ? (po.unit?.name || po.uom || "—") : (po.unit || po.uom || "—")}
                            </span>
                          </td>
                          <td style={{ padding: "12px 14px", minWidth: "140px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginBottom: "4px" , flexWrap: "wrap", gap: "10px" }}>
                              <span>{produced.toLocaleString()}</span>
                              <span style={{ fontWeight: 800, color: percent >= 100 ? "#8C5B23" : "#C89547" }}>{percent}%</span>
                            </div>
                            <div style={{ width: "100%", height: "6px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "3px", overflow: "hidden" }}>
                              <div style={{ width: `${percent}%`, height: "100%", backgroundColor: percent >= 100 ? "#8C5B23" : "#C89547" }} />
                            </div>
                          </td>
                          <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                            <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                              {po.startTime ? String(po.startTime).substring(0, 10) : (po.plannedStart ? String(po.plannedStart).substring(0, 10) : "2026-08-31")}
                            </div>
                          </td>
                          <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                            <Badge variant={status.includes("RUN") ? "amber" : status.includes("COMP") ? "neutral" : "amber"}>
                              {po.status || "SCHEDULED"}
                            </Badge>
                          </td>
                          <td style={{ padding: "12px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                              {status !== "RUNNING" && status !== "COMPLETED" && (
                                <Button variant="secondary" size="sm" icon={Play} onClick={() => handleUpdateStatus(po.id, "RUNNING")}>Run</Button>
                              )}
                              {status === "RUNNING" && (
                                <Button variant="secondary" size="sm" icon={Pause} onClick={() => handleUpdateStatus(po.id, "PAUSED")}>Pause</Button>
                              )}
                              {status !== "COMPLETED" && (
                                <Button variant="secondary" size="sm" icon={Check} onClick={() => handleUpdateStatus(po.id, "COMPLETED")}>Done</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)" }}>
                        No packaging production orders match current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: PROCESSING ORDERS (BULK VESSEL BATCHES) */}
        {activeTab === "PROCESSING" && (
          <div className="data-table-container" style={{ width: "100%", overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "950px" }}>
              <thead>
                <tr>
                  <th>Batch Number</th>
                  <th>Production Order</th>
                  <th>Assigned Equipment / Vessel</th>
                  <th>Recipe & SKU</th>
                  <th>Target Volume</th>
                  <th>Current Step</th>
                  <th>Status</th>
                  <th>Linked Packaging Runs</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {processingBatches.length > 0 ? (
                  processingBatches.map((b) => (
                    <tr key={b.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 14px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                        {b.batchNumber}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        {b.productionOrderNumber ? (
                          <div>
                            <div style={{ fontWeight: 800, fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-primary)" }}>
                              {b.productionOrderNumber}
                            </div>
                            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                              {b.productionOrderType || "PROCESSING"} • {b.productionOrderStatus || "OPEN"}
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Unlinked</span>
                        )}
                      </td>
                      <td style={{ padding: "12px 14px", fontWeight: 700 }}>
                        <Badge variant="cyan">{b.tankNumber || "—"}</Badge>
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: 700 }}>{b.skuName || "Bulk Liquid Formulation"}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{b.recipeVersion || "Standard R1"}</div>
                      </td>
                      <td style={{ padding: "12px 14px", fontWeight: 800, fontFamily: "var(--font-mono)" }}>
                        {Number(b.targetVolume || 0).toLocaleString()} {b.uom || ""}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        Step {b.currentStep || 1} ({b.progressPercent || 0}%)
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <Badge variant={b.status === "In Process" ? "amber" : "neutral"}>{b.status || "PLANNED"}</Badge>
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        {b.linkedPackagingOrders && b.linkedPackagingOrders.length > 0 ? (
                          <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                            {b.linkedPackagingOrders.map((l, idx) => (
                              <Badge key={idx} variant="purple">{l.orderNumber}</Badge>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Unlinked</span>
                        )}
                      </td>
                      <td style={{ padding: "12px 14px", textAlign: "right" }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedBatchForLink(b);
                            setIsLinkModalOpen(true);
                          }}
                        >
                          + Link Packaging Order
                        </Button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)" }}>
                      No processing batches found in PostgreSQL database. Click "+ Create Bulk Processing Batch" to create one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: 1 BATCH -> MULTIPLE PACKAGING RUNS TREE */}
        {activeTab === "LINKAGE" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ fontSize: "15px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
              1 Bulk Processing Batch ➔ Multiple Packaging Line Runs Hierarchy
            </h3>
            {processingBatches.map((b) => (
              <div
                key={b.id}
                style={{
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "10px",
                  padding: "16px",
                  backgroundColor: "var(--bg-card-subtle)"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" , flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <span style={{ fontSize: "16px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                      {b.batchNumber}
                    </span>
                    <span style={{ fontSize: "13px", color: "var(--text-secondary)", marginLeft: "10px" }}>
                      Vessel: <strong>{b.tankNumber || "—"}</strong> | Volume: <strong>{Number(b.targetVolume).toLocaleString()} {b.uom || ""}</strong>
                    </span>
                  </div>
                  <Badge variant="amber">{b.status || "PLANNED"}</Badge>
                </div>

                <div style={{ paddingLeft: "24px", borderLeft: "3px solid #C89547", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#8C5B23", textTransform: "uppercase" }}>
                    Linked Child Packaging Line Runs:
                  </div>
                  {b.linkedPackagingOrders && b.linkedPackagingOrders.length > 0 ? (
                    b.linkedPackagingOrders.map((po, idx) => (
                      <div
                        key={idx}
                        style={{
                          backgroundColor: "#FFFFFF",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: "6px",
                          padding: "10px 14px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center"
                        }}
                      >
                        <div>
                          <strong style={{ fontFamily: "var(--font-mono)", fontSize: "13px" }}>{po.orderNumber}</strong>
                          <span style={{ fontSize: "12px", color: "var(--text-muted)", marginLeft: "12px" }}>
                            Target Output: {po.targetQuantity} {po.uom || (typeof po.unit === "object" ? po.unit?.name : po.unit) || "—"}
                          </span>
                        </div>
                        <Badge variant="purple">{po.status || "SCHEDULED"}</Badge>
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic" }}>
                      No child packaging runs linked yet to this bulk batch. Click "+ Link Packaging Order" in Processing Batches tab to connect.
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* CREATE PROCESSING BATCH MODAL */}
      <Modal
        isOpen={isBatchModalOpen}
        onClose={closeBatchModal}
        title="Create Bulk Processing Batch"
        maxWidth="500px"
      >
        <form noValidate onSubmit={handleCreateBatch} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label htmlFor="po-batch-order" className="form-label" style={{ fontSize: "12px", fontWeight: 700 }}>Linked Production Order *</label>
            <select
              id="po-batch-order"
              className="form-select"
              value={batchFormData.productionOrderId}
              onChange={(e) => {
                const po = orders.find((o) => String(o.id) === String(e.target.value));
                setBatchFormData({
                  ...batchFormData,
                  productionOrderId: e.target.value,
                  skuId: po?.skuId || batchFormData.skuId,
                  uom: po?.uom || batchFormData.uom,
                  targetVolume: batchFormData.targetVolume || (po?.targetQuantity ? Number(po.targetQuantity) : ""),
                });
                if (batchErrors.productionOrderId) setBatchErrors((prev) => ({ ...prev, productionOrderId: "" }));
              }}
              aria-required="true"
              aria-invalid={Boolean(batchErrors.productionOrderId)}
              aria-describedby={batchErrors.productionOrderId ? "po-batch-order-err" : undefined}
              required
            >
              <option value="">
                {orders.length > 0 ? "-- Select Production Order --" : "-- No Production Orders Available --"}
              </option>
              {orders.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.orderNumber} ({po.skuCode || po.productName || "SKU"} · {po.status})
                </option>
              ))}
            </select>
            {batchErrors.productionOrderId && (
              <div id="po-batch-order-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                {batchErrors.productionOrderId}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="po-batch-num" className="form-label" style={{ fontSize: "12px", fontWeight: 700 }}>Batch Number *</label>
            <input
              id="po-batch-num"
              className="form-input"
              value={batchFormData.batchNumber}
              onChange={(e) => {
                setBatchFormData({ ...batchFormData, batchNumber: e.target.value });
                if (batchErrors.batchNumber) setBatchErrors((prev) => ({ ...prev, batchNumber: "" }));
              }}
              aria-required="true"
              aria-invalid={Boolean(batchErrors.batchNumber)}
              aria-describedby={batchErrors.batchNumber ? "po-batch-num-err" : undefined}
              required
            />
            {batchErrors.batchNumber && (
              <div id="po-batch-num-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                {batchErrors.batchNumber}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="po-batch-tank" className="form-label" style={{ fontSize: "12px", fontWeight: 700 }}>Assigned Processing Equipment / Vessel</label>
            <input
              id="po-batch-tank"
              type="text"
              className="form-input"
              placeholder="Enter vessel / tank identifier"
              value={batchFormData.tankNumber}
              onChange={(e) => setBatchFormData({ ...batchFormData, tankNumber: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="po-batch-vol" className="form-label" style={{ fontSize: "12px", fontWeight: 700 }}>Target Batch Quantity *</label>
            <input
              id="po-batch-vol"
              type="number"
              min="0.01"
              step="any"
              className="form-input"
              value={batchFormData.targetVolume}
              onChange={(e) => {
                setBatchFormData({ ...batchFormData, targetVolume: e.target.value });
                if (batchErrors.targetVolume) setBatchErrors((prev) => ({ ...prev, targetVolume: "" }));
              }}
              aria-required="true"
              aria-invalid={Boolean(batchErrors.targetVolume)}
              aria-describedby={batchErrors.targetVolume ? "po-batch-vol-err" : undefined}
              required
            />
            {batchErrors.targetVolume && (
              <div id="po-batch-vol-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                {batchErrors.targetVolume}
              </div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
            <Button variant="secondary" type="button" onClick={closeBatchModal}>Cancel</Button>
            <Button variant="primary" type="submit">Create Batch in DB</Button>
          </div>
        </form>
      </Modal>

      {/* LINK BATCH TO PACKAGING ORDER MODAL */}
      <Modal
        isOpen={Boolean(isLinkModalOpen && selectedBatchForLink)}
        onClose={closeLinkModal}
        title="Link Batch to Packaging Order"
        maxWidth="500px"
      >
        {selectedBatchForLink && (
          <>
            <div style={{ fontSize: "13px", marginBottom: "16px", color: "var(--text-secondary)" }}>
              Link Processing Batch <strong>{selectedBatchForLink.batchNumber}</strong> ({selectedBatchForLink.tankNumber || "Unassigned"}) to a child Packaging Line Order:
            </div>
            <form onSubmit={handleLinkBatch} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label htmlFor="po-link-target" className="form-label" style={{ fontSize: "12px", fontWeight: 700 }}>Select Packaging Line Order</label>
                <select id="po-link-target" className="form-input" value={targetPackagingOrderId} onChange={(e) => setTargetPackagingOrderId(e.target.value)} required>
                  <option value="">-- Choose Packaging Order --</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber || o.id} — {typeof o.productName === "string" ? o.productName : "Product"} ({o.targetQuantity} {o.uom || (typeof o.unit === "object" ? o.unit?.name : o.unit) || "—"})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
                <Button variant="secondary" type="button" onClick={closeLinkModal}>Cancel</Button>
                <Button variant="primary" type="submit">Save Linkage in DB</Button>
              </div>
            </form>
          </>
        )}
      </Modal>

      {/* CREATE PRODUCTION ORDER MODAL */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeOrderModal}
        title="Release New Production Order"
        maxWidth="560px"
      >
        <form noValidate onSubmit={handleCreateOrder} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label htmlFor="po-order-number" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Production Order Reference Number
            </label>
            <input
              id="po-order-number"
              type="text"
              placeholder="Leave blank to let the system assign one"
              value={formData.orderNumber}
              onChange={(e) => setFormData({ ...formData, orderNumber: e.target.value })}
              className="form-input"
              style={{ backgroundColor: "#FFFFFF" }}
            />
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px", flexWrap: "wrap", gap: "10px" }}>
              <label htmlFor="po-sku-select" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>
                Master SKU Selection (Single Source of Truth) *
              </label>
              <span style={{ fontSize: "10px", color: "#8C5B23", fontWeight: 700 }}>
                ● Central Master Catalog ({availableSkus.length} SKUs)
              </span>
            </div>
            <select
              id="po-sku-select"
              value={formData.skuId}
              onChange={(e) => setFormData({ ...formData, skuId: e.target.value })}
              className="form-input"
              style={{ backgroundColor: "#FFFFFF" }}
            >
              {availableSkus.map((s) => (
                <option key={s.skuId || s.id} value={s.skuId || s.id}>
                  {s.skuCode} — {s.name} ({s.uom})
                </option>
              ))}
            </select>
          </div>

          {selectedSku && (
            <div
              style={{
                backgroundColor: "rgba(200, 149, 71, 0.08)",
                border: "1px dashed #C89547",
                borderRadius: "8px",
                padding: "10px 12px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: "10px",
                fontSize: "11px"
              }}
            >
              <div>
                <span style={{ color: "var(--text-muted)" }}>Product Code:</span>
                <div style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)", marginTop: "2px" }}>
                  {selectedSku.skuCode || selectedSku.skuId}
                </div>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>Product Name:</span>
                <div style={{ fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                  {selectedSku.name || selectedSku.productName}
                </div>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>UOM:</span>
                <div style={{ fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                  {selectedSku.uom || "Units"}
                </div>
              </div>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label htmlFor="po-line-select" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Assigned Work Center / Line *
              </label>
              <select
                id="po-line-select"
                value={formData.lineId}
                onChange={(e) => setFormData({ ...formData, lineId: e.target.value })}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              >
                {availableLines.map((l) => (
                  <option key={l.lineId || l.id} value={l.lineId || l.id}>
                    {l.lineCode || l.code ? `${l.lineCode || l.code} — ` : ""}{l.name || l.lineName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="po-target-qty" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Target Planned Output ({selectedSku?.uom || "Units"}) *
              </label>
              <input
                id="po-target-qty"
                type="number"
                min="1"
                step="any"
                required
                aria-required="true"
                aria-invalid={Boolean(orderErrors.targetQuantity)}
                aria-describedby={orderErrors.targetQuantity ? "po-target-qty-err" : undefined}
                value={formData.targetQuantity}
                onChange={(e) => {
                  setFormData({ ...formData, targetQuantity: e.target.value });
                  if (orderErrors.targetQuantity) setOrderErrors((prev) => ({ ...prev, targetQuantity: "" }));
                }}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              />
              {orderErrors.targetQuantity && (
                <div id="po-target-qty-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                  {orderErrors.targetQuantity}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label htmlFor="po-start-date" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Planned Start Date
              </label>
              <input
                id="po-start-date"
                type="date"
                value={formData.plannedStartDate}
                onChange={(e) => setFormData({ ...formData, plannedStartDate: e.target.value })}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              />
            </div>

            <div>
              <label htmlFor="po-end-date" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Planned End Date
              </label>
              <input
                id="po-end-date"
                type="date"
                value={formData.plannedEndDate}
                onChange={(e) => {
                  setFormData({ ...formData, plannedEndDate: e.target.value });
                  if (orderErrors.plannedEndDate) setOrderErrors((prev) => ({ ...prev, plannedEndDate: "" }));
                }}
                aria-invalid={Boolean(orderErrors.plannedEndDate)}
                aria-describedby={orderErrors.plannedEndDate ? "po-end-date-err" : undefined}
                className="form-input"
                style={{ backgroundColor: "#FFFFFF" }}
              />
              {orderErrors.plannedEndDate && (
                <div id="po-end-date-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                  {orderErrors.plannedEndDate}
                </div>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="po-init-status" className="form-label" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Initial Status
            </label>
            <select
              id="po-init-status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="form-input"
              style={{ backgroundColor: "#FFFFFF" }}
            >
              <option value="SCHEDULED">Scheduled</option>
              <option value="RUNNING">Running</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
            <Button variant="secondary" type="button" onClick={closeOrderModal}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" icon={Plus} disabled={isSubmitting}>
              {isSubmitting ? "Releasing..." : "Release Production Order"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
