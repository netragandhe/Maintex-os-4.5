import React, { useState, useEffect, useCallback } from "react";
import { CheckCircle, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { useApp } from "../../../context/AppContext";
import executiveService from "../../../services/executiveService";

const fmt = (v) => (!v || v === "N/A" ? "—" : v);

export function ServiceLevel() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    otifRate: "—",
    orderFillRate: "—",
    leadTimeDays: "—",
    slaExcursions: 0,
    serviceMetrics: [],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await executiveService.getServiceLevel();
      const data = res?.data || res;
      if (data) {
        setMetrics({
          otifRate: fmt(data.otifRate),
          orderFillRate: fmt(data.orderFillRate),
          leadTimeDays: fmt(data.leadTimeDays),
          slaExcursions: Number(data.slaExcursions || 0),
          serviceMetrics: Array.isArray(data.serviceMetrics) ? data.serviceMetrics : [],
        });
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to load service level data.", "error");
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
          Service Level Compliance
        </h1>
        <Button variant="secondary" icon={RefreshCw} onClick={loadData} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="Overall Service Level (OTIF)" value={metrics.otifRate} description="Measured from dispatched shipments" icon={CheckCircle} color="#059669" />
        <StatCard title="Line Fill Rate" value={metrics.orderFillRate} description="Shipped vs ordered quantity" icon={CheckCircle} color="#0284C7" />
        <StatCard title="Order Cycle Time" value={metrics.leadTimeDays} description="Average order-to-dispatch lead time" icon={CheckCircle} color="#7C3AED" />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 16px 0" }}>
          SLA Scorecard by Partner
        </h3>
        {loading ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Loading service level records...</div>
        ) : metrics.serviceMetrics.length === 0 ? (
          <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "16px 0" }}>No data yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {metrics.serviceMetrics.map((item, idx) => (
              <div key={idx} style={{ padding: "14px 16px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <div style={{ flex: 1, minWidth: "160px" }}>
                  <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", display: "block" }}>{item.customer}</span>
                  <div style={{ display: "flex", gap: "14px", marginTop: "4px", fontSize: "12px", color: "var(--text-secondary)", flexWrap: "wrap" }}>
                    <span>SLA Target: <strong>{item.targetSla || "Not set"}</strong></span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "15px", fontWeight: 800, color: item.status === "Optimal" ? "#059669" : item.status === "At Risk" ? "#D97706" : "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    {fmt(item.actualSla)}
                  </span>
                  <Badge variant={item.status === "Optimal" ? "emerald" : item.status === "At Risk" ? "warning" : "slate"}>{item.status || "No data"}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
