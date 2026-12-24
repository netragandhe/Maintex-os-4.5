import React, { useState, useEffect } from "react";
import { Boxes, Check, RefreshCw, Truck, MapPin, Search, Package, AlertCircle } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { useApp } from "../../context/AppContext";
import warehouseService from "../../services/warehouseService";

export function PalletsContainers() {
  const { addToast } = useApp();

  const [pallets, setPallets] = useState([]);
  const [metrics, setMetrics] = useState({ totalPallets: 0, staged: 0, loaded: 0 });
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const fetchPallets = async () => {
    try {
      setLoading(true);
      const res = await warehouseService.getPalletsContainers();
      const data = res.data?.data || res.data;
      if (data?.pallets && Array.isArray(data.pallets)) {
        setPallets(data.pallets);
        setMetrics(data.metrics || {
          totalPallets: data.pallets.length,
          staged: data.pallets.filter(p => p.status?.includes("Staged")).length,
          loaded: data.pallets.filter(p => p.status?.includes("Loaded")).length
        });
      } else if (Array.isArray(data)) {
        setPallets(data);
        setMetrics({
          totalPallets: data.length,
          staged: data.filter(p => p.status?.includes("Staged")).length,
          loaded: data.filter(p => p.status?.includes("Loaded")).length
        });
      }
    } catch (err) {
      console.warn("Could not load pallets containers from API:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPallets();
  }, []);

  const handleLoadCargo = async (id) => {
    try {
      const res = await warehouseService.loadPalletContainer(id, {
        carrier: "Swift Freight Lines",
        trailerNo: "TR-8820",
        operator: "Warehouse Operator"
      });
      const msg = res.data?.message || `Pallet ${id} marked as Loaded into Carrier.`;
      addToast(msg, "success");
      setPallets(prev =>
        prev.map(p => p.id === id ? { ...p, status: "Loaded Carrier" } : p)
      );
      setMetrics(prev => ({
        ...prev,
        staged: Math.max(0, prev.staged - 1),
        loaded: prev.loaded + 1
      }));
    } catch (e) {
      console.warn("Load Cargo error:", e);
      addToast(e?.response?.data?.message || e?.message || `Failed to load pallet ${id}.`, "error");
    }
  };

  const filteredPallets = pallets.filter(p => {
    const q = searchTerm.toLowerCase();
    return (
      p.id?.toLowerCase().includes(q) ||
      p.sku?.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q) ||
      p.lotNumber?.toLowerCase().includes(q) ||
      p.location?.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary, #1e293b)", letterSpacing: "-0.01em", margin: 0 }}>
            Pallets & Cargo Containers
          </h1>
        </div>
        <button
          onClick={fetchPallets}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 14px",
            backgroundColor: "var(--bg-secondary, #f8fafc)",
            border: "1px solid var(--border-color, #e2e8f0)",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 600,
            color: "var(--text-secondary, #475569)",
            cursor: "pointer"
          }}
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* KPI Metric Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <Card style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
          <div style={{ padding: "10px", backgroundColor: "rgba(124, 58, 237, 0.1)", borderRadius: "10px", color: "#7c3aed" }}>
            <Boxes size={24} />
          </div>
          <div>
            <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>Total Pallets</div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "#0f172a" }}>{metrics.totalPallets}</div>
          </div>
        </Card>

        <Card style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
          <div style={{ padding: "10px", backgroundColor: "rgba(245, 158, 11, 0.1)", borderRadius: "10px", color: "#d97706" }}>
            <Package size={24} />
          </div>
          <div>
            <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>Staged in Warehouse</div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "#d97706" }}>{metrics.staged}</div>
          </div>
        </Card>

        <Card style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
          <div style={{ padding: "10px", backgroundColor: "rgba(22, 163, 74, 0.1)", borderRadius: "10px", color: "#16a34a" }}>
            <Truck size={24} />
          </div>
          <div>
            <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>Loaded into Carrier</div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "#16a34a" }}>{metrics.loaded}</div>
          </div>
        </Card>
      </div>

      {/* Search Bar */}
      <div style={{ position: "relative", maxWidth: "400px" }}>
        <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by Pallet Serial, SKU, Lot, or Location..."
          style={{
            width: "100%",
            padding: "9px 12px 9px 36px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            fontSize: "13px",
            color: "#0f172a",
            outline: "none"
          }}
        />
      </div>

      {/* Pallet Cards List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {filteredPallets.length === 0 && !loading && (
          <Card style={{ padding: "40px 24px", textAlign: "center", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
            <div style={{ display: "inline-flex", padding: "14px", backgroundColor: "#f1f5f9", borderRadius: "50%", marginBottom: "12px", color: "#64748b" }}>
              <Boxes size={32} />
            </div>
            <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a", margin: "0 0 6px 0" }}>
              No Pallets Staged Currently
            </h3>
            <p style={{ margin: 0, fontSize: "13px", color: "#64748b", maxWidth: "480px", marginInline: "auto" }}>
              Pallets will appear here automatically when Finished Goods lots are created from packaging runs or staged in warehouse storage bays.
            </p>
          </Card>
        )}

        {filteredPallets.map((p) => {
          const isStaged = p.status?.toLowerCase().includes("staged");
          const isLoaded = p.status?.toLowerCase().includes("loaded");

          return (
            <Card 
              key={p.id} 
              style={{ 
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px",
                padding: "20px",
                backgroundColor: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                boxShadow: "0 1px 3px rgba(0,0,0,0.02)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "16px", flex: 1, minWidth: "min(100%, 280px)" }}>
                <div style={{ padding: "12px", backgroundColor: isLoaded ? "rgba(22, 163, 74, 0.1)" : "rgba(200, 149, 71, 0.1)", borderRadius: "10px", flexShrink: 0, color: isLoaded ? "#16a34a" : "#C89547" }}>
                  <Boxes size={24} />
                </div>
                <div>
                  <div style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary, #0f172a)" }}>
                    {p.palletNumber || p.id}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary, #64748b)", marginTop: "2px" }}>
                    <strong>Product:</strong> {p.finishedProduct || p.description} <span style={{ margin: "0 4px" }}>•</span> <strong>Lot:</strong> {p.lotNumber || "N/A"} <span style={{ margin: "0 4px" }}>•</span> <strong>Qty:</strong> {p.quantity || p.contents}
                  </div>
                  <div style={{ fontSize: "12px", color: "#0284c7", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <MapPin size={12} />
                    <span>Current Location: {p.currentLocation || p.location || "Staging Bay STG-01"}</span>
                    {p.destination && <span style={{ color: "#64748b", marginLeft: "8px" }}>➔ Destination: {p.destination}</span>}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <Badge variant={isLoaded ? "emerald" : "amber"}>
                  {p.status?.toUpperCase() || "STAGED"}
                </Badge>
                
                {isStaged && (
                  <button 
                    onClick={() => handleLoadCargo(p.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "8px 16px",
                      backgroundColor: "#16a34a",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    <Check size={15} /> Load Cargo
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}


