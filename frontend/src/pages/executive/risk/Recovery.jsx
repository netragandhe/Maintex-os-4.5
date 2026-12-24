import React from "react";
import { RefreshCw, Play } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";

export function Recovery() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Disaster Recovery & Business Continuity
          </h1>
        </div>
        <Button variant="danger" icon={Play} disabled>
          Deploy Continuity Protocol
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="Continuity Readiness" value="—" description="No data yet" icon={RefreshCw} color="#10B981" />
        <StatCard title="Active Protocols" value="—" description="No data yet" icon={RefreshCw} color="#38BDF8" />
        <StatCard title="Rerouting Latency" value="—" description="No data yet" icon={RefreshCw} color="#A855F7" />
      </div>

      <Card>
        <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "16px" }}>Continuity Protocols</h3>
        <div
          style={{
            padding: "28px 16px",
            borderRadius: "8px",
            backgroundColor: "var(--bg-card-subtle)",
            border: "1px solid var(--border-subtle)",
            textAlign: "center",
            color: "var(--text-muted)",
            fontSize: "13px"
          }}
        >
          No data yet
        </div>
      </Card>
    </div>
  );
}
