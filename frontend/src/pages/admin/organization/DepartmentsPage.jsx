import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Building2,
  Users,
  Plus,
  Search,
  Filter,
  X,
  Edit2,
  Trash2,
  Eye,
  Layers,
  ShieldCheck,
  Briefcase,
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
import {
  startQuickCreate,
  consumeQuickCreateResume,
  getQuickCreateTargetContext,
  completeQuickCreateAndReturn,
  cancelQuickCreateAndReturn,
} from "../../../utils/quickCreateNav";

export function DepartmentsPage() {
  const { departments = [], setDepartments, addDepartment, updateDepartment, deleteDepartment, plants = [], setPlants, employees = [], activePlantId } = useMasterData();
  const { addToast } = useApp();
  const { currentRole, role } = useRole() || {};
  const roleIdToken = String(currentRole?.id || currentRole?.code || role || "").toLowerCase();
  const canManageMasterData = isAdminRole(currentRole || role) || ["plant_manager"].includes(roleIdToken);
  const navigate = useNavigate();
  const location = useLocation();
  const [quickCreateCtx, setQuickCreateCtx] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadDepartments = async () => {
    try {
      const res = await masterDataService.getDepartments();
      const data = res?.data?.data || res?.data || res;
      if (Array.isArray(data) && typeof setDepartments === "function") {
        setDepartments(data);
      }
    } catch (err) {
      console.warn("Depts load:", err.message);
    }
  };

  useEffect(() => {
    loadDepartments();
    masterDataService.getPlants().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setPlants === "function") setPlants(data);
    }).catch(() => {});

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const updatedDraft = { ...resume.draft };
      if (resume.result?.id && resume.targetField === "plantId") {
        updatedDraft.plantId = resume.result.id;
      }
      if (resume.modalKey === "edit_department") {
        setEditingDept(updatedDraft);
      } else {
        setNewDept((prev) => ({ ...prev, ...updatedDraft }));
        setIsModalOpen(true);
      }
      return;
    }

    const qc = getQuickCreateTargetContext(location, ["/organization/departments"]);
    if (qc) {
      setQuickCreateCtx(qc);
      setIsModalOpen(true);
    }
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [plantFilter, setPlantFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [viewingDept, setViewingDept] = useState(null);

  const isValidUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || "").trim());
  const defaultPlantUuid = useMemo(() => {
    if (isValidUuid(activePlantId) && plants.some((p) => p.id === activePlantId)) return activePlantId;
    return plants[0]?.id || "";
  }, [activePlantId, plants]);

  const [newDept, setNewDept] = useState({
    code: "",
    name: "",
    plantId: "",
    deptHead: "",
    operatingShifts: "",
    costCenter: ""
  });

  useEffect(() => {
    if (!newDept.plantId && defaultPlantUuid) {
      setNewDept((prev) => ({ ...prev, plantId: defaultPlantUuid }));
    }
  }, [defaultPlantUuid]);

  const totalPersonnel = useMemo(() => {
    return employees.length || 0;
  }, [employees]);

  const filteredDepts = useMemo(() => {
    return departments.filter((d) => {
      const matchesPlant = plantFilter === "ALL" || d.plantId === plantFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (d.name || "").toLowerCase().includes(q) ||
        (d.code || "").toLowerCase().includes(q) ||
        (d.deptHead || "").toLowerCase().includes(q) ||
        (d.costCenter || "").toLowerCase().includes(q);

      return matchesPlant && matchesSearch;
    });
  }, [departments, plantFilter, searchQuery]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!newDept.name.trim() || !newDept.code.trim()) {
      addToast("Please provide Department Code and Department Name.", "warning");
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await addDepartment({
        ...newDept,
        plantId: isValidUuid(newDept.plantId) ? newDept.plantId : defaultPlantUuid,
      });
      await loadDepartments();
      addToast(`Department "${created?.name || newDept.name}" registered!`, "success");
      setIsModalOpen(false);
      setNewDept({
        code: "",
        name: "",
        plantId: defaultPlantUuid,
        deptHead: "",
        operatingShifts: "",
        costCenter: ""
      });
      if (quickCreateCtx) {
        completeQuickCreateAndReturn(navigate, created || { name: newDept.name.trim(), code: newDept.code.trim().toUpperCase() });
      }
    } catch (err) {
      addToast(err.message || "Failed to create Department.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (!editingDept.name.trim() || !editingDept.code.trim()) {
      addToast("Please provide department name and code.", "warning");
      return;
    }

    updateDepartment(editingDept.departmentId || editingDept.id, editingDept);
    addToast(`Department "${editingDept.name}" updated successfully!`, "success");
    setEditingDept(null);
  };

  const handleDelete = (departmentId, name) => {
    if (window.confirm(`Are you sure you want to delete Department "${name}"?`)) {
      deleteDepartment(departmentId);
      addToast(`Department "${name}" deleted.`, "info");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Enterprise Department Hierarchy
            </h1>
            <Badge variant="cyan">{departments.length} DEPARTMENTS</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Department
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
          title="Departments"
          value={departments.length.toString()}
          unit=""
          icon={Building2}
          colorVariant="emerald"
        />
        <StatCard
          title="Direct Plant Labor"
          value={totalPersonnel.toString()}
          unit=""
          icon={Users}
          colorVariant="cyan"
        />
        <StatCard
          title="Cost Centers"
          value={departments.length.toString()}
          unit=""
          icon={Briefcase}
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
              placeholder="Search department name, code, manager or cost center..."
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
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Dept Code</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department Head / Lead</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Cost Center</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDepts.map((d) => {
                const plantName = plants.find((p) => p.id === d.plantId)?.name?.split(" - ")[0] || "Plant 1 (Meat Processing)";
                return (
                  <tr key={d.departmentId || d.id || d.code} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                      {d.code}
                    </td>
                    <td style={{ padding: "12px 16px", fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>
                      {d.name}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-primary)", fontWeight: 600 }}>
                      {d.deptHead || d.managerName}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <Building2 size={12} color="#C89547" />
                        <span>{plantName}</span>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontSize: "12px", color: "#6B5B4E" }}>
                      {d.costCenter}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="emerald">{d.status || "Active"}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setViewingDept(d)}
                          title="View Department Details"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => setEditingDept({ ...d })}
                          title="Edit Department"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDelete(d.departmentId || d.id, d.name)}
                          title="Delete Department"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD DEPT MODAL */}
      {isModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setIsModalOpen(false);
            if (quickCreateCtx) cancelQuickCreateAndReturn(navigate);
          }}
        >
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Building2 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Department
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
                  Quick Create Mode: After saving, you will return directly to your previous form with this Department selected.
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Dept Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. MAINT"
                    value={newDept.code}
                    onChange={(e) => setNewDept({ ...newDept, code: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Department *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Maintenance & Engineering"
                    value={newDept.name}
                    onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Department Head / Manager</label>
                  <input
                    type="text"
                    placeholder="e.g. Robert Thorne"
                    value={newDept.deptHead}
                    onChange={(e) => setNewDept({ ...newDept, deptHead: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Plant</label>
                    {!quickCreateCtx && (
                      <QuickCreateButton
                        label="+ Add Plant"
                        allowed={canManageMasterData}
                        onClick={() =>
                          startQuickCreate(navigate, {
                            returnTo: location.pathname,
                            modalKey: "add_department",
                            targetField: "plantId",
                            draft: newDept,
                            targetRoute: "/organization/plants",
                          })
                        }
                      />
                    )}
                  </div>
                  <select
                    value={newDept.plantId}
                    onChange={(e) => setNewDept({ ...newDept, plantId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Cost Center Code</label>
                  <input
                    type="text"
                    placeholder="e.g. CC-4010"
                    value={newDept.costCenter}
                    onChange={(e) => setNewDept({ ...newDept, costCenter: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Operating Shifts</label>
                  <input
                    type="text"
                    placeholder="e.g. 3 Shifts (24/7 Continuous)"
                    value={newDept.operatingShifts}
                    onChange={(e) => setNewDept({ ...newDept, operatingShifts: e.target.value })}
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
                  {isSubmitting ? "Saving..." : "Save Department"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT DEPT MODAL */}
      {editingDept && (
        <div className="modal-backdrop" onClick={() => setEditingDept(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Department — {editingDept.code}
                </h2>
              </div>
              <button onClick={() => setEditingDept(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Department Name *</label>
                <input
                  type="text"
                  required
                  value={editingDept.name}
                  onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Department Head</label>
                  <input
                    type="text"
                    value={editingDept.deptHead}
                    onChange={(e) => setEditingDept({ ...editingDept, deptHead: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Cost Center</label>
                  <input
                    type="text"
                    value={editingDept.costCenter}
                    onChange={(e) => setEditingDept({ ...editingDept, costCenter: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingDept(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Department
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* VIEW DEPT MODAL */}
      {viewingDept && (
        <div className="modal-backdrop" onClick={() => setViewingDept(null)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Building2 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Department Details
                </h2>
              </div>
              <button onClick={() => setViewingDept(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department Code</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{viewingDept.code}</div>
                </div>
                <Badge variant="emerald">{viewingDept.status || "Active"}</Badge>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department Name</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>{viewingDept.name}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department Head</div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "4px" }}>{viewingDept.deptHead || viewingDept.managerName || "N/A"}</div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "14px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant Facility</div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Building2 size={13} color="#C89547" />
                    <span>{plants.find((p) => p.id === viewingDept.plantId)?.name || viewingDept.plantId || "All Sites"}</span>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Cost Center</div>
                  <div style={{ fontSize: "13px", fontFamily: "var(--font-mono)", color: "#6B5B4E", marginTop: "4px" }}>{viewingDept.costCenter || "CC-General"}</div>
                </div>
              </div>

              {viewingDept.operatingShifts && (
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Operating Shifts</div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>{viewingDept.operatingShifts}</div>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewingDept(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const toEdit = { ...viewingDept };
                    setViewingDept(null);
                    setEditingDept(toEdit);
                  }}
                >
                  Edit Department
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
