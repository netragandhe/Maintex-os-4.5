import React, { useState, useMemo, useEffect } from "react";
import {
  Boxes,
  Plus,
  Search,
  Filter,
  Layers,
  Edit2,
  Trash2,
  Eye,
  X,
  ShieldCheck,
  Percent,
  Tag,
  Building2,
  CheckCircle2,
  AlertTriangle
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import masterDataService from "../../../services/masterDataService";
import { useNavigate, useLocation } from "react-router-dom";
import { useRole } from "../../../context/RoleContext";
import { isAdminRole } from "../../../utils/roleNormalizer";
import { NO_DATA_LABEL, formatSiteLabel } from "../../../utils/metricFormat";

export function ProductFamiliesPage() {
  const { productFamilies = [], setProductFamilies, addProductFamily, updateProductFamily, deleteProductFamily, toggleProductFamilyStatus, skus = [], plants = [], activePlantId } = useMasterData();
  const { addToast } = useApp();
  const { currentRole, role } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || role || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || role) || ["plant_manager"].includes(roleIdToken);
  const navigate = useNavigate();
  const location = useLocation();
  const [quickCreateCtx, setQuickCreateCtx] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const fetchFamilies = React.useCallback(async () => {
    try {
      const res = await masterDataService.getProductFamilies();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setProductFamilies === "function") {
        setProductFamilies(data);
      }
      setLoadError("");
    } catch (err) {
      console.warn("Product families load:", err.message);
      setLoadError("Live product-family data could not be loaded. Showing available family records.");
    } finally {
      setLoading(false);
    }
  }, [setProductFamilies]);

  useEffect(() => {
    fetchFamilies();
  }, []); // Run on mount only

  const [searchQuery, setSearchQuery] = useState("");
  const [plantFilter, setPlantFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFamily, setEditingFamily] = useState(null);
  const [viewingFamily, setViewingFamily] = useState(null);

  const [newFamily, setNewFamily] = useState({
    code: "",
    name: "",
    category: "Finished Goods",
    description: "",
    plantId: plants[0]?.id || activePlantId || "",
    allergenRisk: "None",
    standardMargin: "",
    effectiveFrom: new Date().toISOString().substring(0, 10),
    effectiveTo: "2030-12-31"
  });

  useEffect(() => {
    if (plants.length > 0 && (!newFamily.plantId || newFamily.plantId === "PLT-01")) {
      setNewFamily((prev) => ({ ...prev, plantId: plants[0].id }));
    }
  }, [plants]);

  const handleOpenAddModal = () => {
    const defaultPlant = (plants && plants.length > 0) ? plants[0].id : (activePlantId || "");
    setNewFamily({
      code: "",
      name: "",
      category: "Finished Goods",
      description: "",
      plantId: defaultPlant,
      allergenRisk: "None",
      standardMargin: "",
      effectiveFrom: new Date().toISOString().substring(0, 10),
      effectiveTo: "2030-12-31"
    });
    setIsModalOpen(true);
  };

  const totalSKUs = useMemo(() => {
    return productFamilies.reduce((sum, f) => {
      if (typeof f.skusCount === "number") return sum + f.skusCount;
      const linked = skus.filter((s) => s.familyId === (f.familyId || f.id) || s.family === f.name).length;
      return sum + linked;
    }, 0);
  }, [productFamilies, skus]);

  const filteredFamilies = useMemo(() => {
    return productFamilies.filter((f) => {
      const matchesPlant = plantFilter === "ALL" || f.plantId === plantFilter;
      const matchesStatus = statusFilter === "ALL" || f.status === statusFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        (f.allergenRisk || "").toLowerCase().includes(q) ||
        (f.description || "").toLowerCase().includes(q);

      return matchesPlant && matchesStatus && matchesSearch;
    });
  }, [productFamilies, plantFilter, statusFilter, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newFamily.name.trim()) {
      addToast("Please provide product family name.", "warning");
      return;
    }

    if (newFamily.code && productFamilies.some((f) => f.code.toLowerCase() === newFamily.code.trim().toLowerCase())) {
      addToast(`Family Code "${newFamily.code}" already exists.`, "warning");
      return;
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const resolvedPlantId = (newFamily.plantId && uuidRegex.test(String(newFamily.plantId)))
      ? newFamily.plantId
      : (plants[0]?.id && uuidRegex.test(String(plants[0].id)) ? plants[0].id : null);
    const payload = { ...newFamily, plantId: resolvedPlantId };

    try {
      if (typeof addProductFamily === "function") {
        await addProductFamily(payload);
      } else {
        await masterDataService.createProductFamily(payload);
      }
      addToast(`Product family "${newFamily.name}" registered in database!`, "success");
      await fetchFamilies();
    } catch (err) {
      console.warn("Add family error:", err);
      addToast(`Failed to register product family: ${err.message}`, "error");
    }
    setIsModalOpen(false);

    setNewFamily({
      code: "",
      name: "",
      category: "Finished Goods",
      description: "",
      plantId: plants[0]?.id || activePlantId || "",
      allergenRisk: "None",
      standardMargin: "",
      effectiveFrom: new Date().toISOString().substring(0, 10),
      effectiveTo: "2030-12-31"
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingFamily.name.trim()) {
      addToast("Please provide family description.", "warning");
      return;
    }

    const targetId = editingFamily.familyId || editingFamily.id || editingFamily.code;
    try {
      const updatedRes = await masterDataService.updateProductFamily(targetId, editingFamily);
      const updated = updatedRes?.data !== undefined ? updatedRes.data : updatedRes;
      addToast(`Product family "${editingFamily.name}" updated in database!`, "success");
      if (updated && typeof updateProductFamily === "function") {
        updateProductFamily(targetId, updated);
      }
      await fetchFamilies();
    } catch (err) {
      console.warn("Update family error:", err);
      if (typeof updateProductFamily === "function") updateProductFamily(targetId, editingFamily);
    }
    setEditingFamily(null);
  };

  const handleDelete = async (familyId, name) => {
    if (window.confirm(`Are you sure you want to delete Product Family "${name}"?`)) {
      try {
        await masterDataService.deleteProductFamily(familyId);
        if (typeof deleteProductFamily === "function") deleteProductFamily(familyId);
        addToast(`Product family "${name}" deleted from database.`, "info");
        await fetchFamilies();
      } catch (err) {
        console.warn("Delete family error:", err);
        if (typeof deleteProductFamily === "function") deleteProductFamily(familyId);
        addToast(`Product family "${name}" deleted.`, "info");
      }
      if (viewingFamily && (viewingFamily.familyId === familyId || viewingFamily.id === familyId || viewingFamily.code === familyId)) {
        setViewingFamily(null);
      }
      if (editingFamily && (editingFamily.familyId === familyId || editingFamily.id === familyId || editingFamily.code === familyId)) {
        setEditingFamily(null);
      }
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Product Families
            </h1>
            <Badge variant="cyan">{productFamilies.length} FAMILIES CONFIGURED</Badge>
          </div>
          <div style={{ marginTop: "7px", color: "var(--text-secondary)", fontSize: "12px" }}>Maintain family-to-plant relationships and review the items assigned to each product group.</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          <Button variant="primary" icon={Plus} onClick={handleOpenAddModal} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Product Group
          </Button>
        </div>
      </div>

      {loadError && <div role="status" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" }}><AlertTriangle size={15} /><span>{loadError}</span></div>}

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
          title="Active Families"
          value={productFamilies.filter((f) => f.status === "Active").length.toString()}
          unit=""
          icon={Boxes}
          colorVariant="emerald"
        />
        <StatCard
          title="Associated SKUs"
          value={totalSKUs.toString()}
          unit=""
          icon={Tag}
          colorVariant="cyan"
        />
        <StatCard
          title="Target Gross Margin"
          value={
            productFamilies.length > 0
              ? `${(
                  productFamilies.reduce((acc, f) => {
                    const num = parseFloat(String(f.targetMargin || "0").replace(/[^0-9.]/g, ""));
                    return acc + (Number.isNaN(num) ? 0 : num);
                  }, 0) / productFamilies.length
                ).toFixed(1)}%`
              : NO_DATA_LABEL
          }
          unit=""
          icon={Percent}
          colorVariant="amber"
        />

      </div>

      {/* Main Table Card */}
      <Card
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid var(--border-subtle)",
          borderRadius: "14px",
          overflow: "hidden"
        }}
      >
        {/* Controls Bar */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            backgroundColor: "var(--bg-card-subtle)"
          }}
        >
          <div style={{ position: "relative", minWidth: "240px", flex: 1 }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }}
            />
            <input
              type="text"
              placeholder="Search product family by name, code or allergen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{
                paddingLeft: "36px",
                backgroundColor: "#FFFFFF",
                fontSize: "12px",
                width: "100%"
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <select
              value={plantFilter}
              onChange={(e) => setPlantFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Plants</option>
              {plants.map((p) => (
                <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Group Code</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Product Group &amp; Description</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Linked SKUs</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Allergen Risk</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Target Margin</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>Loading product families...</td></tr>
              ) : filteredFamilies.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No product families found matching filters.
                  </td>
                </tr>
              ) : (
                filteredFamilies.map((f) => {
                  const fid = f.familyId || f.id;
                  const linkedCount =
                    typeof f.skusCount === "number"
                      ? f.skusCount
                      : skus.filter((s) => s.familyId === fid || s.family === f.name).length;
                  const plant = f.plantId
                    ? plants.find((p) => p.id === f.plantId || p.code === f.plantId || p.name === f.plantId)
                    : null;
                  const plantName = !f.plantId
                    ? "Unassigned"
                    : plant
                      ? formatSiteLabel(plant.name, plant.code)
                      : String(f.plantId);
                  return (
                    <tr key={fid || f.code} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                        {f.code}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{f.name}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "4px" }}>
                          <Badge variant="cyan">{f.category || "Finished Goods"}</Badge>
                          {f.description && <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{f.description}</span>}
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <Building2 size={12} color="#C89547" />
                          <span>{plantName}</span>
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant="cyan">{linkedCount} Master SKUs</Badge>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        {f.allergenRisk && f.allergenRisk !== "None" ? (
                          <Badge variant="amber">{f.allergenRisk}</Badge>
                        ) : (
                          <Badge variant="emerald">None (Safe)</Badge>
                        )}
                      </td>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#D97706" }}>
                        {f.standardMargin || "—"}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <button
                          onClick={() => toggleProductFamilyStatus(fid)}
                          style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                          title="Click to toggle status"
                        >
                          <Badge variant={f.status === "Active" ? "emerald" : "gray"}>{f.status}</Badge>
                        </button>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <button
                            onClick={() => setViewingFamily({ ...f, familyId: fid, id: fid })}
                            title="View Product Family Details"
                            style={{
                              width: "30px",
                              height: "30px",
                              borderRadius: "6px",
                              backgroundColor: "var(--bg-card-subtle)",
                              color: "var(--text-primary)",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center"
                            }}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={() => setEditingFamily({ ...f, familyId: fid, id: fid })}
                            title="Edit Product Family"
                            style={{
                              width: "30px",
                              height: "30px",
                              borderRadius: "6px",
                              backgroundColor: "var(--bg-card-subtle)",
                              color: "var(--text-primary)",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center"
                            }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(fid, f.name)}
                            title="Delete Product Family"
                            style={{
                              width: "30px",
                              height: "30px",
                              borderRadius: "6px",
                              backgroundColor: "var(--bg-card-subtle)",
                              color: "#EF4444",
                              border: "1px solid var(--border-subtle)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center"
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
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

      {/* ADD FAMILY MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Boxes size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add New Product Group
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Family Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. FAM-05"
                    value={newFamily.code}
                    onChange={(e) => setNewFamily({ ...newFamily, code: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Family Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Premium Ground Meat Products"
                    value={newFamily.name}
                    onChange={(e) => setNewFamily({ ...newFamily, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Plant Facility *</label>
                  <select
                    value={newFamily.plantId}
                    onChange={(e) => setNewFamily({ ...newFamily, plantId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Category / Classification *</label>
                  <input
                    type="text"
                    required
                    list="family-category-suggestions"
                    placeholder="e.g. Finished Goods or Processed Foods"
                    value={newFamily.category}
                    onChange={(e) => setNewFamily({ ...newFamily, category: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  <datalist id="family-category-suggestions">
                    <option value="Finished Goods" />
                    <option value="Raw Ingredients" />
                    <option value="Packaging" />
                    <option value="Processed Foods" />
                    <option value="Dairy & Frozen" />
                    <option value="Bakery & Snacks" />
                    <option value="Work-In-Progress" />
                  </datalist>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Gross Margin</label>
                  <input
                    type="text"
                    placeholder="e.g. 58.0%"
                    value={newFamily.standardMargin}
                    onChange={(e) => setNewFamily({ ...newFamily, standardMargin: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Allergen Risk Profile</label>
                  <input
                    type="text"
                    placeholder="e.g. None or Ginger Extract"
                    value={newFamily.allergenRisk}
                    onChange={(e) => setNewFamily({ ...newFamily, allergenRisk: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Description / Scope</label>
                <textarea
                  rows={2}
                  placeholder="Technical description of this product line..."
                  value={newFamily.description}
                  onChange={(e) => setNewFamily({ ...newFamily, description: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Effective From</label>
                  <input
                    type="date"
                    value={newFamily.effectiveFrom}
                    onChange={(e) => setNewFamily({ ...newFamily, effectiveFrom: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Effective To</label>
                  <input
                    type="date"
                    value={newFamily.effectiveTo}
                    onChange={(e) => setNewFamily({ ...newFamily, effectiveTo: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Product Group
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT FAMILY MODAL */}
      {editingFamily && (
        <div className="modal-backdrop" onClick={() => setEditingFamily(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Product Group — {editingFamily.code}
                </h2>
              </div>
              <button onClick={() => setEditingFamily(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Family Code *</label>
                  <input
                    type="text"
                    required
                    value={editingFamily.code}
                    onChange={(e) => setEditingFamily({ ...editingFamily, code: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Family Name *</label>
                  <input
                    type="text"
                    required
                    value={editingFamily.name}
                    onChange={(e) => setEditingFamily({ ...editingFamily, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Plant Facility</label>
                  <select
                    value={editingFamily.plantId}
                    onChange={(e) => setEditingFamily({ ...editingFamily, plantId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Category / Classification *</label>
                  <input
                    type="text"
                    required
                    list="family-category-suggestions"
                    value={editingFamily.category || "Finished Goods"}
                    onChange={(e) => setEditingFamily({ ...editingFamily, category: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Gross Margin</label>
                  <input
                    type="text"
                    value={editingFamily.standardMargin}
                    onChange={(e) => setEditingFamily({ ...editingFamily, standardMargin: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Allergen Risk Profile</label>
                  <input
                    type="text"
                    value={editingFamily.allergenRisk}
                    onChange={(e) => setEditingFamily({ ...editingFamily, allergenRisk: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Description / Scope</label>
                <textarea
                  rows={2}
                  value={editingFamily.description || ""}
                  onChange={(e) => setEditingFamily({ ...editingFamily, description: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingFamily(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Product Group
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW PRODUCT FAMILY DETAILS MODAL */}
      {viewingFamily && (
        <div className="modal-backdrop" onClick={() => setViewingFamily(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Eye size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Product Family Details
                </h2>
              </div>
              <button onClick={() => setViewingFamily(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "12px", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Family Code</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)", marginTop: "4px" }}>
                    {viewingFamily.code || viewingFamily.familyId}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingFamily.status === "Active" ? "emerald" : "gray"}>{viewingFamily.status || "Active"}</Badge>
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Family Name</div>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>
                  {viewingFamily.name}
                </div>
                {viewingFamily.description && (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px", lineHeight: 1.4 }}>
                    {viewingFamily.description}
                  </div>
                )}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant Facility</div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-secondary)", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Building2 size={13} color="#C89547" />
                    <span>
                      {!viewingFamily.plantId
                        ? "Unassigned"
                        : (() => {
                            const p = plants.find((pl) => pl.id === viewingFamily.plantId || pl.code === viewingFamily.plantId || pl.name === viewingFamily.plantId);
                            return p ? formatSiteLabel(p.name, p.code) : String(viewingFamily.plantId);
                          })()}
                    </span>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Linked SKUs</div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant="cyan">
                      {typeof viewingFamily.skusCount === "number"
                        ? viewingFamily.skusCount
                        : skus.filter((s) => s.familyId === viewingFamily.familyId || s.family === viewingFamily.name).length} Master SKUs
                    </Badge>
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Allergen Risk Profile</div>
                  <div style={{ marginTop: "4px" }}>
                    {viewingFamily.allergenRisk && viewingFamily.allergenRisk !== "None" ? (
                      <Badge variant="amber">{viewingFamily.allergenRisk}</Badge>
                    ) : (
                      <Badge variant="emerald">None (Safe)</Badge>
                    )}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Target Gross Margin</div>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "#D97706", fontFamily: "var(--font-mono)", marginTop: "4px" }}>
                    {viewingFamily.standardMargin || "—"}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" , flexWrap: "wrap" }}>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => handleDelete(viewingFamily.familyId, viewingFamily.name)}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingFamily({ ...viewingFamily });
                      setViewingFamily(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button variant="secondary" onClick={() => setViewingFamily(null)} style={{ fontSize: "12px", padding: "6px 12px" }}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
