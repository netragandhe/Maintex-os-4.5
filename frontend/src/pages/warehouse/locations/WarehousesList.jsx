import React, { useState, useMemo, useEffect } from "react";
import {
  Building2,
  Layers,
  MapPin,
  Package,
  ArrowRightLeft,
  Eye,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  X,
  Thermometer,
  ShieldCheck,
  Download,
  Plus
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useApp } from "../../../context/AppContext";
import { useMasterData } from "../../../context/MasterDataContext";
import warehouseService from "../../../services/warehouseService";

const WAREHOUSE_TYPES = [
  { value: "RAW_AND_FINISHED", label: "Raw & Finished Goods" },
  { value: "RAW_MATERIAL", label: "Raw Material" },
  { value: "FINISHED_GOODS", label: "Finished Goods" },
  { value: "PACKAGING", label: "Packaging Material" },
  { value: "COLD_STORAGE", label: "Cold Storage (Chiller)" },
  { value: "FREEZER", label: "Freezer" },
  { value: "QUARANTINE", label: "Quarantine / QA Hold" },
];
const EMPTY_WAREHOUSE = { code: "", name: "", plantId: "", type: "RAW_AND_FINISHED" };

export function WarehousesList() {
  const { addToast } = useApp();
  const { plants = [] } = useMasterData() || {};
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState(false);
  const [newWarehouse, setNewWarehouse] = useState(EMPTY_WAREHOUSE);
  const [savingWarehouse, setSavingWarehouse] = useState(false);

  const [locations, setLocations] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("ALL");
  const [selectedZone, setSelectedZone] = useState("ALL");

  // Fetch live locations from PostgreSQL via Fastify Backend
  const fetchLocations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseService.getLocationsList();
      const data = res?.data || res;
      if (data && Array.isArray(data.locations)) {
        setLocations(data.locations);
      } else {
        setLocations([]);
      }
      if (data && Array.isArray(data.warehouses)) {
        setWarehouses(data.warehouses);
      } else {
        setWarehouses([]);
      }
    } catch (err) {
      console.error("Backend location list error:", err);
      setError(err.response?.data?.message || err.message || "Failed to load warehouse locations");
      setLocations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  // Modals
  const [selectedLocationForView, setSelectedLocationForView] = useState(null);
  const [selectedLocationForTransfer, setSelectedLocationForTransfer] = useState(null);
  const [transferTarget, setTransferTarget] = useState("");
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  // Add / Register Location Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newLocation, setNewLocation] = useState({
    warehouseId: "",
    warehouse: "",
    zone: "COLD_CHAIN",
    rack: "01",
    location: "",
    capacityPallets: 40,
    occupiedPallets: 0,
    material: "",
    materialCode: "",
    batchLot: "",
    quantity: "",
    temp: "4.0°C"
  });

  // Edit Location Modal States
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);

  const handleAddLocation = async (e) => {
    e.preventDefault();
    if (!newLocation.location.trim()) {
      addToast("Please provide bin location code (e.g. COLD-BAY-03)", "warning");
      return;
    }
    try {
      await warehouseService.createLocation({
        ...newLocation,
        warehouseId: newLocation.warehouseId || warehouses[0]?.id,
        binCode: newLocation.location.trim(),
        location: newLocation.location.trim(),
      });
      await fetchLocations();
      addToast(`Storage location ${newLocation.location} registered in PostgreSQL database!`, "success");
      setIsAddModalOpen(false);
      setNewLocation({
        warehouseId: "",
        warehouse: "",
        zone: "COLD_CHAIN",
        rack: "01",
        location: "",
        capacityPallets: 40,
        occupiedPallets: 0,
        material: "",
        materialCode: "",
        batchLot: "",
        quantity: "",
        temp: "4.0°C"
      });
    } catch (err) {
      console.error("Failed to add location:", err);
      const msg = err.response?.data?.message || err.message || "Failed to save location in database";
      addToast(msg, "error");
    }
  };

  const handleUpdateLocation = async (e) => {
    e.preventDefault();
    if (!editingLocation) return;
    try {
      await warehouseService.updateLocation(editingLocation.id, {
        ...editingLocation,
        binCode: editingLocation.location || editingLocation.binCode,
      });
      await fetchLocations();
      addToast(`Location ${editingLocation.location || editingLocation.binCode} updated in database!`, "success");
      setIsEditModalOpen(false);
      setEditingLocation(null);
    } catch (err) {
      console.error("Failed to update location:", err);
      const msg = err.response?.data?.message || err.message || "Failed to update location in database";
      addToast(msg, "error");
    }
  };

  const handleDeleteLocation = async (loc) => {
    if (!window.confirm(`Are you sure you want to delete storage bin "${loc.location || loc.binCode}"?`)) return;
    try {
      await warehouseService.deleteLocation(loc.id);
      await fetchLocations();
      addToast(`Storage bin ${loc.location || loc.binCode} deleted from database!`, "success");
    } catch (err) {
      console.error("Failed to delete location:", err);
      const msg = err.response?.data?.message || err.message || "Failed to delete location from database";
      addToast(msg, "error");
    }
  };

  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (loc.location || "").toLowerCase().includes(q) ||
        (loc.fullHierarchy || "").toLowerCase().includes(q) ||
        (loc.material || "").toLowerCase().includes(q) ||
        (loc.batchLot || "").toLowerCase().includes(q) ||
        (loc.materialCode || "").toLowerCase().includes(q);

      const matchesWh = selectedWarehouse === "ALL" || loc.warehouse === selectedWarehouse;
      const matchesZone = selectedZone === "ALL" || (loc.zone || "").includes(selectedZone);

      return matchesSearch && matchesWh && matchesZone;
    });
  }, [locations, searchQuery, selectedWarehouse, selectedZone]);

  const totalCap = useMemo(() => locations.reduce((acc, l) => acc + (Number(l.capacityPallets) || 0), 0), [locations]);
  const totalOcc = useMemo(() => locations.reduce((acc, l) => acc + (Number(l.occupiedPallets) || 0), 0), [locations]);
  const activeWhCount = useMemo(() => new Set(locations.map(l => l.warehouse)).size, [locations]);
  const emptyBinsCount = useMemo(() => locations.filter((l) => (Number(l.occupiedPallets) || 0) === 0).length, [locations]);

  const handleTransferStock = async (e) => {
    e.preventDefault();
    if (!selectedLocationForTransfer || !transferTarget) {
      addToast("Please select a target bin location", "warning");
      return;
    }

    try {
      await warehouseService.relocateStock({
        sourceLocationId: selectedLocationForTransfer.id,
        targetLocationId: transferTarget
      });
      await fetchLocations();
      addToast(
        `Stock ${selectedLocationForTransfer.batchLot} relocated to target location successfully!`,
        "success"
      );
    } catch (apiErr) {
      console.warn("Backend relocate sync:", apiErr);
      await fetchLocations();
    }

    setIsTransferModalOpen(false);
    setSelectedLocationForTransfer(null);
    setTransferTarget("");
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case "Optimal":
        return <Badge variant="emerald" dot>Optimal</Badge>;
      case "Near Capacity":
        return <Badge variant="amber" dot>Near Full</Badge>;
      case "Available":
        return <Badge variant="cyan" dot>Available</Badge>;
      default:
        return <Badge variant="slate">{status}</Badge>;
    }
  };

  const handleExportCSV = () => {
    const headers = "Location Hierarchy,Warehouse,Zone,Rack,Location,Capacity (Pallets),Occupied (Pallets),Occupancy %,Material,Batch/Lot,Quantity,Status\n";
    const rows = filteredLocations
      .map(
        (l) =>
          `"${l.fullHierarchy}","${l.warehouse}","${l.zone}","${l.rack}","${l.location}",${l.capacityPallets},${l.occupiedPallets},${Math.round((l.occupiedPallets / l.capacityPallets) * 100)}%,"${l.material}","${l.batchLot}","${l.quantity}","${l.status}"`
      )
      .join("\n");

    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Warehouse_Locations_Hierarchy_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Warehouse location hierarchy exported to CSV.", "info");
  };

  const handleAddWarehouse = async (e) => {
    e.preventDefault();
    const code = newWarehouse.code.trim().toUpperCase();
    const name = newWarehouse.name.trim();
    if (code.length < 2 || name.length < 2) {
      addToast("Warehouse code and name are required.", "warning");
      return;
    }
    setSavingWarehouse(true);
    try {
      await warehouseService.createWarehouse({
        code,
        name,
        type: newWarehouse.type,
        plantId: newWarehouse.plantId || plants[0]?.id || undefined,
      });
      await fetchLocations();
      addToast(`Warehouse ${code} created. You can now register its location bins.`, "success");
      setIsWarehouseModalOpen(false);
      setNewWarehouse(EMPTY_WAREHOUSE);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to create warehouse.", "error");
    } finally {
      setSavingWarehouse(false);
    }
  };

  // A bin needs a warehouse: send the user to "Add Warehouse" first instead of a backend error.
  const openAddBin = () => {
    if (warehouses.length === 0) {
      addToast("Add a warehouse first, then register its location bins.", "info");
      setIsWarehouseModalOpen(true);
      return;
    }
    setIsAddModalOpen(true);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Warehouse Physical Hierarchy & Locations
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button
            variant="secondary"
            icon={Building2}
            onClick={() => setIsWarehouseModalOpen(true)}
            style={{ fontSize: "12px", padding: "7px 14px" }}
          >
            Add Warehouse
          </Button>
          <Button
            variant="primary"
            icon={Plus}
            onClick={openAddBin}
            style={{ fontSize: "12px", padding: "7px 14px" }}
          >
            Register Location Bin
          </Button>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export Layout CSV
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Total Warehouses"
          value={activeWhCount > 0 ? `${activeWhCount} Facilities` : "0 Facilities"}
          unit={activeWhCount > 0 ? "Active" : "No Warehouses"}
          icon={Building2}
          colorVariant="blue"
        />
        <StatCard
          title="Space Used"
          value={totalCap > 0 ? `${Math.round((totalOcc / totalCap) * 100)}%` : "0%"}
          unit="Rack Occupancy"
          icon={Layers}
          colorVariant="amber"
        />
        <StatCard
          title="Empty Bins"
          value={emptyBinsCount.toString()}
          unit="Ready for Stock"
          icon={CheckCircle2}
          colorVariant="emerald"
        />
      </div>

      {/* Hierarchy Visual Summary Breadcrumbs */}
      <Card style={{ padding: "16px", borderRadius: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", fontSize: "13px" }}>
          <strong style={{ color: "var(--text-primary)" }}>Hierarchy Structure:</strong>
          <span style={{ padding: "4px 8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", color: "#8C5B23", fontWeight: 700 }}>
            Warehouse (WH-01, WH-02)
          </span>
          <span style={{ color: "var(--text-muted)" }}>➔</span>
          <span style={{ padding: "4px 8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", color: "#0284C7", fontWeight: 700 }}>
            Zone (Cold A, Ambient B, Packaging C, FG D)
          </span>
          <span style={{ color: "var(--text-muted)" }}>➔</span>
          <span style={{ padding: "4px 8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", color: "#10B981", fontWeight: 700 }}>
            Rack (R01 - R06)
          </span>
          <span style={{ color: "var(--text-muted)" }}>➔</span>
          <span style={{ padding: "4px 8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "6px", color: "var(--text-primary)", fontWeight: 700 }}>
            Location Bin (B1, B2, G-12, FG-44)
          </span>
        </div>
      </Card>

      {/* Table Card */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        {/* Filters */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ position: "relative", minWidth: "240px", flex: 1 }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              placeholder="Search location, bin, material, lot..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "32px", height: "36px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>Warehouse:</span>
              <select
                className="form-select"
                style={{ height: "36px", minWidth: "150px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
                value={selectedWarehouse}
                onChange={(e) => setSelectedWarehouse(e.target.value)}
              >
                <option value="ALL">All Facilities</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.name}>
                    {w.code} - {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>Zone:</span>
              <select
                className="form-select"
                style={{ height: "36px", minWidth: "140px", fontSize: "12px", backgroundColor: "#FFFFFF" }}
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
              >
                <option value="ALL">All Zones</option>
                <option value="COLD_CHAIN">Cold Chain (≤ 4°C)</option>
                <option value="AMBIENT">Ambient Raw</option>
                <option value="STAGING">Staging Bay</option>
                <option value="QUARANTINE">Quarantine</option>
              </select>
            </div>
          </div>
        </div>

        {/* Responsive Table */}
        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "1100px" }}>
            <thead>
              <tr>
                <th style={{ whiteSpace: "nowrap" }}>Location (Warehouse &gt; Zone &gt; Rack &gt; Bin)</th>
                <th style={{ whiteSpace: "nowrap" }}>Capacity</th>
                <th style={{ whiteSpace: "nowrap" }}>Occupancy</th>
                <th style={{ whiteSpace: "nowrap" }}>Material</th>
                <th style={{ whiteSpace: "nowrap" }}>Batch / Lot</th>
                <th style={{ whiteSpace: "nowrap" }}>Quantity</th>
                <th style={{ whiteSpace: "nowrap" }}>Status</th>
                <th style={{ whiteSpace: "nowrap", textAlign: "center" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-secondary)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                      <div className="spinner" style={{ width: "24px", height: "24px", border: "2px solid #E8DDCF", borderTopColor: "#C89547", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                      <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "13px" }}>
                        Loading PostgreSQL warehouse locations...
                      </div>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "40px 20px" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                      <AlertTriangle size={32} color="#EF4444" />
                      <div style={{ fontWeight: 700, color: "#EF4444", fontSize: "14px" }}>
                        {error}
                      </div>
                      <Button variant="secondary" onClick={fetchLocations} style={{ marginTop: "6px", fontSize: "12px" }}>
                        Retry Loading
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : filteredLocations.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-secondary)" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                      <Building2 size={32} color="var(--text-muted)" style={{ opacity: 0.5 }} />
                      <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: "14px" }}>
                        No warehouse locations or bins found
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                        Click "+ Register Location Bin" above to add your first storage location.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLocations.map((loc) => {
                  const pct = Math.round((loc.occupiedPallets / loc.capacityPallets) * 100);
                  const isAvailable = loc.occupiedPallets === 0;

                  return (
                    <tr key={loc.id}>
                      <td style={{ minWidth: "220px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <MapPin size={14} color="#8C5B23" />
                          <div>
                            <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>
                              {loc.location}
                            </div>
                            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                              {loc.fullHierarchy}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-primary)", fontWeight: 600 }}>
                          {loc.capacityPallets} Pallets
                        </span>
                      </td>

                      <td style={{ minWidth: "130px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <div
                            style={{
                              flex: 1,
                              height: "6px",
                              backgroundColor: "var(--border-subtle)",
                              borderRadius: "3px",
                              overflow: "hidden"
                            }}
                          >
                            <div
                              style={{
                                width: `${pct}%`,
                                height: "100%",
                                backgroundColor: pct > 85 ? "#EF4444" : pct > 60 ? "#F59E0B" : "#10B981"
                              }}
                            />
                          </div>
                          <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", fontWeight: 700, minWidth: "32px" }}>
                            {pct}%
                          </span>
                        </div>
                        <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                          {loc.occupiedPallets} / {loc.capacityPallets} Plts
                        </span>
                      </td>

                      <td style={{ minWidth: "200px" }}>
                        <div style={{ fontWeight: 600, fontSize: "12px", color: isAvailable ? "var(--text-muted)" : "var(--text-primary)", maxWidth: "220px", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }} title={loc.material}>
                          {loc.material}
                        </div>
                        <span style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {loc.materialCode}
                        </span>
                      </td>

                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: isAvailable ? "var(--text-muted)" : "#8C5B23", fontWeight: 700 }}>
                          {loc.batchLot}
                        </span>
                      </td>

                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-primary)", fontWeight: 600 }}>
                          {loc.quantity}
                        </span>
                      </td>

                      <td style={{ whiteSpace: "nowrap" }}>
                        {getStatusBadge(loc.status)}
                      </td>

                      <td style={{ whiteSpace: "nowrap", textAlign: "center" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedLocationForView(loc)}
                            style={{ fontSize: "11px", padding: "4px 8px" }}
                            title="View Dossier"
                          >
                            View
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingLocation({ ...loc });
                              setIsEditModalOpen(true);
                            }}
                            style={{ fontSize: "11px", padding: "4px 8px" }}
                            title="Edit Location"
                          >
                            Edit
                          </Button>
                          {!isAvailable && (
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={ArrowRightLeft}
                              onClick={() => {
                                setSelectedLocationForTransfer(loc);
                                setIsTransferModalOpen(true);
                              }}
                              style={{ fontSize: "11px", padding: "4px 8px", color: "#8C5B23" }}
                              title="Transfer Stock"
                            >
                              Transfer
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteLocation(loc)}
                            style={{ fontSize: "11px", padding: "4px 8px", color: "#EF4444" }}
                            title="Delete Location"
                          >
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

      {/* VIEW LOCATION DOSSIER MODAL */}
      {selectedLocationForView && (
        <div className="modal-backdrop" onClick={() => setSelectedLocationForView(null)}>
          <div className="modal-content" style={{ maxWidth: "560px", margin: "16px", borderRadius: "14px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Building2 size={18} color="#8C5B23" />
                <div>
                  <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    Location Dossier: {selectedLocationForView.location}
                  </h2>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {selectedLocationForView.fullHierarchy}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedLocationForView(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px", padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", fontSize: "12px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Warehouse Facility:</span>
                  <strong style={{ color: "var(--text-primary)" }}>{selectedLocationForView.warehouse}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Zone Classification:</span>
                  <strong style={{ color: "#0284C7" }}>{selectedLocationForView.zone}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Ambient / Cold SLA:</span>
                  <strong style={{ color: "#10B981" }}>{selectedLocationForView.temp}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Occupancy Rating:</span>
                  <strong style={{ color: "var(--text-primary)" }}>
                    {selectedLocationForView.occupiedPallets} / {selectedLocationForView.capacityPallets} Pallets ({Math.round((selectedLocationForView.occupiedPallets / selectedLocationForView.capacityPallets) * 100)}%)
                  </strong>
                </div>
              </div>

              <div>
                <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
                  Currently Stored Lot:
                </h4>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid var(--border-subtle)", fontSize: "12px" }}>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{selectedLocationForView.material}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px", color: "var(--text-muted)" , flexWrap: "wrap", gap: "10px" }}>
                    <span>SKU: {selectedLocationForView.materialCode}</span>
                    <span>Batch/Lot: <strong style={{ color: "#8C5B23" }}>{selectedLocationForView.batchLot}</strong></span>
                    <span>Quantity: {selectedLocationForView.quantity}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setSelectedLocationForView(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TRANSFER STOCK MODAL */}
      {isTransferModalOpen && selectedLocationForTransfer && (
        <div className="modal-backdrop" onClick={() => setIsTransferModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px", borderRadius: "14px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Transfer / Relocate Stock
                </h2>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Source: {selectedLocationForTransfer.fullHierarchy}
                </span>
              </div>
              <button onClick={() => setIsTransferModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleTransferStock} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ padding: "10px 14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", fontSize: "12px" }}>
                <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{selectedLocationForTransfer.material}</div>
                <div style={{ color: "var(--text-muted)", marginTop: "2px" }}>
                  Lot: <strong>{selectedLocationForTransfer.batchLot}</strong> • {selectedLocationForTransfer.quantity} ({selectedLocationForTransfer.occupiedPallets} Pallets)
                </div>
              </div>

              <div>
                <label className="form-label">Destination Rack / Bin Location *</label>
                <select
                  className="form-select"
                  required
                  value={transferTarget}
                  onChange={(e) => setTransferTarget(e.target.value)}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="">Select Destination Bin...</option>
                  {locations
                    .filter((l) => l.id !== selectedLocationForTransfer.id)
                    .map((dest) => (
                      <option key={dest.id} value={dest.id}>
                        {dest.fullHierarchy} ({dest.capacityPallets - dest.occupiedPallets} Plts Available)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="form-label">Relocation Reason</label>
                <select className="form-select" style={{ backgroundColor: "#FFFFFF" }}>
                  <option value="OPTIMIZE_SPACE">Consolidation / Space Optimization</option>
                  <option value="TEMP_ZONE">Temperature Re-Zoning</option>
                  <option value="STAGING">Production Line Staging Preparation</option>
                  <option value="MAINTENANCE">Aisle Rack Inspection</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsTransferModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={ArrowRightLeft}>
                  Execute Transfer
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTER LOCATION MODAL */}
      {isAddModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
          <div
            className="modal-content"
            style={{
              maxWidth: "540px",
              width: "100%",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              margin: "16px",
              borderRadius: "14px",
              overflow: "hidden",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.1)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)", flexShrink: 0 , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Register Storage Location Bin
                </h2>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Add a new rack slot / storage bay to warehouse physical hierarchy
                </span>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleAddLocation}
              style={{
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                overflowY: "auto",
                flex: 1
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Warehouse Facility *</label>
                  <select
                    className="form-select"
                    value={newLocation.warehouseId || (warehouses[0]?.id || "")}
                    onChange={(e) => {
                      const wh = warehouses.find(w => w.id === e.target.value);
                      setNewLocation({
                        ...newLocation,
                        warehouseId: e.target.value,
                        warehouse: wh?.name || ""
                      });
                    }}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {warehouses.length > 0 ? (
                      warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.code} - {w.name}
                        </option>
                      ))
                    ) : (
                      <option value="">Default Cold Storage WH</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="form-label">Zone *</label>
                  <select
                    className="form-select"
                    value={newLocation.zone}
                    onChange={(e) => setNewLocation({ ...newLocation, zone: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="COLD_CHAIN">Cold Chain (≤ 4°C)</option>
                    <option value="AMBIENT">Ambient Raw</option>
                    <option value="STAGING">Staging Bay</option>
                    <option value="QUARANTINE">Quarantine</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Rack Identifier *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    placeholder="e.g. Rack R05"
                    value={newLocation.rack}
                    onChange={(e) => setNewLocation({ ...newLocation, rack: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Bin Location Code *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    placeholder="e.g. Bin R05-A1"
                    value={newLocation.location}
                    onChange={(e) => setNewLocation({ ...newLocation, location: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Pallet Capacity *</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    required
                    value={newLocation.capacityPallets}
                    onChange={(e) => setNewLocation({ ...newLocation, capacityPallets: parseInt(e.target.value) || 40 })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Occupied Pallets</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    value={newLocation.occupiedPallets}
                    onChange={(e) => setNewLocation({ ...newLocation, occupiedPallets: parseInt(e.target.value) || 0 })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Stored Material Name (Optional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Beef Trim Tote 65kg"
                  value={newLocation.material}
                  onChange={(e) => setNewLocation({ ...newLocation, material: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Batch / Lot Number</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. LOT-RM-ORG-5501"
                    value={newLocation.batchLot}
                    onChange={(e) => setNewLocation({ ...newLocation, batchLot: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Quantity</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 2,400 kg"
                    value={newLocation.quantity}
                    onChange={(e) => setNewLocation({ ...newLocation, quantity: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Zone Temperature Target</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. 4.0°C"
                  value={newLocation.temp}
                  onChange={(e) => setNewLocation({ ...newLocation, temp: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div
                style={{
                  position: "sticky",
                  bottom: "-20px",
                  margin: "0 -20px -20px -20px",
                  padding: "16px 20px",
                  backgroundColor: "#FFFFFF",
                  borderTop: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  zIndex: 10
                }}
              >
                <Button variant="secondary" type="button" onClick={() => setIsAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={Plus}>
                  Save Location Bin
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT LOCATION MODAL */}
      {isEditModalOpen && editingLocation && (
        <div className="modal-backdrop" onClick={() => setIsEditModalOpen(false)}>
          <div
            className="modal-content"
            style={{
              maxWidth: "540px",
              width: "100%",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              margin: "16px",
              borderRadius: "14px",
              overflow: "hidden",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.1)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)", flexShrink: 0 , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Location Bin: {editingLocation.location}
                </h2>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Update rack capacity, stored material lot, and occupancy details
                </span>
              </div>
              <button onClick={() => setIsEditModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleUpdateLocation}
              style={{
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                overflowY: "auto",
                flex: 1
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Warehouse Facility *</label>
                  <select
                    className="form-select"
                    value={editingLocation.warehouse}
                    onChange={(e) => setEditingLocation({ ...editingLocation, warehouse: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Main Plant WH-01">Main Plant WH-01</option>
                    <option value="Distribution Center WH-02">Distribution Center WH-02</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Zone *</label>
                  <select
                    className="form-select"
                    value={editingLocation.zone}
                    onChange={(e) => setEditingLocation({ ...editingLocation, zone: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Zone A (Cold Storage +4°C)">Zone A (Cold Storage +4°C)</option>
                    <option value="Zone B (Ambient Raw)">Zone B (Ambient Raw)</option>
                    <option value="Zone C (Packaging High-Bay)">Zone C (Packaging High-Bay)</option>
                    <option value="Zone D (Finished Goods Log Bay)">Zone D (Finished Goods Log Bay)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Rack Identifier *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={editingLocation.rack}
                    onChange={(e) => setEditingLocation({ ...editingLocation, rack: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Bin Location Code *</label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={editingLocation.location}
                    onChange={(e) => setEditingLocation({ ...editingLocation, location: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Capacity (Pallets) *</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    required
                    value={editingLocation.capacityPallets}
                    onChange={(e) => setEditingLocation({ ...editingLocation, capacityPallets: parseInt(e.target.value) || 40 })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Occupied (Pallets) *</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    required
                    value={editingLocation.occupiedPallets}
                    onChange={(e) => setEditingLocation({ ...editingLocation, occupiedPallets: parseInt(e.target.value) || 0 })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Stored Material Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={editingLocation.material || ""}
                  onChange={(e) => setEditingLocation({ ...editingLocation, material: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Batch / Lot Number</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editingLocation.batchLot || ""}
                    onChange={(e) => setEditingLocation({ ...editingLocation, batchLot: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>

                <div>
                  <label className="form-label">Quantity</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editingLocation.quantity || ""}
                    onChange={(e) => setEditingLocation({ ...editingLocation, quantity: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    className="form-select"
                    value={editingLocation.status}
                    onChange={(e) => setEditingLocation({ ...editingLocation, status: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Optimal">Optimal</option>
                    <option value="Near Capacity">Near Capacity</option>
                    <option value="Available">Available</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Zone Temperature</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editingLocation.temp || "20.0°C"}
                    onChange={(e) => setEditingLocation({ ...editingLocation, temp: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div
                style={{
                  position: "sticky",
                  bottom: "-20px",
                  margin: "0 -20px -20px -20px",
                  padding: "16px 20px",
                  backgroundColor: "#FFFFFF",
                  borderTop: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  zIndex: 10
                }}
              >
                <Button variant="secondary" type="button" onClick={() => setIsEditModalOpen(false)}>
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

      {/* ADD WAREHOUSE MODAL */}
      {isWarehouseModalOpen && (
        <div className="modal-backdrop" onClick={() => !savingWarehouse && setIsWarehouseModalOpen(false)}>
          <div
            className="modal-content"
            style={{ maxWidth: "480px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px", borderRadius: "14px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>Add Warehouse</h2>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Create a storage facility for your plant. Location bins are added inside it.</span>
              </div>
              <button type="button" onClick={() => setIsWarehouseModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddWarehouse} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Warehouse Code *</label>
                <input
                  className="form-input"
                  placeholder="e.g. WH-01"
                  value={newWarehouse.code}
                  maxLength={50}
                  onChange={(e) => setNewWarehouse({ ...newWarehouse, code: e.target.value.toUpperCase() })}
                  required
                />
              </div>
              <div>
                <label className="form-label">Warehouse Name *</label>
                <input
                  className="form-input"
                  placeholder="e.g. Main Cold Storage Warehouse"
                  value={newWarehouse.name}
                  maxLength={255}
                  onChange={(e) => setNewWarehouse({ ...newWarehouse, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="form-label">Plant *</label>
                <select
                  className="form-select"
                  value={newWarehouse.plantId || plants[0]?.id || ""}
                  onChange={(e) => setNewWarehouse({ ...newWarehouse, plantId: e.target.value })}
                  required
                >
                  {plants.length === 0 && <option value="">No plant found - create a plant first</option>}
                  {plants.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Storage Type</label>
                <select
                  className="form-select"
                  value={newWarehouse.type}
                  onChange={(e) => setNewWarehouse({ ...newWarehouse, type: e.target.value })}
                >
                  {WAREHOUSE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                <Button type="button" variant="secondary" onClick={() => setIsWarehouseModalOpen(false)} disabled={savingWarehouse}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={savingWarehouse || plants.length === 0}>
                  {savingWarehouse ? "Creating..." : "Create Warehouse"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
