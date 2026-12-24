import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wrench,
  Search,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Download,
  Filter,
  X
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { useExceptions } from "../../context/ExceptionContext";

export function WorkOrdersOverviewPage() {
  const navigate = useNavigate();
  const { workOrders, updateWorkOrderStatus, addWorkOrder, assets } = useCMMS();
  const { addToast, setIsQuickActionOpen, openQuickAction } = useApp();
  const { exceptions = [], refreshExceptions } = useExceptions() || {};

  useEffect(() => {
    refreshExceptions?.();
  }, [refreshExceptions]);

  const openP1WorkOrders = workOrders.filter(
    (w) => w.priority?.includes("P1") && !["Completed", "Verified", "Closed", "Cancelled"].includes(w.status)
  );
  const openP1Exceptions = (exceptions || []).filter(
    (e) => e.severity === "P1" && !["Resolved", "RESOLVED", "Closed", "CLOSED"].includes(e.status)
  );
  const criticalP1Count = openP1WorkOrders.length + openP1Exceptions.length;

  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  const filteredWOs = workOrders.filter((w) => {
    const matchesSearch =
      w.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.assetName?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesPriority = priorityFilter === "ALL" || w.priority.includes(priorityFilter);
    return matchesSearch && matchesPriority;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Maintenance Work Orders Overview
            </h1>
            <Badge variant="cyan">{workOrders.length} Total Orders</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => (openQuickAction ? openQuickAction("work_order") : setIsQuickActionOpen(true))}>
            + Create Work Order
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div className="grid-3" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <StatCard
          title="Active Work Orders"
          value={workOrders.filter((w) => w.status !== "Closed" && w.status !== "Completed").length.toString()}
          unit="In Progress"
          trend={{ value: "Dispatched to technicians", isPositive: true, text: "" }}
          icon={Wrench}
          colorVariant="blue"
        />
        <StatCard
          title="Critical P1 Emergencies"
          value={criticalP1Count.toString()}
          unit="Critical"
          trend={{ value: `${openP1WorkOrders.length} P1 WOs + ${openP1Exceptions.length} P1 Alarms`, isPositive: criticalP1Count === 0, text: "" }}
          icon={AlertOctagon}
          colorVariant={criticalP1Count > 0 ? "rose" : "emerald"}
        />
        <StatCard
          title="Completed (MTD)"
          value={workOrders.filter((w) => w.status === "Completed" || w.status === "Closed").length.toString()}
          unit="Completed"
          icon={CheckCircle2}
          colorVariant="emerald"
        />
      </div>

      {/* Open P1 Exception & Emergency Alarms */}
      {openP1Exceptions.length > 0 && (
        <Card style={{ borderLeft: "4px solid #DC2626" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "12px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <AlertOctagon size={16} color="#DC2626" />
              <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                Active P1 Emergency & Exception Alarms ({openP1Exceptions.length})
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigate("/exception-control-tower")}>
              Open Control Tower
            </Button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {openP1Exceptions.map((ex) => (
              <div
                key={ex.id}
                onClick={() => navigate("/exception-control-tower")}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  backgroundColor: "rgba(220, 38, 38, 0.04)",
                  border: "1px solid #FECACA",
                  cursor: "pointer"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <Badge variant="rose">{ex.severity}</Badge>
                  <span style={{ fontSize: "12px", fontWeight: 700, fontFamily: "var(--font-mono)", color: "#DC2626" }}>{ex.id}</span>
                  <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)" }}>{ex.title}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Badge variant={(ex.stage || "").toUpperCase() === "SAFETY" ? "rose" : "amber"}>{ex.stage || "SAFETY"}</Badge>
                  <Badge variant="amber">{ex.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Table Card */}
      <Card>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", marginBottom: "16px", justifyContent: "space-between" }}>
          <div style={{ position: "relative", minWidth: "min(100%, 260px)", flex: 1 }}>
            <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              placeholder=""
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: "32px", height: "36px", fontSize: "12px" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Priority:</span>
            <select
              className="form-select"
              style={{ height: "36px", minWidth: "140px", fontSize: "12px" }}
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="ALL">All Priorities</option>
              <option value="P1">P1 - Critical</option>
              <option value="P2">P2 - High</option>
              <option value="P3">P3 - Medium</option>
            </select>
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>WO ID</th>
                <th>Work Order Title</th>
                <th>Target Asset</th>
                <th>Type</th>
                <th>Priority</th>
                <th>Assigned Tech</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredWOs.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: "13px" }}>
                    No work orders available.
                  </td>
                </tr>
              ) : (
                filteredWOs.map((w) => (
                <tr key={w.id}>
                  <td>
                    <span style={{ fontWeight: 700, color: "#38BDF8", fontFamily: "var(--font-mono)" }}>{w.id}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{w.title}</div>
                  </td>
                  <td>
                    <span style={{ color: "var(--text-secondary)", fontSize: "12px" }}>{w.assetName || w.assetId}</span>
                  </td>
                  <td>
                    <Badge variant="cyan">{w.type}</Badge>
                  </td>
                  <td>
                    <Badge variant={w.priority.includes("P1") ? "rose" : w.priority.includes("P2") ? "amber" : "cyan"}>
                      {w.priority}
                    </Badge>
                  </td>
                  <td style={{ fontSize: "12px", color: "var(--text-primary)" }}>{w.assignedTechnician}</td>
                  <td>
                    <Badge variant={w.status === "Completed" ? "emerald" : w.status === "In Progress" ? "cyan" : "amber"}>
                      {w.status}
                    </Badge>
                  </td>
                  <td>
                    {w.status !== "Completed" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          updateWorkOrderStatus(w.id, "Completed");
                          addToast(`Work order ${w.id} marked as completed!`, "success");
                        }}
                      >
                        Complete
                      </Button>
                    )}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

