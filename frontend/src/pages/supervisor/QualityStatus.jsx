import React, { useEffect, useState } from "react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { ShieldCheck } from "lucide-react";
import { useMasterData } from "../../context/MasterDataContext";
import { dashboardService } from "../../services/dashboardService";

export function QualityStatus() {
  const { lines = [] } = useMasterData();
  const [qaLogs, setQaLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    dashboardService.getQualityLog()
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : (Array.isArray(res?.checks) ? res.checks : []));
        setQaLogs(rows);
      })
      .catch(() => {
        if (active) setQaLogs([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const lineNames = new Map(lines.map((l) => [String(l.id || l.lineId), l.name || l.lineCode || l.code]));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Departmental QA Status
        </h1>
      </div>

      {loading ? (
        <Card style={{ padding: "24px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
          Loading quality status...
        </Card>
      ) : qaLogs.length === 0 ? (
        <Card style={{ padding: "28px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
          {lines.length === 0
            ? "No lines configured – ask Admin to add production lines and quality specs."
            : "No quality checks recorded yet for your active lines."}
        </Card>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {qaLogs.map((qa, idx) => {
            const lineLabel = qa.line || lineNames.get(String(qa.lineId || "")) || "Unassigned Line";
            const status = String(qa.status || "RECORDED").toUpperCase();
            return (
              <Card key={qa.id || idx} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <ShieldCheck size={16} color={status === "PASS" ? "#10B981" : "#D97706"} />
                    <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>{lineLabel}</span>
                  </div>
                  <Badge variant={status === "PASS" ? "emerald" : status === "FAIL" ? "rose" : "amber"}>{status}</Badge>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  Batch: {qa.activeBatch || qa.batchNumber || "—"} • Parameter: {qa.parameter || qa.ccpName || "—"} • Reading: {qa.actualValue ?? qa.reading ?? "—"} • Time: {qa.lastCheckTime || qa.timestamp || "—"}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
