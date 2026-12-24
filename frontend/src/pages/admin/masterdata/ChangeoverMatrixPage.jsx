import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Clock,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  Eye,
  ArrowRight,
  Shuffle,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Boxes,
  Database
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
import { startQuickCreate, consumeQuickCreateResume } from "../../../utils/quickCreateNav";

export function ChangeoverMatrixPage() {
  const { changeoverMatrix = [], setChangeoverMatrix, addChangeoverRule, updateChangeoverRule, deleteChangeoverRule, skus = [], setSkus, productFamilies = [] } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(false);

  const fetchLiveChangeover = async () => {
    setLoading(true);
    localStorage.removeItem("mx_master_changeover");
    try {
      const res = await masterDataService.getChangeoverRules();
      const data = res?.data?.data !== undefined ? res.data.data : (res?.data !== undefined ? res.data : res);
      if (Array.isArray(data) && typeof setChangeoverMatrix === "function") {
        setChangeoverMatrix(data);
      }
    } catch (err) {
      console.warn("Changeover database live load:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [viewingRule, setViewingRule] = useState(null);

  const finishedSkus = useMemo(() => {
    if (!Array.isArray(skus) || skus.length === 0) return [];
    const filtered = skus.filter((s) => {
      const cat = (s.category || s.itemType || s.type || "").toLowerCase();
      return (
        cat.includes("finish") ||
        cat.includes("bev") ||
        cat.includes("good") ||
        cat.includes("product") ||
        cat === "finished_goods"
      );
    });
    return filtered.length > 0 ? filtered : skus;
  }, [skus]);

  const [newRule, setNewRule] = useState({
    fromSkuId: finishedSkus[0]?.skuId || finishedSkus[0]?.id || "",
    toSkuId: finishedSkus[1]?.skuId || finishedSkus[1]?.id || "",
    changeoverDurationMin: 35,
    sanitationClass: "Class B - Warm Water Flush & Sanitizer Rinse",
    allergenCleaningRequired: false,
    notes: ""
  });

  // Live fetch from PostgreSQL database on mount + resume Quick-Create state
  useEffect(() => {
    fetchLiveChangeover();
    masterDataService.getSkus().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setSkus === "function") setSkus(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result?.id) {
        if (resume.targetField === "fromSkuId") restored.fromSkuId = resume.result.id;
        if (resume.targetField === "toSkuId") restored.toSkuId = resume.result.id;
      }
      setNewRule((prev) => ({ ...prev, ...restored }));
      setIsModalOpen(true);
    }
  }, []);

  React.useEffect(() => {
    if (finishedSkus.length > 0) {
      setNewRule((prev) => ({
        ...prev,
        fromSkuId: prev.fromSkuId || finishedSkus[0].skuId || finishedSkus[0].id,
        toSkuId: prev.toSkuId || (finishedSkus[1] || finishedSkus[0]).skuId || (finishedSkus[1] || finishedSkus[0]).id,
      }));
    }
  }, [finishedSkus]);

  const filteredMatrix = useMemo(() => {
    return changeoverMatrix.filter((m) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        !q ||
        (m.fromSkuCode || "").toLowerCase().includes(q) ||
        (m.toSkuCode || "").toLowerCase().includes(q) ||
        (m.fromFamily || "").toLowerCase().includes(q) ||
        (m.toFamily || "").toLowerCase().includes(q) ||
        (m.sanitationClass || "").toLowerCase().includes(q) ||
        (m.notes || "").toLowerCase().includes(q)
      );
    });
  }, [changeoverMatrix, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const fromSku = skus.find((s) => (s.skuId || s.id || s.skuCode || s.sku_code) === newRule.fromSkuId);
    const toSku = skus.find((s) => (s.skuId || s.id || s.skuCode || s.sku_code) === newRule.toSkuId);

    const fromCode = fromSku ? (fromSku.skuCode || fromSku.sku_code || fromSku.code || fromSku.name) : (newRule.fromSkuId || "SKU-5001");
    const fromFam = fromSku ? (fromSku.family || fromSku.productFamily || fromSku.name || fromSku.category) : "Finished Goods";
    const toCode = toSku ? (toSku.skuCode || toSku.sku_code || toSku.code || toSku.name) : (newRule.toSkuId || "SKU-5002");
    const toFam = toSku ? (toSku.family || toSku.productFamily || toSku.name || toSku.category) : "Finished Goods";

    const rulePayload = {
      ...newRule,
      fromSkuCode: fromCode,
      fromFamily: fromFam,
      toSkuCode: toCode,
      toFamily: toFam,
      changeoverDurationMin: Number(newRule.changeoverDurationMin) || 0
    };

    try {
      await addChangeoverRule(rulePayload);
      await fetchLiveChangeover();
      addToast("Changeover standard rule saved to PostgreSQL database!", "success");
      setIsModalOpen(false);
      setNewRule({
        fromSkuId: finishedSkus[0]?.skuId || finishedSkus[0]?.id || "SKU-001",
        toSkuId: finishedSkus[1]?.skuId || finishedSkus[1]?.id || "SKU-002",
        changeoverDurationMin: 35,
        sanitationClass: "Class B - Warm Water Flush & Sanitizer Rinse",
        allergenCleaningRequired: false,
        notes: ""
      });
    } catch (err) {
      addToast(`Failed to save changeover rule: ${err.message}`, "error");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const fromSku = skus.find((s) => (s.skuId || s.id || s.skuCode || s.sku_code) === editingRule.fromSkuId);
    const toSku = skus.find((s) => (s.skuId || s.id || s.skuCode || s.sku_code) === editingRule.toSkuId);

    try {
      await updateChangeoverRule(editingRule.matrixId || editingRule.id, {
        ...editingRule,
        fromSkuCode: fromSku ? (fromSku.skuCode || fromSku.sku_code || fromSku.code || fromSku.name) : editingRule.fromSkuCode,
        fromFamily: fromSku ? (fromSku.family || fromSku.productFamily || fromSku.name || fromSku.category) : editingRule.fromFamily,
        toSkuCode: toSku ? (toSku.skuCode || toSku.sku_code || toSku.code || toSku.name) : editingRule.toSkuCode,
        toFamily: toSku ? (toSku.family || toSku.productFamily || toSku.name || toSku.category) : editingRule.toFamily,
        changeoverDurationMin: Number(editingRule.changeoverDurationMin) || 0
      });

      await fetchLiveChangeover();
      addToast("Changeover rule successfully updated in PostgreSQL database!", "success");
      setEditingRule(null);
    } catch (err) {
      addToast(`Failed to update changeover rule: ${err.message}`, "error");
    }
  };

  const handleDelete = async (matrixId) => {
    if (!matrixId) return;
    if (window.confirm("Are you sure you want to permanently delete this changeover rule from the PostgreSQL database?")) {
      try {
        await deleteChangeoverRule(matrixId);
        await fetchLiveChangeover();
        addToast("Changeover rule deleted from PostgreSQL database.", "success");
      } catch (err) {
        addToast(`Failed to delete changeover rule: ${err.message}`, "error");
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
              Setup & Cleaning Time
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Changeover Rule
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
          title="Active Switch Rules"
          value={changeoverMatrix.length.toString()}
          unit=""
          icon={Shuffle}
          colorVariant="emerald"
        />
        <StatCard
          title="Average Setup Time"
          value={changeoverMatrix.length > 0 ? `${Math.round(changeoverMatrix.reduce((sum, c) => sum + (Number(c.changeoverDurationMin) || 0), 0) / changeoverMatrix.length)} mins` : "0 mins"}
          unit=""
          icon={Clock}
          colorVariant="cyan"
        />
        <StatCard
          title="Allergen Risk Rules"
          value={changeoverMatrix.filter((c) => c.allergenCleaningRequired).length.toString()}
          unit=""
          icon={ShieldCheck}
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
          <div style={{ position: "relative", minWidth: "min(100%, 280px)", flex: 1 }}>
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
              placeholder="Search transition rule by SKU, family or cleaning protocol..."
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
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Previous SKU</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Next SKU Transition</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>SMED Standard Time</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Required Sanitation Class</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Allergen Risk</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatrix.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No changeover transition rules found.
                  </td>
                </tr>
              ) : (
                filteredMatrix.map((m) => (
                  <tr key={m.matrixId || m.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{m.fromSkuCode}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{m.fromFamily}</div>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <ArrowRight size={14} color="#C89547" />
                        <div>
                          <div style={{ fontWeight: 800, color: "#8C5B23", fontSize: "13px" }}>{m.toSkuCode}</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{m.toFamily}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: m.changeoverDurationMin === 0 ? "#059669" : "#D97706", fontSize: "13px" }}>
                      {m.changeoverDurationMin} mins
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {m.sanitationClass}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      {m.allergenCleaningRequired ? (
                        <Badge variant="amber">Mandatory Allergen CIP</Badge>
                      ) : (
                        <Badge variant="emerald">Standard</Badge>
                      )}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{m.status || "Active"}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setViewingRule({ ...m })}
                          title="View Transition Rule Details"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "#2563EB",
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
                          onClick={() => setEditingRule({ ...m })}
                          title="Edit Rule"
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
                          onClick={() => handleDelete(m.matrixId || m.id)}
                          title="Delete Rule"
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

      {/* ADD RULE MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Shuffle size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Changeover Transition Standard
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Previous SKU *</label>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_changeover",
                          targetField: "fromSkuId",
                          draft: newRule,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newRule.fromSkuId}
                    onChange={(e) => setNewRule({ ...newRule, fromSkuId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {finishedSkus.map((s) => (
                      <option key={s.skuId || s.id || s.code || s.skuCode} value={s.skuId || s.id}>
                        {s.skuCode || s.code || s.skuId || s.id} — {s.name || s.skuName || s.family || "Product"}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Next SKU *</label>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_changeover",
                          targetField: "toSkuId",
                          draft: newRule,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newRule.toSkuId}
                    onChange={(e) => setNewRule({ ...newRule, toSkuId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {finishedSkus.map((s) => (
                      <option key={s.skuId || s.id || s.code || s.skuCode} value={s.skuId || s.id}>
                        {s.skuCode || s.code || s.skuId || s.id} — {s.name || s.skuName || s.family || "Product"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">SMED Duration (min) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newRule.changeoverDurationMin}
                    onChange={(e) => setNewRule({ ...newRule, changeoverDurationMin: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Sanitation Requirement</label>
                  <input
                    type="text"
                    placeholder="e.g. Class B - Warm Water Flush"
                    value={newRule.sanitationClass}
                    onChange={(e) => setNewRule({ ...newRule, sanitationClass: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input
                  type="checkbox"
                  id="allergenCheck"
                  checked={newRule.allergenCleaningRequired}
                  onChange={(e) => setNewRule({ ...newRule, allergenCleaningRequired: e.target.checked })}
                  style={{ width: "16px", height: "16px", accentColor: "#C89547" }}
                />
                <label htmlFor="allergenCheck" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", cursor: "pointer" }}>
                  Requires Deep Allergen Sanitation & QA Swab Validation
                </label>
              </div>

              <div>
                <label className="form-label">Notes & Mechanical Changeovers</label>
                <textarea
                  rows={2}
                  placeholder="Tooling, starwheel size swaps, temperature rinse adjustments..."
                  value={newRule.notes}
                  onChange={(e) => setNewRule({ ...newRule, notes: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Rule
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT RULE MODAL */}
      {editingRule && (
        <div className="modal-backdrop" onClick={() => setEditingRule(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Changeover Standard
                </h2>
              </div>
              <button onClick={() => setEditingRule(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Duration (min) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingRule.changeoverDurationMin}
                    onChange={(e) => setEditingRule({ ...editingRule, changeoverDurationMin: Number(e.target.value) })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Sanitation Requirement</label>
                  <input
                    type="text"
                    value={editingRule.sanitationClass}
                    onChange={(e) => setEditingRule({ ...editingRule, sanitationClass: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input
                  type="checkbox"
                  id="editAllergenCheck"
                  checked={editingRule.allergenCleaningRequired}
                  onChange={(e) => setEditingRule({ ...editingRule, allergenCleaningRequired: e.target.checked })}
                  style={{ width: "16px", height: "16px", accentColor: "#C89547" }}
                />
                <label htmlFor="editAllergenCheck" style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", cursor: "pointer" }}>
                  Requires Deep Allergen Sanitation & QA Swab Validation
                </label>
              </div>

              <div>
                <label className="form-label">Notes</label>
                <textarea
                  rows={2}
                  value={editingRule.notes || ""}
                  onChange={(e) => setEditingRule({ ...editingRule, notes: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingRule(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Standard
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW CHANGEOVER TRANSITION RULE DETAILS MODAL */}
      {viewingRule && (
        <div className="modal-backdrop" onClick={() => setViewingRule(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "580px", padding: 0, overflow: "hidden", borderRadius: "14px", backgroundColor: "#FFFFFF" }}
          >
            {/* Modal Header */}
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
                    width: "36px",
                    height: "36px",
                    borderRadius: "8px",
                    backgroundColor: "rgba(200, 149, 71, 0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#C89547"
                  }}
                >
                  <Eye size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Changeover Transition Rule Details
                  </h3>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    SMED Standard Transition & Sanitation Specification
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingRule(null)}
                style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", display: "flex", alignItems: "center" }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Reference ID & Status Header */}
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
                    Rule Reference / Matrix ID
                  </div>
                  <div
                    style={{
                      fontSize: "18px",
                      fontWeight: 800,
                      color: "#8C5B23",
                      fontFamily: "var(--font-mono)",
                      marginTop: "2px"
                    }}
                  >
                    {viewingRule.matrixId || viewingRule.id || "CO-RULE"}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Badge variant={viewingRule.status === "Active" ? "emerald" : "gray"}>
                    {viewingRule.status || "Active"}
                  </Badge>
                  {viewingRule.allergenCleaningRequired ? (
                    <Badge variant="amber">Mandatory Allergen CIP</Badge>
                  ) : (
                    <Badge variant="emerald">Standard Sanitation</Badge>
                  )}
                </div>
              </div>

              {/* Transition Route Visualization Banner */}
              <div
                style={{
                  backgroundColor: "var(--bg-card-subtle)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "10px",
                  padding: "16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px"
                }}
              >
                {/* From SKU */}
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    Previous SKU
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingRule.fromSkuCode}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                    {viewingRule.fromFamily || "All Families"}
                  </div>
                </div>

                {/* Arrow */}
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    backgroundColor: "#FFFFFF",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}
                >
                  <ArrowRight size={18} color="#C89547" />
                </div>

                {/* To SKU */}
                <div style={{ flex: 1, textAlign: "right" }}>
                  <div style={{ fontSize: "10px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    Next SKU Transition
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, color: "#8C5B23", marginTop: "4px" }}>
                    {viewingRule.toSkuCode}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>
                    {viewingRule.toFamily || "All Families"}
                  </div>
                </div>
              </div>

              {/* SMED & Sanitation Metrics Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div
                  style={{
                    backgroundColor: "var(--bg-card-subtle)",
                    padding: "14px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Clock size={14} color="#D97706" />
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                      SMED Standard Duration
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: "20px",
                      fontWeight: 800,
                      fontFamily: "var(--font-mono)",
                      color: viewingRule.changeoverDurationMin === 0 ? "#059669" : "#D97706",
                      marginTop: "6px"
                    }}
                  >
                    {viewingRule.changeoverDurationMin} mins
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Stop-to-First Good Unit Standard
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: "var(--bg-card-subtle)",
                    padding: "14px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <ShieldCheck size={14} color="#059669" />
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                      Sanitation Class
                    </span>
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "6px", lineHeight: 1.3 }}>
                    {viewingRule.sanitationClass || "Standard Wash"}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    Clean-In-Place Protocol
                  </div>
                </div>
              </div>

              {/* SOP / Cleaning Protocol Notes */}
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: "6px" }}>
                  Operating Procedures & Notes
                </div>
                <div
                  style={{
                    backgroundColor: "var(--bg-card-subtle)",
                    padding: "12px 14px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle)",
                    fontSize: "12px",
                    color: viewingRule.notes ? "var(--text-primary)" : "var(--text-muted)",
                    lineHeight: 1.5,
                    fontStyle: viewingRule.notes ? "normal" : "italic"
                  }}
                >
                  {viewingRule.notes || "Standard line changeover SOP applies. No custom tooling or manual washout overrides recorded for this SKU pair."}
                </div>
              </div>

              {/* Database Live State Indicator */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  backgroundColor: "rgba(5, 150, 105, 0.08)",
                  border: "1px solid rgba(5, 150, 105, 0.2)",
                  fontSize: "11px",
                  color: "#059669"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 600 }}>
                  <Database size={13} />
                  Database Synced: PostgreSQL public.changeover_rules
                </div>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: "10px", color: "var(--text-muted)" }}>
                  DB Ref: {viewingRule.id || viewingRule.matrixId}
                </span>
              </div>

              {/* Modal Actions Footer */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  borderTop: "1px solid var(--border-subtle)",
                  paddingTop: "14px"
                }}
              >
                <Button variant="secondary" onClick={() => setViewingRule(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  icon={Edit2}
                  onClick={() => {
                    const rule = { ...viewingRule };
                    setViewingRule(null);
                    setEditingRule(rule);
                  }}
                >
                  Edit Rule
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
