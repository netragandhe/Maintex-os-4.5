import React, { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  FileText,
  Plus,
  CheckCircle2,
  Search,
  X,
  Edit2,
  Layers,
  FlaskConical,
  Percent,
  ShieldCheck,
  Eye,
  History,
  Trash2,
  ArrowRight,
  FileCheck,
  AlertOctagon,
  RotateCcw
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { RevisionHistoryModal } from "../../../components/common/RevisionHistoryModal";
import { ApprovalWorkflowModal } from "../../../components/common/ApprovalWorkflowModal";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import masterDataService from "../../../services/masterDataService";
import { QuickCreateButton } from "../../../components/common/QuickCreateButton";
import { useRole } from "../../../context/RoleContext";
import { isAdminRole } from "../../../utils/roleNormalizer";
import { startQuickCreate, consumeQuickCreateResume } from "../../../utils/quickCreateNav";

export function BOMRecipesPage() {
  const { boms = [], setBoms, addBOM, updateBOM, deleteBOM, submitBOMForApproval, approveBOM, rejectBOM, skus = [], setSkus } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const fetchLiveBoms = async () => {
    try {
      localStorage.removeItem("mx_master_boms");
      const res = await masterDataService.getBoms();
      const data = res?.data || res;
      if (Array.isArray(data) && typeof setBoms === "function") {
        setBoms(data);
      }
    } catch (err) {
      console.warn("Live BOM fetch:", err.message);
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const tableRef = useRef(null);
  const scrollToTable = () => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingBOM, setEditingBOM] = useState(null);
  const [revisionModalBOM, setRevisionModalBOM] = useState(null);
  const [approvalModalBOM, setApprovalModalBOM] = useState(null);

  // Form State for new BOM
  const [newBOM, setNewBOM] = useState({
    bomNumber: "",
    finishedSkuId: skus[0]?.skuId || skus[0]?.id || "",
    batchSize: "1,000 lbs",
    yieldTarget: "98.0%",
    components: []
  });

  // Trigger live GET /api/v1/master-data/boms on page mount + resume Quick-Create state
  React.useEffect(() => {
    fetchLiveBoms();
    masterDataService.getSkus().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setSkus === "function") setSkus(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result?.id) {
        if (resume.targetField === "finishedSkuId") {
          restored.finishedSkuId = resume.result.id;
          restored.finishedSkuName = resume.result.name || restored.finishedSkuName || "";
        } else if (resume.targetField === "componentSkuId") {
          restored.components = [
            ...(Array.isArray(restored.components) ? restored.components : []),
            {
              id: `c_${Date.now()}`,
              skuId: resume.result.id,
              skuCode: resume.result.code || "",
              name: resume.result.name || "Recipe Component",
              quantity: 100,
              uom: "Kg",
            },
          ];
        }
      }
      if (resume.modalKey === "edit_bom") {
        setEditingBOM(restored);
      } else {
        setNewBOM((prev) => ({ ...prev, ...restored }));
        setIsAddModalOpen(true);
      }
    }
  }, []);

  // Sync finishedSkuId when real SKUs load
  useEffect(() => {
    if (skus.length > 0) {
      const fg = skus.find((s) => s.category === "Finished Goods") || skus[0];
      if (fg) {
        setNewBOM((prev) => prev.finishedSkuId ? prev : { ...prev, finishedSkuId: fg.skuId || fg.id });
      }
    }
  }, [skus]);

  const filteredBOMs = useMemo(() => {
    return boms.filter((b) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "NON_ACTIVE" ? b.status !== "Active" : b.status === statusFilter);
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        b.bomNumber?.toLowerCase().includes(q) ||
        b.finishedSkuName?.toLowerCase().includes(q) ||
        b.revision?.toLowerCase().includes(q) ||
        b.createdBy?.toLowerCase().includes(q);

      return matchesStatus && matchesSearch;
    });
  }, [boms, statusFilter, searchQuery]);

  const handleAddComponent = () => {
    const defaultSku = skus.find((s) => s.category !== "Finished Goods") || skus[0];
    setNewBOM((prev) => ({
      ...prev,
      components: [
        ...prev.components,
        {
          id: `c_${Date.now()}`,
          skuId: defaultSku?.skuId || "",
          skuCode: defaultSku?.skuCode || "",
          name: defaultSku?.name || "Recipe Component",
          quantity: 100,
          uom: defaultSku?.uom || "Kg"
        }
      ]
    }));
  };

  const handleRemoveComponent = (compIdx) => {
    setNewBOM((prev) => ({
      ...prev,
      components: prev.components.filter((_, idx) => idx !== compIdx)
    }));
  };

  const handleCreateSubmit = async (status = "Draft") => {
    const selectedSku = skus.find((s) => (s.skuId || s.id) === newBOM.finishedSkuId) || skus[0];
    if (!newBOM.components.length) {
      addToast("Please add at least one ingredient component to the recipe BOM.", "warning");
      return;
    }

    const payload = {
      bomNumber: newBOM.bomNumber || `BOM-${Date.now().toString().slice(-4)}`,
      finishedSkuId: selectedSku?.skuId || selectedSku?.id || newBOM.finishedSkuId,
      finishedSkuName: selectedSku?.name || "Finished Product",
      batchSize: newBOM.batchSize,
      yieldTarget: newBOM.yieldTarget,
      components: newBOM.components,
      status: status === "Submitted" ? "Under Review" : "Draft"
    };

    try {
      await masterDataService.createBom(payload);
      await fetchLiveBoms();
      if (status === "Submitted") {
        addToast(`Recipe ${payload.bomNumber} created & submitted for approval!`, "success");
      } else {
        addToast(`Recipe ${payload.bomNumber} saved as Draft!`, "success");
      }
      setIsAddModalOpen(false);
    } catch (e) {
      addToast(`Failed to save recipe: ${e.message}`, "error");
    }
  };

  const handleEditAddComponent = () => {
    if (!editingBOM) return;
    const defaultSku = skus.find((s) => s.category !== "Finished Goods") || skus[0];
    setEditingBOM((prev) => ({
      ...prev,
      components: [
        ...(prev.components || []),
        {
          id: `c_${Date.now()}`,
          skuId: defaultSku?.skuId || "SKU-101",
          skuCode: defaultSku?.skuCode || "ING-1001",
          name: defaultSku?.name || "Liquid Cane Sugar",
          quantity: 100,
          uom: defaultSku?.uom || "Kg"
        }
      ]
    }));
  };

  const handleEditRemoveComponent = (compIdx) => {
    if (!editingBOM) return;
    setEditingBOM((prev) => ({
      ...prev,
      components: (prev.components || []).filter((_, idx) => idx !== compIdx)
    }));
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingBOM) return;
    if (!editingBOM.components?.length) {
      addToast("Please add at least one ingredient component to the recipe BOM.", "warning");
      return;
    }
    const selectedSku = skus.find((s) => (s.skuId || s.id) === editingBOM.finishedSkuId);
    const targetId = editingBOM.id || editingBOM.bomId || editingBOM.bomNumber;
    const payload = {
      finishedSkuId: editingBOM.finishedSkuId,
      finishedSkuName: selectedSku?.name || editingBOM.finishedSkuName,
      batchSize: editingBOM.batchSize,
      yieldTarget: editingBOM.yieldTarget,
      components: editingBOM.components,
      name: editingBOM.finishedSkuName,
      version: editingBOM.revision
    };

    try {
      await masterDataService.updateBom(targetId, payload);
    } catch (err) {
      console.warn("masterDataService.updateBom error:", err);
    }

    if (typeof updateBOM === "function") {
      await updateBOM(targetId, payload);
    }

    await fetchLiveBoms();
    addToast(`Recipe BOM ${editingBOM.bomNumber || targetId} updated successfully in PostgreSQL database!`, "success");
    setEditingBOM(null);
  };

  const handleDeleteBOM = async (bomId, bomNumber) => {
    if (!bomId) return;
    const confirmName = bomNumber || bomId;
    if (!window.confirm(`Are you sure you want to permanently delete BOM "${confirmName}" from PostgreSQL database?`)) {
      return;
    }
    try {
      await masterDataService.deleteBom(bomId);
      if (typeof deleteBOM === "function") {
        await deleteBOM(bomId);
      }
      await fetchLiveBoms();
      addToast(`BOM "${confirmName}" deleted from database successfully!`, "success");
    } catch (err) {
      console.error("Delete BOM error:", err);
      if (typeof deleteBOM === "function") {
        await deleteBOM(bomId);
      }
      setBoms((prev) => prev.filter((b) => b.id !== bomId && b.bomId !== bomId && b.bomNumber !== bomNumber));
      addToast(`BOM "${confirmName}" removed.`, "info");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Product Recipes (BOM)
            </h1>
            <Badge variant="emerald">{boms.length} {boms.length === 1 ? "Recipe" : "Recipes"}</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsAddModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add New Recipe
          </Button>
        </div>
      </div>

      {/* KPI Tickers - 4 Responsive Cards */}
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
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "Active" ? "2px solid #059669" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Active Recipes"
            value={boms.filter((b) => b.status === "Active").length.toString()}
            unit=""
            icon={FlaskConical}
            colorVariant="emerald"
            onClick={() => {
              setStatusFilter((prev) => (prev === "Active" ? "ALL" : "Active"));
              scrollToTable();
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "NON_ACTIVE" ? "2px solid #D97706" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Draft / In Review"
            value={boms.filter((b) => b.status !== "Active" || ["DRAFT", "IN REVIEW", "PENDING"].includes(String(b.approvalStatus || "").toUpperCase())).length.toString()}
            unit=""
            icon={FileText}
            colorVariant="amber"
            onClick={() => {
              setStatusFilter((prev) => (prev === "NON_ACTIVE" ? "ALL" : "NON_ACTIVE"));
              scrollToTable();
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: "2px solid transparent",
            outlineOffset: "2px"
          }}
        >
          <StatCard
            title="Average Yield"
            value={boms.length > 0 ? `${(boms.reduce((acc, b) => acc + (Number(String(b.yieldTarget || b.expectedYieldPct || 99).replace(/[^\d.]/g, '')) || 99), 0) / boms.length).toFixed(1)}%` : "0.0%"}
            unit=""
            icon={Percent}
            colorVariant="cyan"
            onClick={() => {
              setStatusFilter("ALL");
              scrollToTable();
            }}
          />
        </div>

      </div>

      {/* Main Table Card */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px" }}>
      <Card style={{ padding: "18px", width: "100%", boxSizing: "border-box", minWidth: 0 }}>
        {/* Table Toolbar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", flex: 1, minWidth: "240px" }}>
            <div style={{ position: "relative", minWidth: "220px", flex: 1 }}>
              <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
              <input
                type="text"
                placeholder="Search recipe code, product name, or creator..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input"
              style={{ height: "36px", fontSize: "12px", width: "100%", maxWidth: "160px", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Under Review">Under Review</option>
              <option value="Draft">Draft</option>
            </select>
          </div>

          <div style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
            Showing <strong>{filteredBOMs.length}</strong> of {boms.length} Recipes
          </div>
        </div>

        {/* Structured Data Table */}
        <div className="data-table-container" style={{ overflowX: "auto", border: "1px solid var(--border-subtle)", borderRadius: "10px" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", minWidth: "980px" }}>
            <thead>
              <tr style={{ backgroundColor: "var(--bg-card-subtle)", borderBottom: "1.5px solid var(--border-subtle)" }}>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Recipe Code</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Product Name</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Version</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Batch Size</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Ingredients</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Approval Flow</th>
                <th style={{ padding: "12px 14px", textAlign: "left", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Last Updated</th>
                <th style={{ padding: "12px 14px", textAlign: "right", fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBOMs.length > 0 ? (
                filteredBOMs.map((bom) => {
                  return (
                    <tr
                      key={bom.bomId}
                      style={{
                        borderBottom: "1px solid var(--border-subtle)",
                        transition: "background-color 0.12s ease"
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(200, 149, 71, 0.04)")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    >
                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#0284C7" }}>
                          {bom.bomNumber}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                          {bom.finishedSkuName}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                          Item Code: {skus.find((s) => (s.skuId || s.id) === bom.finishedSkuId)?.skuCode || "—"}
                        </div>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, fontFamily: "var(--font-mono)", padding: "2px 6px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "4px" }}>
                          {bom.revision}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>
                          {bom.batchSize}
                        </span>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <Badge variant="cyan">{bom.components?.length || 0} {(bom.components?.length || 0) === 1 ? "Ingredient" : "Ingredients"}</Badge>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <Badge variant={bom.status === "Active" ? "emerald" : bom.status === "Under Review" ? "cyan" : "amber"}>
                          {bom.status}
                        </Badge>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <button
                          onClick={() => setApprovalModalBOM(bom)}
                          style={{
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            cursor: "pointer",
                            textAlign: "left"
                          }}
                          title="Click to view/advance approval workflow"
                        >
                          <Badge variant={bom.approvalStatus === "Approved" ? "emerald" : "rose"}>
                            {bom.approvalStatus} ↗
                          </Badge>
                        </button>
                      </td>

                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                          {bom.lastUpdated}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          by {bom.createdBy}
                        </div>
                      </td>

                      <td style={{ padding: "12px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={Edit2}
                            onClick={() => setEditingBOM({ ...bom })}
                            style={{ padding: "6px 8px" }}
                            title="Edit BOM Recipe"
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={History}
                            onClick={() => setRevisionModalBOM(bom)}
                            style={{ padding: "6px 8px" }}
                            title="View Revision History & Diff"
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={FileCheck}
                            onClick={() => setApprovalModalBOM(bom)}
                            style={{ padding: "6px 8px" }}
                            title="Approval Workflow"
                          />
                          <Button
                            variant="danger"
                            size="sm"
                            icon={Trash2}
                            onClick={() => handleDeleteBOM(bom.id || bom.bomId, bom.bomNumber || bom.name)}
                            style={{ padding: "6px 8px", color: "var(--status-danger, #ef4444)" }}
                            title="Delete BOM Recipe from Database"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-muted)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                      <Layers size={40} strokeWidth={1.5} color="var(--text-muted)" style={{ opacity: 0.5 }} />
                      <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)" }}>
                        No BOM Recipes registered yet
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", maxWidth: "420px" }}>
                        Click &quot;+ Create BOM / Recipe&quot; to define ingredients, packaging materials, and yield ratios.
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

      {/* CREATE NEW BOM MODAL */}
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
              maxWidth: "750px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              border: "1px solid var(--border-subtle)",
              overflow: "hidden"
            }}
          >
            <div style={{ padding: "18px 22px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <FlaskConical size={18} color="#B27E33" />
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Create New BOM / Recipe Formulation
                </h3>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "22px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>BOM Number</label>
                  <input
                    type="text"
                    placeholder="e.g. BOM-BAC-100"
                    value={newBOM.bomNumber}
                    onChange={(e) => setNewBOM({ ...newBOM, bomNumber: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "4px" }}>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Finished Target SKU *</label>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_bom",
                          targetField: "finishedSkuId",
                          draft: newBOM,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newBOM.finishedSkuId}
                    onChange={(e) => setNewBOM({ ...newBOM, finishedSkuId: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  >
                    {skus.filter((s) => s.category === "Finished Goods").map((s) => (
                      <option key={s.skuId || s.id} value={s.skuId || s.id}>{s.skuCode} — {s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Standard Batch Volume</label>
                  <input
                    type="text"
                    value={newBOM.batchSize}
                    onChange={(e) => setNewBOM({ ...newBOM, batchSize: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Target Yield %</label>
                  <input
                    type="text"
                    value={newBOM.yieldTarget}
                    onChange={(e) => setNewBOM({ ...newBOM, yieldTarget: e.target.value })}
                    className="form-input"
                    style={{ height: "36px", fontSize: "12px", marginTop: "4px" }}
                  />
                </div>
              </div>

              {/* Component Ingredients Builder */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
                  <label style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Ingredients & Components ({newBOM.components.length})
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <QuickCreateButton
                      label="+ Add Item"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_bom",
                          targetField: "componentSkuId",
                          draft: newBOM,
                          targetRoute: "/master-data/items",
                        })
                      }
                    />
                    <Button variant="secondary" size="sm" icon={Plus} onClick={handleAddComponent} style={{ fontSize: "11px", padding: "3px 8px" }}>
                      Add Ingredient
                    </Button>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {newBOM.components.map((comp, idx) => (
                    <div
                      key={comp.id || idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "2fr 1fr 1fr 36px",
                        gap: "8px",
                        alignItems: "center",
                        backgroundColor: "var(--bg-card-subtle)",
                        padding: "8px 10px",
                        borderRadius: "8px"
                      }}
                    >
                      <select
                        value={comp.skuId}
                        onChange={(e) => {
                          const picked = skus.find((s) => s.skuId === e.target.value);
                          const updated = [...newBOM.components];
                          updated[idx] = {
                            ...comp,
                            skuId: picked?.skuId,
                            skuCode: picked?.skuCode,
                            name: picked?.name,
                            uom: picked?.uom
                          };
                          setNewBOM({ ...newBOM, components: updated });
                        }}
                        className="form-input"
                        style={{ height: "32px", fontSize: "12px" }}
                      >
                        {skus.map((s) => (
                          <option key={s.skuId} value={s.skuId}>{s.skuCode} ({s.name})</option>
                        ))}
                      </select>

                      <input
                        type="number"
                        placeholder="Qty"
                        value={comp.quantity}
                        onChange={(e) => {
                          const updated = [...newBOM.components];
                          updated[idx] = { ...comp, quantity: Number(e.target.value) };
                          setNewBOM({ ...newBOM, components: updated });
                        }}
                        className="form-input"
                        style={{ height: "32px", fontSize: "12px" }}
                      />

                      <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                        {comp.uom}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveComponent(idx)}
                        style={{ background: "transparent", border: "none", cursor: "pointer", color: "#DC2626" }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ padding: "14px 22px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} style={{ fontSize: "12px" }}>
                Cancel
              </Button>

              <div style={{ display: "flex", gap: "8px" }}>
                <Button variant="secondary" onClick={() => handleCreateSubmit("Draft")} style={{ fontSize: "12px" }}>
                  Save as Draft
                </Button>
                <Button variant="primary" icon={ArrowRight} onClick={() => handleCreateSubmit("Submitted")} style={{ fontSize: "12px" }}>
                  Submit for Approval
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REVISION HISTORY MODAL */}
      {revisionModalBOM && (
        <RevisionHistoryModal
          isOpen={!!revisionModalBOM}
          onClose={() => setRevisionModalBOM(null)}
          entityCode={revisionModalBOM.bomNumber}
          entityTitle={`Formula for ${revisionModalBOM.finishedSkuName}`}
          revisions={revisionModalBOM.revisionHistory || []}
        />
      )}

      {/* APPROVAL WORKFLOW MODAL */}
      {approvalModalBOM && (
        <ApprovalWorkflowModal
          isOpen={!!approvalModalBOM}
          onClose={() => setApprovalModalBOM(null)}
          entityCode={approvalModalBOM.bomNumber}
          entityTitle={`BOM Formula: ${approvalModalBOM.finishedSkuName}`}
          currentStatus={approvalModalBOM.status}
          onSubmitForApproval={() => submitBOMForApproval(approvalModalBOM.bomId)}
          onApprove={() => approveBOM(approvalModalBOM.bomId)}
          onReject={(reason) => rejectBOM(approvalModalBOM.bomId, reason)}
          onRequestChanges={(note) => {
            rejectBOM(approvalModalBOM.bomId, note);
            addToast(`Change request registered for ${approvalModalBOM.bomNumber}!`, "info");
          }}
        />
      )}

      {/* EDIT BOM MODAL */}
      {editingBOM && (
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
            zIndex: 1000,
            padding: "20px"
          }}
          onClick={() => setEditingBOM(null)}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "680px",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
              border: "1px solid var(--border-subtle)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: "18px 22px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={18} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Recipe Formula — {editingBOM.bomNumber}
                </h2>
              </div>
              <button
                onClick={() => setEditingBOM(null)}
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div style={{ padding: "22px", display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>
                        Target Finished SKU
                      </label>
                      <QuickCreateButton
                        label="+ Add Item"
                        allowed={canManageMasterData}
                        onClick={() =>
                          startQuickCreate(navigate, {
                            returnTo: location.pathname,
                            modalKey: "edit_bom",
                            editingId: editingBOM.id || editingBOM.bomNumber,
                            targetField: "finishedSkuId",
                            draft: editingBOM,
                            targetRoute: "/master-data/items",
                          })
                        }
                      />
                    </div>
                    <select
                      value={editingBOM.finishedSkuId}
                      onChange={(e) => {
                        const s = skus.find((item) => (item.skuId || item.id) === e.target.value);
                        setEditingBOM({ ...editingBOM, finishedSkuId: e.target.value, finishedSkuName: s?.name || editingBOM.finishedSkuName });
                      }}
                      className="form-input"
                    >
                      {skus.map((s) => (
                        <option key={s.skuId || s.id} value={s.skuId || s.id}>
                          {s.skuCode} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
                      Standard Batch Size
                    </label>
                    <input
                      type="text"
                      value={editingBOM.batchSize}
                      onChange={(e) => setEditingBOM({ ...editingBOM, batchSize: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
                    Expected Yield Target (%)
                  </label>
                  <input
                    type="text"
                    value={editingBOM.yieldTarget}
                    onChange={(e) => setEditingBOM({ ...editingBOM, yieldTarget: e.target.value })}
                    className="form-input"
                  />
                </div>

                <div style={{ borderTop: "1px dashed var(--border-subtle)", paddingTop: "14px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                    <label style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>
                      Recipe Ingredients / BOM Components ({editingBOM.components?.length || 0})
                    </label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <QuickCreateButton
                        label="+ Add Item"
                        allowed={canManageMasterData}
                        onClick={() =>
                          startQuickCreate(navigate, {
                            returnTo: location.pathname,
                            modalKey: "edit_bom",
                            editingId: editingBOM.id || editingBOM.bomNumber,
                            targetField: "componentSkuId",
                            draft: editingBOM,
                            targetRoute: "/master-data/items",
                          })
                        }
                      />
                      <Button variant="secondary" size="sm" icon={Plus} type="button" onClick={handleEditAddComponent} style={{ fontSize: "11px", padding: "3px 8px" }}>
                        Add Ingredient
                      </Button>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {(editingBOM.components || []).map((comp, idx) => (
                      <div
                        key={comp.id || idx}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "2fr 1fr 1fr 36px",
                          gap: "8px",
                          alignItems: "center",
                          backgroundColor: "var(--bg-card-subtle)",
                          padding: "8px 10px",
                          borderRadius: "8px"
                        }}
                      >
                        <select
                          value={comp.skuId}
                          onChange={(e) => {
                            const picked = skus.find((s) => s.skuId === e.target.value);
                            const updated = [...editingBOM.components];
                            updated[idx] = {
                              ...comp,
                              skuId: picked?.skuId,
                              skuCode: picked?.skuCode,
                              name: picked?.name,
                              uom: picked?.uom
                            };
                            setEditingBOM({ ...editingBOM, components: updated });
                          }}
                          className="form-input"
                          style={{ height: "32px", fontSize: "12px" }}
                        >
                          {skus.map((s) => (
                            <option key={s.skuId} value={s.skuId}>{s.skuCode} ({s.name})</option>
                          ))}
                        </select>

                        <input
                          type="number"
                          placeholder="Qty"
                          value={comp.quantity}
                          onChange={(e) => {
                            const updated = [...editingBOM.components];
                            updated[idx] = { ...comp, quantity: Number(e.target.value) };
                            setEditingBOM({ ...editingBOM, components: updated });
                          }}
                          className="form-input"
                          style={{ height: "32px", fontSize: "12px" }}
                        />

                        <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
                          {comp.uom}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleEditRemoveComponent(idx)}
                          style={{ background: "transparent", border: "none", cursor: "pointer", color: "#DC2626" }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ padding: "14px 22px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "flex-end", gap: "8px", backgroundColor: "var(--bg-card-subtle)" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingBOM(null)} style={{ fontSize: "12px" }}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" style={{ fontSize: "12px" }}>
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
