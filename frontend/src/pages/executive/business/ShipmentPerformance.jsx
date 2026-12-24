import React, { useState, useEffect, useCallback } from "react";
import { Truck, MapPin, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import executiveService from "../../../services/executiveService";

const fmt = (v) => (!v || v === "N/A" ? "—" : v);

export function ShipmentPerformance() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    onTimeDispatches: "—",
    delayedShipments: 0,
    carrierAttainment: "—",
    shipments: [],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await executiveService.getShipmentPerformance();
      const payload = res?.data || res;
      if (payload) {
        setData({
          onTimeDispatches: fmt(payload.onTimeDispatches),
          delayedShipments: Number(payload.delayedShipments || 0),
          carrierAttainment: fmt(payload.carrierAttainment),
          shipments: Array.isArray(payload.shipments) ? payload.shipments : [],
        });
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load shipment performance.", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Shipment Performance
        </h1>
        <Button variant="secondary" icon={RefreshCw} onClick={loadData} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="On-Time Dispatches" value={data.onTimeDispatches} description="Based on requested delivery date" icon={Truck} color="#0284C7" />
        <StatCard title="Carrier On-Time Score" value={data.carrierAttainment} description="Dispatched shipments attainment" icon={Truck} color="#059669" />
        <StatCard title="Delayed / Overdue" value={data.shipments.length > 0 ? String(data.delayedShipments) : "—"} description="Late or overdue open shipments" icon={Truck} color="#7C3AED" />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 16px 0" }}>
          Shipment & Carrier Ledger
        </h3>
        {loading ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Loading shipment records...</div>
        ) : data.shipments.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "16px 0" }}>No data yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {data.shipments.map((item, idx) => (
              <div key={item.id || idx} style={{ padding: "14px 16px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <div style={{ flex: 1, minWidth: "160px" }}>
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", display: "block" }}>{item.carrier || "Unassigned Carrier"}</span>
                  <div style={{ display: "flex", gap: "12px", marginTop: "4px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap" }}>
                    <span style={{ fontFamily: "var(--font-mono)" }}>{item.id}</span>
                    <span><MapPin size={10} style={{ marginRight: 2 }} />{item.destination || "—"}</span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Badge variant={item.eta === "On Time" ? "emerald" : item.eta === "Late" || item.eta === "Overdue" ? "warning" : "slate"}>{item.eta || "Pending"}</Badge>
                  <Badge variant="cyan">{item.status || "—"}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
