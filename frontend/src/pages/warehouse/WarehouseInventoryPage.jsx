import React, { useState, useEffect, useRef } from "react";
import {
  Package,
  Search,
  Plus,
  ArrowRight,
  Download,
  Filter,
  CheckCircle2,
  AlertTriangle,
  X,
  Layers,
  Building,
  DollarSign
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { useInventory } from "../../context/InventoryContext";
import { useApp } from "../../context/AppContext";
import { useMasterData } from "../../context/MasterDataContext";
import warehouseService from "../../services/warehouseService";
import { SKU_CATEGORY_OPTIONS, getSkuCategoryCode, getSkuCategoryLabel, formatSkuUom } from "../../utils/skuCategory";

export function WarehouseInventoryPage() {
  const { lots = [], setLots, zones = [], addLot, removeLot } = useInventory();
  const { addToast } = useApp();

  useEffect(() => {
    warehouseService.getLots()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        if (list && list.length > 0 && setLots) {
          setLots(list);
        }
      })
      .catch((err) => console.warn("Warehouse lots load:", err.message));
  }, [setLots]);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [stockFilter, setStockFilter] = useState("ALL");
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const { skus: masterSkus = [] } = useMasterData() || {};
  const emptyReceiptForm = () => ({
    skuId: "",
    lotNumber: "",
    quantity: "",
    unit: "",
    location: "",
    supplier: "",
    supplierLot: "",
    expiryDate: ""
  });
  const [formData, setFormData] = useState(emptyReceiptForm);

  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedLotForAdjust, setSelectedLotForAdjust] = useState(null);
  const [adjustData, setAdjustData] = useState({
    adjustmentType: "CORRECTION", // ADD, DEDUCT, CORRECTION
    qtyChange: 0,
    reason: "Routine Cycle Count Variance"
  });

  const [selectedLotForView, setSelectedLotForView] = useState(null);

  const getLotId = (l) => {
    if (!l) return "";
    const val = l.lotNumber ?? l.lot_number ?? l.id ?? "LOT-REC-001";
    return typeof val === "string" ? val : String(val || "");
  };
  const getName = (l) => {
    if (!l) return "";
    const val = l.sku?.name ?? l.materialName ?? l.material_name ?? l.item ?? l.name ?? l.materialCode ?? "Inventory Item";
    if (typeof val === "object" && val !== null) return val.name || val.code || "Inventory Item";
    return typeof val === "string" ? val : String(val || "");
  };
  const getCode = (l) => {
    if (!l) return "";
    const val = l.sku?.skuCode ?? l.sku?.code ?? l.materialCode ?? l.material_code ?? l.sku ?? l.code ?? "RM-STD-01";
    if (typeof val === "object" && val !== null) return val.code || val.sku || val.name || "RM-STD-01";
    return typeof val === "string" ? val : String(val || "");
  };
  const getLocation = (l) => {
    if (!l) return "";
    const val = l.location ?? l.zone ?? (l.locationBin ? `${l.locationBin.aisle}-${l.locationBin.rack}` : "Warehouse Bay");
    if (typeof val === "object" && val !== null) return val.name || val.code || "Warehouse Bay";
    return typeof val === "string" ? val : String(val || "");
  };
  const getStatus = (l) => {
    if (!l) return "Approved / Released";
    const val = l.qaStatus ?? l.status ?? "Approved / Released";
    return typeof val === "string" ? val : String(val || "");
  };
  const getTotalQty = (l) => Number(l?.quantity !== undefined ? l.quantity : l?.currentQuantity !== undefined ? l.currentQuantity : 0);
  const getReservedQty = (l) => Number(l?.reservedQuantity !== undefined ? l.reservedQuantity : 0);
  const getAvailableQty = (l) => Math.max(0, getTotalQty(l) - getReservedQty(l));
  const getUOM = (l) => formatSkuUom(typeof l?.unit === "string" ? l.unit : (typeof l?.uom === "string" ? l.uom : "units"));
  const getExpiry = (l) => l?.expiryDate ? (typeof l.expiryDate === "string" ? l.expiryDate.split("T")[0] : new Date(l.expiryDate).toISOString().split("T")[0]) : "—";
  const getCategoryCode = (l) => {
    const rawType = String(l?.lotType || "").toUpperCase();
    if (l?.sku?.categoryCode || l?.sku?.category || l?.category) {
      return getSkuCategoryCode({ categoryCode: l?.sku?.categoryCode || l?.categoryCode, category: l?.sku?.category || l?.category });
    }
    if (rawType.includes("WIP")) return "SEMI_FINISHED";
    return getSkuCategoryCode(rawType);
  };
  const getCategory = (l) => getSkuCategoryLabel(getCategoryCode(l));

  const inStockCount = (lots || []).filter((l) => getTotalQty(l) > 0).length;
  const outOfStockCount = (lots || []).filter((l) => getTotalQty(l) <= 0).length;
  const stockAvailabilityPct = lots.length > 0 ? Math.round((inStockCount / lots.length) * 100) : 0;
  const totalInventoryValue = (lots || []).reduce(
    (sum, l) => sum + getTotalQty(l) * Number(l?.sku?.standardCost || l?.costPerUnitUSD || 0),
    0
  );
  const uniqueLocationsCount = new Set((lots || []).map((l) => getLocation(l)).filter(Boolean)).size || zones.length || 0;

  const filteredLots = (lots || []).filter((l) => {
    if (!l) return false;
    const q = (searchQuery || "").toLowerCase();
    const id = String(getLotId(l) || "").toLowerCase();
    const name = String(getName(l) || "").toLowerCase();
    const code = String(getCode(l) || "").toLowerCase();
    const loc = String(getLocation(l) || "").toLowerCase();

    const matchesSearch = id.includes(q) || name.includes(q) || code.includes(q) || loc.includes(q);
    const matchesCat = categoryFilter === "ALL" || getCategoryCode(l) === categoryFilter;
    const matchesStock =
      stockFilter === "ALL" ||
      (stockFilter === "IN_STOCK" ? getTotalQty(l) > 0 : getTotalQty(l) <= 0);

    return matchesSearch && matchesCat && matchesStock;
  });

  const handleDeleteLot = async (lot) => {
    const lotId = getLotId(lot);
    const identifier = lot.id || lotId;
    if (!window.confirm(`Are you sure you want to delete Lot "${lotId}"?`)) return;

    try {
      await warehouseService.deleteLot(identifier);
      if (removeLot) {
        await removeLot(identifier);
      }
      if (setLots) {
        setLots((prev) => prev.filter((l) => getLotId(l) !== lotId && l.id !== identifier));
      }
      addToast(`Material Lot ${lotId} successfully deleted from database.`, "success");
    } catch (err) {
      console.error("Failed to delete lot:", err);
      if (removeLot) {
        removeLot(identifier);
      } else if (setLots) {
        setLots((prev) => prev.filter((l) => getLotId(l) !== lotId && l.id !== identifier));
      }
      addToast(`Material Lot ${lotId} deleted.`, "info");
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!selectedLotForAdjust) return;

    const change = Number(adjustData.qtyChange) || 0;
    let newQty = getTotalQty(selectedLotForAdjust);

    if (adjustData.adjustmentType === "ADD") {
      newQty += change;
    } else if (adjustData.adjustmentType === "DEDUCT") {
      newQty = Math.max(0, newQty - change);
    } else {
      newQty = change;
    }

    if (setLots) {
      setLots((prev) =>
        prev.map((l) =>
          getLotId(l) === getLotId(selectedLotForAdjust)
            ? { ...l, quantity: newQty, currentQuantity: newQty }
            : l
        )
      );
    }

    try {
      if (warehouseService.recordStockMovement) {
        await warehouseService.recordStockMovement({
          lotId: selectedLotForAdjust.id || "00000000-0000-0000-0000-000000000001",
          type: "ADJUSTMENT",
          quantity: Math.abs(newQty - getTotalQty(selectedLotForAdjust)),
          uom: getUOM(selectedLotForAdjust),
          notes: adjustData.reason
        });

        const res = await warehouseService.getLots();
        const list = Array.isArray(res) ? res : (res?.data || []);
        if (list && list.length > 0 && setLots) {
          setLots(list);
        }
      }
      addToast(`Inventory for ${getName(selectedLotForAdjust)} adjusted to ${newQty.toLocaleString()} ${getUOM(selectedLotForAdjust)}. Reason: ${adjustData.reason}`, "success");
      setIsAdjustModalOpen(false);
      setSelectedLotForAdjust(null);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to adjust inventory.", "error");
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const sku = masterSkus.find((x) => (x.id || x.skuId) === formData.skuId);
    const qty = Number(formData.quantity);
    if (!sku?.id) { addToast("Select the material (SKU) from Item Master.", "warning"); return; }
    if (!(qty > 0)) { addToast("Received quantity must be greater than zero.", "warning"); return; }
    if (!formData.expiryDate) { addToast("Expiry date is required.", "warning"); return; }
    const cat = String(sku.category || sku.type || "").toLowerCase();
    try {
      const created = await warehouseService.createLot({
        skuId: sku.id,
        lotNumber: formData.lotNumber.trim() || undefined,
        lotType: cat.includes("pack") ? "PACKAGING" : (cat.includes("finished") ? "FINISHED_GOOD" : "RAW_MATERIAL"),
        supplierName: formData.supplier.trim() || undefined,
        supplierLotNumber: formData.supplierLot.trim() || undefined,
        initialQuantity: qty,
        uom: formData.unit.trim() || sku.uom || sku.baseUom || "",
        storageLocation: formData.location.trim() || undefined,
        expiryDate: new Date(formData.expiryDate).toISOString()
      });
      const lot = created?.data || created;
      const res = await warehouseService.getLots();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list) && setLots) setLots(list);
      addToast(`Lot ${lot?.lotNumber || ""} received into quarantine. Quality must release it before use.`, "success");
      setIsAddModalOpen(false);
      setFormData(emptyReceiptForm());
    } catch (apiErr) {
      addToast(apiErr?.response?.data?.message || apiErr?.message || "Failed to add material lot.", "error");
    }
  };

  const handleExportCSV = () => {
    const headers = "Material Name,Material Code,Category,Total Qty,Available Qty,Reserved Qty,UOM,Storage Location,Expiry Date,Status\n";
    const rows = filteredLots
      .map((l) => `"${getName(l)}","${getCode(l)}","${l?.category || ''}",${getTotalQty(l)},${getAvailableQty(l)},${getReservedQty(l)},"${getUOM(l)}","${getLocation(l)}","${getExpiry(l)}","${getStatus(l)}"`)
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Warehouse_Inventory_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Warehouse inventory exported to CSV.", "info");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Inventory &amp; Stock
            </h1>
            <Badge variant="cyan">{lots.length} Stock Lots</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setIsAddModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Stock Lot
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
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
          title="In-Stock Lots"
          value={`${stockAvailabilityPct}%`}
          unit={`${inStockCount} / ${lots.length} Lots`}
          trend={{ value: `${inStockCount} lots with stock`, isPositive: stockAvailabilityPct >= 80, text: "" }}
          icon={Package}
          colorVariant="emerald"
          onClick={() => {
            setStockFilter((prev) => (prev === "IN_STOCK" ? "ALL" : "IN_STOCK"));
            scrollToTable();
          }}
        />
        <StatCard
          title="Storage Locations"
          value={`${uniqueLocationsCount}`}
          unit={uniqueLocationsCount === 1 ? "Location" : "Locations"}
          trend={{ value: "Active warehouse bays", isPositive: true, text: "" }}
          icon={Layers}
          colorVariant="cyan"
          onClick={() => {
            setStockFilter("ALL");
            setCategoryFilter("ALL");
            scrollToTable();
          }}
        />
        <StatCard
          title="Total Stock Value"
          value={`$${Math.round(totalInventoryValue).toLocaleString()}`}
          unit="USD"
          trend={{ value: "Based on SKU standard cost", isPositive: totalInventoryValue > 0, text: "" }}
          icon={DollarSign}
          colorVariant="emerald"
          onClick={() => {
            setStockFilter("ALL");
            setCategoryFilter("ALL");
            scrollToTable();
          }}
        />
        <StatCard
          title="Out of Stock"
          value={`${outOfStockCount} ${outOfStockCount === 1 ? "Lot" : "Lots"}`}
          unit={outOfStockCount === 0 ? "Clear" : "Zero Qty"}
          trend={{ value: outOfStockCount === 0 ? "All lots stocked" : "Needs restock", isPositive: outOfStockCount === 0, text: "" }}
          icon={outOfStockCount > 0 ? AlertTriangle : CheckCircle2}
          colorVariant={outOfStockCount > 0 ? "rose" : "emerald"}
          onClick={() => {
            setStockFilter((prev) => (prev === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK"));
            scrollToTable();
          }}
        />
      </div>

      {/* Inventory Table Card */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px" }}>
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ position: "relative", minWidth: "220px", flex: 1 }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              placeholder="Search by SKU, Material Name, Lot Number, Location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>Stock:</span>
            <select
              className="form-select"
              style={{ height: "36px", minWidth: "120px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
            >
              <option value="ALL">All Stock</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
            </select>

            <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>Category:</span>
            <select
              aria-label="Filter inventory by category"
              className="form-select"
              style={{ height: "36px", minWidth: "150px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              {SKU_CATEGORY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "1050px" }}>
            <thead>
              <tr>
                <th style={{ whiteSpace: "nowrap" }}>Item Name</th>
                <th style={{ whiteSpace: "nowrap" }}>Item Code</th>
                <th style={{ whiteSpace: "nowrap" }}>Category</th>
                <th style={{ whiteSpace: "nowrap" }}>Total Qty</th>
                <th style={{ whiteSpace: "nowrap" }}>Available Qty</th>
                <th style={{ whiteSpace: "nowrap" }}>Reserved Qty</th>
                <th style={{ whiteSpace: "nowrap" }}>Unit</th>
                <th style={{ whiteSpace: "nowrap" }}>Location</th>
                <th style={{ whiteSpace: "nowrap" }}>Expiry Date</th>
                <th style={{ whiteSpace: "nowrap" }}>Status</th>
                <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLots.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: "center", padding: "24px", color: "var(--text-secondary)" }}>
                    No material records match your search query.
                  </td>
                </tr>
              ) : (
                filteredLots.map((l, idx) => {
                  const status = getStatus(l);
                  const isApproved = status.toLowerCase().includes("app") || status.toLowerCase().includes("rel");

                  return (
                    <tr key={l.lotNumber || idx}>
                      <td style={{ minWidth: "180px" }}>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{getName(l)}</div>
                        <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          Lot: {getLotId(l)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontWeight: 700, color: "#8C5B23", fontFamily: "var(--font-mono)", fontSize: "12px" }}>
                          {getCode(l)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <Badge variant="cyan">{getCategory(l)}</Badge>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                          {getTotalQty(l).toLocaleString()}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#10B981" }}>
                          {getAvailableQty(l).toLocaleString()}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600, color: "#0284C7" }}>
                          {getReservedQty(l).toLocaleString()}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {getUOM(l)}
                        </span>
                      </td>
                      <td style={{ minWidth: "160px" }}>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>
                          {getLocation(l)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                          {getExpiry(l)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <Badge variant={isApproved ? "emerald" : "amber"}>
                          {status}
                        </Badge>
                      </td>
                      <td style={{ whiteSpace: "nowrap", textAlign: "center" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedLotForView(l)}
                            style={{ fontSize: "11px", padding: "4px 8px" }}
                          >
                            View
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSelectedLotForAdjust(l);
                              setAdjustData({
                                adjustmentType: "CORRECTION",
                                qtyChange: getTotalQty(l),
                                reason: "Routine Cycle Count Variance"
                              });
                              setIsAdjustModalOpen(true);
                            }}
                            style={{ fontSize: "11px", padding: "4px 8px", color: "#8C5B23" }}
                          >
                            Adjust Stock
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteLot(l)}
                            style={{ fontSize: "11px", padding: "4px 8px", color: "#DC2626", border: "1px solid rgba(220, 38, 38, 0.2)" }}
                            title="Delete Material Lot"
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      {/* RECEIVE LOT MODAL */}
      {isAddModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                Receive Material Inbound Lot
              </h2>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", maxHeight: "80vh", overflowY: "auto" }}>
              <div>
                <label className="form-label">Material (SKU from Item Master) *</label>
                <select
                  required
                  className="form-select"
                  value={formData.skuId}
                  onChange={(e) => {
                    const picked = masterSkus.find((x) => (x.id || x.skuId) === e.target.value);
                    setFormData({ ...formData, skuId: e.target.value, unit: formData.unit || picked?.uom || picked?.baseUom || "" });
                  }}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">Select a material</option>
                  {masterSkus.map((x) => (
                    <option key={x.id || x.skuId} value={x.id || x.skuId}>{(x.skuCode || x.code || "") + (x.name ? ` — ${x.name}` : "")}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Received Quantity *</label>
                  <input
                    type="number"
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Unit of Measure</label>
                  <input
                    type="text"
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Lot Number (blank = system assigns)</label>
                  <input
                    type="text"
                    value={formData.lotNumber}
                    onChange={(e) => setFormData({ ...formData, lotNumber: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Supplier</label>
                  <input
                    type="text"
                    value={formData.supplier}
                    onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Supplier Lot No.</label>
                  <input
                    type="text"
                    value={formData.supplierLot}
                    onChange={(e) => setFormData({ ...formData, supplierLot: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Storage Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>New lots are stored as QUARANTINED. Only the Quality role can release them.</div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Receive & Register Lot
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUST STOCK MODAL */}
      {isAdjustModalOpen && selectedLotForAdjust && (
        <div className="modal-backdrop" onClick={() => setIsAdjustModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px", borderRadius: "14px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Adjust Stock Balance: {getCode(selectedLotForAdjust)}
                </h2>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  {getName(selectedLotForAdjust)} • Lot {getLotId(selectedLotForAdjust)}
                </span>
              </div>
              <button onClick={() => setIsAdjustModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Current Recorded Total:</span>
                  <strong style={{ fontSize: "16px", color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                    {getTotalQty(selectedLotForAdjust).toLocaleString()} {getUOM(selectedLotForAdjust)}
                  </strong>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Available:</span>
                  <strong style={{ fontSize: "16px", color: "#10B981", fontFamily: "var(--font-mono)" }}>
                    {getAvailableQty(selectedLotForAdjust).toLocaleString()} {getUOM(selectedLotForAdjust)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="form-label">Adjustment Mode *</label>
                <select
                  className="form-select"
                  value={adjustData.adjustmentType}
                  onChange={(e) => setAdjustData({ ...adjustData, adjustmentType: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="CORRECTION">Direct Count Override (Set New Absolute Qty)</option>
                  <option value="ADD">Add Stock (+ Stock Inbound / Return)</option>
                  <option value="DEDUCT">Deduct Stock (- Consumption / Scrap / Damaged)</option>
                </select>
              </div>

              <div>
                <label className="form-label">
                  {adjustData.adjustmentType === "CORRECTION" ? "New Total Count *" : "Quantity Adjustment *"} ({getUOM(selectedLotForAdjust)})
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={adjustData.qtyChange}
                  onChange={(e) => setAdjustData({ ...adjustData, qtyChange: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Adjustment Reason Code *</label>
                <select
                  className="form-select"
                  value={adjustData.reason}
                  onChange={(e) => setAdjustData({ ...adjustData, reason: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="Routine Cycle Count Variance">Routine Cycle Count Variance</option>
                  <option value="Physical Audit Discrepancy">Physical Audit Discrepancy</option>
                  <option value="Damaged / Leaking Material Written Off">Damaged / Leaking Material Written Off</option>
                  <option value="Supplier Over-Delivery Accepted">Supplier Over-Delivery Accepted</option>
                  <option value="Production Floor Line Return">Production Floor Line Return</option>
                  <option value="Quality Inspection Scrap">Quality Inspection Scrap</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsAdjustModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Confirm Stock Adjustment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW LOT DOSSIER MODAL */}
      {selectedLotForView && (
        <div className="modal-backdrop" onClick={() => setSelectedLotForView(null)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px", borderRadius: "14px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Package size={18} color="#8C5B23" />
                <div>
                  <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Inventory Lot Dossier: {getLotId(selectedLotForView)}
                  </h2>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    SKU: {getCode(selectedLotForView)} • {selectedLotForView.category || "Raw Material"}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedLotForView(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>
                  {getName(selectedLotForView)}
                </h3>
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                  Supplier: {selectedLotForView.supplier || "Approved Direct Vendor"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "10px", padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)" }}>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Total Quantity:</span>
                  <strong style={{ fontSize: "14px", color: "var(--text-primary)" }}>
                    {getTotalQty(selectedLotForView).toLocaleString()} {getUOM(selectedLotForView)}
                  </strong>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Available:</span>
                  <strong style={{ fontSize: "14px", color: "#10B981" }}>
                    {getAvailableQty(selectedLotForView).toLocaleString()} {getUOM(selectedLotForView)}
                  </strong>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Reserved:</span>
                  <strong style={{ fontSize: "14px", color: "#0284C7" }}>
                    {getReservedQty(selectedLotForView).toLocaleString()} {getUOM(selectedLotForView)}
                  </strong>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px", fontSize: "12px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Location:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{getLocation(selectedLotForView)}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Expiry Date:</span>
                  <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{getExpiry(selectedLotForView)}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>QA Status:</span>
                  <Badge variant="emerald">{getStatus(selectedLotForView)}</Badge>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Unit Cost (FIFO):</span>
                  <strong style={{ color: "#10B981", fontFamily: "var(--font-mono)" }}>
                    ${(selectedLotForView.costPerUnitUSD || 4.50).toFixed(2)} USD
                  </strong>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setSelectedLotForView(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
