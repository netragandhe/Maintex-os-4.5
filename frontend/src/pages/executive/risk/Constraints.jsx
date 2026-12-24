import React from "react";
import { AlertOctagon, Cpu } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";

export function Constraints() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Operational Constraints & Bottlenecks
          </h1>
        </div>
        <Button variant="secondary" icon={Cpu} disabled>
          Run Optimization Solver
        </Button>
      </div>

      <div className="grid-3">
        <StatCard title="Active Bottlenecks" value="—" description="No data yet" icon={AlertOctagon} color="#EF4444" />
        <StatCard title="Material Shortages" value="—" description="No data yet" icon={AlertOctagon} color="#10B981" />
        <StatCard title="Labor Limitations" value="—" description="No data yet" icon={AlertOctagon} color="#38BDF8" />
      </div>

      <Card>
        <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "16px" }}>Bottleneck Ledger</h3>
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
