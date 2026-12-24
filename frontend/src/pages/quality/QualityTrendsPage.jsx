import React from "react";
import { Activity } from "lucide-react";
import { Card } from "../../components/common/Card";

export function QualityTrendsPage() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div>
        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
          Quality Trends
        </h1>
        <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
          Process capability and defect trends from loaded quality records.
        </p>
      </div>

      <Card style={{ padding: "32px 24px", textAlign: "center" }}>
        <Activity size={32} color="#B27E33" style={{ margin: "0 auto 12px" }} />
        <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 6px" }}>
          No trend data available
        </h2>
        <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0 }}>
          Trend values are shown only when the backend provides quality trend records. No trend endpoint is currently connected to this page.
        </p>
      </Card>
    </div>
  );
}
