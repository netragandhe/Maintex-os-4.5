import React, { useState, useEffect, useCallback } from "react";
import { Send, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import executiveService from "../../../services/executiveService";

const fmt = (v) => (!v || v === "N/A" ? "—" : v);

export function Delivery() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [service, setService] = useState({ otifRate: "—", leadTimeDays: "—" });
  const [shipments, setShipments] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [slRes, spRes] = await Promise.all([
        executiveService.getServiceLevel(),
        executiveService.getShipmentPerformance(),
      ]);
      const sl = slRes?.data || slRes;
      const sp = spRes?.data || spRes;
      setService({
        otifRate: fmt(sl?.otifRate),
        leadTimeDays: fmt(sl?.leadTimeDays),
      });
      setShipments(Array.isArray(sp?.shipments) ? sp.shipments : []);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load delivery metrics.", "error");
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
          Enterprise Delivery & Dispatch
        </h1>
        <Button variant="secondary" icon={RefreshCw} onClick={loadData} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="On-Time In-Full (OTIF)" value={service.otifRate} description="Measured from dispatched shipments" icon={Send} color="#059669" />
        <StatCard title="Avg Transit Lead Time" value={service.leadTimeDays} description="Order entry to dispatch" icon={Send} color="#0284C7" />
        <StatCard title="Shipments Tracked" value={shipments.length > 0 ? String(shipments.length) : "—"} description="Recent shipment records" icon={Send} color="#7C3AED" />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 16px 0" }}>
          Recent Dispatch Records
        </h3>
        {loading ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Loading delivery records...</div>
        ) : shipments.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "16px 0" }}>No data yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {shipments.map((item, idx) => (
              <div key={item.id || idx} style={{ padding: "14px 16px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.id}</span>
                <div style={{ display: "flex", gap: "16px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap", alignItems: "center" }}>
                  <span>Destination: <strong>{item.destination || "—"}</strong></span>
                  <span>Carrier: <strong>{item.carrier || "—"}</strong></span>
                  <Badge variant={item.eta === "On Time" ? "emerald" : item.eta === "Late" || item.eta === "Overdue" ? "warning" : "slate"}>{item.eta || "Pending"}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
