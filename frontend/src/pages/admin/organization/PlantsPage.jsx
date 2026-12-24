import React, { useState, useMemo, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Building2,
  Plus,
  MapPin,
  Layers,
  X,
  Gauge,
  Edit2,
  Trash2,
  Eye,
  Clock,
  Calendar,
  Globe,
  Hash,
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

export function PlantsPage() {
  const { plants: contextPlants = [], setPlants: setContextPlants, updatePlant, deletePlant, lines = [], activePlantId } = useMasterData();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const tableRef = useRef(null);
  const [quickCreateCtx, setQuickCreateCtx] = useState(null);

  const [localPlants, setLocalPlants] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlant, setEditingPlant] = useState(null);
  const [viewingPlant, setViewingPlant] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const plants = localPlants !== null ? localPlants : contextPlants;

  const fetchPlants = async () => {
    setLoading(true);
    try {
      const res = await masterDataService.getPlants();
      const data = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      if (Array.isArray(data)) {
        setLocalPlants(data);
        if (typeof setContextPlants === "function") {
          setContextPlants(data);
        }
      }
      setLoadError("");
    } catch (err) {
      console.warn("Failed to fetch plants:", err.message);
      setLoadError("Live plant data could not be loaded. Showing available plant records.");
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchPlants();
    const qc = getQuickCreateTargetContext(location, ["/organization/plants"]);
    if (qc) {
      setQuickCreateCtx(qc);
      setIsModalOpen(true);
    }
  }, []);

  const [newPlant, setNewPlant] = useState({
    code: "",
    name: "",
    city: "",
    state: "",
    country: "Canada",
    timezone: "America/Toronto (EST)",
    dailyCapacity: "",
    status: "Active"
  });

  const totalLines = useMemo(() => lines.length, [lines]);

  const totalRatedCapacity = useMemo(() => {
    const sum = plants.reduce((acc, p) => {
      const raw = p.dailyCapacity || p.ratedCapacity || "";
      const num = parseInt(String(raw).replace(/[^0-9]/g, ""), 10);
      return acc + (Number.isNaN(num) ? 0 : num);
    }, 0);
    if (sum >= 1000) {
      return `${Math.round(sum / 1000)}k`;
    }
    return sum.toString();
  }, [plants]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newPlant.name.trim() || !newPlant.code.trim()) {
      addToast("Please provide plant name and code.", "warning");
      return;
    }

    setIsSubmitting(true);
    const loc = `${newPlant.city || ""}${newPlant.state ? `, ${newPlant.state}` : ""}${newPlant.country ? `, ${newPlant.country}` : ""}`.replace(/^,\s*/, "") || newPlant.location || "";
    const plantPayload = {
      ...newPlant,
      code: newPlant.code.trim().toUpperCase(),
      name: newPlant.name.trim(),
      city: newPlant.city.trim(),
      state: newPlant.state.trim(),
      country: newPlant.country.trim(),
      location: loc
    };
    try {
      const res = await masterDataService.createPlant(plantPayload);
      const created = res?.data !== undefined ? res.data : res;
      addToast(`Plant "${plantPayload.name}" added successfully!`, "success");
      setIsModalOpen(false);
      setNewPlant({
        code: "",
        name: "",
        city: "",
        state: "",
        country: "Canada",
        timezone: "America/Toronto (EST)",
        dailyCapacity: "",
        status: "Active"
      });
      await fetchPlants();
      if (quickCreateCtx) {
        completeQuickCreateAndReturn(navigate, created || plantPayload);
      }
    } catch (err) {
      addToast(`Failed to create plant: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingPlant.name.trim() || !editingPlant.code.trim()) {
      addToast("Please provide plant name and code.", "warning");
      return;
    }

    setIsSubmitting(true);
    const loc = `${editingPlant.city || ""}${editingPlant.state ? `, ${editingPlant.state}` : ""}${editingPlant.country ? `, ${editingPlant.country}` : ""}`.replace(/^,\s*/, "") || editingPlant.city || editingPlant.location || "";
    const targetId = editingPlant.id || editingPlant.plantId || editingPlant.code;
    const updatePayload = {
      ...editingPlant,
      location: loc
    };
    try {
      await masterDataService.updatePlant(targetId, updatePayload);
      if (typeof updatePlant === "function") {
        updatePlant(targetId, updatePayload);
      }
      addToast(`Plant "${editingPlant.name}" updated!`, "success");
      setEditingPlant(null);
      await fetchPlants();
    } catch (err) {
      addToast(`Failed to update plant: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (plantId, name) => {
    if (window.confirm(`Are you sure you want to delete Plant "${name}"? This will permanently delete it from the database.`)) {
      try {
        await masterDataService.deletePlant(plantId);
        addToast(`Plant "${name}" deleted from database.`, "success");
        setLocalPlants((prev) => (prev || []).filter((p) => p.id !== plantId && p.plantId !== plantId && p.code !== plantId));
        if (typeof deletePlant === "function") {
          deletePlant(plantId);
        }
        if (editingPlant && (editingPlant.id === plantId || editingPlant.plantId === plantId)) {
          setEditingPlant(null);
        }
        if (viewingPlant && (viewingPlant.id === plantId || viewingPlant.plantId === plantId)) {
          setViewingPlant(null);
        }
        await fetchPlants();
      } catch (err) {
        addToast(`Failed to delete plant: ${err.message}`, "error");
      }
    }
  };

  const openEditFromView = (plant) => {
    setViewingPlant(null);
    setEditingPlant({
      ...plant,
      city: plant.city || (plant.location ? plant.location.split(",")[0]?.trim() : ""),
      state: plant.state || (plant.location ? plant.location.split(",")[1]?.trim() : ""),
      country: plant.country || (plant.location ? plant.location.split(",")[2]?.trim() : ""),
      status: plant.status || (plant.isActive ? "Active" : "Inactive")
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Plant Management
            </h1>
            <Badge variant="emerald">{plants.length} {plants.length === 1 ? "Plant" : "Plants"}</Badge>
          </div>
          <div style={{ marginTop: "7px", color: "var(--text-secondary)", fontSize: "12px" }}>Manage facilities, operational status, production lines and plant capacity.</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {loading && <Badge variant="cyan">LOADING</Badge>}
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Plant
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
          title="Active Plants"
          value={plants.length.toString()}
          unit=""
          icon={Building2}
          colorVariant="emerald"
          onClick={() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
        <StatCard
          title="Production Lines"
          value={totalLines.toString()}
          unit=""
          icon={Layers}
          colorVariant="cyan"
          onClick={() => navigate("/organization/lines")}
        />
        <StatCard
          title="Daily Capacity"
          value={totalRatedCapacity}
          unit=""
          icon={Gauge}
          colorVariant="amber"
          onClick={() => {
            if (plants[0]) {
              setViewingPlant(plants[0]);
            } else {
              tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }}
        />

      </div>

      {/* Main Table Card */}
      <div ref={tableRef} style={{ scrollMarginTop: "16px" }}>
      <Card
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid var(--border-subtle)",
          borderRadius: "14px",
          overflow: "hidden"
        }}
      >
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant Code</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant Name</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Location</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Timezone</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Production Lines</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>Loading plant records...</td></tr>
              ) : plants.length > 0 ? (
                plants.map((p) => {
                  const plantLines = lines.filter((l) => l.plantId === (p.id || p.plantId)).length;
                  return (
                    <tr key={p.id || p.plantId || p.code} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 800, color: "#8C5B23" }}>
                        {p.code || p.id}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{p.name}</div>
                        {(p.id === activePlantId || p.plantId === activePlantId || p.code === activePlantId) && <Badge variant="cyan" style={{ marginTop: "4px" }}>Active Current Plant</Badge>}
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <MapPin size={12} color="#C89547" />
                          <span>{p.location || `${p.city || ""}${p.state ? `, ${p.state}` : ""}${p.country ? `, ${p.country}` : ""}` || "—"}</span>
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-secondary)" }}>
                        {p.timezone || "—"}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant="cyan">{plantLines} Active Lines</Badge>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant={p.status === "Inactive" || p.isActive === false ? "amber" : "emerald"}>
                          {p.status || (p.isActive === false ? "Inactive" : "Active")}
                        </Badge>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <button
                            onClick={() => setViewingPlant(p)}
                            title="View Plant Details"
                            style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={() => openEditFromView(p)}
                            title="Edit Plant"
                            style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(p.id || p.plantId || p.code, p.name)}
                            title="Delete Plant"
                            style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-muted)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
                      <Building2 size={40} strokeWidth={1.5} color="var(--text-muted)" style={{ opacity: 0.5 }} />
                      <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)" }}>
                        No Plants added yet
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", maxWidth: "420px" }}>
                        Click &quot;+ Add Plant&quot; to add your facility, location, and capacity.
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

      {/* VIEW PLANT DETAILS MODAL */}
      {viewingPlant && (
        <div className="modal-backdrop" onClick={() => setViewingPlant(null)}>
          <div className="modal-content" style={{ maxWidth: "600px", margin: "16px", backgroundColor: "#FFFFFF", borderRadius: "14px", overflow: "hidden" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Building2 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Plant Facility Details — {viewingPlant.code || viewingPlant.name}
                </h2>
              </div>
              <button onClick={() => setViewingPlant(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Summary Card Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 16px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "10px", border: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Facility Name</div>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>{viewingPlant.name}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px" }}>Code: <strong>{viewingPlant.code || viewingPlant.id}</strong></div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <Badge variant={viewingPlant.status === "Inactive" || viewingPlant.isActive === false ? "amber" : "emerald"}>
                    {viewingPlant.status || (viewingPlant.isActive === false ? "Inactive" : "Active")}
                  </Badge>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                    {lines.filter((l) => l.plantId === (viewingPlant.id || viewingPlant.plantId)).length} Active Lines
                  </div>
                </div>
              </div>

              {/* Detailed DB Fields Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <MapPin size={11} color="#C89547" /> City
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingPlant.city || viewingPlant.location?.split(",")[0]?.trim() || "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <MapPin size={11} color="#C89547" /> State / Province
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingPlant.state || viewingPlant.location?.split(",")[1]?.trim() || "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Globe size={11} color="#C89547" /> Country
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingPlant.country || viewingPlant.location?.split(",")[2]?.trim() || "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Clock size={11} color="#C89547" /> Timezone
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingPlant.timezone || "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Gauge size={11} color="#C89547" /> Daily Capacity
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>
                    {viewingPlant.dailyCapacity || viewingPlant.capacity || "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <MapPin size={11} color="#C89547" /> Full Location
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "4px", wordBreak: "break-word" }}>
                    {viewingPlant.location || `${viewingPlant.city || ""}${viewingPlant.state ? `, ${viewingPlant.state}` : ""}${viewingPlant.country ? `, ${viewingPlant.country}` : ""}` || "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Calendar size={11} color="#C89547" /> Created On
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    {viewingPlant.createdAt ? new Date(viewingPlant.createdAt).toLocaleString("en-IN") : "—"}
                  </div>
                </div>

                <div style={{ padding: "10px 12px", backgroundColor: "#FAFAFA", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Clock size={11} color="#C89547" /> Last Updated
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    {viewingPlant.updatedAt ? new Date(viewingPlant.updatedAt).toLocaleString("en-IN") : "—"}
                  </div>
                </div>
              </div>

              {/* Database ID Footer */}
              <div style={{ padding: "8px 12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", fontSize: "11px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "6px" }}>
                <Hash size={12} />
                <span>Record ID:</span>
                <span style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{viewingPlant.id}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <Button variant="secondary" onClick={() => setViewingPlant(null)} style={{ fontSize: "12px" }}>
                  Close
                </Button>
                <Button variant="primary" icon={Edit2} onClick={() => openEditFromView(viewingPlant)} style={{ fontSize: "12px" }}>
                  Edit Plant
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD PLANT MODAL */}
      {isModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setIsModalOpen(false);
            if (quickCreateCtx) cancelQuickCreateAndReturn(navigate);
          }}
        >
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Building2 size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Plant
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
                  Quick Create Mode: After saving, you will return directly to your previous form with this Plant selected.
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Plant Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PLT-MEAT-02"
                    value={newPlant.code}
                    onChange={(e) => setNewPlant({ ...newPlant, code: e.target.value.toUpperCase() })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Plant Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Oshawa Meat Processing Plant"
                    value={newPlant.name}
                    onChange={(e) => setNewPlant({ ...newPlant, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              {/* DB Geographic Fields: City, State, Country */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">City *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Oshawa"
                    value={newPlant.city}
                    onChange={(e) => setNewPlant({ ...newPlant, city: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">State / Province</label>
                  <input
                    type="text"
                    placeholder="e.g. Ontario"
                    value={newPlant.state}
                    onChange={(e) => setNewPlant({ ...newPlant, state: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Country</label>
                  <input
                    type="text"
                    placeholder="e.g. Canada"
                    value={newPlant.country}
                    onChange={(e) => setNewPlant({ ...newPlant, country: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Timezone</label>
                  <input
                    type="text"
                    placeholder="e.g. America/Toronto (EST)"
                    value={newPlant.timezone}
                    onChange={(e) => setNewPlant({ ...newPlant, timezone: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Daily Capacity</label>
                  <input
                    type="text"
                    placeholder="e.g. 350,000 Units / Day"
                    value={newPlant.dailyCapacity}
                    onChange={(e) => setNewPlant({ ...newPlant, dailyCapacity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    value={newPlant.status}
                    onChange={(e) => setNewPlant({ ...newPlant, status: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  Save Plant
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PLANT MODAL */}
      {editingPlant && (
        <div className="modal-backdrop" onClick={() => setEditingPlant(null)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Plant — {editingPlant.code || editingPlant.id}
                </h2>
              </div>
              <button onClick={() => setEditingPlant(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Plant Code</label>
                  <input
                    type="text"
                    disabled
                    value={editingPlant.code || editingPlant.id}
                    className="form-input"
                    style={{ backgroundColor: "var(--bg-card-subtle)", cursor: "not-allowed" }}
                  />
                </div>
                <div>
                  <label className="form-label">Facility Name *</label>
                  <input
                    type="text"
                    required
                    value={editingPlant.name}
                    onChange={(e) => setEditingPlant({ ...editingPlant, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              {/* DB Geographic Fields: City, State, Country */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">City *</label>
                  <input
                    type="text"
                    required
                    value={editingPlant.city || ""}
                    onChange={(e) => setEditingPlant({ ...editingPlant, city: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">State / Province</label>
                  <input
                    type="text"
                    value={editingPlant.state || ""}
                    onChange={(e) => setEditingPlant({ ...editingPlant, state: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Country</label>
                  <input
                    type="text"
                    value={editingPlant.country || ""}
                    onChange={(e) => setEditingPlant({ ...editingPlant, country: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Timezone</label>
                  <input
                    type="text"
                    value={editingPlant.timezone || ""}
                    onChange={(e) => setEditingPlant({ ...editingPlant, timezone: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Daily Capacity</label>
                  <input
                    type="text"
                    value={editingPlant.dailyCapacity || editingPlant.capacity || ""}
                    onChange={(e) => setEditingPlant({ ...editingPlant, dailyCapacity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    value={editingPlant.status || (editingPlant.isActive === false ? "Inactive" : "Active")}
                    onChange={(e) => setEditingPlant({ ...editingPlant, status: e.target.value, isActive: e.target.value === "Active" })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setEditingPlant(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Update Plant
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
