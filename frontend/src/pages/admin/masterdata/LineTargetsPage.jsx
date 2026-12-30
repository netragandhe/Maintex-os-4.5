import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Gauge,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  Eye,
  Activity,
  Percent,
  TrendingUp,
  ShieldCheck,
  Building2,
  CheckCircle2
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import { masterDataService } from "../../../services/masterDataService";
import { QuickCreateButton } from "../../../components/common/QuickCreateButton";
import { useRole } from "../../../context/RoleContext";
import { isAdminRole } from "../../../utils/roleNormalizer";
import { startQuickCreate, consumeQuickCreateResume } from "../../../utils/quickCreateNav";
import { usePlantShifts } from "../../../hooks/usePlantShifts";
import { getSkuCategoryCode } from "../../../utils/skuCategory";

export function LineTargetsPage() {
  const { lineTargets = [], setLineTargets, addLineTarget, updateLineTarget, deleteLineTarget, lines = [], setLines, skus = [], setSkus, plants = [], activePlantId } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchQuery, setSearchQuery] = useState("");
  const [plantFilter, setPlantFilter] = useState("ALL");
  const [lineFilter, setLineFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState(null);
  const [viewingTarget, setViewingTarget] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [editErrors, setEditErrors] = useState({});

  const fetchLiveLineTargets = () => {
    masterDataService.getLineTargets().then((res) => {
      const data = res?.data?.data || res?.data || res;
      if (Array.isArray(data) && data.length > 0 && typeof setLineTargets === "function") {
        setLineTargets(data);
      }
    }).catch((err) => console.warn("LineTargets live load:", err.message));
  };

  const finishedSkus = useMemo(() => {
    if (!Array.isArray(skus) || skus.length === 0) return [];
    const filtered = skus.filter((s) => getSkuCategoryCode(s) === "FINISHED_GOODS");
    return filtered.length > 0 ? filtered : skus;
  }, [skus]);

  const makeEmptyTarget = () => ({
    plantId: activePlantId || plants[0]?.id || "",
    lineId: lines[0]?.lineId || lines[0]?.id || "",
    skuId: finishedSkus[0]?.skuId || finishedSkus[0]?.id || "",
    shift: "",
    targetQuantity: "",
    targetHB: "",
    stdRunRate: "",
    oeeTargetPct: ""
  });

  const [newTarget, setNewTarget] = useState(makeEmptyTarget);

  const { shifts, currentShift, shiftsLoaded } = usePlantShifts(activePlantId);

  useEffect(() => {
    if (shiftsLoaded && shifts.length > 0) {
      const defLabel = currentShift?.label || shifts[0].label;
      setNewTarget((prev) => (prev.shift ? prev : { ...prev, shift: defLabel }));
    }
  }, [shiftsLoaded, shifts, currentShift]);

  // Live fetch from backend API on mount + resume Quick-Create state
  useEffect(() => {
    fetchLiveLineTargets();
    masterDataService.getLines().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setLines === "function") setLines(data);
    }).catch(() => {});
    masterDataService.getSkus().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setSkus === "function") setSkus(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result?.id) {
        if (resume.targetField === "lineId") restored.lineId = resume.result.id;
        if (resume.targetField === "skuId") restored.skuId = resume.result.id;
      }
      setNewTarget((prev) => ({ ...prev, ...restored }));
      setIsModalOpen(true);
    }
  }, []);

  // Ensure default lineId and skuId are filled only when empty
  React.useEffect(() => {
    if (lines.length > 0) {
      setNewTarget((prev) => prev.lineId ? prev : { ...prev, lineId: lines[0].lineId || lines[0].id });
    }
  }, [lines]);

  React.useEffect(() => {
    if (finishedSkus.length > 0) {
      setNewTarget((prev) => prev.skuId ? prev : { ...prev, skuId: finishedSkus[0].skuId || finishedSkus[0].id });
    }
  }, [finishedSkus]);

  const filteredTargets = useMemo(() => {
    return lineTargets.filter((t) => {
      const matchesPlant = plantFilter === "ALL" || t.plantId === plantFilter;
      const matchesLine = lineFilter === "ALL" || t.lineId === lineFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (t.lineName || "").toLowerCase().includes(q) ||
        (t.skuName || "").toLowerCase().includes(q) ||
        (t.skuCode || "").toLowerCase().includes(q) ||
        (t.shift || "").toLowerCase().includes(q);

      return matchesPlant && matchesLine && matchesSearch;
    });
  }, [lineTargets, plantFilter, lineFilter, searchQuery]);

  const validateTargetFields = (data) => {
    const errs = {};
    const qty = Number(data.targetQuantity);
    if (data.targetQuantity === "" || data.targetQuantity == null || !Number.isFinite(qty) || qty <= 0) {
      errs.targetQuantity = "Target quantity must be greater than 0.";
    }
    const speed = Number(data.stdRunRate);
    if (data.stdRunRate === "" || data.stdRunRate == null || !Number.isFinite(speed) || speed <= 0) {
      errs.stdRunRate = "Standard speed (UPH) must be greater than 0.";
    }
    if (data.oeeTargetPct !== "" && data.oeeTargetPct != null) {
      const oee = Number(data.oeeTargetPct);
      if (!Number.isFinite(oee) || oee < 0 || oee > 100) {
        errs.oeeTargetPct = "OEE target must be between 0 and 100.";
      }
    }
    return errs;
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const errs = validateTargetFields(newTarget);
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      addToast("Please fix the highlighted target fields.", "warning");
      return;
    }
    setFormErrors({});

    const selLine = lines.find((l) => (l.lineId || l.id) === newTarget.lineId);
    const selSku = (finishedSkus.length > 0 ? finishedSkus : skus).find((s) => (s.skuId || s.id) === newTarget.skuId) || finishedSkus[0] || skus[0];

    try {
      const created = await addLineTarget({
        ...newTarget,
        lineName: selLine ? selLine.name : "",
        skuCode: selSku ? (selSku.skuCode || selSku.code || "") : "",
        skuName: selSku ? (selSku.name || selSku.skuName || "") : "",
        targetQuantity: Number(newTarget.targetQuantity),
        stdRunRate: Number(newTarget.stdRunRate),
        oeeTargetPct: newTarget.oeeTargetPct !== "" && newTarget.oeeTargetPct != null ? Number(newTarget.oeeTargetPct) : null
      });
      fetchLiveLineTargets();
      addToast(`Target standard registered for ${created.lineName || selLine?.name || "Line"} in database!`, "success");
      setIsModalOpen(false);
      setNewTarget({
        ...makeEmptyTarget(),
        shift: currentShift?.label || shifts[0]?.label || ""
      });
    } catch (err) {
      addToast(`Failed to register target: ${err.message}`, "error");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const errs = validateTargetFields(editingTarget);
    if (!String(editingTarget.shift || "").trim()) {
      errs.shift = "Shift description is required.";
    }
    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      addToast("Please fix the highlighted target fields.", "warning");
      return;
    }
    setEditErrors({});

    const selLine = lines.find((l) => (l.lineId || l.id) === editingTarget.lineId);
    const selSku = skus.find((s) => (s.skuId || s.id) === editingTarget.skuId);
    const targetKey = editingTarget.targetId || editingTarget.id;

    try {
      await updateLineTarget(targetKey, {
        ...editingTarget,
        shift: String(editingTarget.shift).trim(),
        lineName: selLine ? selLine.name : editingTarget.lineName,
        skuCode: selSku ? (selSku.skuCode || selSku.code) : editingTarget.skuCode,
        skuName: selSku ? (selSku.name || selSku.skuName) : editingTarget.skuName,
        targetQuantity: Number(editingTarget.targetQuantity),
        stdRunRate: Number(editingTarget.stdRunRate),
        oeeTargetPct: editingTarget.oeeTargetPct !== "" && editingTarget.oeeTargetPct != null ? Number(editingTarget.oeeTargetPct) : null
      });
      fetchLiveLineTargets();
      addToast(`Line target for ${editingTarget.lineName} updated in database!`, "success");
      setEditingTarget(null);
    } catch (err) {
      addToast(`Failed to update target: ${err.message}`, "error");
    }
  };

  const handleDelete = async (targetId, lineName) => {
    if (!targetId) return;
    if (window.confirm(`Are you sure you want to permanently delete target standard for "${lineName || targetId}" from PostgreSQL database?`)) {
      try {
        await deleteLineTarget(targetId);
        fetchLiveLineTargets();
        if (viewingTarget && (viewingTarget.targetId === targetId || viewingTarget.id === targetId)) {
          setViewingTarget(null);
        }
        addToast(`Target standard deleted from database successfully.`, "success");
      } catch (err) {
        addToast(`Failed to delete target: ${err.message}`, "error");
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
              Line Targets
            </h1>
            <Badge variant="cyan">{lineTargets.length} BASELINES ACTIVE</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Set Line Target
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
          title="Target Baselines"
          value={lineTargets.length.toString()}
          unit=""
          icon={Gauge}
          colorVariant="emerald"
        />
        <StatCard
          title="Average OEE Benchmark"
          value={lineTargets.length > 0 ? `${(lineTargets.reduce((sum, t) => sum + (Number(t.plannedOEE || t.oeeTargetPct) || 0), 0) / lineTargets.length).toFixed(1)}%` : "0.0%"}
          unit=""
          icon={Percent}
          colorVariant="cyan"
        />
        <StatCard
          title="Total Shift Volume"
          value={lineTargets.length > 0 ? `${Math.round(lineTargets.reduce((sum, t) => sum + (Number(t.targetQuantity) || 0), 0) / 1000)}k` : "0k"}
          unit=""
          icon={TrendingUp}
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
              placeholder="Search target by line, SKU or shift..."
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
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Lines</option>
              {lines.map((l) => (
                <option key={l.lineId} value={l.lineId}>{l.lineCode} — {l.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Work Center / Line</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Master SKU</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Operating Shift</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Target Volume</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>H/B Run Rate</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>OEE Target</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTargets.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No line targets found matching filters.
                  </td>
                </tr>
              ) : (
                filteredTargets.map((t, idx) => (
                  <tr key={t.targetId || t.id || idx} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{t.lineName}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{t.lineId}</div>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "12px" }}>{t.skuName}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{t.skuCode}</div>
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {t.shift}
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                      {(Number(t.targetQuantity) || 0).toLocaleString()} Units
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {t.targetHB}
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#059669" }}>
                      {t.oeeTargetPct || 88.5}%
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{t.status || "Active"}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setViewingTarget({ ...t })}
                          title="View Target Details"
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
                          onClick={() => setEditingTarget({ ...t })}
                          title="Edit Target"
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
                          onClick={() => handleDelete(t.targetId || t.id, t.lineName)}
                          title="Delete Target"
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

      {/* ADD TARGET MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Gauge size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Set Line Target Benchmark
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
                    <label className="form-label" style={{ marginBottom: 0 }}>Work Center / Line *</label>
                    <QuickCreateButton
                      label="+ Add Line"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_target",
                          targetField: "lineId",
                          draft: newTarget,
                          targetRoute: "/organization/lines",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newTarget.lineId}
                    onChange={(e) => setNewTarget({ ...newTarget, lineId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {lines.map((l) => (
                      <option key={l.lineId || l.id || l.code} value={l.lineId || l.id}>
                        {l.lineCode || l.code || l.lineId || l.id} — {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Master SKU *</label>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_target",
                          targetField: "skuId",
                          draft: newTarget,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newTarget.skuId}
                    onChange={(e) => setNewTarget({ ...newTarget, skuId: e.target.value })}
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

              <div>
                <label className="form-label">Shift *</label>
                {shiftsLoaded && shifts.length === 0 ? (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "8px 10px", border: "1px solid var(--border-subtle)", borderRadius: "6px" }}>
                    No shifts configured — add them in Admin &gt; Shifts
                  </div>
                ) : (
                  <select
                    required
                    value={newTarget.shift}
                    onChange={(e) => setNewTarget({ ...newTarget, shift: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">Select shift...</option>
                    {shifts.map((s) => (
                      <option key={s.id || s.name} value={s.label}>{s.label}</option>
                    ))}
                  </select>
                )}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Shift Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newTarget.targetQuantity}
                    onChange={(e) => setNewTarget({ ...newTarget, targetQuantity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Target H/B Rate</label>
                  <input
                    type="text"
                    placeholder="e.g. 1,200 Units/Hour"
                    value={newTarget.targetHB}
                    onChange={(e) => setNewTarget({ ...newTarget, targetHB: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label htmlFor="lt-add-speed" className="form-label">Std Speed (UPH) *</label>
                  <input
                    id="lt-add-speed"
                    type="number"
                    min="1"
                    value={newTarget.stdRunRate}
                    onChange={(e) => {
                      setNewTarget({ ...newTarget, stdRunRate: e.target.value });
                      if (formErrors.stdRunRate) setFormErrors((prev) => ({ ...prev, stdRunRate: "" }));
                    }}
                    aria-required="true"
                    aria-invalid={Boolean(formErrors.stdRunRate)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.stdRunRate && (
                    <div role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                      {formErrors.stdRunRate}
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="lt-add-oee" className="form-label">OEE Target %</label>
                  <input
                    id="lt-add-oee"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={newTarget.oeeTargetPct}
                    onChange={(e) => {
                      setNewTarget({ ...newTarget, oeeTargetPct: e.target.value });
                      if (formErrors.oeeTargetPct) setFormErrors((prev) => ({ ...prev, oeeTargetPct: "" }));
                    }}
                    aria-invalid={Boolean(formErrors.oeeTargetPct)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.oeeTargetPct && (
                    <div role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                      {formErrors.oeeTargetPct}
                    </div>
                  )}
                </div>
              </div>

              {formErrors.targetQuantity && (
                <div role="alert" style={{ color: "#DC2626", fontSize: "11px" }}>
                  {formErrors.targetQuantity}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => { setIsModalOpen(false); setFormErrors({}); }}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Target Baseline
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT TARGET MODAL */}
      {editingTarget && (
        <div className="modal-backdrop" onClick={() => setEditingTarget(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Target — {editingTarget.lineName}
                </h2>
              </div>
              <button onClick={() => setEditingTarget(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Shift Description *</label>
                <input
                  type="text"
                  required
                  value={editingTarget.shift}
                  onChange={(e) => setEditingTarget({ ...editingTarget, shift: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingTarget.targetQuantity}
                    onChange={(e) => setEditingTarget({ ...editingTarget, targetQuantity: Number(e.target.value) })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Target H/B Rate</label>
                  <input
                    type="text"
                    value={editingTarget.targetHB}
                    onChange={(e) => setEditingTarget({ ...editingTarget, targetHB: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label htmlFor="lt-edit-speed" className="form-label">Std Speed (UPH) *</label>
                  <input
                    id="lt-edit-speed"
                    type="number"
                    min="1"
                    value={editingTarget.stdRunRate ?? ""}
                    onChange={(e) => {
                      setEditingTarget({ ...editingTarget, stdRunRate: e.target.value });
                      if (editErrors.stdRunRate) setEditErrors((prev) => ({ ...prev, stdRunRate: "" }));
                    }}
                    aria-required="true"
                    aria-invalid={Boolean(editErrors.stdRunRate)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {editErrors.stdRunRate && (
                    <div role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                      {editErrors.stdRunRate}
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="lt-edit-oee" className="form-label">OEE Target %</label>
                  <input
                    id="lt-edit-oee"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={editingTarget.oeeTargetPct ?? ""}
                    onChange={(e) => {
                      setEditingTarget({ ...editingTarget, oeeTargetPct: e.target.value });
                      if (editErrors.oeeTargetPct) setEditErrors((prev) => ({ ...prev, oeeTargetPct: "" }));
                    }}
                    aria-invalid={Boolean(editErrors.oeeTargetPct)}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {editErrors.oeeTargetPct && (
                    <div role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                      {editErrors.oeeTargetPct}
                    </div>
                  )}
                </div>
              </div>

              {(editErrors.shift || editErrors.targetQuantity) && (
                <div role="alert" style={{ color: "#DC2626", fontSize: "11px" }}>
                  {editErrors.shift || editErrors.targetQuantity}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => { setEditingTarget(null); setEditErrors({}); }}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Target
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* VIEW TARGET DETAILS MODAL */}
      {viewingTarget && (
        <div className="modal-backdrop" onClick={() => setViewingTarget(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "540px", padding: 0, overflow: "hidden", borderRadius: "12px" }}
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
                    Line Target Benchmark Specification
                  </h3>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Operational Standard & Performance Baseline
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingTarget(null)}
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
                    Work Center / Line
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingTarget.lineName}
                  </div>
                  <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "#8C5B23" }}>
                    {viewingTarget.lineId}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Status
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingTarget.status === "Active" ? "emerald" : "gray"}>
                      {viewingTarget.status || "Active"}
                    </Badge>
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Master SKU
                  </div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingTarget.skuName}
                  </div>
                  <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
                    {viewingTarget.skuCode}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Operating Shift
                  </div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingTarget.shift}
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div
                  style={{
                    backgroundColor: "var(--bg-card-subtle)",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Target Volume
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "#8C5B23", marginTop: "4px" }}>
                    {(Number(viewingTarget.targetQuantity) || 0).toLocaleString()} Units
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: "var(--bg-card-subtle)",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    OEE Target
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "#059669", marginTop: "4px" }}>
                    {viewingTarget.oeeTargetPct || viewingTarget.plannedOEE || 88.5}%
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: "var(--bg-card-subtle)",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Planned Yield
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "#2563EB", marginTop: "4px" }}>
                    {viewingTarget.plannedYieldPct || 99.0}%
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "var(--bg-card-subtle)",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle)",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
                  gap: "10px"
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    H/B Run Rate
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingTarget.targetHB || "Standard Speed"}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Rated Std Speed
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingTarget.stdRunRate ? `${Number(viewingTarget.stdRunRate).toLocaleString()} UPH` : "—"}
                  </div>
                </div>
              </div>

              {viewingTarget.id && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>
                  PostgreSQL Record ID: {viewingTarget.id}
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
                    handleDelete(viewingTarget.targetId || viewingTarget.id, viewingTarget.lineName);
                    setViewingTarget(null);
                  }}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingTarget({ ...viewingTarget });
                      setViewingTarget(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setViewingTarget(null)}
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
