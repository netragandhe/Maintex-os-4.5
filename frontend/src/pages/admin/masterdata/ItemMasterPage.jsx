import React, { useState, useMemo, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Package,
  Plus,
  CheckCircle2,
  Search,
  Filter,
  Layers,
  Edit2,
  X,
  Boxes,
  Tag,
  ShieldCheck,
  Eye,
  History,
  Building2,
  Power,
  Trash2,
  AlertTriangle
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import masterDataService from "../../../services/masterDataService";
import { QuickCreateButton } from "../../../components/common/QuickCreateButton";
import { useRole } from "../../../context/RoleContext";
import { isAdminRole } from "../../../utils/roleNormalizer";
import {
  SKU_CATEGORY_OPTIONS,
  getSkuCategoryCode,
  getSkuCategoryLabel,
  getFamilyLinkDisplay,
  formatSkuUom
} from "../../../utils/skuCategory";
import { formatSiteLabel } from "../../../utils/metricFormat";
import {
  startQuickCreate,
  consumeQuickCreateResume,
  getQuickCreateTargetContext,
  completeQuickCreateAndReturn,
  cancelQuickCreateAndReturn,
} from "../../../utils/quickCreateNav";

export function ItemMasterPage() {
  const {
    skus = [],
    setSkus,
    productFamilies = [],
    setProductFamilies,
    uoms = [],
    setUoms,
    addSKU,
    updateSKU,
    toggleSKUStatus,
    deleteSKU,
    plants = [],
    setPlants,
    boms = [],
    qualitySpecs = [],
    auditLogs = []
  } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [quickCreateCtx, setQuickCreateCtx] = useState(null);
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Trigger live GET /api/v1/master-data/skus on mount
  const fetchSkus = React.useCallback(async () => {
    try {
      const res = await masterDataService.getSkus();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setSkus === "function") {
        setSkus(data);
      }
    } catch (err) {
      console.warn("Live SKU fetch:", err.message);
    }
  }, [setSkus]);

  const fetchProductFamilies = React.useCallback(async () => {
    try {
      const res = await masterDataService.getProductFamilies();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setProductFamilies === "function") {
        setProductFamilies(data);
      }
    } catch (err) {
      console.warn("Product families fetch in ItemMasterPage:", err.message);
    }
  }, [setProductFamilies]);

  const [liveUoms, setLiveUoms] = useState([]);

  const fetchUoms = React.useCallback(async () => {
    try {
      const res = await masterDataService.getUoms();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data)) {
        const active = data.filter((u) => (u.status || "Active") === "Active");
        setLiveUoms(active);
        if (typeof setUoms === "function") setUoms(data);
      }
    } catch (err) {
      console.warn("UOMs fetch in ItemMasterPage:", err.message);
    }
  }, [setUoms]);

  React.useEffect(() => {
    fetchSkus();
    fetchProductFamilies();
    fetchUoms();
    masterDataService.getPlants().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setPlants === "function") setPlants(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result) {
        if (resume.targetField === "plantId" && resume.result.id) restored.plantId = resume.result.id;
        if (resume.targetField === "familyId") {
          restored.familyId = resume.result.id || "";
          restored.family = resume.result.name || "";
        }
        if (resume.targetField === "uom") {
          restored.uom = resume.result.code || resume.result.name || "";
        }
      }
      if (resume.modalKey === "edit_item") {
        setEditingSku(restored);
      } else {
        setNewSku((prev) => ({ ...prev, ...restored }));
        setIsAddModalOpen(true);
      }
      return;
    }

    const qc = getQuickCreateTargetContext(location, ["/master-data/items"]);
    if (qc) {
      setQuickCreateCtx(qc);
      setIsAddModalOpen(true);
    }
  }, []); // Run on mount only

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [plantFilter, setPlantFilter] = useState("ALL");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingSku, setEditingSku] = useState(null);
  const [viewingSku, setViewingSku] = useState(null);
  const [deletingSku, setDeletingSku] = useState(null);

  const unitOptions = useMemo(() => {
    const list = liveUoms.length > 0 ? liveUoms : uoms.filter((u) => (u.status || "Active") === "Active");
    const seen = new Set();
    return list.filter((u) => {
      const code = (u.code || u.uomCode || "").trim();
      if (!code || seen.has(code.toLowerCase())) return false;
      seen.add(code.toLowerCase());
      return true;
    });
  }, [liveUoms, uoms]);

  const [newSku, setNewSku] = useState({
    skuCode: "",
    name: "",
    category: SKU_CATEGORY_OPTIONS[0].label,
    familyId: "",
    family: "",
    uom: "",
    plantId: plants?.[0]?.id || "",
    status: "Active",
    stdCost: "",
    shelfLifeDays: "",
    description: ""
  });

  const handleOpenAddModal = () => {
    const defaultUom = unitOptions[0]?.code || unitOptions[0]?.uomCode || "";
    setNewSku({
      skuCode: "",
      name: "",
      category: SKU_CATEGORY_OPTIONS[0].label,
      familyId: "",
      family: "",
      uom: defaultUom,
      plantId: plants?.[0]?.id || "",
      status: "Active",
      stdCost: "",
      shelfLifeDays: "",
      description: ""
    });
    setIsAddModalOpen(true);
  };

  const categoryCounts = useMemo(() => {
    const counts = Object.fromEntries(SKU_CATEGORY_OPTIONS.map((c) => [c.code, 0]));
    skus.forEach((sku) => {
      const code = getSkuCategoryCode(sku);
      counts[code] = (counts[code] || 0) + 1;
    });
    return counts;
  }, [skus]);

  const filteredSkus = useMemo(() => {
    return skus.filter((sku) => {
      const skuCatCode = getSkuCategoryCode(sku);
      const matchesCategory =
        categoryFilter === "ALL" ||
        (categoryFilter === "MATERIALS"
          ? skuCatCode !== "FINISHED_GOODS"
          : skuCatCode === categoryFilter);
      const matchesStatus = statusFilter === "ALL" || sku.status === statusFilter;
      const matchesPlant = plantFilter === "ALL" || sku.plantId === plantFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        sku.name?.toLowerCase().includes(q) ||
        sku.skuCode?.toLowerCase().includes(q) ||
        sku.family?.toLowerCase().includes(q) ||
        getSkuCategoryLabel(sku).toLowerCase().includes(q);

      return matchesCategory && matchesStatus && matchesPlant && matchesSearch;
    });
  }, [skus, categoryFilter, statusFilter, plantFilter, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newSku.name.trim()) {
      addToast("Item Name is required.", "warning");
      return;
    }
    const chosenUom = newSku.uom || unitOptions[0]?.code || "";
    if (!chosenUom) {
      addToast("Unit is required.", "warning");
      return;
    }
    // Shelf life sets every lot's expiry date, so it must be entered (no default).
    if (!(Number.isInteger(Number(newSku.shelfLifeDays)) && Number(newSku.shelfLifeDays) > 0)) {
      addToast("Shelf life (days) is required.", "warning");
      return;
    }

    if (newSku.skuCode && skus.some((s) => s.skuCode?.toLowerCase() === newSku.skuCode?.trim().toLowerCase())) {
      addToast(`Item Code "${newSku.skuCode}" already exists.`, "warning");
      return;
    }

    const validPlantId = plants.some((p) => p.id === newSku.plantId) ? newSku.plantId : (plants?.[0]?.id || "");
    const skuToCreate = { ...newSku, uom: chosenUom, plantId: validPlantId };
    try {
      const res = await masterDataService.createSku(skuToCreate);
      const created = res?.data || res;
      addToast(`Item "${created?.name || skuToCreate.name}" created successfully.`, "success");
      await fetchSkus();
      setIsAddModalOpen(false);
      if (quickCreateCtx) {
        completeQuickCreateAndReturn(navigate, {
          id: created?.skuId || created?.id || created?.skuCode || skuToCreate.skuCode,
          code: created?.skuCode || created?.code || skuToCreate.skuCode,
          name: created?.name || skuToCreate.name,
        });
      }
    } catch (err) {
      console.error("Add item error:", err);
      addToast(err.message || "Failed to save item.", "error");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingSku.name.trim()) {
      addToast("Item Name is required.", "warning");
      return;
    }
    if (!editingSku.uom) {
      addToast("Unit is required.", "warning");
      return;
    }
    const targetId = editingSku.id || editingSku.skuId || editingSku.skuCode;
    if (
      editingSku.skuCode &&
      skus.some(
        (s) =>
          (s.id || s.skuId) !== targetId &&
          s.skuCode?.toLowerCase() === editingSku.skuCode?.trim().toLowerCase()
      )
    ) {
      addToast(`Item Code "${editingSku.skuCode}" already exists.`, "warning");
      return;
    }

    const validPlantId = plants.some((p) => p.id === editingSku.plantId) ? editingSku.plantId : "";
    const skuToUpdate = { ...editingSku, plantId: validPlantId };

    try {
      await masterDataService.updateSku(targetId, skuToUpdate);
      addToast(`Item "${skuToUpdate.name}" updated successfully.`, "success");
      await fetchSkus();
      setEditingSku(null);
    } catch (err) {
      addToast(err.message || "Failed to update item.", "error");
    }
  };

  const handleToggleItemStatus = async (sku) => {
    const targetId = sku.id || sku.skuId;
    const nextStatus = sku.status === "Active" ? "Inactive" : "Active";
    try {
      await masterDataService.updateSku(targetId, { status: nextStatus });
      addToast(`Item "${sku.skuCode}" marked ${nextStatus}.`, "info");
      await fetchSkus();
    } catch (err) {
      addToast(err.message || "Failed to update status.", "error");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingSku) return;
    const targetId = deletingSku.id || deletingSku.skuId || deletingSku.skuCode;
    try {
      await masterDataService.deleteSku(targetId);
      if (typeof deleteSKU === "function") deleteSKU(targetId);
      addToast(`Item "${deletingSku.skuCode || deletingSku.name}" deleted.`, "info");
      await fetchSkus();
    } catch (err) {
      addToast(err.message || "Failed to delete item.", "error");
    }
    setDeletingSku(null);
  };

  const finishedGoodsCount = categoryCounts.FINISHED_GOODS || 0;
  const materialsCount = skus.length - finishedGoodsCount;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Products &amp; Materials
            </h1>
            <Badge variant="cyan">{skus.length} Total Items</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={handleOpenAddModal} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Item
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
          title="Finished Goods"
          value={finishedGoodsCount.toString()}
          unit=""
          icon={Package}
          colorVariant="emerald"
          onClick={() => {
            setCategoryFilter((prev) => (prev === "FINISHED_GOODS" ? "ALL" : "FINISHED_GOODS"));
            scrollToTable();
          }}
        />
        <StatCard
          title="Raw, Packaging & Semi-Finished"
          value={materialsCount.toString()}
          unit=""
          icon={Boxes}
          colorVariant="cyan"
          onClick={() => {
            setCategoryFilter((prev) => (prev === "MATERIALS" ? "ALL" : "MATERIALS"));
            scrollToTable();
          }}
        />
        <StatCard
          title="Active Plants"
          value={plants.length.toString()}
          unit=""
          icon={Building2}
          colorVariant="amber"
          onClick={() => navigate("/organization/plants")}
        />
      </div>

      {/* Main Table Card */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px" }}>
      <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box", minWidth: 0 }}>
        {/* Table Toolbar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", flex: 1, minWidth: "240px" }}>
            <div style={{ position: "relative", minWidth: "200px", flex: 1 }}>
              <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
              <input
                type="text"
                placeholder="Search by Item Code, Item Name, or Product Group..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
              />
            </div>

            {/* Category Filter */}
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Filter size={14} color="var(--text-muted)" />
              <select
                aria-label="Filter items by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="form-input"
                style={{ height: "36px", fontSize: "12px", width: "100%", maxWidth: "210px", backgroundColor: "#FFFFFF" }}
              >
                <option value="ALL">All Categories ({skus.length})</option>
                {SKU_CATEGORY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label} ({categoryCounts[c.code] || 0})
                  </option>
                ))}
              </select>
            </div>

            {/* Plant Filter */}
            <select
              aria-label="Filter items by plant"
              value={plantFilter}
              onChange={(e) => setPlantFilter(e.target.value)}
              className="form-input"
              style={{ height: "36px", fontSize: "12px", width: "100%", maxWidth: "200px", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Plants</option>
              {plants.map((p) => (
                <option key={p.id} value={p.id}>{formatSiteLabel(p.name, p.code)}</option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input"
              style={{ height: "36px", fontSize: "12px", width: "100%", maxWidth: "130px", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
            Showing <strong>{filteredSkus.length}</strong> of {skus.length} Items
          </div>
        </div>

        {/* Structured Data Table */}
        <div className="data-table-container" style={{ overflowX: "auto", border: "1px solid var(--border-subtle)", borderRadius: "10px" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", minWidth: "960px" }}>
            <thead>
              <tr style={{ backgroundColor: "var(--bg-card-subtle)", borderBottom: "1.5px solid var(--border-subtle)" }}>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Item Code</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Item Name</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Category</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Unit</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Plant</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Product Group</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 14px", textAlign: "right", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSkus.length > 0 ? (
                filteredSkus.map((sku) => {
                  const plantObj = plants.find((p) => p.id === sku.plantId);
                  const catCode = getSkuCategoryCode(sku);
                  const catLabel = getSkuCategoryLabel(sku);
                  const groupObj = productFamilies.find((f) => (f.id || f.familyId) === sku.familyId);
                  const linkStatus = String(sku.familyLinkStatus || "").trim().toUpperCase();
                  const groupLabel =
                    linkStatus === "UNMATCHED_REF"
                      ? "Unlinked group"
                      : linkStatus === "NONE"
                        ? "Unassigned"
                        : groupObj
                          ? groupObj.name
                          : getFamilyLinkDisplay(sku);
                  return (
                    <tr
                      key={sku.id || sku.skuId}
                      style={{
                        borderBottom: "1px solid var(--border-subtle)",
                        transition: "background-color 0.12s ease"
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(200, 149, 71, 0.04)")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    >
                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#0284C7" }}>
                          {sku.skuCode}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                          {sku.name}
                        </div>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <Badge variant={catCode === "FINISHED_GOODS" ? "emerald" : catCode === "PACKAGING" ? "amber" : catCode === "UNCATEGORISED" ? "slate" : "cyan"}>
                          {catLabel}
                        </Badge>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>
                          {formatSkuUom(sku.uom)}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {plantObj ? formatSiteLabel(plantObj.name, plantObj.code) : "—"}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", fontWeight: 600, color: groupLabel === "Unassigned" || groupLabel === "Unlinked group" ? "var(--text-muted)" : "var(--text-primary)" }}>
                          {groupLabel}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <Badge variant={sku.status === "Active" ? "emerald" : "rose"}>
                          {sku.status}
                        </Badge>
                      </td>

                      <td style={{ padding: "12px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={Eye}
                            onClick={() => setViewingSku(sku)}
                            style={{ padding: "6px 8px" }}
                            title="View Item Details"
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={Edit2}
                            onClick={() => setEditingSku({
                              ...sku,
                              familyId: sku.familyId || "",
                              plantId: sku.plantId || ""
                            })}
                            style={{ padding: "6px 8px" }}
                            title="Edit Item"
                          />
                          <button
                            onClick={() => handleToggleItemStatus(sku)}
                            style={{
                              padding: "6px 8px",
                              borderRadius: "6px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              border: "1px solid var(--border-subtle)",
                              backgroundColor: sku.status === "Active" ? "rgba(220, 38, 38, 0.08)" : "rgba(5, 150, 105, 0.08)",
                              color: sku.status === "Active" ? "#DC2626" : "#059669",
                              cursor: "pointer"
                            }}
                            title={sku.status === "Active" ? "Deactivate Item" : "Activate Item"}
                          >
                            <Power size={14} />
                          </button>
                          <button
                            onClick={() => setDeletingSku(sku)}
                            style={{
                              padding: "6px 8px",
                              borderRadius: "6px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              border: "1px solid var(--border-subtle)",
                              backgroundColor: "var(--bg-card-subtle)",
                              color: "#EF4444",
                              cursor: "pointer"
                            }}
                            title="Delete Item"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-muted)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                      <Package size={40} strokeWidth={1.5} color="var(--text-muted)" style={{ opacity: 0.5 }} />
                      <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)" }}>
                        No items registered yet
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", maxWidth: "420px" }}>
                        Click &quot;+ Add Item&quot; to register your first product or material.
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      {/* CREATE NEW SKU MODAL */}
      {isAddModalOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(38, 22, 3, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "600px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              border: "1px solid var(--border-subtle)",
              maxHeight: "90vh",
              overflowY: "auto"
            }}
          >
            <div style={{ padding: "18px 22px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Package size={18} color="#B27E33" />
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Item
                </h3>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Item Code (Optional)</label>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank"
                    value={newSku.skuCode}
                    onChange={(e) => setNewSku({ ...newSku, skuCode: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Category *</label>
                  <select
                    value={newSku.category}
                    onChange={(e) => setNewSku({ ...newSku, category: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    {SKU_CATEGORY_OPTIONS.filter((c) => c.code !== "UNCATEGORISED").map((c) => (
                      <option key={c.code} value={c.label}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Item Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Smoked Chicken Sausage 500g"
                  value={newSku.name}
                  onChange={(e) => setNewSku({ ...newSku, name: e.target.value })}
                  className="form-input"
                  style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Unit *</label>
                    <QuickCreateButton
                      label="+ Manage Units"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_item",
                          targetField: "uom",
                          draft: newSku,
                          targetRoute: "/master-data/uom",
                        })
                      }
                    />
                  </div>
                  <select
                    required
                    value={newSku.uom}
                    onChange={(e) => setNewSku({ ...newSku, uom: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    {unitOptions.length === 0 ? (
                      <option value="">No units available</option>
                    ) : (
                      unitOptions.map((u) => (
                        <option key={u.id || u.code} value={u.code}>
                          {formatSkuUom(u.code)} — {u.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Plant</label>
                    <QuickCreateButton
                      label="+ Add Plant"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_item",
                          targetField: "plantId",
                          draft: newSku,
                          targetRoute: "/organization/plants",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newSku.plantId}
                    onChange={(e) => setNewSku({ ...newSku, plantId: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Standard Cost</label>
                  <input
                    type="text"
                    placeholder="0.00"
                    value={newSku.stdCost}
                    onChange={(e) => setNewSku({ ...newSku, stdCost: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Shelf Life (days) *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="e.g. 21"
                    value={newSku.shelfLifeDays}
                    onChange={(e) => setNewSku({ ...newSku, shelfLifeDays: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                    required
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Product Group</label>
                    <QuickCreateButton
                      label="+ Add Product Group"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_item",
                          targetField: "familyId",
                          draft: newSku,
                          targetRoute: "/master-data/product-families",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newSku.familyId || ""}
                    onChange={(e) => {
                      const selected = productFamilies.find((f) => String(f.id || f.familyId) === e.target.value);
                      setNewSku({
                        ...newSku,
                        familyId: e.target.value,
                        family: selected ? selected.name : ""
                      });
                    }}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", width: "100%", backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Optional (None) --</option>
                    {productFamilies.map((f) => (
                      <option key={f.id || f.familyId || f.code} value={f.id || f.familyId || ""}>
                        {f.name} ({f.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Status</label>
                  <select
                    value={newSku.status}
                    onChange={(e) => setNewSku({ ...newSku, status: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Description</label>
                <textarea
                  rows={2}
                  placeholder="Optional item description..."
                  value={newSku.description}
                  onChange={(e) => setNewSku({ ...newSku, description: e.target.value })}
                  className="form-input"
                  style={{ width: "100%", padding: "8px", fontSize: "12px", marginTop: "4px", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    if (quickCreateCtx) cancelQuickCreateAndReturn(navigate);
                  }}
                  style={{ fontSize: "12px" }}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit" style={{ fontSize: "12px" }}>
                  Save Item
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SKU MODAL */}
      {editingSku && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(38, 22, 3, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "600px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              border: "1px solid var(--border-subtle)",
              maxHeight: "90vh",
              overflowY: "auto"
            }}
          >
            <div style={{ padding: "18px 22px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={18} color="#B27E33" />
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Item — {editingSku.skuCode}
                </h3>
              </div>
              <button onClick={() => setEditingSku(null)} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Item Code *</label>
                  <input
                    type="text"
                    required
                    value={editingSku.skuCode || ""}
                    onChange={(e) => setEditingSku({ ...editingSku, skuCode: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Category *</label>
                  <select
                    value={editingSku.category}
                    onChange={(e) => setEditingSku({ ...editingSku, category: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    {SKU_CATEGORY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.label}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Item Name *</label>
                <input
                  type="text"
                  required
                  value={editingSku.name}
                  onChange={(e) => setEditingSku({ ...editingSku, name: e.target.value })}
                  className="form-input"
                  style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Unit *</label>
                    <QuickCreateButton
                      label="+ Manage Units"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_item",
                          editingId: editingSku.id || editingSku.skuId,
                          targetField: "uom",
                          draft: editingSku,
                          targetRoute: "/master-data/uom",
                        })
                      }
                    />
                  </div>
                  <select
                    required
                    value={editingSku.uom}
                    onChange={(e) => setEditingSku({ ...editingSku, uom: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    {editingSku.uom && !unitOptions.some((u) => u.code.toLowerCase() === String(editingSku.uom).toLowerCase()) && (
                      <option value={editingSku.uom}>{editingSku.uom}</option>
                    )}
                    {unitOptions.map((u) => (
                      <option key={u.id || u.code} value={u.code}>
                        {u.code} — {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Plant</label>
                    <QuickCreateButton
                      label="+ Add Plant"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_item",
                          editingId: editingSku.id || editingSku.skuId,
                          targetField: "plantId",
                          draft: editingSku,
                          targetRoute: "/organization/plants",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editingSku.plantId || ""}
                    onChange={(e) => setEditingSku({ ...editingSku, plantId: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Optional (None) --</option>
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Standard Cost</label>
                  <input
                    type="text"
                    value={editingSku.stdCost ?? ""}
                    onChange={(e) => setEditingSku({ ...editingSku, stdCost: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Product Group</label>
                    <QuickCreateButton
                      label="+ Add Product Group"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_item",
                          editingId: editingSku.id || editingSku.skuId,
                          targetField: "familyId",
                          draft: editingSku,
                          targetRoute: "/master-data/product-families",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editingSku.familyId || ""}
                    onChange={(e) => {
                      const selected = productFamilies.find((f) => String(f.id || f.familyId) === e.target.value);
                      setEditingSku({
                        ...editingSku,
                        familyId: e.target.value,
                        family: selected ? selected.name : ""
                      });
                    }}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", width: "100%", backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Optional (None) --</option>
                    {productFamilies.map((f) => (
                      <option key={f.id || f.familyId || f.code} value={f.id || f.familyId || ""}>
                        {f.name} ({f.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Status</label>
                  <select
                    value={editingSku.status}
                    onChange={(e) => setEditingSku({ ...editingSku, status: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px", backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Description</label>
                <textarea
                  rows={2}
                  value={editingSku.description || ""}
                  onChange={(e) => setEditingSku({ ...editingSku, description: e.target.value })}
                  className="form-input"
                  style={{ width: "100%", padding: "8px", fontSize: "12px", marginTop: "4px", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingSku(null)} style={{ fontSize: "12px" }}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" style={{ fontSize: "12px" }}>
                  Update Item
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW SKU DETAILS MODAL (Single Source of Truth Links) */}
      {viewingSku && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(38, 22, 3, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "720px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              border: "1px solid var(--border-subtle)",
              overflow: "hidden"
            }}
          >
            <div style={{ padding: "18px 22px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <Package size={20} color="#B27E33" />
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                      {viewingSku.name}
                    </h3>
                    <Badge variant="cyan">{viewingSku.skuCode}</Badge>
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Global Entity ID: {viewingSku.skuId} • Revision: {viewingSku.revision || "R1"}
                  </div>
                </div>
              </div>
              <button onClick={() => setViewingSku(null)} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "22px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "18px" }}>
              {/* Core Metadata */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))", gap: "12px", backgroundColor: "var(--bg-card-subtle)", padding: "14px", borderRadius: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Item Code</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#0284C7", marginTop: "2px", fontFamily: "var(--font-mono)" }}>{viewingSku.skuCode}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Category</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>{getSkuCategoryLabel(viewingSku)}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Unit</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>{formatSkuUom(viewingSku.uom)}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Plant</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {(() => {
                      const p = plants.find((pl) => pl.id === viewingSku.plantId);
                      return p ? formatSiteLabel(p.name, p.code) : "—";
                    })()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Product Group</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {(() => {
                      const st = String(viewingSku.familyLinkStatus || "").trim().toUpperCase();
                      if (st === "UNMATCHED_REF") return "Unlinked group";
                      if (st === "NONE") return "Unassigned";
                      return productFamilies.find((f) => (f.id || f.familyId) === viewingSku.familyId)?.name || getFamilyLinkDisplay(viewingSku);
                    })()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Standard Cost</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#8C5B23", marginTop: "2px" }}>{viewingSku.stdCost ?? "0"}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Status</div>
                  <div style={{ marginTop: "2px" }}>
                    <Badge variant={viewingSku.status === "Active" ? "emerald" : "rose"}>{viewingSku.status}</Badge>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Description</div>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {viewingSku.description || "—"}
                </div>
              </div>

              {/* Linked BOM Recipes */}
              <div>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "6px" }}>Linked BOM & Recipes (Single Source of Truth)</div>
                {boms.filter((b) => b.finishedSkuId === viewingSku.skuId || b.finishedSkuName === viewingSku.name).length > 0 ? (
                  boms.filter((b) => b.finishedSkuId === viewingSku.skuId || b.finishedSkuName === viewingSku.name).map((b) => (
                    <div key={b.bomId} style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "10px", fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <strong>{b.bomNumber}</strong> ({b.revision}) — {b.batchSize}
                      </div>
                      <Badge variant="emerald">{b.status}</Badge>
                    </div>
                  ))
                ) : (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic" }}>No linked BOM formulation found for this raw material.</div>
                )}
              </div>

              {/* Linked Quality Specifications */}
              <div>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "6px" }}>Linked Quality Specifications</div>
                {qualitySpecs.filter((q) => q.skuId === viewingSku.skuId || q.skuCode === viewingSku.skuCode).length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {qualitySpecs.filter((q) => q.skuId === viewingSku.skuId || q.skuCode === viewingSku.skuCode).map((q) => (
                      <div key={q.specId} style={{ border: "1px solid var(--border-subtle)", borderRadius: "8px", padding: "10px", fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                        <div>
                          <strong>{q.parameter}:</strong> Target {q.target} {q.uom} (Range: {q.min} - {q.max} {q.uom})
                        </div>
                        <Badge variant="cyan">{q.criticality}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic" }}>No active quality parameter specs registered.</div>
                )}
              </div>

              {/* Audit History Snapshot */}
              <div>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "6px" }}>Audit Trail History</div>
                {auditLogs.filter((a) => a.entityId === viewingSku.skuCode || a.entityId === viewingSku.skuId).length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {auditLogs.filter((a) => a.entityId === viewingSku.skuCode || a.entityId === viewingSku.skuId).map((a) => (
                      <div key={a.auditId} style={{ backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", padding: "8px 10px", fontSize: "11px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                          <strong>{a.action} by {a.user}</strong>
                          <span style={{ color: "var(--text-muted)" }}>{a.timestamp}</span>
                        </div>
                        <div style={{ color: "var(--text-secondary)", marginTop: "2px" }}>{a.newValue || a.notes}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>Created on {viewingSku.createdDate || "—"} by {viewingSku.createdBy || "System"}.</div>
                )}
              </div>
            </div>

            <div style={{ padding: "14px 22px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "flex-end", backgroundColor: "var(--bg-card-subtle)" }}>
              <Button variant="secondary" onClick={() => setViewingSku(null)} style={{ fontSize: "12px" }}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* DELETE SKU CONFIRM MODAL */}
      {deletingSku && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(38, 22, 3, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
          onClick={() => setDeletingSku(null)}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "460px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              border: "1px solid var(--border-subtle)",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={18} color="#DC2626" />
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Delete Item
                </h3>
              </div>
              <button onClick={() => setDeletingSku(null)} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
              <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                Are you sure you want to permanently delete item{" "}
                <strong style={{ color: "var(--text-primary)" }}>{deletingSku.skuCode}</strong> (
                {deletingSku.name})? This will unbind it from master catalogs.
              </p>
              <div style={{ padding: "10px 14px", backgroundColor: "rgba(220, 38, 38, 0.06)", border: "1px solid rgba(220, 38, 38, 0.2)", borderRadius: "8px", fontSize: "12px", color: "#DC2626" }}>
                Warning: Any associated production plans or inventory batches relying on this item code will be affected.
              </div>
            </div>

            <div style={{ padding: "14px 20px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "flex-end", gap: "10px", backgroundColor: "var(--bg-card-subtle)" }}>
              <Button variant="secondary" onClick={() => setDeletingSku(null)} style={{ fontSize: "12px" }}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmDelete}
                style={{ backgroundColor: "#DC2626", borderColor: "#DC2626", color: "#FFFFFF", fontSize: "12px" }}
              >
                Delete Item
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
