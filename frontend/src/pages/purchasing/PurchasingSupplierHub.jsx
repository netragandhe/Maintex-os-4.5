import React, { useState, useMemo, useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  ShoppingBag,
  Truck,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  DollarSign,
  Building2,
  Download,
  Eye,
  X,
  FileText,
  ShieldCheck,
  Package,
  Layers,
  Sparkles,
  ExternalLink,
  ChevronRight,
  Mail,
  Phone,
  CalendarRange,
  RotateCcw
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { DataTable } from "../../components/tables/DataTable";
import { Modal } from "../../components/common/Modal";
import { INITIAL_PURCHASE_ORDERS, SUPPLIERS } from "../../data/mockPurchasing";
import { useApp } from "../../context/AppContext";
import { useMasterData } from "../../context/MasterDataContext";
import warehouseService from "../../services/warehouseService";
import { RequisitionsPanel } from "./RequisitionsPanel";

// Supplier categories for a meat processing plant. A supplier saved earlier with another category keeps it.
const SUPPLIER_CATEGORIES = [
  "Raw Meat & Poultry",
  "Spices, Seasonings & Marinades",
  "Casings & Netting",
  "Ingredients & Additives",
  "Packaging Trays & Film",
  "Labels & Secondary Packaging",
  "Sanitation Chemicals",
  "Spare Parts & Tooling",
];
const supplierCategoryOptions = (current) =>
  current && !SUPPLIER_CATEGORIES.includes(current) ? [current, ...SUPPLIER_CATEGORIES] : SUPPLIER_CATEGORIES;

export function PurchasingSupplierHub() {
  const location = useLocation();
  const { addToast } = useApp();
  const { skus = [] } = useMasterData();

  // Detect which menu item was clicked
  const isSuppliersPage = location.pathname.includes("supplier");

  const [purchaseOrders, setPurchaseOrders] = useState(INITIAL_PURCHASE_ORDERS);
  const [suppliers, setSuppliers] = useState([]);
  const [supplierMetrics, setSupplierMetrics] = useState({
    activeVendors: 0,
    meanOtif: "0.0%",
    avgLeadTime: "0.0 Days",
    inboundQualityRate: "0.0%"
  });

  // Load live data from backend
  const fetchPurchasingData = async () => {
    try {
      const [posRes, supsRes] = await Promise.all([
        warehouseService.getPurchaseOrders().catch(() => null),
        warehouseService.getSuppliers().catch(() => null)
      ]);

      const poList = Array.isArray(posRes?.purchaseOrders)
        ? posRes.purchaseOrders
        : Array.isArray(posRes?.data?.purchaseOrders)
        ? posRes.data.purchaseOrders
        : Array.isArray(posRes?.data)
        ? posRes.data
        : Array.isArray(posRes)
        ? posRes
        : null;
      if (poList?.length) {
        setPurchaseOrders(poList);
      }

      const supsList = Array.isArray(supsRes?.suppliers)
        ? supsRes.suppliers
        : Array.isArray(supsRes?.data?.suppliers)
        ? supsRes.data.suppliers
        : Array.isArray(supsRes?.data)
        ? supsRes.data
        : Array.isArray(supsRes)
        ? supsRes
        : [];
      if (Array.isArray(supsList) && supsList.length >= 0) {
        setSuppliers(supsList);
        if (supsList.length > 0) {
          setSupplierName((prev) => prev || supsList[0].name);
        }
      }

      const metrics = supsRes?.metrics || supsRes?.data?.metrics;
      if (metrics) {
        setSupplierMetrics(metrics);
      }
    } catch (err) {
      console.error("Failed to load purchasing data from backend:", err);
    }
  };

  useEffect(() => {
    fetchPurchasingData();
  }, [location.pathname]);

  // PO Modals & Edit States
  const [isPoModalOpen, setIsPoModalOpen] = useState(false);
  const [isEditPoModalOpen, setIsEditPoModalOpen] = useState(false);
  const [selectedPoForModal, setSelectedPoForModal] = useState(null);
  const [editingPo, setEditingPo] = useState(null);
  const [supplierName, setSupplierName] = useState("");
  const [poOrderDate, setPoOrderDate] = useState(() => new Date().toISOString().substring(0, 10));
  const [deliveryDueDate, setDeliveryDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().substring(0, 10));
  const [poCurrency, setPoCurrency] = useState("USD");
  const [poTaxAmount, setPoTaxAmount] = useState("0");
  const [poItems, setPoItems] = useState([
    { skuId: "", skuCode: "", itemName: "", orderedQty: 1000, unit: "Kg", unitPrice: 1.0 }
  ]);

  // Supplier Modals & Edit States
  const [selectedSupplierForModal, setSelectedSupplierForModal] = useState(null);
  const [isAddSupplierModalOpen, setIsAddSupplierModalOpen] = useState(false);
  const [isEditSupplierModalOpen, setIsEditSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [newSupplier, setNewSupplier] = useState({
    name: "",
    supplierCode: "",
    category: SUPPLIER_CATEGORIES[0],
    materialsSupplied: "",
    contactPerson: "",
    contactEmail: "",
    contactPhone: "",
    avgLeadTimeDays: 4,
    riskRating: "Low Risk"
  });

  const totalPoSpend = purchaseOrders.reduce((sum, p) => sum + (p.totalAmountUSD || 0), 0);

  // Handle PO Creation via Backend API (multi-item)
  const handleCreatePO = async (e) => {
    e.preventDefault();
    const matchedSup = suppliers.find((s) => s.name === supplierName);
    if (!supplierName) {
      addToast("Please select an Approved Supplier.", "warning");
      return;
    }
    if (!poItems.length || poItems.some((it) => !it.itemName || Number(it.orderedQty) <= 0)) {
      addToast("Each PO item must have a valid Item and Ordered Quantity > 0.", "warning");
      return;
    }

    const mappedItems = poItems.map((it) => {
      const qty = Number(it.orderedQty) || 0;
      const price = Number(it.unitPrice) || 0;
      return {
        skuId: it.skuId || null,
        skuCode: it.skuCode || "",
        itemName: it.itemName,
        orderedQty: qty,
        unit: it.unit || "Kg",
        unitPrice: price,
        lineTotal: Number((qty * price).toFixed(2)),
      };
    });

    const newPO = {
      supplierId: matchedSup?.id || null,
      supplierName,
      supplierCode: matchedSup?.supplierCode || "",
      orderDate: poOrderDate,
      expectedDeliveryDate: deliveryDueDate,
      taxAmount: Number(poTaxAmount) || 0,
      currency: poCurrency || "USD",
      items: mappedItems,
      status: "Submitted",
      receivingStatus: "Pending Dock Arrival",
      priority: "Standard",
    };

    try {
      const res = await warehouseService.createPurchaseOrder(newPO);
      const created = res?.data || res;
      setPurchaseOrders((prev) => [created, ...prev]);
      addToast(`Purchase Order ${created.poNumber} created with ${mappedItems.length} item(s).`, "success");
      setIsPoModalOpen(false);
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to create Purchase Order.", "error");
    }
  };

  // Handle PO Edit via Backend API
  const handleUpdatePO = async (e) => {
    e.preventDefault();
    if (!editingPo) return;
    try {
      const res = await warehouseService.updatePurchaseOrder(editingPo.poNumber, editingPo);
      const updated = res?.data || editingPo;
      setPurchaseOrders((prev) =>
        prev.map((po) => (po.poNumber === updated.poNumber ? { ...updated } : po))
      );
      addToast(`Purchase Order ${updated.poNumber} updated successfully.`, "success");
      setIsEditPoModalOpen(false);
      setEditingPo(null);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to update purchase order.", "error");
    }
  };

  // Handle PO Workflow Actions via Backend API
  const handleApprovePO = async (po) => {
    try {
      const res = await warehouseService.approvePurchaseOrder(po.poNumber);
      const updated = res?.data || { ...po, status: "Confirmed", receivingStatus: "Dock Ready / Dispatched" };
      setPurchaseOrders((prev) =>
        prev.map((p) => (p.poNumber === po.poNumber ? { ...p, ...updated } : p))
      );
      addToast(`Purchase Order ${po.poNumber} approved & confirmed.`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to approve purchase order.", "error");
    }
  };

  const handleReceivePO = async (po) => {
    try {
      const res = await warehouseService.receivePurchaseOrder(po.poNumber);
      const updated = res?.data || { ...po, status: "Received", receivingStatus: "Received Full (Put-Away Complete)" };
      setPurchaseOrders((prev) =>
        prev.map((p) => (p.poNumber === po.poNumber ? { ...p, ...updated } : p))
      );
      addToast(`Purchase Order ${po.poNumber} marked as fully received at Dock 3.`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to receive purchase order.", "error");
    }
  };

  const handleCancelPO = async (po) => {
    if (window.confirm(`Are you sure you want to cancel PO ${po.poNumber}?`)) {
      try {
        const res = await warehouseService.cancelPurchaseOrder(po.poNumber);
        const updated = res?.data || { ...po, status: "Cancelled", receivingStatus: "Cancelled" };
        setPurchaseOrders((prev) =>
          prev.map((p) => (p.poNumber === po.poNumber ? { ...p, ...updated } : p))
        );
        addToast(`Purchase Order ${po.poNumber} has been cancelled.`, "info");
      } catch (err) {
        addToast(err?.response?.data?.message || err?.message || "Failed to cancel purchase order.", "error");
      }
    }
  };

  // Handle Supplier Registration via Backend API
  const handleAddSupplier = async (e) => {
    e.preventDefault();
    if (!newSupplier.name.trim()) {
      addToast("Please provide vendor company name", "warning");
      return;
    }
    const supCode = (newSupplier.supplierCode || "").trim();
    const created = {
      supplierCode: supCode || undefined,
      name: newSupplier.name,
      category: newSupplier.category,
      materialsSupplied: newSupplier.materialsSupplied || "",
      status: "Active",
      otifScore: 0,
      qualityAcceptanceRate: 0,
      avgLeadTimeDays: parseFloat(newSupplier.avgLeadTimeDays) || 0,
      riskRating: newSupplier.riskRating,
      contactEmail: newSupplier.contactEmail || "",
      contactPhone: newSupplier.contactPhone || "",
      openOrdersCount: 0,
      activeContractsCount: 0
    };

    try {
      const res = await warehouseService.createSupplier(created);
      const saved = res?.data?.data || res?.data || res || {};
      await fetchPurchasingData();
      addToast(`Approved Supplier ${saved.name || newSupplier.name} (${saved.supplierCode || supCode || "code assigned"}) registered!`, "success");
      setIsAddSupplierModalOpen(false);
      setNewSupplier({
        name: "",
        supplierCode: "",
        category: SUPPLIER_CATEGORIES[0],
        materialsSupplied: "",
        contactEmail: "",
        contactPhone: "",
        avgLeadTimeDays: 4,
        riskRating: "Low Risk"
      });
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to register supplier.", "error");
    }
  };

  // Handle Supplier Edit via Backend API
  const handleUpdateSupplier = async (e) => {
    e.preventDefault();
    if (!editingSupplier) return;
    try {
      await warehouseService.updateSupplier(editingSupplier.id, editingSupplier);
      await fetchPurchasingData();
      addToast(`Supplier ${editingSupplier.name} profile updated.`, "success");
      setIsEditSupplierModalOpen(false);
      setEditingSupplier(null);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to update supplier.", "error");
    }
  };

  // Toggle Supplier Status via Backend API
  const handleToggleSupplierStatus = async (supplier) => {
    const nextStatus = supplier.status === "Active" ? "Inactive" : "Active";
    try {
      await warehouseService.toggleSupplierStatus(supplier.id);
      await fetchPurchasingData();
      addToast(`Supplier ${supplier.name} is now ${nextStatus}.`, nextStatus === "Active" ? "success" : "warning");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to toggle supplier status.", "error");
    }
  };

  // Delete Supplier via Backend API
  const handleDeleteSupplier = async (supplier) => {
    if (!window.confirm(`Are you sure you want to delete supplier "${supplier.name}"?`)) return;
    try {
      await warehouseService.deleteSupplier(supplier.id);
      setSuppliers((prev) => prev.filter((s) => s.id !== supplier.id));
      await fetchPurchasingData();
      addToast(`Supplier ${supplier.name} removed from database.`, "success");
    } catch (err) {
      console.error("Failed to delete supplier:", err);
      addToast("Failed to delete supplier from database.", "error");
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case "Received":
        return <Badge variant="emerald" dot>Received</Badge>;
      case "In Transit":
        return <Badge variant="blue" dot>In Transit</Badge>;
      case "Confirmed":
        return <Badge variant="cyan" dot>Confirmed</Badge>;
      case "Submitted":
        return <Badge variant="amber" dot>Submitted</Badge>;
      case "Expedited":
        return <Badge variant="rose" dot>Expedited</Badge>;
      case "Cancelled":
        return <Badge variant="slate">Cancelled</Badge>;
      default:
        return <Badge variant="slate">{status}</Badge>;
    }
  };

  const getReceivingBadge = (status) => {
    if (!status) return <Badge variant="slate">Pending</Badge>;
    if (status.includes("Full") || status.includes("Released") || status.includes("Pumped")) {
      return <Badge variant="emerald" dot>{status}</Badge>;
    }
    if (status.includes("Dock") || status.includes("Partially")) {
      return <Badge variant="blue" dot>{status}</Badge>;
    }
    if (status.includes("Cancelled")) {
      return <Badge variant="rose">{status}</Badge>;
    }
    return <Badge variant="amber" dot>{status}</Badge>;
  };

  // PO Columns for Purchasing & POs Page
  const poColumns = [
    {
      header: "PO Number",
      accessor: "poNumber",
      render: (val, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: "150px" }}>
          <div style={{ padding: "6px", borderRadius: "6px", backgroundColor: "rgba(200, 149, 71, 0.15)", color: "#8C5B23" }}>
            <ShoppingBag size={14} />
          </div>
          <div>
            <div style={{ fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)", fontSize: "13px" }}>{val}</div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Order: {row.orderDate}</div>
          </div>
        </div>
      )
    },
    {
      header: "Supplier",
      accessor: "supplierName",
      render: (val, row) => (
        <div style={{ minWidth: "160px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
            <Building2 size={13} color="#8C5B23" />
            <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{val}</span>
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", paddingLeft: "18px" }}>
            {row.supplierCode || "VND-GEN"}
          </div>
        </div>
      )
    },
    {
      header: "Items",
      accessor: "lines",
      render: (lines, row) => (
        <div style={{ minWidth: "180px" }}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "220px" }} title={lines?.[0]?.item}>
            {lines?.[0]?.item || "Raw Ingredients / Packaging"}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            {row.itemsCount || 1} line item(s)
          </div>
        </div>
      )
    },
    {
      header: "Quantity",
      accessor: "lines",
      render: (lines) => (
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", fontWeight: 600, color: "var(--text-primary)", minWidth: "90px", display: "inline-block" }}>
          {lines?.[0]?.qty || "10,000 units"}
        </span>
      )
    },
    {
      header: "Order Date",
      accessor: "orderDate",
      render: (val) => (
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--text-muted)", minWidth: "85px", display: "inline-block" }}>
          {val}
        </span>
      )
    },
    {
      header: "Expected Delivery",
      accessor: "deliveryDueDate",
      render: (val) => (
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-primary)", fontWeight: 600, minWidth: "95px", display: "inline-block" }}>
          {val}
        </span>
      )
    },
    {
      header: "Status",
      accessor: "status",
      render: (val) => getStatusBadge(val)
    },
    {
      header: "Total Value",
      accessor: "totalAmountUSD",
      render: (val) => (
        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#10B981", fontSize: "13px", minWidth: "95px", display: "inline-block" }}>
          ${val?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      )
    },
    {
      header: "Receiving Status",
      accessor: "receivingStatus",
      render: (val) => getReceivingBadge(val)
    },
    {
      header: "Actions",
      accessor: "actions",
      sortable: false,
      render: (_, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: "210px" }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedPoForModal(row);
            }}
            title="View PO Details"
          >
            View
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setEditingPo({ ...row });
              setIsEditPoModalOpen(true);
            }}
            title="Edit PO"
          >
            Edit
          </Button>

          {row.status === "Submitted" && (
            <Button
              variant="primary"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleApprovePO(row);
              }}
              style={{ backgroundColor: "#059669", borderColor: "#059669" }}
              title="Approve PO"
            >
              Approve
            </Button>
          )}

          {row.status !== "Received" && row.status !== "Cancelled" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleReceivePO(row);
              }}
              style={{ color: "#10B981" }}
              title="Mark as Received"
            >
              Receive
            </Button>
          )}

          {row.status !== "Cancelled" && row.status !== "Received" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleCancelPO(row);
              }}
              style={{ color: "#EF4444", padding: "4px 8px" }}
              title="Cancel PO"
            >
              Cancel
            </Button>
          )}
        </div>
      )
    }
  ];

  // Supplier Columns for Supplier Management Page
  const supplierColumns = [
    {
      header: "Supplier Name",
      accessor: "name",
      render: (val, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: "170px" }}>
          <div style={{ padding: "6px", borderRadius: "6px", backgroundColor: "rgba(56, 189, 248, 0.15)", color: "#0284C7" }}>
            <Building2 size={15} />
          </div>
          <div>
            <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{val}</div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{row.id}</div>
          </div>
        </div>
      )
    },
    {
      header: "Supplier Code",
      accessor: "supplierCode",
      render: (val) => (
        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: "12px", color: "#8C5B23", minWidth: "110px", display: "inline-block" }}>
          {val || "VND-GEN"}
        </span>
      )
    },
    {
      header: "Contact Person & Info",
      accessor: "contactEmail",
      render: (val, row) => (
        <div style={{ minWidth: "180px", fontSize: "12px" }}>
          {row.contactPerson && <div style={{ color: "var(--text-primary)", fontWeight: 700 }}>{row.contactPerson}</div>}
          <div style={{ color: "var(--text-primary)", fontWeight: 600 }}>{val || "-"}</div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{row.contactPhone || "-"}</div>
        </div>
      )
    },
    {
      header: "Category",
      accessor: "category",
      render: (val) => <Badge variant="cyan">{val}</Badge>
    },
    {
      header: "Materials Supplied",
      accessor: "materialsSupplied",
      render: (val) => (
        <div style={{ minWidth: "180px", maxWidth: "240px", fontSize: "12px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={val}>
          {val || "Standard Packaging & Ingredients"}
        </div>
      )
    },
    {
      header: "Status",
      accessor: "status",
      render: (val) => (
        <Badge variant={val === "Active" ? "emerald" : "slate"} dot={val === "Active"}>
          {val || "Active"}
        </Badge>
      )
    },
    {
      header: "Performance",
      accessor: "otifScore",
      render: (val, row) => (
        <div style={{ minWidth: "120px" }}>
          <div style={{ fontSize: "12px" }}>
            OTIF: <strong style={{ color: "#10B981" }}>{val}%</strong>
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            QA: <strong style={{ color: "#0284C7" }}>{row.qualityAcceptanceRate ?? "0.00"}%</strong>
          </div>
        </div>
      )
    },
    {
      header: "Last Order",
      accessor: "lastOrder",
      render: (val) => (
        <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--text-muted)", minWidth: "120px", display: "inline-block" }}>
          {val || "—"}
        </span>
      )
    },
    {
      header: "Open Orders",
      accessor: "openOrdersCount",
      render: (val) => (
        <Badge variant={val > 0 ? "blue" : "slate"}>
          {val ?? 0} Open
        </Badge>
      )
    },
    {
      header: "Actions",
      accessor: "actions",
      sortable: false,
      render: (_, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: "210px" }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedSupplierForModal(row)}
            title="View Dossier"
          >
            View
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditingSupplier({ ...row });
              setIsEditSupplierModalOpen(true);
            }}
            title="Edit Supplier"
          >
            Edit
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleToggleSupplierStatus(row)}
            style={{
              color: row.status === "Active" ? "#EF4444" : "#10B981",
              fontSize: "11px",
              padding: "4px 8px"
            }}
            title={row.status === "Active" ? "Deactivate Supplier" : "Activate Supplier"}
          >
            {row.status === "Active" ? "Deactivate" : "Activate"}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDeleteSupplier(row)}
            style={{
              color: "#EF4444",
              fontSize: "11px",
              padding: "4px 8px"
            }}
            title="Delete Supplier"
          >
            Delete
          </Button>
        </div>
      )
    }
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", boxSizing: "border-box" }}>
      {/* ========================================================= */}
      {/* PAGE SCENARIO 1: SUPPLIER SCORECARDS (/warehouse/suppliers) */}
      {/* ========================================================= */}
      {isSuppliersPage ? (
        <>
          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", width: "100%" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <h1 style={{ fontSize: "clamp(20px, 3.5vw, 26px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.4px", lineHeight: 1.2 }}>
                  Approved Supplier & Vendor SLA Scorecards
                </h1>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => setIsAddSupplierModalOpen(true)}
                style={{ fontSize: "12px", padding: "8px 16px" }}
              >
                Register Approved Vendor
              </Button>
            </div>
          </div>

          {/* Supplier Specific KPI Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px", width: "100%" }}>
            <StatCard
              title="Approved Suppliers"
              value={(supplierMetrics.activeVendors ?? suppliers.length).toString()}
              unit="Active Companies"
              icon={Building2}
              colorVariant="blue"
            />
            <StatCard
              title="On-Time Delivery"
              value={supplierMetrics.meanOtif || "0.0%"}
              unit="Delivered on Time"
              icon={Truck}
              colorVariant="emerald"
            />
            <StatCard
              title="Avg Delivery Time"
              value={supplierMetrics.avgLeadTime || "0.0 Days"}
              unit="Days to Deliver"
              icon={Clock}
              colorVariant="amber"
            />
          </div>

          {/* Scorecards Grid Overview */}
          <Card style={{ padding: "20px", borderRadius: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Strategic Supplier Performance Summary
                </h3>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                  Delivery punctuality, quality pass rates, and active master service agreements.
                </p>
              </div>
            </div>

            {suppliers.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)", fontSize: "14px" }}>
                No registered vendors found in database. Click <strong>"Register Approved Vendor"</strong> to add one.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "14px" }}>
                {suppliers.map((sup) => (
                  <div
                    key={sup.id}
                    style={{
                      padding: "16px",
                      borderRadius: "10px",
                      backgroundColor: "var(--bg-card-subtle)",
                      border: "1px solid var(--border-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" , flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", display: "block" }}>
                          {sup.name}
                        </span>
                        <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{sup.category}</span>
                      </div>
                      <Badge variant={sup.riskRating?.includes("Low") ? "emerald" : "amber"}>
                        {sup.riskRating ? sup.riskRating.split(" ")[0] : "Normal"} Risk
                      </Badge>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
                        gap: "8px",
                        padding: "10px",
                        backgroundColor: "var(--bg-card)",
                        borderRadius: "6px",
                        fontSize: "11px"
                      }}
                    >
                      <div>
                        <span style={{ color: "var(--text-muted)", display: "block" }}>OTIF Delivery:</span>
                        <strong style={{ color: "#10B981", fontSize: "13px" }}>{sup.otifScore}%</strong>
                      </div>
                      <div>
                        <span style={{ color: "var(--text-muted)", display: "block" }}>Avg Lead Time:</span>
                        <strong style={{ color: "var(--text-primary)", fontSize: "13px" }}>{sup.avgLeadTimeDays} Days</strong>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", color: "var(--text-muted)" , flexWrap: "wrap", gap: "10px" }}>
                      <span>Active Contracts / POs: {sup.activeContractsCount ?? 0}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setSelectedSupplierForModal(sup)}
                          className="btn btn-ghost"
                          style={{ padding: "4px 8px", fontSize: "11px", color: "#8C5B23", fontWeight: 700 }}
                        >
                          Audit Details →
                        </button>
                        <button
                          onClick={() => handleDeleteSupplier(sup)}
                          className="btn btn-ghost"
                          style={{ padding: "4px 8px", fontSize: "11px", color: "#EF4444", fontWeight: 700 }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Supplier Table */}
          <Card style={{ padding: "18px", borderRadius: "14px" }}>
            <DataTable
              title="Approved Vendor Master Directory"
              columns={supplierColumns}
              data={suppliers}
              searchPlaceholder="Search vendor name, category, ID..."
              exportFilename="flowstate_suppliers_directory.csv"
            />
          </Card>
        </>
      ) : (
        /* ========================================================= */
        /* PAGE SCENARIO 2: PURCHASING & POS (/warehouse/purchasing) */
        /* ========================================================= */
        <>
          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", width: "100%" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <h1 style={{ fontSize: "clamp(20px, 3.5vw, 26px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.4px", lineHeight: 1.2 }}>
                  Purchase Orders & Inbound Material Requisitions
                </h1>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => setIsPoModalOpen(true)}
                style={{ fontSize: "12px", padding: "8px 16px" }}
              >
                + Create Purchase Order
              </Button>
            </div>
          </div>

          {/* Purchasing Specific KPI Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px", width: "100%" }}>
            <StatCard
              title="Total Order Value"
              value={`$${totalPoSpend.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`}
              unit="CAD/USD"
              icon={DollarSign}
              colorVariant="emerald"
            />
            <StatCard
              title="Incoming Shipments"
              value={purchaseOrders.filter((p) => p.status.includes("Transit") || p.status.includes("Submitted")).length.toString()}
              unit="On the Way"
              icon={Truck}
              colorVariant="blue"
            />
            <StatCard
              title="Urgent Orders"
              value={purchaseOrders.filter((p) => p.priority === "Emergency" || p.priority === "Expedited").length.toString()}
              unit="Priority"
              icon={AlertTriangle}
              colorVariant="rose"
            />
            <StatCard
              title="Orders Received"
              value={purchaseOrders.filter((p) => p.status === "Received").length.toString()}
              unit="Completed"
              icon={CheckCircle2}
              colorVariant="cyan"
            />
          </div>

          {/* Purchase Requisitions (R12 Approval & PO Conversion) */}
          <RequisitionsPanel
            suppliers={suppliers}
            onPoCreated={() => fetchPurchasingData()}
          />

          {/* Purchase Orders Table */}
          <Card style={{ padding: "18px", borderRadius: "14px" }}>
            <DataTable
              title="Purchase Orders Master Register"
              columns={poColumns}
              data={purchaseOrders}
              searchPlaceholder="Search PO number, supplier, items..."
              exportFilename="flowstate_purchase_orders.csv"
            />
          </Card>
        </>
      )}

      {/* ========================================================= */}
      {/* SHARED MODALS */}
      {/* ========================================================= */}

      {/* VIEW PO DETAILS MODAL */}
      {selectedPoForModal && (
        <div className="modal-backdrop" onClick={() => setSelectedPoForModal(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: "620px", margin: "16px", borderRadius: "14px", overflow: "hidden" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "18px 24px",
                borderBottom: "1px solid var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ padding: "8px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.15)", color: "#8C5B23" }}>
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Purchase Order Dossier: {selectedPoForModal.poNumber}
                  </h2>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Direct ERP / Supply Chain Integration Record
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedPoForModal(null)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "block" }}>Vendor:</span>
                  <strong style={{ fontSize: "16px", color: "var(--text-primary)" }}>{selectedPoForModal.supplierName}</strong>
                </div>
                {getStatusBadge(selectedPoForModal.status)}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
                  gap: "12px",
                  padding: "14px",
                  backgroundColor: "var(--bg-card-subtle)",
                  borderRadius: "8px",
                  fontSize: "12px"
                }}
              >
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Order Date:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedPoForModal.orderDate}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Delivery Due Date:</span>
                  <strong style={{ color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{selectedPoForModal.deliveryDueDate}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Buyer / Requester:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedPoForModal.buyer || "Materials Lead"}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Total PO Value:</span>
                  <strong style={{ color: "#10B981", fontSize: "14px", fontFamily: "var(--font-mono)" }}>
                    ${selectedPoForModal.totalAmountUSD.toLocaleString(undefined, { minimumFractionDigits: 2 })} CAD/USD
                  </strong>
                </div>
              </div>

              <div>
                <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>
                  Material Line Items & Deliverables:
                </h4>
                <div style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                    <thead>
                      <tr style={{ backgroundColor: "var(--bg-card-subtle)", borderBottom: "1px solid var(--border-subtle)" }}>
                        <th style={{ padding: "8px 12px", color: "var(--text-muted)" }}>Item Description</th>
                        <th style={{ padding: "8px 12px", color: "var(--text-muted)" }}>Quantity</th>
                        <th style={{ padding: "8px 12px", color: "var(--text-muted)" }}>Total Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ padding: "10px 12px", color: "var(--text-primary)", fontWeight: 600 }}>
                          {selectedPoForModal.lines?.[0]?.item || "Raw Ingredients / Packaging Material"}
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>
                          {selectedPoForModal.lines?.[0]?.qty || "10,000 units"}
                        </td>
                        <td style={{ padding: "10px 12px", color: "#10B981", fontWeight: 700, fontFamily: "var(--font-mono)" }}>
                          ${selectedPoForModal.totalAmountUSD.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setSelectedPoForModal(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  icon={Download}
                  onClick={async () => {
                    try {
                      await warehouseService.printPurchaseOrder(selectedPoForModal.poNumber);
                      addToast(`PO ${selectedPoForModal.poNumber} PDF document prepared & exported!`, "success");
                      setSelectedPoForModal(null);
                    } catch (err) {
                      addToast(err?.response?.data?.message || err?.message || `Failed to print PO ${selectedPoForModal.poNumber}.`, "error");
                    }
                  }}
                >
                  Print PO Document
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW SUPPLIER DOSSIER MODAL */}
      {selectedSupplierForModal && (
        <div className="modal-backdrop" onClick={() => setSelectedSupplierForModal(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: "600px", margin: "16px", borderRadius: "14px", overflow: "hidden" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "18px 24px",
                borderBottom: "1px solid var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{ padding: "8px", borderRadius: "8px", backgroundColor: "rgba(56, 189, 248, 0.15)", color: "#0284C7" }}>
                  <Building2 size={18} />
                </div>
                <div>
                  <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Vendor SLA & Compliance Dossier
                  </h2>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Supplier ID: {selectedSupplierForModal.id}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedSupplierForModal(null)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "18px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    {selectedSupplierForModal.name}
                  </h3>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                    Category: <strong>{selectedSupplierForModal.category}</strong>
                  </div>
                </div>
                <Badge variant={selectedSupplierForModal.riskRating?.includes("Low") ? "emerald" : "amber"}>
                  {selectedSupplierForModal.riskRating}
                </Badge>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
                  gap: "12px",
                  padding: "14px",
                  backgroundColor: "var(--bg-card-subtle)",
                  borderRadius: "8px",
                  fontSize: "12px"
                }}
              >
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>OTIF Delivery Performance:</span>
                  <strong style={{ color: "#10B981", fontSize: "15px" }}>{selectedSupplierForModal.otifScore}%</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Quality Acceptance Rate:</span>
                  <strong style={{ color: "#0284C7", fontSize: "15px" }}>{selectedSupplierForModal.qualityAcceptanceRate}%</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Average Lead Time:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedSupplierForModal.avgLeadTimeDays} Days</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Contact Channel:</span>
                  <strong style={{ color: "#8C5B23" }}>{selectedSupplierForModal.contactEmail}</strong>
                </div>
              </div>

              <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "rgba(16, 185, 129, 0.08)", borderLeft: "3px solid #10B981", fontSize: "12px" }}>
                <strong>Quality Status:</strong>{" "}
                {parseFloat(selectedSupplierForModal.qualityAcceptanceRate) > 0
                  ? `${selectedSupplierForModal.qualityAcceptanceRate}% lot acceptance from inbound QA.`
                  : "No inbound lots inspected yet for this vendor."}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setSelectedSupplierForModal(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  icon={Download}
                  onClick={async () => {
                    try {
                      await warehouseService.getSupplierScorecard(selectedSupplierForModal.id);
                      addToast(`Vendor scorecard exported for ${selectedSupplierForModal.name}`, "success");
                      setSelectedSupplierForModal(null);
                    } catch (err) {
                      addToast(err?.response?.data?.message || err?.message || `Failed to export scorecard for ${selectedSupplierForModal.name}.`, "error");
                    }
                  }}
                >
                  Download Scorecard PDF
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE PO MODAL */}
      {isPoModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsPoModalOpen(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: "540px", margin: "16px", borderRadius: "14px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "18px 24px",
                borderBottom: "1px solid var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Issue Direct Purchase Order
              </h2>
              <button
                onClick={() => setIsPoModalOpen(false)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePO} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Supplier *</label>
                  <select className="form-select" required value={supplierName} onChange={(e) => setSupplierName(e.target.value)} style={{ backgroundColor: "var(--bg-card)" }}>
                    <option value="">-- Select Approved Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name}>{s.name} ({s.supplierCode})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Order Date *</label>
                  <input type="date" className="form-input" value={poOrderDate} onChange={(e) => setPoOrderDate(e.target.value)} required style={{ backgroundColor: "var(--bg-card)" }} />
                </div>
                <div>
                  <label className="form-label">Expected Delivery Date *</label>
                  <input type="date" className="form-input" value={deliveryDueDate} onChange={(e) => setDeliveryDueDate(e.target.value)} required style={{ backgroundColor: "var(--bg-card)" }} />
                </div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
                  <label className="form-label" style={{ margin: 0 }}>PO Items *</label>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={Plus}
                    onClick={() => setPoItems((prev) => [...prev, { skuId: "", skuCode: "", itemName: "", orderedQty: 500, unit: "Kg", unitPrice: 1.0 }])}
                  >
                    Add Item
                  </Button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {poItems.map((it, idx) => (
                    <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 0.8fr 1fr 0.9fr auto", gap: "8px", alignItems: "center" }}>
                      <select
                        className="form-select"
                        value={it.skuId || ""}
                        onChange={(e) => {
                          const s = skus.find((x) => (x.id || x.skuId) === e.target.value);
                          setPoItems((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, skuId: s?.id || s?.skuId || "", skuCode: s?.skuCode || "", itemName: s?.name || "", unit: s?.uom || row.unit, unitPrice: Number(s?.stdCost ?? s?.standardCost ?? row.unitPrice) || row.unitPrice }
                                : row
                            )
                          );
                        }}
                      >
                        <option value="">-- Select Item --</option>
                        {skus.map((s) => (
                          <option key={s.id || s.skuId} value={s.id || s.skuId}>{s.skuCode} — {s.name} ({s.uom})</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        placeholder="Qty"
                        className="form-input"
                        value={it.orderedQty}
                        onChange={(e) => setPoItems((prev) => prev.map((r, i) => (i === idx ? { ...r, orderedQty: e.target.value } : r)))}
                      />
                      <input
                        type="text"
                        className="form-input"
                        value={it.unit}
                        onChange={(e) => setPoItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))}
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Unit Price"
                        className="form-input"
                        value={it.unitPrice}
                        onChange={(e) => setPoItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r)))}
                      />
                      <div style={{ fontSize: "12px", fontWeight: 700 }}>
                        ${((Number(it.orderedQty) || 0) * (Number(it.unitPrice) || 0)).toFixed(2)}
                      </div>
                      {poItems.length > 1 && (
                        <button type="button" onClick={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", color: "#DC2626", cursor: "pointer" }}>
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Currency</label>
                  <select className="form-select" value={poCurrency} onChange={(e) => setPoCurrency(e.target.value)}>
                    <option value="USD">USD</option>
                    <option value="CAD">CAD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Tax</label>
                  <input type="number" min="0" step="0.01" className="form-input" value={poTaxAmount} onChange={(e) => setPoTaxAmount(e.target.value)} />
                </div>
                <div>
                  <label className="form-label">Total Amount</label>
                  <input
                    type="text"
                    readOnly
                    className="form-input"
                    style={{ background: "#FAF8F5", fontWeight: 700 }}
                    value={`${poCurrency} ${(poItems.reduce((s, r) => s + (Number(r.orderedQty) || 0) * (Number(r.unitPrice) || 0), 0) + (Number(poTaxAmount) || 0)).toFixed(2)}`}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "16px" }}>
                <Button variant="secondary" onClick={() => setIsPoModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={Plus}>
                  Issue Purchase Order
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTER APPROVED VENDOR MODAL */}
      {isAddSupplierModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddSupplierModalOpen(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: "540px", margin: "16px", borderRadius: "14px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "18px 24px",
                borderBottom: "1px solid var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Register Approved Supplier
              </h2>
              <button
                onClick={() => setIsAddSupplierModalOpen(false)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSupplier} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label className="form-label">Company / Vendor Name *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="e.g. Apex Packaging Solutions Ltd."
                  value={newSupplier.name}
                  onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })}
                  style={{ backgroundColor: "var(--bg-card)" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Supplier Code (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. VND-APX-07 (auto if blank)"
                    value={newSupplier.supplierCode}
                    onChange={(e) => setNewSupplier({ ...newSupplier, supplierCode: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>

                <div>
                  <label className="form-label">Category *</label>
                  <select
                    className="form-select"
                    value={newSupplier.category}
                    onChange={(e) => setNewSupplier({ ...newSupplier, category: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  >
                    {supplierCategoryOptions(newSupplier.category).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Materials Supplied</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Food-grade trays, lids, and flexible packaging films"
                  value={newSupplier.materialsSupplied}
                  onChange={(e) => setNewSupplier({ ...newSupplier, materialsSupplied: e.target.value })}
                  style={{ backgroundColor: "var(--bg-card)" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Risk Rating *</label>
                  <select
                    className="form-select"
                    value={newSupplier.riskRating}
                    onChange={(e) => setNewSupplier({ ...newSupplier, riskRating: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  >
                    <option value="Low Risk">Low Risk (Tier 1)</option>
                    <option value="Medium Risk">Medium Risk</option>
                    <option value="High Risk">High Risk (Audit Pending)</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Average Lead Time (Days) *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    className="form-input"
                    required
                    value={newSupplier.avgLeadTimeDays}
                    onChange={(e) => setNewSupplier({ ...newSupplier, avgLeadTimeDays: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Procurement Contact Email *</label>
                  <input
                    type="email"
                    className="form-input"
                    required
                    placeholder="name@company.com"
                    value={newSupplier.contactEmail}
                    onChange={(e) => setNewSupplier({ ...newSupplier, contactEmail: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>

                <div>
                  <label className="form-label">Contact Phone</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="+1 000 000 0000"
                    value={newSupplier.contactPhone}
                    onChange={(e) => setNewSupplier({ ...newSupplier, contactPhone: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "16px" }}>
                <Button variant="secondary" onClick={() => setIsAddSupplierModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={Plus}>
                  Save Supplier
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PO MODAL */}
      {isEditPoModalOpen && editingPo && (
        <div className="modal-backdrop" onClick={() => setIsEditPoModalOpen(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: "540px", margin: "16px", borderRadius: "14px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "18px 24px",
                borderBottom: "1px solid var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Edit Purchase Order: {editingPo.poNumber}
              </h2>
              <button
                onClick={() => setIsEditPoModalOpen(false)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdatePO} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label className="form-label">Vendor / Supplier *</label>
                <select
                  className="form-select"
                  value={editingPo.supplierName}
                  onChange={(e) => {
                    const sup = suppliers.find((s) => s.name === e.target.value);
                    setEditingPo({
                      ...editingPo,
                      supplierName: e.target.value,
                      supplierCode: sup?.supplierCode || editingPo.supplierCode
                    });
                  }}
                  style={{ backgroundColor: "var(--bg-card)" }}
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.supplierCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label">Material Description / Requisition Item *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={editingPo.lines?.[0]?.item || ""}
                  onChange={(e) =>
                    setEditingPo({
                      ...editingPo,
                      lines: [
                        {
                          ...editingPo.lines?.[0],
                          item: e.target.value
                        }
                      ]
                    })
                  }
                  style={{ backgroundColor: "var(--bg-card)" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Quantity *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={editingPo.lines?.[0]?.qty || ""}
                    onChange={(e) =>
                      setEditingPo({
                        ...editingPo,
                        lines: [
                          {
                            ...editingPo.lines?.[0],
                            qty: e.target.value
                          }
                        ]
                      })
                    }
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>

                <div>
                  <label className="form-label">PO Amount (USD) *</label>
                  <input
                    type="number"
                    className="form-input"
                    required
                    value={editingPo.totalAmountUSD || 0}
                    onChange={(e) =>
                      setEditingPo({
                        ...editingPo,
                        totalAmountUSD: parseFloat(e.target.value) || 0
                      })
                    }
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Expected Delivery Date *</label>
                  <input
                    type="date"
                    className="form-input"
                    required
                    value={editingPo.deliveryDueDate || ""}
                    onChange={(e) =>
                      setEditingPo({
                        ...editingPo,
                        deliveryDueDate: e.target.value
                      })
                    }
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>

                <div>
                  <label className="form-label">PO Status *</label>
                  <select
                    className="form-select"
                    value={editingPo.status}
                    onChange={(e) =>
                      setEditingPo({
                        ...editingPo,
                        status: e.target.value
                      })
                    }
                    style={{ backgroundColor: "var(--bg-card)" }}
                  >
                    <option value="Submitted">Submitted</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="In Transit">In Transit</option>
                    <option value="Received">Received</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Receiving Status *</label>
                <select
                  className="form-select"
                  value={editingPo.receivingStatus || "Pending Dock Arrival"}
                  onChange={(e) =>
                    setEditingPo({
                      ...editingPo,
                      receivingStatus: e.target.value
                    })
                  }
                  style={{ backgroundColor: "var(--bg-card)" }}
                >
                  <option value="Pending Dock Arrival">Pending Dock Arrival</option>
                  <option value="Dock Inspected (Pre-Check)">Dock Inspected (Pre-Check)</option>
                  <option value="Partially Received">Partially Received</option>
                  <option value="Received Full (Put-Away Complete)">Received Full (Put-Away Complete)</option>
                  <option value="Received Full (QA Released)">Received Full (QA Released)</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "16px" }}>
                <Button variant="secondary" onClick={() => setIsEditPoModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Purchase Order
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SUPPLIER MODAL */}
      {isEditSupplierModalOpen && editingSupplier && (
        <div className="modal-backdrop" onClick={() => setIsEditSupplierModalOpen(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: "540px", margin: "16px", borderRadius: "14px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "18px 24px",
                borderBottom: "1px solid var(--border-subtle)",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Edit Supplier: {editingSupplier.name}
              </h2>
              <button
                onClick={() => setIsEditSupplierModalOpen(false)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateSupplier} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Supplier Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={editingSupplier.name}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, name: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>
                <div>
                  <label className="form-label">Supplier Code *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={editingSupplier.supplierCode || ""}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, supplierCode: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Category *</label>
                  <select
                    className="form-select"
                    value={editingSupplier.category}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, category: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  >
                    {supplierCategoryOptions(editingSupplier.category).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Status *</label>
                  <select
                    className="form-select"
                    value={editingSupplier.status || "Active"}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, status: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Materials Supplied</label>
                <input
                  type="text"
                  className="form-input"
                  value={editingSupplier.materialsSupplied || ""}
                  onChange={(e) => setEditingSupplier({ ...editingSupplier, materialsSupplied: e.target.value })}
                  style={{ backgroundColor: "var(--bg-card)" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Contact Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={editingSupplier.contactEmail || ""}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, contactEmail: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>

                <div>
                  <label className="form-label">Contact Phone</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editingSupplier.contactPhone || ""}
                    onChange={(e) => setEditingSupplier({ ...editingSupplier, contactPhone: e.target.value })}
                    style={{ backgroundColor: "var(--bg-card)" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "16px" }}>
                <Button variant="secondary" onClick={() => setIsEditSupplierModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
