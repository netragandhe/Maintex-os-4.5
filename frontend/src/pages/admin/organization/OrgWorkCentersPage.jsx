import React, { useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Layers,
  Building2,
  CheckCircle2,
  Cpu,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  Eye,
  Gauge,
  Zap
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

export function OrgWorkCentersPage() {
  const { workCenters = [], setWorkCenters, addWorkCenter, updateWorkCenter, deleteWorkCenter, lines = [], setLines, assets = [], plants = [] } = useMasterData();
  const { currentRole, role: authRole } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || authRole || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || authRole) || ["plant_manager"].includes(roleIdToken);
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const fetchWorkCenters = async () => {
    try {
      const res = await masterDataService.getWorkCenters();
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setWorkCenters === "function") {
        setWorkCenters(data);
      }
    } catch (err) {
      console.warn("Live work centers fetch:", err.message);
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [lineFilter, setLineFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWC, setEditingWC] = useState(null);
  const [viewingWC, setViewingWC] = useState(null);

  const [newWC, setNewWC] = useState({
    code: "",
    name: "",
    lineId: lines[0]?.lineId || lines[0]?.id || "",
    capacity: "35,000 BPH"
  });

  React.useEffect(() => {
    fetchWorkCenters();
    masterDataService.getLines().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setLines === "function") setLines(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result?.id && resume.targetField === "lineId") {
        restored.lineId = resume.result.id;
        restored.lineName = resume.result.name || restored.lineName || "";
      }
      if (resume.modalKey === "edit_wc") {
        setEditingWC(restored);
      } else {
        setNewWC((prev) => ({ ...prev, ...restored }));
        setIsModalOpen(true);
      }
    }
  }, []);

  const filteredWCs = useMemo(() => {
    return workCenters.filter((w) => {
      const matchesLine = lineFilter === "ALL" || w.lineId === lineFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (w.name || "").toLowerCase().includes(q) ||
        (w.code || "").toLowerCase().includes(q) ||
        (w.lineName || "").toLowerCase().includes(q);

      return matchesLine && matchesSearch;
    });
  }, [workCenters, lineFilter, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newWC.code.trim() || !newWC.name.trim()) {
      addToast("Please provide work center code and name.", "warning");
      return;
    }

    try {
      const created = await addWorkCenter(newWC);
      addToast(`Work Center "${created?.name || newWC.name}" created in database!`, "success");
      setIsModalOpen(false);
      setNewWC({ code: "", name: "", lineId: lines[0]?.lineId || lines[0]?.id || "", capacity: "35,000 BPH" });
      await fetchWorkCenters();
    } catch (err) {
      addToast(`Failed to create work center: ${err.message}`, "error");
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingWC.name.trim()) {
      addToast("Please provide work center name.", "warning");
      return;
    }

    try {
      const idToUpdate = editingWC.id || editingWC.workCenterId || editingWC.code;
      await updateWorkCenter(idToUpdate, editingWC);
      addToast(`Work Center "${editingWC.name}" updated in database!`, "success");
      setEditingWC(null);
      await fetchWorkCenters();
    } catch (err) {
      addToast(`Failed to update work center: ${err.message}`, "error");
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete Work Center "${name}" from database?`)) {
      try {
        await deleteWorkCenter(id);
        addToast(`Work Center "${name}" deleted from database.`, "info");
        if (viewingWC && (viewingWC.id === id || viewingWC.workCenterId === id || viewingWC.code === id)) {
          setViewingWC(null);
        }
        if (editingWC && (editingWC.id === id || editingWC.workCenterId === id || editingWC.code === id)) {
          setEditingWC(null);
        }
        await fetchWorkCenters();
      } catch (err) {
        addToast(`Failed to delete work center: ${err.message}`, "error");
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
              Organization Work Centers & Machine Cells
            </h1>
            <Badge variant="cyan">{workCenters.length} CELLS CONFIGURED</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Work Center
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
          title="Active Work Centers"
          value={workCenters.length.toString()}
          unit=""
          icon={Layers}
          colorVariant="emerald"
        />
        <StatCard
          title="Connected Assets"
          value={assets.length.toString()}
          unit=""
          icon={Cpu}
          colorVariant="cyan"
        />
        <StatCard
          title="Cell Reliability"
          value="99.4%"
          unit=""
          icon={Gauge}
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
              placeholder="Search work center name, code or line..."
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
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Parent Lines</option>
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
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>WC Code</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Work Center Cell Name</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Parent Line</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Rated Speed</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredWCs.length > 0 ? (
                filteredWCs.map((w) => (
                  <tr key={w.id || w.workCenterId || w.code} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                      {w.code}
                    </td>
                    <td style={{ padding: "12px 16px", fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>
                      {w.name}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <Layers size={12} color="#C89547" />
                        <span>{w.lineName}</span>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#D97706" }}>
                      {w.capacity}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{w.status}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setViewingWC({ ...w })}
                          title="View Work Center Details"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => setEditingWC({ ...w })}
                          title="Edit Work Center"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDelete(w.id || w.workCenterId, w.name)}
                          title="Delete Work Center"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-muted)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                      <Cpu size={40} strokeWidth={1.5} color="var(--text-muted)" style={{ opacity: 0.5 }} />
                      <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)" }}>
                        No Work Centers registered yet
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", maxWidth: "420px" }}>
                        Click &quot;+ Add Work Center&quot; to configure your equipment cells and machines.
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD WC MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Cpu size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Machine Cell / Work Center
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">WC Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PACK-01"
                    value={newWC.code}
                    onChange={(e) => setNewWC({ ...newWC, code: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Cell Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Automated Case Packer"
                    value={newWC.name}
                    onChange={(e) => setNewWC({ ...newWC, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Parent Line</label>
                    <QuickCreateButton
                      label="+ Add Line"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_wc",
                          targetField: "lineId",
                          draft: newWC,
                          targetRoute: "/organization/lines",
                        })
                      }
                    />
                  </div>
                  <select
                    value={newWC.lineId}
                    onChange={(e) => setNewWC({ ...newWC, lineId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {lines.map((l) => (
                      <option key={l.lineId || l.id} value={l.lineId || l.id}>{l.lineCode || l.code} — {l.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Rated Speed</label>
                  <input
                    type="text"
                    value={newWC.capacity}
                    onChange={(e) => setNewWC({ ...newWC, capacity: e.target.value })}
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
                  Save Work Center
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT WC MODAL */}
      {editingWC && (
        <div className="modal-backdrop" onClick={() => setEditingWC(null)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Work Center — {editingWC.code}
                </h2>
              </div>
              <button onClick={() => setEditingWC(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Work Center Name *</label>
                <input
                  type="text"
                  required
                  value={editingWC.name}
                  onChange={(e) => setEditingWC({ ...editingWC, name: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Parent Line</label>
                    <QuickCreateButton
                      label="+ Add Line"
                      allowed={canManageMasterData}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_wc",
                          editingId: editingWC.id || editingWC.workCenterId || editingWC.code,
                          targetField: "lineId",
                          draft: editingWC,
                          targetRoute: "/organization/lines",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editingWC.lineId}
                    onChange={(e) => setEditingWC({ ...editingWC, lineId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {lines.map((l) => (
                      <option key={l.lineId || l.id} value={l.lineId || l.id}>{l.lineCode || l.code} — {l.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Rated Speed</label>
                  <input
                    type="text"
                    value={editingWC.capacity}
                    onChange={(e) => setEditingWC({ ...editingWC, capacity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingWC(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Work Center
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW WORK CENTER DETAILS MODAL */}
      {viewingWC && (
        <div className="modal-backdrop" onClick={() => setViewingWC(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Eye size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Work Center Cell Details
                </h2>
              </div>
              <button onClick={() => setViewingWC(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "12px", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>WC Code</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)", marginTop: "4px" }}>
                    {viewingWC.code || viewingWC.id}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant="emerald">{viewingWC.status || "Active"}</Badge>
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Work Center Cell Name</div>
                <div style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>
                  {viewingWC.name}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Parent Production Line</div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-secondary)", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Layers size={13} color="#C89547" />
                    <span>{viewingWC.lineName || lines.find((l) => l.lineId === viewingWC.lineId || l.id === viewingWC.lineId)?.name || "Line 1 — Aseptic Bottling"}</span>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Rated Speed / Capacity</div>
                  <div style={{ fontSize: "14px", fontWeight: 800, color: "#D97706", fontFamily: "var(--font-mono)", marginTop: "4px" }}>
                    {viewingWC.capacity || "35,000 BPH"}
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Category</div>
                  <div style={{ marginTop: "4px" }}>
                    <Badge variant="cyan">{viewingWC.category || "PACKAGING"}</Badge>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Cell Reliability</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#059669", marginTop: "4px" }}>
                    99.4% Audited
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" , flexWrap: "wrap" }}>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => handleDelete(viewingWC.id || viewingWC.workCenterId, viewingWC.name)}
                  style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Trash2 size={13} /> Delete
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setEditingWC({ ...viewingWC });
                      setViewingWC(null);
                    }}
                    style={{ fontSize: "12px", padding: "6px 12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Edit2 size={13} /> Edit
                  </Button>
                  <Button variant="secondary" onClick={() => setViewingWC(null)} style={{ fontSize: "12px", padding: "6px 12px" }}>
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
