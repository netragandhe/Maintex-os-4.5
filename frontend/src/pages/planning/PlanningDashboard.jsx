import React, { useState, useEffect } from "react";
import {
  CalendarRange,
  Layers,
  Search,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Clock,
  TrendingUp,
  Download,
  Calendar,
  Building2
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { GanttTimeline } from "../../components/charts/GanttTimeline";
import { DataTable } from "../../components/tables/DataTable";
import { INITIAL_PLANNING_ORDERS, MRP_ITEMS } from "../../data/mockPlanning";
import { useApp } from "../../context/AppContext";
import { usePlanning } from "../../context/PlanningContext";
import planningService from "../../services/planningService";

export function PlanningDashboard() {
  const { addToast } = useApp();
  const { demandOrders = [] } = usePlanning();
  const [plans, setPlans] = useState(INITIAL_PLANNING_ORDERS);
  const [mrpList, setMrpList] = useState(MRP_ITEMS);

  useEffect(() => {
    planningService
      .getMrpRequirements()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        if (list.length > 0) {
          setMrpList(
            list.map((m) => ({
              ...m,
              status: m.status || (Number(m.netRequirement || 0) > 0 ? "Shortage - PO Required" : "Covered"),
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const activePlans = demandOrders.length > 0 ? demandOrders.map(d => ({
    id: d.id,
    customer: d.customer || d.customerName || "Customer",
    customerOrderNo: d.orderNumber || d.id,
    productName: d.productName || "Finished Goods",
    productCode: d.productCode || d.skuId,
    demandQty: Number(d.quantity) || 10000,
    unit: d.uom || "Units",
    dueDate: d.requestedShipDate || d.requestedDate || "2026-09-15",
    priority: d.priority || "Normal",
    assignedLine: "Line 1 - Processing",
    status: d.status || "Planned"
  })) : plans;

  const totalDemandUnits = activePlans.reduce((sum, p) => sum + p.demandQty, 0);
  const shortageCount = mrpList.filter((m) => m.status.includes("Shortage") || m.status.includes("PO Required")).length;

  const handlePublishSchedule = async () => {
    try {
      await planningService.createApsSchedule({
        lineId: "LIN-01",
        skuId: "SKU-001",
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 8 * 3600000).toISOString(),
        quantity: 10000,
        changeoverMinutes: 30,
        cipRequired: false,
      });
      setPlans((prev) => prev.map((p) => ({ ...p, status: "Published" })));
      addToast("Master Production Schedule (MPS) published to MES and Shop Floor Lines!", "success");
    } catch (err) {
      console.warn("planningService.createApsSchedule error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to publish Master Production Schedule.", "error");
    }
  };

  const planColumns = [
    {
      header: "Plan ID & Customer",
      accessor: "customer",
      render: (val, row) => (
        <div>
          <div style={{ fontWeight: 700, color: "#FFFFFF" }}>{val}</div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
            {row.id} • {row.customerOrderNo}
          </div>
        </div>
      )
    },
    {
      header: "Product SKU",
      accessor: "productName",
      render: (val, row) => (
        <div>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#38BDF8" }}>{val}</div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{row.productCode}</div>
        </div>
      )
    },
    {
      header: "Demand Qty",
      accessor: "demandQty",
      render: (val, row) => (
        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
          {val.toLocaleString()} {row.unit}
        </span>
      )
    },
    {
      header: "Target Line",
      accessor: "line",
      render: (val) => <span style={{ fontSize: "12px", color: "var(--text-primary)" }}>{val}</span>
    },
    {
      header: "Capacity Load",
      accessor: "capacityUtilization",
      render: (val) => (
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: val > 90 ? "#F59E0B" : "#10B981" }}>
            {val}%
          </span>
        </div>
      )
    },
    {
      header: "Status",
      accessor: "status",
      render: (val) => {
        const variant = val === "Published" ? "emerald" : val.includes("Shortage") ? "rose" : "cyan";
        return <Badge variant={variant}>{val}</Badge>;
      }
    }
  ];

  const mrpColumns = [
    {
      header: "Material Item",
      accessor: "description",
      render: (val, row) => (
        <div>
          <div style={{ fontWeight: 700, color: "#FFFFFF" }}>{val}</div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{row.itemCode} • {row.category}</div>
        </div>
      )
    },
    {
      header: "On Hand Stock",
      accessor: "currentStock",
      render: (val, row) => <span style={{ fontFamily: "var(--font-mono)" }}>{val.toLocaleString()} {row.unit}</span>
    },
    {
      header: "Allocated",
      accessor: "allocated",
      render: (val, row) => <span style={{ fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>{val.toLocaleString()} {row.unit}</span>
    },
    {
      header: "Net Projected Deficit",
      accessor: "netDeficit",
      render: (val, row) => (
        <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: val > 0 ? "#EF4444" : "#10B981" }}>
          {val > 0 ? `-${val.toLocaleString()}` : "0"} {row.unit}
        </span>
      )
    },
    {
      header: "MRP Status",
      accessor: "status",
      render: (val) => <Badge variant={val.includes("Critical") ? "rose" : "amber"}>{val}</Badge>
    },
    {
      header: "Suggested PO",
      accessor: "suggestedPoQty",
      render: (val, row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            addToast(`Generated Draft PO for ${val.toLocaleString()} ${row.unit} of ${row.itemCode}`);
          }}
        >
          Create PO ({val.toLocaleString()} {row.unit})
        </Button>
      )
    }
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Planning, APS & MRP Material Requirements
            </h1>
            <Badge variant="indigo">Capacity Horizon: Week 36</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Advanced planning scheduling (APS), finite capacity scheduling, takt balance, and MRP gross-to-net netting.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Button variant="primary" icon={CheckCircle2} onClick={handlePublishSchedule}>
            Publish Master Schedule (MPS)
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div className="grid-4">
        <StatCard
          title="Scheduled Customer Demand"
          value={totalDemandUnits.toLocaleString()}
          unit="units"
          trend={{ value: "3 Retail Accounts", isPositive: true, text: "orders confirmed" }}
          icon={TrendingUp}
          colorVariant="blue"
        />
        <StatCard
          title="Mean Capacity Utilization"
          value="88.2%"
          unit="load"
          trend={{ value: "Optimal Takt", isPositive: true, text: "balanced lines" }}
          icon={Layers}
          colorVariant="cyan"
        />
        <StatCard
          title="Material Shortages (MRP)"
          value={shortageCount.toString()}
          unit="items"
          trend={{ value: "Ginger Extract", isPositive: false, text: "PO required" }}
          icon={AlertTriangle}
          colorVariant="rose"
        />
        <StatCard
          title="Schedule Attainment SLA"
          value="98.2%"
          unit=""
          trend={{ value: "On-Time Dispatch", isPositive: true, text: "SLA target 95%" }}
          icon={CheckCircle2}
          colorVariant="emerald"
        />
      </div>

      {/* APS Schedule Gantt Chart */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
              Finite Capacity Production Schedule (APS Gantt Timeline)
            </h3>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Interactive 24-hour job sequences, changeover buffers, and scheduled CIP windows
            </p>
          </div>
          <Badge variant="cyan">Current Time: 08:30 (Live)</Badge>
        </div>

        <GanttTimeline />
      </Card>

      {/* Customer Demand & Orders */}
      <Card>
        <DataTable
          title="Customer Demand & Master Production Schedule (MPS)"
          columns={planColumns}
          data={activePlans}
          searchPlaceholder="Search customer, order ID, product SKU..."
          exportFilename="flowstate_production_plan.csv"
        />
      </Card>

      {/* MRP Material Requirements Gross-to-Net Calculator */}
      <Card>
        <DataTable
          title="MRP Net Material Requirements & Shortage Alerts"
          columns={mrpColumns}
          data={mrpList}
          searchPlaceholder="Search material ingredient, code, supplier..."
          exportFilename="flowstate_mrp_requirements.csv"
        />
      </Card>
    </div>
  );
}
