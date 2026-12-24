import React, { useState, useMemo, useEffect } from "react";
import {
  Clock,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Building2,
  Users,
  CheckCircle2
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import masterDataService from "../../../services/masterDataService";

export function ShiftsPage() {
  const { plants = [], setPlants, activePlantId } = useMasterData() || {};
  const { addToast } = useApp();

  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [plantFilter, setPlantFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isValidUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || "").trim());
  const defaultPlantUuid = useMemo(() => {
    if (isValidUuid(activePlantId) && plants.some((p) => p.id === activePlantId)) return activePlantId;
    return plants[0]?.id || "";
  }, [activePlantId, plants]);

  const [newShift, setNewShift] = useState({
    code: "",
    name: "",
    plantId: "",
    startTime: "06:00",
    endTime: "14:00",
    plannedHeadcount: "",
    isActive: true
  });

  useEffect(() => {
    if (!newShift.plantId && defaultPlantUuid) {
      setNewShift((prev) => ({ ...prev, plantId: defaultPlantUuid }));
    }
  }, [defaultPlantUuid]);

  const loadShifts = async () => {
    setLoading(true);
    try {
      const res = await masterDataService.getShifts(plantFilter !== "ALL" ? plantFilter : undefined);
      const data = res?.data?.data || res?.data || res;
      setShifts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn("Load shifts error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to load shifts.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShifts();
    masterDataService.getPlants().then((res) => {
      const data = res?.data !== undefined ? res.data : res;
      if (Array.isArray(data) && typeof setPlants === "function") setPlants(data);
    }).catch(() => {});
  }, [plantFilter]);

  const filteredShifts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shifts.filter((s) => {
      const matchesPlant = plantFilter === "ALL" || s.plantId === plantFilter;
      const matchesSearch =
        !q ||
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.code || "").toLowerCase().includes(q) ||
        String(s.plantName || "").toLowerCase().includes(q);
      return matchesPlant && matchesSearch;
    });
  }, [shifts, plantFilter, searchQuery]);

  const activeCount = useMemo(
    () => shifts.filter((s) => s.isActive !== false && s.status !== "Inactive").length,
    [shifts]
  );

  const totalHeadcount = useMemo(
    () => shifts.reduce((acc, s) => acc + (Number(s.plannedHeadcount) || 0), 0),
    [shifts]
  );

  const resolvePlantName = (shift) => {
    if (shift.plantName) return shift.plantName;
    const p = plants.find((plt) => plt.id === shift.plantId || plt.plantId === shift.plantId);
    return p?.name || "—";
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newShift.name.trim()) {
      addToast("Shift name is required.", "warning");
      return;
    }
    setIsSubmitting(true);
    try {
      await masterDataService.createShift({
        ...newShift,
        plantId: newShift.plantId || defaultPlantUuid,
        plannedHeadcount: newShift.plannedHeadcount === "" ? null : Number(newShift.plannedHeadcount)
      });
      addToast(`Shift "${newShift.name}" created successfully!`, "success");
      setIsModalOpen(false);
      setNewShift({
        code: "",
        name: "",
        plantId: defaultPlantUuid,
        startTime: "06:00",
        endTime: "14:00",
        plannedHeadcount: "",
        isActive: true
      });
      await loadShifts();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to create shift.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingShift) return;
    setIsSubmitting(true);
    try {
      await masterDataService.updateShift(editingShift.id, {
        name: editingShift.name,
        code: editingShift.code,
        plantId: editingShift.plantId,
        startTime: editingShift.startTime,
        endTime: editingShift.endTime,
        plannedHeadcount: editingShift.plannedHeadcount === "" || editingShift.plannedHeadcount == null ? null : Number(editingShift.plannedHeadcount),
        isActive: editingShift.isActive !== false && editingShift.status !== "Inactive"
      });
      addToast(`Shift "${editingShift.name}" updated successfully!`, "success");
      setEditingShift(null);
      await loadShifts();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to update shift.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (shift) => {
    if (!window.confirm(`Delete shift "${shift.name}" (${shift.code})?`)) return;
    try {
      await masterDataService.deleteShift(shift.id);
      addToast(`Shift "${shift.name}" deleted.`, "success");
      await loadShifts();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to delete shift.", "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", width: "100%", maxWidth: "1600px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Plant Shifts & Schedules
          </h1>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Configure operating shift windows, start/end times, and planned crew headcount per facility.
          </p>
        </div>
        <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)}>
          Add Shift
        </Button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <StatCard label="Total Shifts" value={shifts.length} icon={Clock} color="#C89547" />
        <StatCard label="Active Shifts" value={activeCount} icon={CheckCircle2} color="#10B981" />
        <StatCard label="Planned Headcount" value={totalHeadcount} icon={Users} color="#3B82F6" />
        <StatCard label="Facilities Covered" value={plants.length} icon={Building2} color="#8B5CF6" />
      </div>

      {/* Filters & Table */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
          <div style={{ position: "relative", flex: "1 1 260px", maxWidth: "360px" }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              placeholder="Search shift code, name, or plant..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ width: "100%", paddingLeft: "36px" }}
            />
          </div>

          <select
            value={plantFilter}
            onChange={(e) => setPlantFilter(e.target.value)}
            className="form-input"
            style={{ minWidth: "200px" }}
          >
            <option value="ALL">All Plants</option>
            {plants.map((p) => (
              <option key={p.id || p.plantId} value={p.id || p.plantId}>
                {p.name || p.code}
              </option>
            ))}
          </select>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "var(--text-secondary)", fontSize: "11px", textTransform: "uppercase" }}>
                <th style={{ padding: "10px 12px" }}>Code</th>
                <th style={{ padding: "10px 12px" }}>Shift Name</th>
                <th style={{ padding: "10px 12px" }}>Plant</th>
                <th style={{ padding: "10px 12px" }}>Start Time</th>
                <th style={{ padding: "10px 12px" }}>End Time</th>
                <th style={{ padding: "10px 12px" }}>Planned Headcount</th>
                <th style={{ padding: "10px 12px" }}>Status</th>
                <th style={{ padding: "10px 12px", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ padding: "28px", textAlign: "center", color: "var(--text-muted)" }}>
                    Loading shifts...
                  </td>
                </tr>
              ) : filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: "28px", textAlign: "center", color: "var(--text-muted)" }}>
                    No shifts configured yet. Click "Add Shift" to create one.
                  </td>
                </tr>
              ) : (
                filteredShifts.map((s) => {
                  const active = s.isActive !== false && s.status !== "Inactive";
                  return (
                    <tr key={s.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#B27E33" }}>
                        {s.code}
                      </td>
                      <td style={{ padding: "12px", fontWeight: 600, color: "var(--text-primary)" }}>{s.name}</td>
                      <td style={{ padding: "12px", color: "var(--text-secondary)" }}>{resolvePlantName(s)}</td>
                      <td style={{ padding: "12px", fontFamily: "var(--font-mono)" }}>{s.startTime || "—"}</td>
                      <td style={{ padding: "12px", fontFamily: "var(--font-mono)" }}>{s.endTime || "—"}</td>
                      <td style={{ padding: "12px" }}>{s.plannedHeadcount ?? "—"}</td>
                      <td style={{ padding: "12px" }}>
                        <Badge variant={active ? "emerald" : "slate"}>{active ? "Active" : "Inactive"}</Badge>
                      </td>
                      <td style={{ padding: "12px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "6px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={Edit2}
                            onClick={() =>
                              setEditingShift({
                                ...s,
                                startTime: String(s.startTime || "06:00").slice(0, 5),
                                endTime: String(s.endTime || "14:00").slice(0, 5),
                                isActive: s.isActive !== false && s.status !== "Inactive"
                              })
                            }
                          >
                            Edit
                          </Button>
                          <Button variant="secondary" size="sm" icon={Trash2} onClick={() => handleDelete(s)}>
                            Delete
                          </Button>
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

      {/* ADD SHIFT MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Clock size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Create Shift</h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Shift Code</label>
                  <input
                    type="text"
                    placeholder="SHF-A"
                    value={newShift.code}
                    onChange={(e) => setNewShift({ ...newShift, code: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Shift Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Morning Shift A"
                    value={newShift.name}
                    onChange={(e) => setNewShift({ ...newShift, name: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Plant *</label>
                <select
                  value={newShift.plantId}
                  onChange={(e) => setNewShift({ ...newShift, plantId: e.target.value })}
                  className="form-input"
                  required
                >
                  {plants.map((p) => (
                    <option key={p.id || p.plantId} value={p.id || p.plantId}>
                      {p.name || p.code}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={newShift.startTime}
                    onChange={(e) => setNewShift({ ...newShift, startTime: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">End Time *</label>
                  <input
                    type="time"
                    required
                    value={newShift.endTime}
                    onChange={(e) => setNewShift({ ...newShift, endTime: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Headcount</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 12"
                    value={newShift.plannedHeadcount}
                    onChange={(e) => setNewShift({ ...newShift, plannedHeadcount: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Save Shift"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SHIFT MODAL */}
      {editingShift && (
        <div className="modal-backdrop" onClick={() => setEditingShift(null)}>
          <div className="modal-content" style={{ maxWidth: "500px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Shift — {editingShift.code}
                </h2>
              </div>
              <button onClick={() => setEditingShift(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Shift Code</label>
                  <input
                    type="text"
                    value={editingShift.code || ""}
                    onChange={(e) => setEditingShift({ ...editingShift, code: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Shift Name *</label>
                  <input
                    type="text"
                    required
                    value={editingShift.name || ""}
                    onChange={(e) => setEditingShift({ ...editingShift, name: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Plant</label>
                  <select
                    value={editingShift.plantId || ""}
                    onChange={(e) => setEditingShift({ ...editingShift, plantId: e.target.value })}
                    className="form-input"
                  >
                    {plants.map((p) => (
                      <option key={p.id || p.plantId} value={p.id || p.plantId}>
                        {p.name || p.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    value={editingShift.isActive ? "Active" : "Inactive"}
                    onChange={(e) => setEditingShift({ ...editingShift, isActive: e.target.value === "Active" })}
                    className="form-input"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={editingShift.startTime || "06:00"}
                    onChange={(e) => setEditingShift({ ...editingShift, startTime: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">End Time *</label>
                  <input
                    type="time"
                    required
                    value={editingShift.endTime || "14:00"}
                    onChange={(e) => setEditingShift({ ...editingShift, endTime: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Headcount</label>
                  <input
                    type="number"
                    min="0"
                    value={editingShift.plannedHeadcount ?? ""}
                    onChange={(e) => setEditingShift({ ...editingShift, plannedHeadcount: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingShift(null)}>Cancel</Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Updating..." : "Update Shift"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
