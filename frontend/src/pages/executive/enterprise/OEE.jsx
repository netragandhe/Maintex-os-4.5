import React, { useState, useEffect, useCallback } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { useApp } from "../../../context/AppContext";
import executiveService from "../../../services/executiveService";

const fmt = (v) => (!v || v === "N/A" ? "—" : v);

export function OEE() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [avgOee, setAvgOee] = useState("—");
  const [plants, setPlants] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await executiveService.getMultiPlantKpis();
      const payload = res?.data || res;
      if (payload) {
        setAvgOee(fmt(payload.avgOee));
        setPlants(Array.isArray(payload.plants) ? payload.plants : []);
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load OEE metrics.", "error");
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
          Overall Equipment Effectiveness (OEE)
        </h1>
        <Button variant="secondary" icon={RefreshCw} onClick={loadData} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid-4">
        <StatCard title="Enterprise OEE" value={avgOee} description="From live plant KPIs" icon={Activity} color="#A855F7" />
        <StatCard title="Availability" value="—" description="No aggregated endpoint yet" icon={Activity} color="#38BDF8" />
        <StatCard title="Performance" value="—" description="No aggregated endpoint yet" icon={Activity} color="#F59E0B" />
        <StatCard title="Quality" value="—" description="No aggregated endpoint yet" icon={Activity} color="#10B981" />
      </div>

      <Card>
        <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "16px" }}>Plant-Level OEE Comparison</h3>
        {loading ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Loading plant OEE data...</div>
        ) : plants.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "12px 0" }}>No data yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {plants.map((item, idx) => (
              <div key={item.id || idx} style={{ padding: "10px 12px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{item.name || item.plant}</span>
                <div style={{ display: "flex", gap: "20px", fontSize: "12px", color: "var(--text-secondary)" }}>
                  <span>Throughput: {fmt(item.throughput)}</span>
                  <span>FPY: {fmt(item.fpy)}</span>
                  <span style={{ color: "#A855F7", fontWeight: 700 }}>OEE: {fmt(item.oee)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
