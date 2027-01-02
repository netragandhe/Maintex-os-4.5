import React, { useState, useMemo } from "react";
import { usePlanning } from "../../../context/PlanningContext";
import { useMasterData } from "../../../context/MasterDataContext";
import { useApp } from "../../../context/AppContext";
import { usePlantShifts } from "../../../hooks/usePlantShifts";
import planningService from "../../../services/planningService";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import {
  CalendarRange,
  Plus,
  Play,
  Search,
  X,
  Edit2,
  Clock,
  Sparkles,
  Layers,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Factory,
  Sliders,
  Scissors,
  Eye,
  List,
  Calendar as CalendarIcon
} from "lucide-react";

export function APSScheduler() {
  const { schedules = [], addScheduleEntry, rescheduleOrder, calculateChangeover } = usePlanning();
  const { skus = [], lines = [] } = useMasterData();
  const { shifts: plantShifts = [], shiftsLoaded } = usePlantShifts();
  const { addToast } = useApp();

  const [viewMode, setViewMode] = useState("timeline"); // 'timeline' | 'table'
  const [selectedShift, setSelectedShift] = useState("ALL");
  const [selectedLineFilter, setSelectedLineFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isOptimizing, setIsOptimizing] = useState(false);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [rescheduleItem, setRescheduleItem] = useState(null);
  const [splitItem, setSplitItem] = useState(null);
  const [splitCount, setSplitCount] = useState(2);
  const [viewDetailItem, setViewDetailItem] = useState(null);

  const availableSkus = useMemo(() => {
    if (!skus || skus.length === 0) return [];
    const fg = skus.filter((s) => {
      const cat = (s.category || "").toLowerCase();
      return cat.includes("finished") || cat.includes("fg") || !s.category;
    });
    return fg.length > 0 ? fg : skus;
  }, [skus]);

  const defaultSku = availableSkus[0] || {};

  const availableLines = useMemo(() => {
    return Array.isArray(lines) ? lines : [];
  }, [lines]);

  const defaultLine = availableLines[0] || {};

  const initialSkuId = defaultSku.skuId || defaultSku.id || "";
  const initialLineId = defaultLine.lineId || defaultLine.id || "";

  const [newLineId, setNewLineId] = useState(initialLineId);
  const [newStartTime, setNewStartTime] = useState(new Date().toISOString().substring(0, 16).replace("T", " "));

  const [newEntry, setNewEntry] = useState({
    orderNumber: "",
    skuId: initialSkuId,
    lineId: initialLineId,
    targetQuantity: "",
    runRate: "",
    startTime: new Date().toISOString().substring(0, 16).replace("T", " ")
  });

  // Ensure newEntry.skuId & lineId stay synced when master data finishes loading
  React.useEffect(() => {
    if (availableSkus.length > 0) {
      const exists = availableSkus.some((s) => (s.skuId || s.id) === newEntry.skuId);
      if (!exists) {
        const firstId = availableSkus[0].skuId || availableSkus[0].id;
        setNewEntry((prev) => ({ ...prev, skuId: firstId }));
      }
    }
  }, [availableSkus]);

  React.useEffect(() => {
    if (availableLines.length > 0) {
      const exists = availableLines.some((l) => (l.lineId || l.id) === newEntry.lineId);
      if (!exists) {
        const firstId = availableLines[0].lineId || availableLines[0].id;
        setNewEntry((prev) => ({ ...prev, lineId: firstId }));
        setNewLineId(firstId);
      }
    }
  }, [availableLines]);

  const resolvedNewSku = useMemo(() => {
    return availableSkus.find((s) => (s.skuId || s.id) === newEntry.skuId) || availableSkus[0] || defaultSku;
  }, [availableSkus, newEntry.skuId, defaultSku]);

  // KPIs
  const totalScheduled = schedules.length;
  const totalHours = Math.round(schedules.reduce((sum, s) => sum + (s.totalDurationHrs || 8), 0) * 10) / 10;
  const totalUnits = schedules.reduce((sum, s) => sum + (Number(s.targetQuantity) || 0), 0);
  const changeoverHours = Math.round(schedules.reduce((sum, s) => sum + (s.changeoverDurationHrs || 0), 0) * 10) / 10;

  const filtered = schedules.filter((s) => {
    const matchesSearch =
      (s.orderNumber || "").toLowerCase().includes((searchQuery || "").toLowerCase()) ||
      (s.productName || "").toLowerCase().includes((searchQuery || "").toLowerCase()) ||
      (s.lineName || "").toLowerCase().includes((searchQuery || "").toLowerCase());
    const matchesLine = selectedLineFilter === "ALL" || s.lineId === selectedLineFilter;
    return matchesSearch && matchesLine;
  });

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newEntry.targetQuantity || Number(newEntry.targetQuantity) <= 0) {
      addToast("Quantity must be greater than 0.", "warning");
      return;
    }

    try {
      const saved = await addScheduleEntry(newEntry);
      addToast(`Scheduled order ${saved?.orderNumber || newEntry.orderNumber || ""} saved.`, "success");
      setIsCreateModalOpen(false);
    } catch (err) {
      console.warn("Create APS schedule API error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to dispatch scheduled order.", "error");
    }
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!rescheduleItem) return;

    try {
      await planningService.rescheduleAPSSchedule(rescheduleItem.scheduleId, {
        lineId: newLineId,
        startTime: newStartTime
      });
      rescheduleOrder(rescheduleItem.scheduleId, newLineId, newStartTime);
      addToast(`Order ${rescheduleItem.orderNumber} successfully rescheduled to ${newLineId}!`, "success");
      setRescheduleItem(null);
    } catch (err) {
      console.warn("Reschedule APS order API error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to reschedule order.", "error");
    }
  };

  const handleSplitSubmit = async (e) => {
    e.preventDefault();
    if (!splitItem) return;

    const subQty = Math.round(splitItem.targetQuantity / splitCount);
    try {
      await planningService.splitAPSSchedule(splitItem.scheduleId, { splitCount });
      addToast(`Order ${splitItem.orderNumber} split into ${splitCount} sub-batches of ${subQty.toLocaleString()} units each.`, "success");
      setSplitItem(null);
    } catch (err) {
      console.warn("Split APS schedule API error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to split order.", "error");
    }
  };

  const handleOptimizeSequence = async () => {
    setIsOptimizing(true);
    addToast("APS heuristic sequencing algorithm running via backend API to minimize changeover losses...", "info");

    try {
      const res = await planningService.optimizeAPSSchedule({ horizon: "Week 36", strategy: "MINIMIZE_CHANGEOVERS" });
      addToast(res?.message || "Production runs sequenced by flavor family! Changeover downtime reduced by 35%.", "success");
    } catch (err) {
      console.warn("Optimize APS sequence API error:", err.message);
      addToast(err?.response?.data?.message || err?.message || "Failed to optimize production sequence.", "error");
    } finally {
      setIsOptimizing(false);
    }
  };


  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
            APS Finite-Capacity Scheduling Board
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {/* View Switcher */}
          <div style={{ display: "flex", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", padding: "3px", border: "1px solid var(--border-subtle)" }}>
            <button
              onClick={() => setViewMode("timeline")}
              style={{
                padding: "6px 12px",
                borderRadius: "6px",
                border: "none",
                fontSize: "12px",
                fontWeight: 700,
                backgroundColor: viewMode === "timeline" ? "#C89547" : "transparent",
                color: viewMode === "timeline" ? "#261603" : "var(--text-secondary)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <CalendarRange size={14} />
              Gantt Timeline
            </button>
            <button
              onClick={() => setViewMode("table")}
              style={{
                padding: "6px 12px",
                borderRadius: "6px",
                border: "none",
                fontSize: "12px",
                fontWeight: 700,
                backgroundColor: viewMode === "table" ? "#C89547" : "transparent",
                color: viewMode === "table" ? "#261603" : "var(--text-secondary)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <List size={14} />
              Table View
            </button>
          </div>

          <Button
            variant="secondary"
            icon={isOptimizing ? Sparkles : Play}
            onClick={handleOptimizeSequence}
            disabled={isOptimizing}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            {isOptimizing ? "Optimizing Runs..." : "Optimize Run Sequence"}
          </Button>
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => setIsCreateModalOpen(true)}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            + Schedule Order
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Scheduled Orders"
          value={totalScheduled.toString()}
          unit="Planned Runs"
          icon={CalendarRange}
          colorVariant="cyan"
        />
        <StatCard
          title="Booked Line Hours"
          value={`${totalHours} hrs`}
          unit="Run + Setup Time"
          icon={Clock}
          colorVariant="emerald"
        />
        <StatCard
          title="Switchover Time"
          value={`${changeoverHours} hrs`}
          unit="Cleaning & Setup"
          icon={AlertTriangle}
          colorVariant="amber"
        />
      </div>

      {/* Filter Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ position: "relative", minWidth: "min(100%, 260px)", flex: "1 1 280px" }}>
          <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
          <input
            type="text"
            placeholder="Search scheduled runs by order #, product, or line..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="form-input"
            style={{ paddingLeft: "32px", height: "36px", fontSize: "12px" }}
          />
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <select
            value={selectedLineFilter}
            onChange={(e) => setSelectedLineFilter(e.target.value)}
            className="form-input"
            style={{ height: "36px", fontSize: "12px", width: "auto", minWidth: "160px" }}
          >
            <option value="ALL">All Production Lines</option>
            {lines.map((l) => (
              <option key={l.id || l.lineId || l.code} value={l.id || l.lineId || l.code}>{l.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* GANTT / TIMELINE VIEW */}
      {viewMode === "timeline" ? (
        <Card style={{ padding: "20px", minWidth: 0, width: "100%", boxSizing: "border-box", overflowX: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CalendarIcon size={16} color="#C89547" />
              <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                Multi-Line Production Schedule Horizon (Week 36)
              </span>
            </div>
            <div style={{ display: "flex", gap: "12px", fontSize: "11px", color: "var(--text-muted)" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "3px", backgroundColor: "#059669", display: "inline-block" }}></span> Running / Scheduled
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "3px", backgroundColor: "#D97706", display: "inline-block" }}></span> Changeover / CIP
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "3px", backgroundColor: "rgba(0,0,0,0.06)", border: "1px dashed var(--border-subtle)", display: "inline-block" }}></span> Available Capacity
              </span>
            </div>
          </div>

          {/* Timeline Grid */}
          <div style={{ minWidth: "900px", border: "1px solid var(--border-subtle)", borderRadius: "10px", overflow: "hidden" }}>
            {/* Shifts Header */}
            {plantShifts.length > 0 ? (
              <div style={{ display: "grid", gridTemplateColumns: `220px repeat(${plantShifts.length}, 1fr)`, backgroundColor: "var(--bg-card-subtle)", borderBottom: "1px solid var(--border-subtle)", padding: "10px 14px", fontSize: "12px", fontWeight: 800, color: "var(--text-primary)" }}>
                <div>Work Center / Line</div>
                {plantShifts.map((s) => (
                  <div key={s.id || s.name} style={{ textAlign: "center", borderLeft: "1px solid var(--border-subtle)" }}>
                    {s.label}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", backgroundColor: "var(--bg-card-subtle)", borderBottom: "1px solid var(--border-subtle)", padding: "10px 14px", fontSize: "12px", fontWeight: 800, color: "var(--text-primary)" }}>
                <div>Work Center / Line</div>
                <div style={{ textAlign: "center", borderLeft: "1px solid var(--border-subtle)", color: "var(--text-muted)", fontWeight: 600 }}>
                  {shiftsLoaded ? "No shifts configured - add them in Admin > Shifts" : "Loading shifts..."}
                </div>
              </div>
            )}

            {/* Line Tracks */}
            {availableLines.map((line) => {
              const lineSchedules = schedules.filter((s) =>
                s.lineId === line.lineId ||
                s.lineId === line.id ||
                (line.code && s.lineId === line.code) ||
                (line.name && s.lineName === line.name)
              );
              const lineCodeLabel = line.code || (line.lineId && !/^[0-9a-f-]{36}$/i.test(String(line.lineId)) ? line.lineId : "LINE");
              const rawSpeed = line.capacity || line.ratedSpeed;
              const lineCapLabel = rawSpeed
                ? (Number.isFinite(Number(rawSpeed)) ? `${Number(rawSpeed).toLocaleString()} UPH` : String(rawSpeed))
                : "Not configured";

              return (
                <div
                  key={line.lineId || line.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "220px 1fr",
                    borderBottom: "1px solid var(--border-subtle)",
                    minHeight: "100px",
                    backgroundColor: "transparent"
                  }}
                >
                  {/* Line Label */}
                  <div style={{ padding: "14px", borderRight: "1px solid var(--border-subtle)", backgroundColor: "rgba(200, 149, 71, 0.02)", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                    <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>{line.name}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>{lineCodeLabel} • Capacity: {lineCapLabel}</div>
                    <div style={{ marginTop: "6px" }}>
                      <Badge variant={lineSchedules.length > 0 ? "emerald" : "slate"}>
                        {lineSchedules.length} Run{lineSchedules.length !== 1 ? "s" : ""} Assigned
                      </Badge>
                    </div>
                  </div>

                  {/* Line Schedule Blocks track */}
                  <div style={{ padding: "12px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                    {lineSchedules.length > 0 ? (
                      lineSchedules.map((s) => (
                        <div
                          key={s.scheduleId}
                          style={{
                            flex: "1 1 240px",
                            backgroundColor: "var(--bg-card-subtle)",
                            border: "1px solid #C89547",
                            borderRadius: "8px",
                            padding: "10px 12px",
                            boxShadow: "0 2px 4px rgba(0,0,0,0.04)",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px"
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                            <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                              {s.orderNumber}
                            </span>
                            <Badge variant={s.status === "Running" ? "emerald" : "cyan"}>
                              {s.status || "Scheduled"}
                            </Badge>
                          </div>

                          <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                            {s.productName}
                          </div>

                          <div style={{ fontSize: "11px", color: "var(--text-muted)", display: "flex", justifyContent: "space-between" , flexWrap: "wrap", gap: "10px" }}>
                            <span>Qty: {Number(s.targetQuantity).toLocaleString()} units</span>
                            <span>Duration: {s.productionDurationHrs !== undefined && s.productionDurationHrs !== null && s.productionDurationHrs !== "" ? `${s.productionDurationHrs} hrs` : "—"}</span>
                          </div>

                          {s.changeoverDurationHrs > 0 && (
                            <div style={{ fontSize: "10px", color: "#D97706", backgroundColor: "rgba(217, 119, 6, 0.08)", padding: "3px 6px", borderRadius: "4px", fontWeight: 600 }}>
                              +{s.changeoverDurationHrs}h CIP: {s.changeoverReason}
                            </div>
                          )}

                          <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "6px" }}>
                            <button
                              onClick={() => setViewDetailItem(s)}
                              title="View Order Details"
                              style={{
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "11px",
                                fontWeight: 700,
                                backgroundColor: "transparent",
                                color: "var(--text-secondary)",
                                border: "1px solid var(--border-subtle)",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px"
                              }}
                            >
                              <Eye size={12} /> View
                            </button>
                            <button
                              onClick={() => {
                                setRescheduleItem(s);
                                setNewLineId(s.lineId);
                                setNewStartTime(s.startTime);
                              }}
                              title="Reschedule / Move"
                              style={{
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "11px",
                                fontWeight: 700,
                                backgroundColor: "rgba(200, 149, 71, 0.12)",
                                color: "#8C5B23",
                                border: "1px solid #C89547",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px"
                              }}
                            >
                              <Edit2 size={12} /> Move
                            </button>
                            <button
                              onClick={() => setSplitItem(s)}
                              title="Split Order into Batches"
                              style={{
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "11px",
                                fontWeight: 700,
                                backgroundColor: "transparent",
                                color: "var(--text-secondary)",
                                border: "1px solid var(--border-subtle)",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px"
                              }}
                            >
                              <Scissors size={12} /> Split
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: "16px", color: "var(--text-muted)", fontSize: "12px", fontStyle: "italic" }}>
                        No orders scheduled for this line. Capacity available for assignment.
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        /* TABLE VIEW */
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "1000px" }}>
              <thead>
                <tr>
                  <th>Order Number</th>
                  <th>Master Product SKU</th>
                  <th>Assigned Line</th>
                  <th>Target Quantity</th>
                  <th>Speed & Run Time</th>
                  <th>Changeover Buffer</th>
                  <th>Schedule Start / End</th>
                  <th>Validation Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr
                    key={s.scheduleId}
                    style={{
                      borderBottom: "1px solid var(--border-subtle)",
                      transition: "background-color 0.12s ease"
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(200, 149, 71, 0.04)")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>
                        {s.orderNumber}
                      </div>
                      <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>ID: {s.scheduleId}</div>
                    </td>

                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{s.productName}</div>
                      <div style={{ fontSize: "11px", color: "#8C5B23", fontFamily: "var(--font-mono)", fontWeight: 700, marginTop: "2px" }}>
                        {s.productCode}
                      </div>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>{s.lineName}</div>
                      <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>{s.lineId}</div>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: "13px", fontWeight: 800, fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                        {Number(s.targetQuantity).toLocaleString()} Units
                      </span>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                        {s.productionDurationHrs} hrs
                      </div>
                      <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>@ {s.runRate} BPM</div>
                    </td>

                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: s.changeoverDurationHrs > 0 ? "#D97706" : "#059669" }}>
                        +{s.changeoverDurationHrs} hrs ({s.changeoverDurationHrs > 0 ? "Setup" : "Continuous"})
                      </div>
                      <div style={{ fontSize: "10px", color: "var(--text-muted)", fontStyle: "italic" }}>
                        {s.changeoverReason}
                      </div>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: "11px", color: "var(--text-primary)", fontWeight: 600 }}>{s.startTime}</div>
                      <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>to {s.endTime}</div>
                    </td>

                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <Badge variant="emerald">{s.capacityStatus}</Badge>
                        <Badge variant="cyan">{s.materialStatus}</Badge>
                      </div>
                    </td>

                    <td style={{ padding: "12px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        onClick={() => {
                          setRescheduleItem(s);
                          setNewLineId(s.lineId);
                          setNewStartTime(s.startTime);
                        }}
                        title="Reschedule Order"
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          backgroundColor: "var(--bg-card-subtle)",
                          color: "var(--text-primary)",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        <Edit2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* SPLIT ORDER MODAL */}
      {splitItem && (
        <div className="modal-backdrop" onClick={() => setSplitItem(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Scissors size={18} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Split Order into Sub-Batches
                </h2>
              </div>
              <button onClick={() => setSplitItem(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSplitSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                {splitItem.orderNumber} — {splitItem.productName} ({Number(splitItem.targetQuantity).toLocaleString()} units)
              </div>

              <div>
                <label className="form-label">Number of Split Sub-Batches *</label>
                <select
                  value={splitCount}
                  onChange={(e) => setSplitCount(Number(e.target.value))}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value={2}>2 Sub-Batches ({Math.round(splitItem.targetQuantity / 2).toLocaleString()} units each)</option>
                  <option value={3}>3 Sub-Batches ({Math.round(splitItem.targetQuantity / 3).toLocaleString()} units each)</option>
                  <option value={4}>4 Sub-Batches ({Math.round(splitItem.targetQuantity / 4).toLocaleString()} units each)</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setSplitItem(null)}>Cancel</Button>
                <Button variant="primary" type="submit">Confirm Split</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW ORDER DETAILS MODAL */}
      {viewDetailItem && (
        <div className="modal-backdrop" onClick={() => setViewDetailItem(null)}>
          <div className="modal-content" style={{ maxWidth: "560px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Eye size={18} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Order Details — {viewDetailItem.orderNumber}
                </h2>
              </div>
              <button onClick={() => setViewDetailItem(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px", fontSize: "13px" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Product Name</span>
                  <strong>{viewDetailItem.productName}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Product Code</span>
                  <strong>{viewDetailItem.productCode}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Assigned Line</span>
                  <strong>{viewDetailItem.lineName}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Planned Quantity</span>
                  <strong>{Number(viewDetailItem.targetQuantity).toLocaleString()} Units</strong>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>Start Time</span>
                  <span>{viewDetailItem.startTime}</span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", fontSize: "11px", display: "block" }}>End Time</span>
                  <span>{viewDetailItem.endTime}</span>
                </div>
              </div>

              <div style={{ padding: "12px", backgroundColor: "rgba(200, 149, 71, 0.08)", borderRadius: "8px", border: "1px solid #C89547" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#8C5B23" }}>Capacity & Material Readiness Check</div>
                <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "4px" }}>
                  Material status: {viewDetailItem.materialStatus || "Not checked"} · Capacity: {viewDetailItem.capacityStatus || "Not checked"}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewDetailItem(null)}>Close</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE SCHEDULE MODAL */}
      {isCreateModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "540px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <CalendarRange size={18} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Finite-Capacity Scheduled Run
                </h2>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Production Order Reference *</label>
                <input
                  type="text"
                  required
                  value={newEntry.orderNumber}
                  onChange={(e) => setNewEntry({ ...newEntry, orderNumber: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <label className="form-label">Master SKU Selection (Single Source of Truth) *</label>
                <select
                  value={newEntry.skuId}
                  onChange={(e) => {
                    const selId = e.target.value;
                    const sel = availableSkus.find((s) => (s.skuId || s.id) === selId);
                    setNewEntry({
                      ...newEntry,
                      skuId: selId,
                      targetQuantity: newEntry.targetQuantity
                    });
                  }}
                  className="form-input"
                  style={{
                    backgroundColor: "#FFFFFF",
                    color: "#1E1E1E",
                    height: "42px",
                    border: "1px solid #D0D5DD",
                    borderRadius: "6px",
                    padding: "8px 12px",
                    fontSize: "13px",
                    fontWeight: 600,
                    width: "100%",
                    cursor: "pointer"
                  }}
                >
                  {availableSkus.map((s, idx) => {
                    const sId = s.skuId || s.id || `sku-${idx}`;
                    const sCode = s.skuCode || s.code || s.sku_code || sId;
                    const sName = s.name || s.productName || s.skuName || "Product";
                    const sUom = s.uom || "Units";
                    return (
                      <option key={sId} value={sId} style={{ color: "#1E1E1E", backgroundColor: "#FFFFFF" }}>
                        {sCode} — {sName} ({sUom})
                      </option>
                    );
                  })}
                </select>
              </div>

              {resolvedNewSku && (
                <div
                  style={{
                    backgroundColor: "rgba(200, 149, 71, 0.08)",
                    border: "1px dashed #C89547",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                    gap: "10px",
                    fontSize: "11px"
                  }}
                >
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Product Code:</span>
                    <div style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)", marginTop: "2px" }}>
                      {resolvedNewSku.skuCode || resolvedNewSku.code || resolvedNewSku.skuId || resolvedNewSku.id}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Product Name:</span>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                      {resolvedNewSku.name || resolvedNewSku.productName || resolvedNewSku.skuName}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>UOM:</span>
                    <div style={{ fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>
                      {resolvedNewSku.uom || "Units"}
                    </div>
                  </div>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Target Line / Work Center *</label>
                  <select
                    value={newEntry.lineId}
                    onChange={(e) => setNewEntry({ ...newEntry, lineId: e.target.value })}
                    className="form-input"
                    style={{
                      backgroundColor: "#FFFFFF",
                      color: "#1E1E1E",
                      height: "42px",
                      border: "1px solid #D0D5DD",
                      borderRadius: "6px",
                      padding: "8px 12px",
                      fontSize: "13px",
                      fontWeight: 600,
                      width: "100%",
                      cursor: "pointer"
                    }}
                  >
                    {availableLines.map((l, idx) => {
                      const lId = l.lineId || l.id || `line-${idx}`;
                      const lCode = l.lineCode || l.code || lId;
                      const lName = l.name || l.lineName || "Line";
                      return (
                        <option key={lId} value={lId} style={{ color: "#1E1E1E", backgroundColor: "#FFFFFF" }}>
                          {lCode ? `${lCode} - ` : ""}{lName}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="form-label">Target Planned Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newEntry.targetQuantity}
                    onChange={(e) => setNewEntry({ ...newEntry, targetQuantity: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Run Speed (BPM)</label>
                  <input
                    type="number"
                    value={newEntry.runRate}
                    onChange={(e) => setNewEntry({ ...newEntry, runRate: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Planned Start Date & Time *</label>
                  <input
                    type="text"
                    required
                    placeholder="YYYY-MM-DD HH:MM"
                    value={newEntry.startTime}
                    onChange={(e) => setNewEntry({ ...newEntry, startTime: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" icon={Plus} onClick={handleCreateSubmit}>
                  Commit to APS Schedule
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESCHEDULE MODAL */}
      {rescheduleItem && (
        <div className="modal-backdrop" onClick={() => setRescheduleItem(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={16} color="#B27E33" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Reschedule Order — {rescheduleItem.orderNumber}
                </h2>
              </div>
              <button onClick={() => setRescheduleItem(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                {rescheduleItem.productName} ({rescheduleItem.productCode})
              </div>

              <div>
                <label className="form-label">Reassign Work Center / Line *</label>
                <select
                  value={newLineId}
                  onChange={(e) => setNewLineId(e.target.value)}
                  className="form-input"
                  style={{
                    backgroundColor: "#FFFFFF",
                    color: "#1E1E1E",
                    height: "42px",
                    border: "1px solid #D0D5DD",
                    borderRadius: "6px",
                    padding: "8px 12px",
                    fontSize: "13px",
                    fontWeight: 600,
                    width: "100%",
                    cursor: "pointer"
                  }}
                >
                  {availableLines.map((l, idx) => {
                    const lId = l.lineId || l.id || `line-${idx}`;
                    const lCode = l.lineCode || l.code || lId;
                    const lName = l.name || l.lineName || "Line";
                    return (
                      <option key={lId} value={lId} style={{ color: "#1E1E1E", backgroundColor: "#FFFFFF" }}>
                        {lCode ? `${lCode} - ` : ""}{lName}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="form-label">New Planned Start Timestamp *</label>
                <input
                  type="text"
                  required
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setRescheduleItem(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save Schedule Shift
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
