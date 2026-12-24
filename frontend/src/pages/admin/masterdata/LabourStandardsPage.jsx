import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Users,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  Eye,
  Clock,
  DollarSign,
  Briefcase,
  ShieldCheck,
  CheckCircle2,
  Building2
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

export function LabourStandardsPage() {
  const {
    labourStandards = [],
    setLabourStandards,
    addLabourStandard,
    updateLabourStandard,
    deleteLabourStandard,
    lines = [],
    setLines,
    employees = [],
    plants = [],
    activePlantId
  } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const fetchLiveLabourStandards = async () => {
    try {
      localStorage.removeItem("mx_master_labour_standards");
      const res = await masterDataService.getLabourStandards();
      const raw = res?.data?.data !== undefined ? res.data.data : (res?.data !== undefined ? res.data : res);
      const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
      console.log("DEBUG fetchLiveLabourStandards res:", res);
      console.log("DEBUG fetchLiveLabourStandards raw:", raw);
      console.log("DEBUG fetchLiveLabourStandards list:", list);
      if (typeof setLabourStandards === "function") {
        setLabourStandards(list);
      }
    } catch (err) {
      console.warn("Labour standards load:", err.message);
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStandard, setEditingStandard] = useState(null);
  const [viewingStandard, setViewingStandard] = useState(null);
  const [newStandard, setNewStandard] = useState({
    lineId: lines[0]?.lineId || lines[0]?.id || "",
    standardCrew: 8,
    stdLaborHoursPer1kUnits: 2.0,
    directCostPerHour: "$25.00"
  });

  useEffect(() => {
    fetchLiveLabourStandards();
    masterDataService.getLines().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setLines === "function") setLines(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result?.id && resume.targetField === "lineId") {
        restored.lineId = resume.result.id;
      }
      setNewStandard((prev) => ({ ...prev, ...restored }));
      setIsModalOpen(true);
    }
  }, []);

  const standards = labourStandards;

  const availableLines = useMemo(() => {
    return Array.isArray(lines) ? lines : [];
  }, [lines]);

  const avgManningCost = useMemo(() => {
    if (!standards.length) return "$0.00";
    const sum = standards.reduce((acc, s) => {
      const num = parseFloat((s.directCostPerHour || "").replace(/[^0-9.]/g, "")) || 0;
      return acc + num;
    }, 0);
    return `$${(sum / standards.length).toFixed(2)}`;
  }, [standards]);

  const totalCrew = useMemo(() => standards.reduce((sum, s) => sum + (s.standardCrew || 0), 0), [standards]);

  const filteredStandards = useMemo(() => {
    return standards.filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      return (
        !q ||
        (s.lineName || "").toLowerCase().includes(q) ||
        (s.standardId || s.id || "").toLowerCase().includes(q) ||
        (s.directCostPerHour || "").toLowerCase().includes(q)
      );
    });
  }, [standards, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const selLine = availableLines.find((l) => l.lineId === newStandard.lineId || l.id === newStandard.lineId);
    const created = {
      lineId: newStandard.lineId || undefined,
      lineName: selLine ? (selLine.name || selLine.lineCode) : undefined,
      standardCrew: Number(newStandard.standardCrew) || 8,
      stdLaborHoursPer1kUnits: Number(newStandard.stdLaborHoursPer1kUnits) || 2.0,
      directCostPerHour: newStandard.directCostPerHour || "$25.00",
      status: "Active"
    };

    try {
      await addLabourStandard(created);
      addToast(`Labour standard created for ${created.lineName || "selected line"}!`, "success");
      setIsModalOpen(false);
      setNewStandard({
        lineId: availableLines[0]?.lineId || availableLines[0]?.id || "",
        standardCrew: 8,
        stdLaborHoursPer1kUnits: 2.0,
        directCostPerHour: "$25.00"
      });
      await fetchLiveLabourStandards();
    } catch (err) {
      addToast(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to create labour standard", "error");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const selLine = lines.find((l) => l.lineId === editingStandard.lineId || l.id === editingStandard.lineId);
    const updated = {
      ...editingStandard,
      lineName: selLine ? selLine.name : editingStandard.lineName,
      standardCrew: Number(editingStandard.standardCrew) || 8,
      stdLaborHoursPer1kUnits: Number(editingStandard.stdLaborHoursPer1kUnits) || 2.0,
      directCostPerHour: editingStandard.directCostPerHour || "$25.00"
    };
    try {
      await updateLabourStandard(editingStandard.id || editingStandard.standardId, updated);
      addToast(`Labour standard for ${updated.lineName} updated!`, "success");
      setEditingStandard(null);
      await fetchLiveLabourStandards();
    } catch (err) {
      addToast("Failed to update labour standard: " + err.message, "error");
    }
  };

  const handleDelete = async (id, lineName) => {
    if (window.confirm(`Are you sure you want to delete labour standard for ${lineName}?`)) {
      try {
        await deleteLabourStandard(id);
        addToast(`Labour standard removed for ${lineName}`, "info");
        await fetchLiveLabourStandards();
      } catch (err) {
        addToast("Failed to delete labour standard: " + err.message, "error");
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
              Labour Standards & Crew Manning
            </h1>
            <Badge variant="cyan">{standards.length} CREW PROFILES</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Labour Standard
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
          title="Total Crew Allocated"
          value={totalCrew.toString()}
          unit=""
          icon={Users}
          colorVariant="emerald"
        />
        <StatCard
          title="Onboarded Techs"
          value={employees.length.toString()}
          unit=""
          icon={Briefcase}
          colorVariant="cyan"
        />
        <StatCard
          title="Avg Manning Cost"
          value={avgManningCost}
          unit=""
          icon={DollarSign}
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
              placeholder="Search labour profile by line or cost rate..."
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
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Work Center Line</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Standard Crew Size</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Std Labor / 1k Units</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Direct Blended Cost</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStandards.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No labour standards found. Click "+ Add Labour Standard" to create a new profile.
                  </td>
                </tr>
              ) : (
                filteredStandards.map((s) => (
                <tr key={s.id || s.standardId} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{s.lineName}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{s.standardId || s.id}</div>
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <Badge variant="cyan">{s.standardCrew} Crew Members</Badge>
                  </td>
                  <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>
                    {s.stdLaborHoursPer1kUnits} hrs / 1k units
                  </td>
                  <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#059669" }}>
                    {s.directCostPerHour} / hr
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <Badge variant="emerald">{s.status}</Badge>
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "right" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      <button
                        onClick={() => setViewingStandard(s)}
                        title="View Details"
                        style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        onClick={() => setEditingStandard({ ...s })}
                        title="Edit Standard"
                        style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => handleDelete(s.id || s.standardId, s.lineName)}
                        title="Delete Standard"
                        style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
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
      </Card>

      {/* ADD STANDARD MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Users size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Manning Standard
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                  <label className="form-label" style={{ marginBottom: 0 }}>Production Line *</label>
                  <QuickCreateButton
                    label="+ Add Line"
                    allowed={canManageMasterData}
                    onClick={() =>
                      startQuickCreate(navigate, {
                        returnTo: location.pathname,
                        modalKey: "add_labour_std",
                        targetField: "lineId",
                        draft: newStandard,
                        targetRoute: "/organization/lines",
                      })
                    }
                  />
                </div>
                <select
                  value={newStandard.lineId}
                  onChange={(e) => setNewStandard({ ...newStandard, lineId: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  {availableLines.map((l) => (
                    <option key={l.lineId || l.id} value={l.lineId || l.id}>{l.lineCode || l.lineId} — {l.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Standard Crew Count *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newStandard.standardCrew}
                    onChange={(e) => setNewStandard({ ...newStandard, standardCrew: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Std Hours / 1k Units</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={newStandard.stdLaborHoursPer1kUnits}
                    onChange={(e) => setNewStandard({ ...newStandard, stdLaborHoursPer1kUnits: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Direct Blended Labor Cost ($/hr)</label>
                <input
                  type="text"
                  placeholder="e.g. $25.00"
                  value={newStandard.directCostPerHour}
                  onChange={(e) => setNewStandard({ ...newStandard, directCostPerHour: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Standard
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STANDARD MODAL */}
      {editingStandard && (
        <div className="modal-backdrop" onClick={() => setEditingStandard(null)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Manning Standard — {editingStandard.lineName}
                </h2>
              </div>
              <button onClick={() => setEditingStandard(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Standard Crew Count *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingStandard.standardCrew}
                    onChange={(e) => setEditingStandard({ ...editingStandard, standardCrew: Number(e.target.value) })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Std Hours / 1k Units</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingStandard.stdLaborHoursPer1kUnits}
                    onChange={(e) => setEditingStandard({ ...editingStandard, stdLaborHoursPer1kUnits: Number(e.target.value) })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Direct Blended Labor Cost ($/hr)</label>
                <input
                  type="text"
                  value={editingStandard.directCostPerHour}
                  onChange={(e) => setEditingStandard({ ...editingStandard, directCostPerHour: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingStandard(null)}>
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
      {/* VIEW STANDARD MODAL */}
      {viewingStandard && (
        <div className="modal-backdrop" onClick={() => setViewingStandard(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Users size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Labour Standard Details
                </h2>
              </div>
              <button onClick={() => setViewingStandard(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ padding: "12px 16px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Production Line</div>
                <div style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>{viewingStandard.lineName}</div>
                <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--text-muted)", marginTop: "2px" }}>{viewingStandard.id}</div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Standard Crew</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#0284C7", marginTop: "4px" }}>{viewingStandard.standardCrew}</div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>Operators/Line</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Labor Hours / 1k Units</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#8C5B23", marginTop: "4px" }}>{viewingStandard.stdLaborHoursPer1kUnits}</div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>hrs per 1,000 units</div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Direct Blended Cost</div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#059669", marginTop: "4px" }}>{viewingStandard.directCostPerHour}</div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>per hour</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</div>
                  <div style={{ marginTop: "6px" }}>
                    <Badge variant="emerald">{viewingStandard.status || "Active"}</Badge>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewingStandard(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const toEdit = { ...viewingStandard };
                    setViewingStandard(null);
                    setEditingStandard(toEdit);
                  }}
                >
                  Edit Standard
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
