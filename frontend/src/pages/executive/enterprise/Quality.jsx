import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import executiveService from "../../../services/executiveService";

const fmt = (v) => (!v || v === "N/A" ? "—" : v);

export function Quality() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [avgFpy, setAvgFpy] = useState("—");
  const [plants, setPlants] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await executiveService.getMultiPlantKpis();
      const payload = res?.data || res;
      if (payload) {
        setAvgFpy(fmt(payload.avgFpy));
        setPlants(Array.isArray(payload.plants) ? payload.plants : []);
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load quality metrics.", "error");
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
          Enterprise Quality & Compliance
        </h1>
        <Button variant="secondary" icon={RefreshCw} onClick={loadData} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid-4">
        <StatCard title="First Pass Yield" value={avgFpy} description="From QA releases & holds" icon={ShieldCheck} color="#059669" />
        <StatCard title="Plants Reporting" value={String(plants.length)} description="Active organization sites" icon={ShieldCheck} color="#0284C7" />
        <StatCard title="CCP Excursions MTD" value="—" description="No aggregated endpoint yet" icon={ShieldCheck} color="#D97706" />
        <StatCard title="Compliance Rate" value="—" description="No aggregated endpoint yet" icon={ShieldCheck} color="#7C3AED" />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 16px 0" }}>
          Plant Quality Metrics
        </h3>
        {loading ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Loading plant quality records...</div>
        ) : plants.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "16px 0" }}>No data yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {plants.map((item, idx) => (
              <div key={item.id || idx} style={{ padding: "14px 16px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>{item.name || item.plant}</span>
                <div style={{ display: "flex", gap: "16px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap", alignItems: "center" }}>
                  <span>FPY: <strong style={{ color: item.fpy && item.fpy !== "N/A" ? "#059669" : "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{fmt(item.fpy)}</strong></span>
                  <span>Last Audit: <strong>{item.lastAudit || "Never"}</strong></span>
                  <Badge variant={item.status === "Optimal" ? "emerald" : item.status === "No Data" ? "slate" : "warning"}>{item.auditStatus || item.status || "No data yet"}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
