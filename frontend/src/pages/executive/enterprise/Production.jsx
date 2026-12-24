import React, { useState, useEffect, useCallback } from "react";
import { Factory, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { useApp } from "../../../context/AppContext";
import executiveService from "../../../services/executiveService";

const fmt = (v) => (!v || v === "N/A" ? "—" : v);

export function Production() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [plants, setPlants] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await executiveService.getMultiPlantKpis();
      const payload = res?.data || res;
      if (payload) {
        setPlants(Array.isArray(payload.plants) ? payload.plants : []);
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load production metrics.", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const attainments = plants.map((p) => p.attainment).filter((v) => typeof v === "number" && Number.isFinite(v));
  const avgAttainment = attainments.length > 0 ? `${(attainments.reduce((s, v) => s + v, 0) / attainments.length).toFixed(1)}%` : "—";
  const totalLines = plants.reduce((s, p) => s + Number(p.linesCount || 0), 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Enterprise Production
        </h1>
        <Button variant="secondary" icon={RefreshCw} onClick={loadData} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="Plants Reporting" value={String(plants.length)} description="Active organization sites" icon={Factory} color="#0284C7" />
        <StatCard title="Avg Attainment Rate" value={avgAttainment} description="Actual vs planned output" icon={Factory} color="#059669" />
        <StatCard title="Configured Lines" value={plants.length > 0 ? String(totalLines) : "—"} description="Across active plants" icon={Factory} color="#D97706" />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 16px 0" }}>
          Volume & Attainment by Plant
        </h3>
        {loading ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Loading production records...</div>
        ) : plants.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "16px 0" }}>No data yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {plants.map((item, idx) => (
              <div key={item.id || idx} style={{ padding: "14px 16px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>{item.name || item.plant}</span>
                <div style={{ display: "flex", gap: "16px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap" }}>
                  <span>Lines: <strong>{item.linesCount ?? 0}</strong></span>
                  <span>Attainment: <strong style={{ color: typeof item.attainment === "number" ? "#059669" : "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{typeof item.attainment === "number" ? `${item.attainment}%` : "—"}</strong></span>
                  <span style={{ color: "#0284C7", fontWeight: 800, fontFamily: "var(--font-mono)" }}>{fmt(item.throughput)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
