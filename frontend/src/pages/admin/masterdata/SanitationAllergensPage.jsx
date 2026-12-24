import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ShieldAlert,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  Eye,
  Clock,
  Thermometer,
  FlaskConical,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2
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

export function SanitationAllergensPage() {
  const {
    sanitationClasses = [],
    setSanitationClasses,
    addSanitationClass,
    updateSanitationClass,
    deleteSanitationClass,
    allergenRules = [],
    setAllergenRules,
    addAllergenRule,
    updateAllergenRule,
    deleteAllergenRule,
    skus = [],
    setSkus
  } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const fetchLiveSanitationAndAllergens = async () => {
    try {
      const [sanRes, algRes] = await Promise.all([
        masterDataService.getSanitationClasses(),
        masterDataService.getAllergenRules()
      ]);
      const sanData = sanRes?.data?.data !== undefined ? sanRes.data.data : (sanRes?.data !== undefined ? sanRes.data : sanRes);
      if (Array.isArray(sanData) && typeof setSanitationClasses === "function") {
        setSanitationClasses(sanData);
      }
      const algData = algRes?.data?.data !== undefined ? algRes.data.data : (algRes?.data !== undefined ? algRes.data : algRes);
      if (Array.isArray(algData) && typeof setAllergenRules === "function") {
        setAllergenRules(algData);
      }
    } catch (err) {
      console.warn("Live sanitation & allergen load:", err.message);
    }
  };

  const [activeTab, setActiveTab] = useState("sanitation"); // "sanitation" | "allergens"
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSanitation, setEditingSanitation] = useState(null);
  const [editingAllergen, setEditingAllergen] = useState(null);
  const [viewingSanitation, setViewingSanitation] = useState(null);
  const [viewingAllergen, setViewingAllergen] = useState(null);

  const [newSanitation, setNewSanitation] = useState({
    sanitationClass: "",
    description: "",
    durationMin: 45,
    cleaningMethod: "Automated 5-Step Central CIP Skid",
    riskLevel: "Critical / Allergen Elimination",
    applicableProducts: "Seasonings, soy, and wheat ingredients"
  });

  const [newAllergen, setNewAllergen] = useState({
    allergenName: "",
    skuId: skus[0]?.skuId || skus[0]?.id || "",
    riskLevel: "High Regulatory CCP",
    cleaningProtocol: "Class A Full CIP + ATP Swab Validation < 10 RLU",
    changeoverRestriction: "Mandatory QA clearance sign-off before starting non-allergen SKU"
  });

  useEffect(() => {
    fetchLiveSanitationAndAllergens();
    masterDataService.getSkus().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setSkus === "function") setSkus(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result?.id && resume.targetField === "skuId") {
        restored.skuId = resume.result.id;
      }
      setActiveTab("allergens");
      if (resume.modalKey === "edit_allergen") {
        setEditingAllergen(restored);
      } else {
        setNewAllergen((prev) => ({ ...prev, ...restored }));
        setIsModalOpen(true);
      }
    }
  }, []);

  const filteredSanitation = useMemo(() => {
    return sanitationClasses.filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        !q ||
        (s.sanitationClass || "").toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q) ||
        (s.cleaningMethod || "").toLowerCase().includes(q) ||
        (s.applicableProducts || "").toLowerCase().includes(q)
      );
    });
  }, [sanitationClasses, searchQuery]);

  const filteredAllergens = useMemo(() => {
    return allergenRules.filter((a) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        !q ||
        (a.allergenName || "").toLowerCase().includes(q) ||
        (a.skuCode || "").toLowerCase().includes(q) ||
        (a.cleaningProtocol || "").toLowerCase().includes(q) ||
        (a.riskLevel || "").toLowerCase().includes(q)
      );
    });
  }, [allergenRules, searchQuery]);

  const handleAddSanitationSubmit = async (e) => {
    e.preventDefault();
    if (!newSanitation.sanitationClass.trim()) {
      addToast("Please provide sanitation class name.", "warning");
      return;
    }

    try {
      const created = await addSanitationClass(newSanitation);
      addToast(`Sanitation Class "${created?.sanitationClass || newSanitation.sanitationClass}" registered!`, "success");
      setIsModalOpen(false);
      setNewSanitation({
        sanitationClass: "",
        description: "",
        durationMin: 45,
        cleaningMethod: "Automated 5-Step Central CIP Skid",
        riskLevel: "Critical / Allergen Elimination",
        applicableProducts: "Seasonings, soy, and wheat ingredients"
      });
      await fetchLiveSanitationAndAllergens();
    } catch (err) {
      addToast("Failed to create sanitation class: " + err.message, "error");
    }
  };

  const handleAddAllergenSubmit = async (e) => {
    e.preventDefault();
    if (!newAllergen.allergenName.trim()) {
      addToast("Please provide allergen name.", "warning");
      return;
    }
    const selSku = skus.find((s) => (s.skuId || s.id) === newAllergen.skuId);
    try {
      const created = await addAllergenRule({
        ...newAllergen,
        skuCode: selSku ? (selSku.skuCode || selSku.code) : "SKU-5001"
      });
      addToast(`Allergen rule "${created?.allergenName || newAllergen.allergenName}" registered!`, "success");
      setIsModalOpen(false);
      setNewAllergen({
        allergenName: "",
        skuId: skus[0]?.skuId || skus[0]?.id || "SKU-001",
        riskLevel: "High Regulatory CCP",
        cleaningProtocol: "Class A Full CIP + ATP Swab Validation < 10 RLU",
        changeoverRestriction: "Mandatory QA clearance sign-off before starting non-allergen SKU"
      });
      await fetchLiveSanitationAndAllergens();
    } catch (err) {
      addToast("Failed to create allergen rule: " + err.message, "error");
    }
  };

  const handleEditSanitationSubmit = async (e) => {
    e.preventDefault();
    if (!editingSanitation?.sanitationClass?.trim()) {
      addToast("Please provide sanitation class name.", "warning");
      return;
    }
    try {
      await updateSanitationClass(editingSanitation.id || editingSanitation.sanitationId || editingSanitation.classId, editingSanitation);
      addToast(`Sanitation Class "${editingSanitation.sanitationClass}" updated!`, "success");
      setEditingSanitation(null);
      await fetchLiveSanitationAndAllergens();
    } catch (err) {
      addToast("Failed to update sanitation class: " + err.message, "error");
    }
  };

  const handleEditAllergenSubmit = async (e) => {
    e.preventDefault();
    if (!editingAllergen?.allergenName?.trim()) {
      addToast("Please provide allergen name.", "warning");
      return;
    }
    const selSku = skus.find((s) => (s.skuId || s.id) === editingAllergen.skuId);
    const updated = {
      ...editingAllergen,
      skuCode: selSku ? (selSku.skuCode || selSku.code) : editingAllergen.skuCode || "SKU-5001"
    };
    try {
      await updateAllergenRule(editingAllergen.id || editingAllergen.allergenId || editingAllergen.ruleId, updated);
      addToast(`Allergen rule "${editingAllergen.allergenName}" updated!`, "success");
      setEditingAllergen(null);
      await fetchLiveSanitationAndAllergens();
    } catch (err) {
      addToast("Failed to update allergen rule: " + err.message, "error");
    }
  };

  const handleDeleteSanitation = async (s) => {
    if (window.confirm(`Are you sure you want to delete sanitation class "${s.sanitationClass}"?`)) {
      try {
        await deleteSanitationClass(s.id || s.sanitationId || s.classId);
        if (viewingSanitation && (viewingSanitation.sanitationId === s.sanitationId || viewingSanitation.id === s.id)) {
          setViewingSanitation(null);
        }
        addToast(`Sanitation class "${s.sanitationClass}" deleted`, "info");
        await fetchLiveSanitationAndAllergens();
      } catch (err) {
        addToast("Failed to delete sanitation class: " + err.message, "error");
      }
    }
  };

  const handleDeleteAllergen = async (a) => {
    if (window.confirm(`Are you sure you want to delete allergen rule "${a.allergenName}"?`)) {
      try {
        await deleteAllergenRule(a.id || a.allergenId || a.ruleId);
        if (viewingAllergen && (viewingAllergen.allergenId === a.allergenId || viewingAllergen.id === a.id)) {
          setViewingAllergen(null);
        }
        addToast(`Allergen rule "${a.allergenName}" deleted`, "info");
        await fetchLiveSanitationAndAllergens();
      } catch (err) {
        addToast("Failed to delete allergen rule: " + err.message, "error");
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
              Cleaning & Allergens
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            {activeTab === "sanitation" ? "+ Add Sanitation Class" : "+ Add Allergen Rule"}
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
          title="Sanitation Classes"
          value={sanitationClasses.length.toString()}
          unit=""
          icon={FlaskConical}
          colorVariant="emerald"
        />
        <StatCard
          title="Monitored Allergens"
          value={allergenRules.length.toString()}
          unit=""
          icon={ShieldAlert}
          colorVariant="rose"
        />
        <StatCard
          title="Thermal CIP Benchmark"
          value="85°C"
          unit=""
          icon={Thermometer}
          colorVariant="amber"
        />
      </div>

      {/* Tabs Switcher */}
      <div style={{ display: "flex", gap: "8px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "8px" }}>
        <button
          onClick={() => { setActiveTab("sanitation"); setSearchQuery(""); }}
          style={{
            padding: "8px 16px",
            borderRadius: "8px",
            border: "none",
            backgroundColor: activeTab === "sanitation" ? "rgba(200, 149, 71, 0.15)" : "transparent",
            color: activeTab === "sanitation" ? "#8C5B23" : "var(--text-secondary)",
            fontWeight: activeTab === "sanitation" ? 800 : 600,
            fontSize: "13px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px"
          }}
        >
          <FlaskConical size={15} />
          <span>Sanitation Classes ({sanitationClasses.length})</span>
        </button>

        <button
          onClick={() => { setActiveTab("allergens"); setSearchQuery(""); }}
          style={{
            padding: "8px 16px",
            borderRadius: "8px",
            border: "none",
            backgroundColor: activeTab === "allergens" ? "rgba(200, 149, 71, 0.15)" : "transparent",
            color: activeTab === "allergens" ? "#8C5B23" : "var(--text-secondary)",
            fontWeight: activeTab === "allergens" ? 800 : 600,
            fontSize: "13px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px"
          }}
        >
          <ShieldAlert size={15} />
          <span>Allergen Control Rules ({allergenRules.length})</span>
        </button>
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
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
          <div style={{ position: "relative", maxWidth: "420px" }}>
            <Search size={15} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
            <input
              type="text"
              placeholder={activeTab === "sanitation" ? "Search sanitation class, cleaning method..." : "Search allergen, SKU, protocol..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "36px", backgroundColor: "#FFFFFF", fontSize: "12px", width: "100%" }}
            />
          </div>
        </div>

        {activeTab === "sanitation" ? (
          <div style={{ overflowX: "auto", width: "100%" }}>
            <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Sanitation Class</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Cleaning Method & Protocol</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Required Duration</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Risk Level</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Applicable Products</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSanitation.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                      No sanitation classes found. Click "+ Add Sanitation Class" to create one.
                    </td>
                  </tr>
                ) : (
                  filteredSanitation.map((s) => (
                  <tr key={s.id || s.sanitationId || s.classId} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px", fontWeight: 800, color: "var(--text-primary)" }}>
                      {s.sanitationClass}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "#8C5B23" }}>{s.cleaningMethod}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>{s.description}</div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#D97706" }}>
                      {s.durationMin} mins
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant={s.riskLevel?.includes("Critical") ? "rose" : "emerald"}>{s.riskLevel}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {s.applicableProducts}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{s.status}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "6px" }}>
                        <button
                          onClick={() => setViewingSanitation({ ...s })}
                          title="View Sanitation Class Details"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => setEditingSanitation({ ...s })}
                          title="Edit Sanitation Class"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteSanitation(s)}
                          title="Delete Sanitation Class"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "rgba(239, 68, 68, 0.08)", color: "#EF4444", border: "1px solid rgba(239, 68, 68, 0.2)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ overflowX: "auto", width: "100%" }}>
            <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Allergen Identifier</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Associated Material / SKU</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Risk Level</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Mandatory Cleaning Protocol</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Changeover Restriction</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                  <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAllergens.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                      No allergen control rules found. Click "+ Add Allergen Rule" to create one.
                    </td>
                  </tr>
                ) : (
                  filteredAllergens.map((a) => (
                  <tr key={a.id || a.allergenId || a.ruleId} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px", fontWeight: 800, color: "var(--text-primary)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <ShieldAlert size={14} color="#EF4444" />
                        <span>{a.allergenName}</span>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>
                      {a.skuCode}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="rose">{a.riskLevel}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-primary)" }}>
                      {a.cleaningProtocol}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-muted)" }}>
                      {a.changeoverRestriction}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{a.status}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "6px" }}>
                        <button
                          onClick={() => setViewingAllergen({ ...a })}
                          title="View Allergen Rule Details"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => setEditingAllergen({ ...a })}
                          title="Edit Allergen Rule"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteAllergen(a)}
                          title="Delete Allergen Rule"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "rgba(239, 68, 68, 0.08)", color: "#EF4444", border: "1px solid rgba(239, 68, 68, 0.2)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ADD SANITATION MODAL */}
      {isModalOpen && activeTab === "sanitation" && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <FlaskConical size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Sanitation Class Program
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSanitationSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Sanitation Class Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Class A - Full Caustic CIP (85°C)"
                  value={newSanitation.sanitationClass}
                  onChange={(e) => setNewSanitation({ ...newSanitation, sanitationClass: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Required Duration (min) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newSanitation.durationMin}
                    onChange={(e) => setNewSanitation({ ...newSanitation, durationMin: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Risk Level Classification</label>
                  <input
                    type="text"
                    placeholder="e.g. Critical / Allergen Swap"
                    value={newSanitation.riskLevel}
                    onChange={(e) => setNewSanitation({ ...newSanitation, riskLevel: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Cleaning Method Protocol</label>
                <input
                  type="text"
                  placeholder="e.g. Automated 5-Step Central CIP Skid"
                  value={newSanitation.cleaningMethod}
                  onChange={(e) => setNewSanitation({ ...newSanitation, cleaningMethod: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Protocol Detailed Description</label>
                <textarea
                  rows={2}
                  value={newSanitation.description}
                  onChange={(e) => setNewSanitation({ ...newSanitation, description: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Sanitation Class
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD ALLERGEN MODAL */}
      {isModalOpen && activeTab === "allergens" && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <ShieldAlert size={18} color="#EF4444" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Allergen Governance Rule
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddAllergenSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Allergen Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ginger Extract Botanical"
                    value={newAllergen.allergenName}
                    onChange={(e) => setNewAllergen({ ...newAllergen, allergenName: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Associated Material SKU *</label>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_allergen",
                          targetField: "skuId",
                          draft: newAllergen,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newAllergen.skuId}
                    onChange={(e) => setNewAllergen({ ...newAllergen, skuId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {skus.map((s) => (
                      <option key={s.skuId || s.id} value={s.skuId || s.id}>{s.skuCode} — {s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Cleaning & Validation Protocol</label>
                <input
                  type="text"
                  placeholder="e.g. Class A Full CIP + ATP Swab < 10 RLU"
                  value={newAllergen.cleaningProtocol}
                  onChange={(e) => setNewAllergen({ ...newAllergen, cleaningProtocol: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Changeover Restriction</label>
                <textarea
                  rows={2}
                  placeholder="Mandatory QA clearance sign-off..."
                  value={newAllergen.changeoverRestriction}
                  onChange={(e) => setNewAllergen({ ...newAllergen, changeoverRestriction: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Allergen Rule
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SANITATION MODAL */}
      {editingSanitation && (
        <div className="modal-backdrop" onClick={() => setEditingSanitation(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Sanitation Class Program
                </h2>
              </div>
              <button onClick={() => setEditingSanitation(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSanitationSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Sanitation Class Title *</label>
                <input
                  type="text"
                  required
                  value={editingSanitation.sanitationClass || ""}
                  onChange={(e) => setEditingSanitation({ ...editingSanitation, sanitationClass: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Required Duration (min) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingSanitation.durationMin || ""}
                    onChange={(e) => setEditingSanitation({ ...editingSanitation, durationMin: Number(e.target.value) })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Risk Level Classification</label>
                  <input
                    type="text"
                    value={editingSanitation.riskLevel || ""}
                    onChange={(e) => setEditingSanitation({ ...editingSanitation, riskLevel: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Cleaning Method Protocol</label>
                <input
                  type="text"
                  value={editingSanitation.cleaningMethod || ""}
                  onChange={(e) => setEditingSanitation({ ...editingSanitation, cleaningMethod: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Applicable Products</label>
                <input
                  type="text"
                  value={editingSanitation.applicableProducts || ""}
                  onChange={(e) => setEditingSanitation({ ...editingSanitation, applicableProducts: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Protocol Detailed Description</label>
                <textarea
                  rows={2}
                  value={editingSanitation.description || ""}
                  onChange={(e) => setEditingSanitation({ ...editingSanitation, description: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingSanitation(null)}>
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

      {/* EDIT ALLERGEN MODAL */}
      {editingAllergen && (
        <div className="modal-backdrop" onClick={() => setEditingAllergen(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <ShieldAlert size={18} color="#EF4444" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Allergen Governance Rule
                </h2>
              </div>
              <button onClick={() => setEditingAllergen(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditAllergenSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Allergen Name *</label>
                  <input
                    type="text"
                    required
                    value={editingAllergen.allergenName || ""}
                    onChange={(e) => setEditingAllergen({ ...editingAllergen, allergenName: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Associated Material SKU *</label>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_allergen",
                          editingId: editingAllergen.id || editingAllergen.allergenId,
                          targetField: "skuId",
                          draft: editingAllergen,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editingAllergen.skuId || ""}
                    onChange={(e) => setEditingAllergen({ ...editingAllergen, skuId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {skus.map((s) => (
                      <option key={s.skuId || s.id} value={s.skuId || s.id}>{s.skuCode} — {s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Risk Level Classification</label>
                <input
                  type="text"
                  value={editingAllergen.riskLevel || ""}
                  onChange={(e) => setEditingAllergen({ ...editingAllergen, riskLevel: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Cleaning & Validation Protocol</label>
                <input
                  type="text"
                  value={editingAllergen.cleaningProtocol || ""}
                  onChange={(e) => setEditingAllergen({ ...editingAllergen, cleaningProtocol: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Changeover Restriction</label>
                <textarea
                  rows={2}
                  value={editingAllergen.changeoverRestriction || ""}
                  onChange={(e) => setEditingAllergen({ ...editingAllergen, changeoverRestriction: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingAllergen(null)}>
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
      {/* VIEW SANITATION CLASS MODAL */}
      {viewingSanitation && (
        <div className="modal-backdrop" onClick={() => setViewingSanitation(null)}>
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
                    Sanitation Class Specification
                  </h3>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Clean-in-Place (CIP) Wash Protocol Standard
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingSanitation(null)}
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
                    Sanitation Class
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingSanitation.sanitationClass || viewingSanitation.name}
                  </div>
                  {viewingSanitation.code && (
                    <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "#8C5B23" }}>
                      {viewingSanitation.code}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Status
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingSanitation.status === "Active" ? "emerald" : "gray"}>
                      {viewingSanitation.status || "Active"}
                    </Badge>
                  </div>
                </div>
              </div>

              {viewingSanitation.description && (
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Protocol Description
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px", lineHeight: 1.5 }}>
                    {viewingSanitation.description}
                  </div>
                </div>
              )}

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
                    Wash Duration
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "#D97706", marginTop: "4px" }}>
                    {viewingSanitation.durationMin || viewingSanitation.washDurationMin || 45} mins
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
                    Risk Level
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingSanitation.riskLevel?.includes("Critical") ? "rose" : "emerald"}>
                      {viewingSanitation.riskLevel || "Standard"}
                    </Badge>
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
                    Cleaning Level
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingSanitation.cleaningLevel || "Intermediate"}
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "var(--bg-card-subtle)",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px"
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Cleaning Method & Skid
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingSanitation.cleaningMethod || "Automated 5-Step Central CIP Skid"}
                  </div>
                </div>
                {viewingSanitation.chemicalAgent && (
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                      Chemical Agent & Temperature
                    </div>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-secondary)", marginTop: "2px" }}>
                      {viewingSanitation.chemicalAgent}
                    </div>
                  </div>
                )}
                {viewingSanitation.applicableProducts && (
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                      Applicable Products & Formulas
                    </div>
                    <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {viewingSanitation.applicableProducts}
                    </div>
                  </div>
                )}
              </div>

              {viewingSanitation.id && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>
                  PostgreSQL Record ID: {viewingSanitation.id}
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
                    deleteSanitationClass(viewingSanitation.sanitationId || viewingSanitation.id);
                    setViewingSanitation(null);
                    addToast(`Sanitation class "${viewingSanitation.sanitationClass || viewingSanitation.name}" deleted`, "info");
                  }}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingSanitation({ ...viewingSanitation });
                      setViewingSanitation(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setViewingSanitation(null)}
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

      {/* VIEW ALLERGEN RULE MODAL */}
      {viewingAllergen && (
        <div className="modal-backdrop" onClick={() => setViewingAllergen(null)}>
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
                    backgroundColor: "rgba(239, 68, 68, 0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#EF4444"
                  }}
                >
                  <ShieldAlert size={16} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--text-primary)" }}>
                    Allergen Control Specification
                  </h3>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    HACCP & GMP Cross-Contamination Protocol
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingAllergen(null)}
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
                    Allergen Identifier
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingAllergen.allergenName}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    Type: {viewingAllergen.allergenType || "Botanical Extracts"}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Status
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant={viewingAllergen.status === "Active" ? "emerald" : "gray"}>
                      {viewingAllergen.status || "Active"}
                    </Badge>
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Associated SKU
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "#8C5B23", marginTop: "2px" }}>
                    {viewingAllergen.skuCode || "All SKUs"}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Risk Level
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant="rose">{viewingAllergen.riskLevel}</Badge>
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "var(--bg-card-subtle)",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px"
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Mandatory Cleaning Protocol
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                    {viewingAllergen.cleaningProtocol || viewingAllergen.protocol}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Changeover Restriction
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "2px", lineHeight: 1.4 }}>
                    {viewingAllergen.changeoverRestriction}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Validation Test Standard
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#059669", marginTop: "2px" }}>
                    {viewingAllergen.verificationTest || "ATP Swab < 10 RLU"}
                  </div>
                </div>
              </div>

              {viewingAllergen.id && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>
                  PostgreSQL Record ID: {viewingAllergen.id}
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
                    deleteAllergenRule(viewingAllergen.allergenId || viewingAllergen.id);
                    setViewingAllergen(null);
                    addToast(`Allergen rule "${viewingAllergen.allergenName}" deleted`, "info");
                  }}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingAllergen({ ...viewingAllergen });
                      setViewingAllergen(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setViewingAllergen(null)}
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
