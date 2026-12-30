import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Scale,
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
  Cpu,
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
import {
  getQuickCreateTargetContext,
  completeQuickCreateAndReturn,
  cancelQuickCreateAndReturn,
} from "../../../utils/quickCreateNav";

export function UOMPage() {
  const { uoms = [], setUoms, addUOM, updateUOM, toggleUOMStatus, deleteUOM } = useMasterData();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [quickCreateCtx, setQuickCreateCtx] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const fetchUoms = React.useCallback(async () => {
    try {
      const res = await masterDataService.getUoms();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && data.length > 0 && typeof setUoms === "function") {
        setUoms(data);
      }
      setLoadError("");
    } catch (err) {
      console.warn("UOMs load:", err.message);
      setLoadError("Live unit-of-measure data could not be loaded. Showing available UOM records.");
    } finally {
      setLoading(false);
    }
  }, [setUoms]);

  useEffect(() => {
    fetchUoms();
    const qc = getQuickCreateTargetContext(location, ["/master-data/uom"]);
    if (qc) {
      setQuickCreateCtx(qc);
      setIsModalOpen(true);
    }
  }, []); // Run on mount only

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUOM, setEditingUOM] = useState(null);
  const [viewingUOM, setViewingUOM] = useState(null);

  const [newUOM, setNewUOM] = useState({
    uomCode: "",
    name: "",
    baseUom: "UNITS",
    conversionFactor: 1.0,
    type: "Packaging",
    effectiveFrom: new Date().toISOString().substring(0, 10),
    effectiveTo: "2030-12-31"
  });

  const filteredUOMs = useMemo(() => {
    return uoms.filter((u) => {
      const matchesType = typeFilter === "ALL" || u.type === typeFilter;
      const matchesStatus = statusFilter === "ALL" || u.status === statusFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (u.name || "").toLowerCase().includes(q) ||
        (u.uomCode || u.code || "").toLowerCase().includes(q) ||
        (u.type || "").toLowerCase().includes(q) ||
        (u.baseUom || "").toLowerCase().includes(q);

      return matchesType && matchesStatus && matchesSearch;
    });
  }, [uoms, typeFilter, statusFilter, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    const codeVal = (newUOM.uomCode || "").trim().toUpperCase();
    if (!codeVal || !newUOM.name.trim()) {
      addToast("Please provide Unit Code and Description.", "warning");
      return;
    }

    if (uoms.some((u) => (u.uomCode || u.code || "").toUpperCase() === codeVal)) {
      addToast(`Unit Code "${codeVal}" already exists in Master Data!`, "warning");
      return;
    }

    const payload = {
      ...newUOM,
      uomCode: codeVal,
      code: codeVal,
      conversionFactor: Number(newUOM.conversionFactor) || 1.0
    };

    try {
      setIsSubmitting(true);
      const res = await masterDataService.createUom(payload);
      const created = res?.data !== undefined ? res.data : res;
      addToast(`Unit "${codeVal}" registered in database!`, "success");
      await fetchUoms();
      setIsModalOpen(false);
      setNewUOM({
        uomCode: "",
        name: "",
        baseUom: "UNITS",
        conversionFactor: 1.0,
        type: "Packaging",
        effectiveFrom: new Date().toISOString().substring(0, 10),
        effectiveTo: "2030-12-31"
      });
      if (quickCreateCtx) {
        completeQuickCreateAndReturn(navigate, {
          id: created?.id || codeVal,
          code: codeVal,
          name: payload.name,
        });
      }
    } catch (err) {
      console.error("Add UOM error:", err);
      addToast(err?.data?.error?.message || err?.message || `Failed to register unit "${codeVal}".`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingUOM.name.trim()) {
      addToast("Please provide description.", "warning");
      return;
    }

    const targetId = editingUOM.uomId || editingUOM.id || editingUOM.code || editingUOM.uomCode;
    const payload = {
      ...editingUOM,
      uomCode: (editingUOM.uomCode || editingUOM.code || "").toUpperCase(),
      code: (editingUOM.uomCode || editingUOM.code || "").toUpperCase(),
      conversionFactor: Number(editingUOM.conversionFactor || editingUOM.factor) || 1.0
    };

    try {
      await masterDataService.updateUom(targetId, payload);
      addToast(`UOM "${payload.uomCode}" updated in database!`, "success");
      await fetchUoms();
      setEditingUOM(null);
    } catch (err) {
      console.error("Update UOM error:", err);
      addToast(err?.data?.error?.message || err?.message || `Failed to update unit "${payload.uomCode}".`, "error");
    }
  };

  const handleDelete = async (uomId, code) => {
    if (window.confirm(`Are you sure you want to delete UOM "${code}"?`)) {
      const targetId = uomId || code;
      try {
        await masterDataService.deleteUom(targetId);
        addToast(`UOM "${code}" deleted from database.`, "info");
        await fetchUoms();
      } catch (err) {
        console.error("Delete UOM error:", err);
        addToast(err?.data?.error?.message || err?.message || `Failed to delete unit "${code}".`, "error");
      }
      if (viewingUOM && (viewingUOM.uomId === uomId || viewingUOM.id === uomId || viewingUOM.uomCode === code || viewingUOM.code === code)) {
        setViewingUOM(null);
      }
      if (editingUOM && (editingUOM.uomId === uomId || editingUOM.id === uomId || editingUOM.uomCode === code || editingUOM.code === code)) {
        setEditingUOM(null);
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
              Units of Measure
            </h1>
            <Badge variant="cyan">{uoms.length} UOMS CONFIGURED</Badge>
          </div>
          <div style={{ marginTop: "7px", color: "var(--text-secondary)", fontSize: "12px" }}>Manage base units, conversion factors and packaging classifications used by item master data.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add UOM Factor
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
          title="Active UOMs"
          value={uoms.filter((u) => u.status === "Active").length.toString()}
          unit=""
          icon={Scale}
          colorVariant="emerald"
        />
        <StatCard
          title="Packaging Types"
          value={uoms.filter((u) => u.type === "Packaging").length.toString()}
          unit=""
          icon={Layers}
          colorVariant="cyan"
        />
        <StatCard
          title="Volume & Mass"
          value={uoms.filter((u) => u.type?.includes("Measure")).length.toString()}
          unit=""
          icon={Cpu}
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
              placeholder="Search UOM code, conversion multiplier or type..."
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
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Categories</option>
              <option value="Packaging">Packaging</option>
              <option value="Discrete Unit">Discrete Unit</option>
              <option value="Liquid Measure">Liquid Measure</option>
              <option value="Mass Measure">Mass Measure</option>
              <option value="Logistics">Logistics</option>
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
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Unit</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Unit Name</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Category</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Base Unit</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Conversion Factor</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>Loading units of measure...</td></tr>
              ) : filteredUOMs.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No UOM records found matching filters.
                  </td>
                </tr>
              ) : (
                filteredUOMs.map((u) => {
                  const uomCode = u.uomCode || u.code;
                  const factor = u.conversionFactor || u.factor || 1.0;
                  return (
                    <tr key={u.uomId || u.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                        {uomCode}
                      </td>
                      <td style={{ padding: "12px 16px", fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>
                        {u.name}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant="cyan">{u.type}</Badge>
                      </td>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-secondary)" }}>
                        1 {uomCode} = {factor} {u.baseUom || u.baseUnit || "Units"}
                      </td>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#D97706" }}>
                        × {factor.toFixed(1)}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <button
                          onClick={() => toggleUOMStatus(u.uomId || u.id)}
                          style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                          title="Toggle Status"
                        >
                          <Badge variant={u.status === "Active" ? "emerald" : "gray"}>{u.status || "Active"}</Badge>
                        </button>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <button
                            onClick={() => setViewingUOM({ ...u })}
                            title="View UOM Details"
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
                            onClick={() => setEditingUOM({ ...u })}
                            title="Edit UOM"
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
                            onClick={() => handleDelete(u.uomId || u.id, uomCode)}
                            title="Delete UOM"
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

      {/* ADD UOM MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Scale size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add UOM & Conversion Factor
                </h2>
              </div>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  if (quickCreateCtx) cancelQuickCreateAndReturn(navigate);
                }}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {quickCreateCtx && (
                <div style={{ padding: "8px 12px", borderRadius: "8px", backgroundColor: "rgba(200, 149, 71, 0.1)", border: "1px solid rgba(200, 149, 71, 0.3)", fontSize: "12px", color: "#8C5B23", fontWeight: 600 }}>
                  Quick Create Mode: After saving, you will return directly to your previous form with this Unit selected.
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Unit *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CASE-24"
                    value={newUOM.uomCode}
                    onChange={(e) => setNewUOM({ ...newUOM, uomCode: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Category</label>
                  <select
                    value={newUOM.type}
                    onChange={(e) => setNewUOM({ ...newUOM, type: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Packaging">Packaging</option>
                    <option value="Discrete Unit">Discrete Unit</option>
                    <option value="Liquid Measure">Liquid Measure</option>
                    <option value="Mass Measure">Mass Measure</option>
                    <option value="Logistics">Logistics</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">UOM Description / Label *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Case of 24 Units"
                  value={newUOM.name}
                  onChange={(e) => setNewUOM({ ...newUOM, name: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Base Unit Reference</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. UNITS or ML"
                    value={newUOM.baseUom}
                    onChange={(e) => setNewUOM({ ...newUOM, baseUom: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Conversion Multiplier *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    value={newUOM.conversionFactor}
                    onChange={(e) => setNewUOM({ ...newUOM, conversionFactor: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button
                  variant="secondary"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setIsModalOpen(false);
                    if (quickCreateCtx) cancelQuickCreateAndReturn(navigate);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Save Unit"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT UOM MODAL */}
      {editingUOM && (
        <div className="modal-backdrop" onClick={() => setEditingUOM(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit UOM — {editingUOM.uomCode || editingUOM.code}
                </h2>
              </div>
              <button onClick={() => setEditingUOM(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Unit *</label>
                  <input
                    type="text"
                    required
                    value={editingUOM.uomCode || editingUOM.code}
                    onChange={(e) => setEditingUOM({ ...editingUOM, uomCode: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Category</label>
                  <select
                    value={editingUOM.type}
                    onChange={(e) => setEditingUOM({ ...editingUOM, type: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Packaging">Packaging</option>
                    <option value="Discrete Unit">Discrete Unit</option>
                    <option value="Liquid Measure">Liquid Measure</option>
                    <option value="Mass Measure">Mass Measure</option>
                    <option value="Logistics">Logistics</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">UOM Description *</label>
                <input
                  type="text"
                  required
                  value={editingUOM.name}
                  onChange={(e) => setEditingUOM({ ...editingUOM, name: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Base Unit Reference</label>
                  <input
                    type="text"
                    value={editingUOM.baseUom || editingUOM.baseUnit || "UNITS"}
                    onChange={(e) => setEditingUOM({ ...editingUOM, baseUom: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Conversion Multiplier *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editingUOM.conversionFactor || editingUOM.factor || 1.0}
                    onChange={(e) => setEditingUOM({ ...editingUOM, conversionFactor: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingUOM(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update UOM Factor
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingUOM && (
        <div className="modal-backdrop" onClick={() => setViewingUOM(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "520px", padding: 0, overflow: "hidden", borderRadius: "12px" }}
          >
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid var(--border-subtle)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                backgroundColor: "var(--bg-card-subtle)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "8px",
                    backgroundColor: "rgba(200, 149, 71, 0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#C89547"
                  }}
                >
                  <Eye size={16} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--text-primary)" }}>
                    UOM Conversion Details
                  </h3>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Unit of Measure Master Specification
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingUOM(null)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingBottom: "12px",
                  borderBottom: "1px solid var(--border-subtle)"
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    UOM Code
                  </div>
                  <div
                    style={{
                      fontSize: "18px",
                      fontWeight: 800,
                      color: "#8C5B23",
                      fontFamily: "var(--font-mono)",
                      marginTop: "4px"
                    }}
                  >
                    {viewingUOM.code || viewingUOM.uomCode || viewingUOM.uomId}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Status
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingUOM.status === "Active" ? "emerald" : "gray"}>
                      {viewingUOM.status || "Active"}
                    </Badge>
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  UOM Description / Name
                </div>
                <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                  {viewingUOM.name || viewingUOM.description || viewingUOM.uomDescription || "Standard Unit"}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Classification
                  </div>
                  <div style={{ marginTop: "6px" }}>
                    <Badge variant="cyan">
                      {viewingUOM.category || viewingUOM.type || viewingUOM.classification || "Packaging"}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Multiplier Factor
                  </div>
                  <div
                    style={{
                      fontSize: "15px",
                      fontWeight: 800,
                      color: "#D97706",
                      fontFamily: "var(--font-mono)",
                      marginTop: "4px"
                    }}
                  >
                    × {Number(viewingUOM.conversionFactor || viewingUOM.factor || 1.0).toFixed(1)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "var(--bg-card-subtle)",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle)"
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Base Unit Conversion Equation
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "var(--text-primary)",
                    fontFamily: "var(--font-mono)",
                    marginTop: "4px"
                  }}
                >
                  1 {viewingUOM.code || viewingUOM.uomCode} = {Number(viewingUOM.conversionFactor || viewingUOM.factor || 1.0).toFixed(1)} {viewingUOM.baseUom || viewingUOM.baseUnit || "EA"}
                </div>
              </div>

              {viewingUOM.id && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                  PostgreSQL Record ID: {viewingUOM.id}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                  marginTop: "6px",
                  borderTop: "1px solid var(--border-subtle)",
                  paddingTop: "14px"
                }}
              >
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    handleDelete(viewingUOM.uomId || viewingUOM.id, viewingUOM.code || viewingUOM.uomCode);
                    setViewingUOM(null);
                  }}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingUOM({ ...viewingUOM });
                      setViewingUOM(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setViewingUOM(null)}
                    style={{ fontSize: "12px", padding: "6px 12px" }}
                  >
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
