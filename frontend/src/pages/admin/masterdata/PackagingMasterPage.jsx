import React, { useState, useMemo, useEffect } from "react";
import {
  Package,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  Eye,
  Layers,
  Truck,
  DollarSign,
  ShieldCheck,
  Boxes,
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

export function PackagingMasterPage() {
  const { packConfigs = [], setPackConfigs, addPackConfig, updatePackConfig, deletePackConfig, skus = [] } = useMasterData();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const fetchPackConfigs = React.useCallback(async () => {
    try {
      const res = await masterDataService.getPackConfigs();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setPackConfigs === "function") {
        setPackConfigs(data);
      }
      setLoadError("");
    } catch (err) {
      console.warn("Pack configs load:", err.message);
      setLoadError("Live packaging configuration data could not be loaded. Showing available records.");
    } finally {
      setLoading(false);
    }
  }, [setPackConfigs]);

  useEffect(() => {
    fetchPackConfigs();
  }, []); // Run on mount only

  const [searchQuery, setSearchQuery] = useState("");
  const [skuFilter, setSkuFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState(null);
  const [viewingPkg, setViewingPkg] = useState(null);

  const finishedSkus = useMemo(() => {
    if (!Array.isArray(skus) || skus.length === 0) return [];
    const filtered = skus.filter((s) => {
      const cat = (s.category || s.itemType || s.type || "").toLowerCase();
      return (
        cat.includes("finish") ||
        cat.includes("meat") ||
        cat.includes("good") ||
        cat.includes("product") ||
        cat === "finished_goods"
      );
    });
    return filtered.length > 0 ? filtered : skus;
  }, [skus]);

  const [newPkg, setNewPkg] = useState({
    packCode: "",
    skuId: finishedSkus[0]?.skuId || finishedSkus[0]?.id || "SKU-001",
    unitsPerPack: 24,
    packType: "Corrugated Tray & Shrink Wrap",
    packagingUom: "CASE-24",
    caseConfiguration: "4x6 Units (24 Count)",
    palletConfiguration: "60 Cases / 1,440 Units per Pallet",
    tareWeightKg: 12.5
  });

  React.useEffect(() => {
    if (finishedSkus.length > 0 && (!newPkg.skuId || !finishedSkus.some(s => (s.skuId || s.id) === newPkg.skuId))) {
      setNewPkg(prev => ({ ...prev, skuId: finishedSkus[0].skuId || finishedSkus[0].id }));
    }
  }, [finishedSkus]);

  const filteredPkg = useMemo(() => {
    return packConfigs.filter((p) => {
      const matchesSku = skuFilter === "ALL" || p.skuId === skuFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (p.packCode || "").toLowerCase().includes(q) ||
        (p.skuName || "").toLowerCase().includes(q) ||
        (p.skuCode || "").toLowerCase().includes(q) ||
        (p.packType || "").toLowerCase().includes(q);

      return matchesSku && matchesSearch;
    });
  }, [packConfigs, skuFilter, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const selSku = skus.find((s) => (s.skuId || s.id) === newPkg.skuId);
    if (!selSku) {
      addToast("Please select a valid SKU.", "warning");
      return;
    }

    const payload = {
      ...newPkg,
      skuCode: selSku.skuCode || selSku.code,
      skuName: selSku.name,
      unitsPerPack: Number(newPkg.unitsPerPack) || 24,
      tareWeightKg: Number(newPkg.tareWeightKg) || 12.0
    };

    try {
      await masterDataService.createPackConfig(payload);
      addToast(`Pack configuration "${payload.packCode}" created!`, "success");
      await fetchPackConfigs();
    } catch (err) {
      console.warn("Add pack config error:", err);
      addPackConfig(payload);
    }

    setIsModalOpen(false);
    setNewPkg({
      packCode: "",
      skuId: finishedSkus[0]?.skuId || finishedSkus[0]?.id || "SKU-001",
      unitsPerPack: 24,
      packType: "Corrugated Tray & Shrink Wrap",
      packagingUom: "CASE-24",
      caseConfiguration: "4x6 Units (24 Count)",
      palletConfiguration: "60 Cases / 1,440 Units per Pallet",
      tareWeightKg: 12.5
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const selSku = skus.find((s) => (s.skuId || s.id) === editingPkg.skuId);
    const targetId = editingPkg.packConfigId || editingPkg.id || editingPkg.packCode || editingPkg.code;
    const payload = {
      ...editingPkg,
      skuCode: selSku ? (selSku.skuCode || selSku.code) : editingPkg.skuCode,
      skuName: selSku ? selSku.name : editingPkg.skuName,
      unitsPerPack: Number(editingPkg.unitsPerPack) || 24
    };

    try {
      await masterDataService.updatePackConfig(targetId, payload);
      addToast(`Pack Configuration "${editingPkg.packCode}" updated successfully!`, "success");
      await fetchPackConfigs();
    } catch (err) {
      console.warn("Update pack config error:", err);
      updatePackConfig(targetId, payload);
    }
    setEditingPkg(null);
  };

  const handleDelete = async (packConfigId, code) => {
    if (window.confirm(`Are you sure you want to delete Pack Configuration "${code}"?`)) {
      const targetId = packConfigId || code;
      try {
        await masterDataService.deletePackConfig(targetId);
        if (typeof deletePackConfig === "function") deletePackConfig(targetId);
        addToast(`Pack Configuration "${code}" deleted.`, "info");
        await fetchPackConfigs();
      } catch (err) {
        console.warn("Delete pack config error:", err);
        if (typeof deletePackConfig === "function") deletePackConfig(targetId);
        addToast(`Pack Configuration "${code}" deleted.`, "info");
      }
      if (viewingPkg && (viewingPkg.packConfigId === packConfigId || viewingPkg.id === packConfigId || viewingPkg.packCode === code || viewingPkg.code === code)) {
        setViewingPkg(null);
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
              Packaging Master
            </h1>
            <Badge variant="cyan">{packConfigs.length} PACK CONFIGURATIONS</Badge>
          </div>
          <div style={{ marginTop: "7px", color: "var(--text-secondary)", fontSize: "12px" }}>Maintain pack-to-SKU relationships, case configuration and pallet definitions for finished goods.</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Pack Config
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
          title="Active Pack Configurations"
          value={packConfigs.length.toString()}
          unit=""
          icon={Package}
          colorVariant="emerald"
        />
        <StatCard
          title="SKUs Covered"
          value={new Set(packConfigs.map((p) => p.skuId)).size.toString()}
          unit=""
          icon={Boxes}
          colorVariant="cyan"
        />
        <StatCard
          title="Pallet Multipliers"
          value={
            packConfigs.length > 0
              ? `${Math.round(
                  (packConfigs.filter(
                    (p) =>
                      Number(p.casesPerPallet) > 0 ||
                      Number(p.unitsPerPallet) > 0 ||
                      Boolean(p.palletConfig)
                  ).length /
                    packConfigs.length) *
                    100
                )}%`
              : "0%"
          }
          unit=""
          icon={Truck}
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
              placeholder="Search by pack code, SKU or box type..."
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
              value={skuFilter}
              onChange={(e) => setSkuFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Associated SKUs</option>
              {finishedSkus.map((s) => (
                <option key={s.skuId} value={s.skuId}>{s.skuCode} — {s.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Pack Code</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Finished Product</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Units Per Pack</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Packaging Type</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Pallet Config</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>Loading packaging configurations...</td></tr>
              ) : filteredPkg.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No pack configurations found matching filters.
                  </td>
                </tr>
              ) : (
                filteredPkg.map((p) => (
                  <tr key={p.packConfigId} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                      {p.packCode}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{p.skuName}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{p.skuCode}</div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {p.unitsPerPack} Units
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      <div>{p.packType}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{p.caseConfiguration}</div>
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "#6B5B4E" }}>
                      {p.palletConfiguration}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{p.status}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setViewingPkg({ ...p })}
                          title="View Pack Configuration Details"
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
                          onClick={() => setEditingPkg({ ...p })}
                          title="Edit Pack Configuration"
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
                          onClick={() => handleDelete(p.packConfigId || p.id, p.packCode || p.code)}
                          title="Delete Pack Configuration"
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD PACK CONFIG MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Package size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Pack Configuration
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Pack Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PCK-5001-24"
                    value={newPkg.packCode}
                    onChange={(e) => setNewPkg({ ...newPkg, packCode: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Finished Product *</label>
                  <select
                    value={newPkg.skuId}
                    onChange={(e) => setNewPkg({ ...newPkg, skuId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {finishedSkus.map((s) => (
                      <option key={s.skuId || s.id || s.code || s.skuCode} value={s.skuId || s.id}>
                        {s.skuCode || s.code || s.skuId || s.id} — {s.name || s.skuName || "Product"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Units Per Pack *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newPkg.unitsPerPack}
                    onChange={(e) => setNewPkg({ ...newPkg, unitsPerPack: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Packaging Type</label>
                  <input
                    type="text"
                    placeholder="e.g. Corrugated Tray & Shrink Wrap"
                    value={newPkg.packType}
                    onChange={(e) => setNewPkg({ ...newPkg, packType: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Case Matrix Description</label>
                <input
                  type="text"
                  placeholder="e.g. 4x6 Units (24 Count)"
                  value={newPkg.caseConfiguration}
                  onChange={(e) => setNewPkg({ ...newPkg, caseConfiguration: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Pallet Configuration</label>
                <input
                  type="text"
                  placeholder="e.g. 60 Cases / 1,440 Units per Pallet"
                  value={newPkg.palletConfiguration}
                  onChange={(e) => setNewPkg({ ...newPkg, palletConfiguration: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Configuration
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PACK CONFIG MODAL */}
      {editingPkg && (
        <div className="modal-backdrop" onClick={() => setEditingPkg(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Pack Configuration — {editingPkg.packCode}
                </h2>
              </div>
              <button onClick={() => setEditingPkg(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Pack Code *</label>
                  <input
                    type="text"
                    required
                    value={editingPkg.packCode}
                    onChange={(e) => setEditingPkg({ ...editingPkg, packCode: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Units Per Pack *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingPkg.unitsPerPack}
                    onChange={(e) => setEditingPkg({ ...editingPkg, unitsPerPack: Number(e.target.value) })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Packaging Type</label>
                <input
                  type="text"
                  value={editingPkg.packType}
                  onChange={(e) => setEditingPkg({ ...editingPkg, packType: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Pallet Configuration</label>
                <input
                  type="text"
                  value={editingPkg.palletConfiguration}
                  onChange={(e) => setEditingPkg({ ...editingPkg, palletConfiguration: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingPkg(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Configuration
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingPkg && (
        <div className="modal-backdrop" onClick={() => setViewingPkg(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "560px", padding: 0, overflow: "hidden", borderRadius: "12px" }}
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
                    Pack Configuration Details
                  </h3>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Packaging Specification & Pallet Multipliers
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingPkg(null)}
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
                    Pack Code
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
                    {viewingPkg.packCode || viewingPkg.code}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Status
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingPkg.status === "Active" ? "emerald" : "gray"}>
                      {viewingPkg.status || "Active"}
                    </Badge>
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Associated Master SKU
                </div>
                <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                  {viewingPkg.skuName || "Finished Good SKU"}
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", marginTop: "2px" }}>
                  SKU Code: {viewingPkg.skuCode || "SKU-5001"}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Units / Pack
                  </div>
                  <div
                    style={{
                      fontSize: "15px",
                      fontWeight: 800,
                      color: "var(--text-primary)",
                      fontFamily: "var(--font-mono)",
                      marginTop: "4px"
                    }}
                  >
                    {viewingPkg.unitsPerPack || 24} Units
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Packaging UOM
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant="cyan">{viewingPkg.packagingUom || "CASE-24"}</Badge>
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Pack Format Type
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingPkg.packType || "Corrugated Tray & Shrink Wrap"}
                  </div>
                  {viewingPkg.caseConfiguration && (
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                      {viewingPkg.caseConfiguration}
                    </div>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Tare Weight
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#D97706", fontFamily: "var(--font-mono)", marginTop: "4px" }}>
                    {viewingPkg.tareWeightKg || 12.5} kg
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
                  Pallet Configuration & Multipliers
                </div>
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 700,
                    color: "var(--text-primary)",
                    marginTop: "4px"
                  }}
                >
                  {viewingPkg.palletConfiguration || "60 Cases / 1,440 Units per Pallet"}
                </div>
                {viewingPkg.palletCount && (
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Pallet Layer Count: {viewingPkg.palletCount} Cases per Pallet
                  </div>
                )}
              </div>

              {viewingPkg.id && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                  PostgreSQL Record ID: {viewingPkg.id}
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
                    handleDelete(viewingPkg.packConfigId || viewingPkg.id, viewingPkg.packCode || viewingPkg.code);
                    setViewingPkg(null);
                  }}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingPkg({ ...viewingPkg });
                      setViewingPkg(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setViewingPkg(null)}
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
