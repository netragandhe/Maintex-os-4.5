import React, { useState, useEffect } from "react";
import {
  Clock,
  Users,
  CheckCircle2,
  TrendingUp,
  Award,
  Layers,
  BarChart2,
  Download,
  Filter,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Plus
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { StatCard } from "../../components/common/StatCard";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import dashboardService from "../../services/dashboardService";
import { CLIENT_BRANDING } from "../../config/branding";

export function LabourTime() {
  const { addToast } = useApp();

  const [labour, setLabour] = useState({
    plannedLabour: 0,
    actualLabour: 0,
    availableLabour: 0,
    labourUtilization: 0,
    labourProductivity: 0,
    labourProductivityTrend: "0%",
    labourProductivityTarget: "150",
    labourAllocationDirect: 0,
    labourAllocationIndirect: 0,
    lines: [],
    shifts: []
  });
  const [loading, setLoading] = useState(true);
  const [isRebalanceModalOpen, setIsRebalanceModalOpen] = useState(false);
  const [rebalanceForm, setRebalanceForm] = useState({
    fromLine: "",
    toLine: "",
    operatorsCount: 1
  });

  const fetchLabourData = async () => {
    try {
      setLoading(true);
      const res = await dashboardService.getSupervisorLabourTime();
      const payload = res?.data || res;
      if (payload) {
        setLabour({
          plannedLabour: payload.plannedLabour || 0,
          actualLabour: payload.actualLabour || 0,
          availableLabour: payload.availableLabour || 0,
          labourUtilization: payload.labourUtilization || 0,
          labourProductivity: payload.labourProductivity || 0,
          labourProductivityTrend: payload.labourProductivityTrend || "0%",
          labourProductivityTarget: payload.labourProductivityTarget || "150",
          labourAllocationDirect: payload.labourAllocationDirect || 0,
          labourAllocationIndirect: payload.labourAllocationIndirect || 0,
          lines: payload.lines || [],
          shifts: payload.shifts || []
        });
        if (payload.lines && payload.lines.length > 0) {
          setRebalanceForm(prev => ({
            ...prev,
            fromLine: prev.fromLine || payload.lines[0]?.line,
            toLine: prev.toLine || payload.lines[1]?.line || payload.lines[0]?.line
          }));
        }
      }
    } catch (err) {
      console.error("Failed to fetch labour time data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLabourData();
  }, []);

  const handleAuthorizeOvertime = async () => {
    if (!labour.lines?.length && !labour.shifts?.length) {
      addToast("No active lines or shifts configured – ask Admin.", "warning");
      return;
    }
    try {
      const targetLine = labour.lines?.[0]?.line || "";
      const targetShift = labour.shifts?.[0]?.shift || "";
      const res = await dashboardService.authorizeSupervisorOvertime({
        line: targetLine,
        shift: targetShift,
        hours: 2.0
      });
      await fetchLabourData();
      addToast(res.message || `Shift Overtime authorized (+2.0 hrs) for ${targetLine || "Active Shift"}.`, "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to authorize overtime.", "danger");
    }
  };

  const handleRebalanceSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await dashboardService.rebalanceSupervisorCrew(rebalanceForm);
      setLabour((prev) => {
        const updatedLines = (prev.lines || []).map((l) => {
          if (l.line === rebalanceForm.fromLine) {
            const newActual = l.actual - Number(rebalanceForm.operatorsCount);
            return {
              ...l,
              actual: newActual,
              available: newActual,
              status: newActual < l.planned ? `Understaffed (-${l.planned - newActual})` : "Optimal"
            };
          }
          if (l.line === rebalanceForm.toLine) {
            const newActual = l.actual + Number(rebalanceForm.operatorsCount);
            return {
              ...l,
              actual: newActual,
              available: newActual,
              status: newActual >= l.planned ? "Optimal" : `Understaffed (-${l.planned - newActual})`
            };
          }
          return l;
        });
        return { ...prev, lines: updatedLines };
      });
      await fetchLabourData();
      addToast(
        res.message || `Rebalanced ${rebalanceForm.operatorsCount} operator(s) from "${rebalanceForm.fromLine.split('—')[0].trim()}" to "${rebalanceForm.toLine.split('—')[0].trim()}".`,
        "success"
      );
      setIsRebalanceModalOpen(false);
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || "Failed to rebalance crew.", "danger");
      setIsRebalanceModalOpen(false);
    }
  };


  const handleExportCSV = () => {
    const headers = "Line / Production Area,Department,Planned Labour,Actual Labour,Available Labour,Labour Utilization,Labour Productivity,Shift Lead,Status\n";
    const rows = labour.lines
      .map(
        (l) =>
          `"${l.line}","${l.department}",${l.planned},${l.actual},${l.available},"${l.utilization}",${l.productivity},"${l.lead}","${l.status}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${String(CLIENT_BRANDING?.companyName || "PlanForge").replace(/[^a-z0-9]+/gi, "_")}_Labour_Report_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Labour allocation data exported to CSV.", "info");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", boxSizing: "border-box" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "14px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(20px, 3vw, 24px)", fontWeight: 800, color: "var(--text-primary)" }}>
              Labour Management & Allocations
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV}>
            Export Labour
          </Button>
          <Button variant="secondary" icon={RefreshCw} onClick={() => setIsRebalanceModalOpen(true)}>
            Rebalance Crew
          </Button>
          <Button variant="warning" icon={Clock} onClick={handleAuthorizeOvertime}>
            Authorize Overtime
          </Button>
        </div>
      </div>

      {/* Labour Allocation Summary Card */}
      <Card style={{ padding: "18px 20px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Labour Allocation & Distribution
            </h3>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Direct production value-add hours vs indirect staging and sanitation support.
            </span>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Badge variant="emerald">Direct: {labour.labourAllocationDirect}%</Badge>
            <Badge variant="amber">Indirect: {labour.labourAllocationIndirect}%</Badge>
          </div>
        </div>

        {/* Progress Bar for Allocation */}
        <div style={{ width: "100%", height: "12px", backgroundColor: "#E2E8F0", borderRadius: "6px", overflow: "hidden", display: "flex" }}>
          <div
            style={{
              width: `${labour.labourAllocationDirect}%`,
              backgroundColor: "#10B981",
              transition: "width 0.3s ease"
            }}
            title={`Direct: ${labour.labourAllocationDirect}%`}
          />
          <div
            style={{
              width: `${labour.labourAllocationIndirect}%`,
              backgroundColor: "#F59E0B",
              transition: "width 0.3s ease"
            }}
            title={`Indirect: ${labour.labourAllocationIndirect}%`}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginTop: "10px", fontSize: "12px", color: "var(--text-secondary)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <div style={{ width: "9px", height: "9px", borderRadius: "50%", backgroundColor: "#10B981" }} />
            <span>Direct Production Operators: <strong>{labour.actualLabour} Headcount</strong></span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <div style={{ width: "9px", height: "9px", borderRadius: "50%", backgroundColor: "#F59E0B" }} />
            <span>Indirect Support / Gap: <strong>{Math.max(0, labour.plannedLabour - labour.actualLabour)} Headcount</strong></span>
          </div>
        </div>
      </Card>

      {/* 1. Labour by Line — Full Width for Perfect Data Visibility */}
      <Card style={{ padding: "0", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", overflow: "hidden", width: "100%" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Labour by Line & Work Center ({labour.lines.length})
            </h3>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Detailed staffing allocations, hourly throughput rates, and area supervisor oversight.
            </span>
          </div>
        </div>

        <div className="data-table-container" style={{ overflowX: "auto", width: "100%" }}>
          {labour.lines.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-secondary)" }}>
              <Users size={36} style={{ margin: "0 auto 10px", opacity: 0.35, display: "block" }} />
              <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--text-primary)" }}>No Staff Allocated to Production Lines</div>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                Assign operators to a line in Employee List or Shift Management to view live allocations.
              </div>
            </div>
          ) : (
            <table className="data-table" style={{ width: "100%", minWidth: "850px", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--bg-card-subtle)", textAlign: "left" }}>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>LINE & DEPARTMENT</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>PLANNED</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>ACTUAL</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>AVAILABLE</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>UTILIZATION</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>PRODUCTIVITY</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>LINE LEAD</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap", textAlign: "right" }}>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {labour.lines.map((l, idx) => (
                  <tr key={idx} style={{ borderBottom: "1px solid var(--border-subtle)", height: "46px" }}>
                    <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px", lineHeight: 1.2 }}>{l.line}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{l.department}</div>
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {l.planned}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontWeight: 800, color: l.actual < l.planned ? "#D97706" : "#059669", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {l.actual}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {l.available}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {l.utilization}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#0284C7", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {l.productivity} u/hr
                    </td>
                    <td style={{ padding: "8px 14px", fontSize: "12px", color: "var(--text-primary)", fontWeight: 600, whiteSpace: "nowrap" }}>
                      {l.lead}
                    </td>
                    <td style={{ padding: "8px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                      <Badge variant={l.status === "Optimal" ? "emerald" : "amber"}>
                        {l.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* 2. Labour by Shift Table Card */}
      <Card style={{ padding: "0", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", overflow: "hidden", width: "100%" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Labour by Shift Schedule ({labour.shifts.length})
            </h3>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Planned vs actual attendance, efficiency, and pacing across production shifts.
            </span>
          </div>
        </div>

        <div className="data-table-container" style={{ overflowX: "auto", width: "100%" }}>
          {labour.shifts.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-secondary)" }}>
              <Clock size={36} style={{ margin: "0 auto 10px", opacity: 0.35, display: "block" }} />
              <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--text-primary)" }}>No Active Shift Attendance</div>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                Operators clocked in on shift will appear here with live coverage and productivity pacing.
              </div>
            </div>
          ) : (
            <table className="data-table" style={{ width: "100%", minWidth: "750px", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--bg-card-subtle)", textAlign: "left" }}>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>SHIFT</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>PLANNED</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>ACTUAL</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>AVAILABLE</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>UTILIZATION</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>PRODUCTIVITY</th>
                  <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap", textAlign: "right" }}>COVERAGE STATUS</th>
                </tr>
              </thead>
              <tbody>
                {labour.shifts.map((s, idx) => (
                  <tr key={idx} style={{ borderBottom: "1px solid var(--border-subtle)", height: "46px" }}>
                    <td style={{ padding: "8px 14px", fontWeight: 800, color: "var(--text-primary)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {s.shift}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {s.planned}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontWeight: 800, color: s.actual < s.planned ? "#D97706" : "#059669", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {s.actual}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {s.available}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {s.utilization}
                    </td>
                    <td style={{ padding: "8px 14px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#0284C7", fontSize: "13px", whiteSpace: "nowrap" }}>
                      {s.productivity} u/hr
                    </td>
                    <td style={{ padding: "8px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                      <Badge variant={s.status === "Full Coverage" ? "emerald" : "amber"}>
                        {s.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* REBALANCE CREW MODAL */}
      <Modal
        isOpen={isRebalanceModalOpen}
        onClose={() => setIsRebalanceModalOpen(false)}
        title="Rebalance Crew Allocation"
        subtitle="Shift Dynamic Headcount Re-allocation"
        maxWidth="500px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsRebalanceModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={RefreshCw} onClick={handleRebalanceSubmit}>
              Execute Rebalance
            </Button>
          </>
        }
      >
        <form onSubmit={handleRebalanceSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Transfer From Line
            </label>
            <select
              value={rebalanceForm.fromLine}
              onChange={(e) => setRebalanceForm({ ...rebalanceForm, fromLine: e.target.value })}
              className="input-field"
            >
              {labour.lines.map((l, i) => (
                <option key={i} value={l.line}>{l.line} ({l.actual} operators)</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Transfer To Line
            </label>
            <select
              value={rebalanceForm.toLine}
              onChange={(e) => setRebalanceForm({ ...rebalanceForm, toLine: e.target.value })}
              className="input-field"
            >
              {labour.lines.map((l, i) => (
                <option key={i} value={l.line}>{l.line} ({l.actual} operators)</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Number of Operators to Transfer
            </label>
            <input
              type="number"
              min="1"
              max="5"
              value={rebalanceForm.operatorsCount}
              onChange={(e) => setRebalanceForm({ ...rebalanceForm, operatorsCount: e.target.value })}
              className="input-field"
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
