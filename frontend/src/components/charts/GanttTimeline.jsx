import React, { useMemo, useState } from "react";

const STATUS_COLOR_MAP = {
  running: "#0284C7",
  in_progress: "#0284C7",
  processing: "#0284C7",
  completed: "#10B981",
  done: "#10B981",
  released_to_warehouse: "#10B981",
  paused: "#EF4444",
  breakdown: "#EF4444",
  breakdown_paused: "#EF4444",
  on_hold: "#EF4444",
  hold: "#EF4444",
  maintenance: "#F59E0B",
  in_maintenance: "#F59E0B",
  cancelled: "#64748B",
  canceled: "#64748B",
};

function getStatusColor(status) {
  const key = String(status || "").trim().toLowerCase().replace(/\s+/g, "_");
  return STATUS_COLOR_MAP[key] || "#6366F1";
}

function parseOrderWindow(order) {
  const rawStart = order.plannedStart || order.actualStart || order.apsStartTime || order.startTime;
  if (!rawStart) return null;
  const startDate = new Date(rawStart);
  if (Number.isNaN(startDate.getTime())) return null;

  const rawEnd = order.plannedEnd || order.actualEnd || order.apsEndTime || order.endTime;
  let durationHours = 1;
  if (rawEnd) {
    const endDate = new Date(rawEnd);
    if (!Number.isNaN(endDate.getTime()) && endDate.getTime() > startDate.getTime()) {
      durationHours = (endDate.getTime() - startDate.getTime()) / 3600000;
    }
  }

  const startHour = Math.max(0, Math.min(23.5, startDate.getHours() + startDate.getMinutes() / 60));
  const clampedDuration = Math.max(0.5, Math.min(24 - startHour, durationHours));
  return { startHour, duration: Number(clampedDuration.toFixed(1)) };
}

export function GanttTimeline({ lines = [], orders = [] }) {
  const [hoveredJob, setHoveredJob] = useState(null);
  const hours = Array.from({ length: 24 }, (_, i) => i);

  const { rows, totalJobs, unscheduledCount } = useMemo(() => {
    const rowMap = new Map();
    const byLineId = new Map();
    const byLineName = new Map();

    // Pre-populate rows from provided lines (supports both master-data lines and { lineName, jobs } shape)
    (Array.isArray(lines) ? lines : []).forEach((line, idx) => {
      const id = line?.id || line?.lineId || `line-${idx}`;
      const name = line?.lineName || line?.name || line?.lineCode || String(id);
      const entry = {
        key: String(id),
        lineName: name,
        jobs: Array.isArray(line?.jobs) ? [...line.jobs] : [],
      };
      rowMap.set(entry.key, entry);
      if (line?.id) byLineId.set(String(line.id), entry.key);
      if (line?.lineCode) byLineId.set(String(line.lineCode), entry.key);
      byLineName.set(String(name).trim().toLowerCase(), entry.key);
    });

    let unscheduled = 0;

    (Array.isArray(orders) ? orders : []).forEach((order, idx) => {
      const windowInfo = parseOrderWindow(order);
      if (!windowInfo) {
        unscheduled += 1;
        return;
      }

      const orderLineId = order.lineId || order.apsLineId || (typeof order.line === "object" ? order.line?.id : null);
      const orderLineName =
        (typeof order.line === "string" ? order.line : order.line?.name) ||
        order.lineName ||
        order.apsLineName ||
        "";

      let targetKey = null;
      if (orderLineId && byLineId.has(String(orderLineId))) {
        targetKey = byLineId.get(String(orderLineId));
      } else if (orderLineName && byLineName.has(String(orderLineName).trim().toLowerCase())) {
        targetKey = byLineName.get(String(orderLineName).trim().toLowerCase());
      } else {
        const fallbackName = orderLineName || "Unassigned Line";
        targetKey = `extra-${fallbackName.trim().toLowerCase()}`;
        if (!rowMap.has(targetKey)) {
          rowMap.set(targetKey, { key: targetKey, lineName: fallbackName, jobs: [] });
          if (orderLineId) byLineId.set(String(orderLineId), targetKey);
          byLineName.set(fallbackName.trim().toLowerCase(), targetKey);
        }
      }

      const labelParts = [
        order.orderNumber || order.code || "",
        order.productName || order.skuName || order.sku?.name || order.title || "",
      ].filter(Boolean);
      const status = order.status || order.apsStatus || "Scheduled";

      rowMap.get(targetKey).jobs.push({
        id: order.id || `order-${idx}`,
        title: labelParts.length > 0 ? labelParts.join(": ") : String(order.id || `Order ${idx + 1}`),
        startHour: windowInfo.startHour,
        duration: windowInfo.duration,
        status,
        color: order.color || getStatusColor(status),
      });
    });

    const builtRows = Array.from(rowMap.values());
    const count = builtRows.reduce((sum, r) => sum + r.jobs.length, 0);
    return { rows: builtRows, totalJobs: count, unscheduledCount: unscheduled };
  }, [lines, orders]);

  const now = new Date();
  const currentHour = now.getHours() + now.getMinutes() / 60;

  if (totalJobs === 0) {
    return (
      <div
        role="region"
        aria-label="Production schedule timeline, no scheduled orders"
        style={{
          width: "100%",
          padding: "40px 24px",
          textAlign: "center",
          border: "1px solid var(--border-subtle)",
          borderRadius: "10px",
          backgroundColor: "var(--bg-card)",
          color: "var(--text-muted)",
          fontSize: "13px",
        }}
      >
        <div style={{ fontWeight: 600, color: "var(--text-secondary)" }}>No scheduled orders</div>
        {unscheduledCount > 0 && (
          <div style={{ fontSize: "12px", marginTop: "6px" }}>
            {unscheduledCount} order{unscheduledCount === 1 ? "" : "s"} without a planned start time.
          </div>
        )}
      </div>
    );
  }

  return (
    <div role="region" aria-label={`Production schedule timeline with ${totalJobs} scheduled order${totalJobs === 1 ? "" : "s"} across ${rows.length} line${rows.length === 1 ? "" : "s"}`} style={{ width: "100%", maxWidth: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", border: "1px solid var(--border-subtle)", borderRadius: "10px", backgroundColor: "var(--bg-card)" }}>
      {/* Time Header */}
      <div style={{ display: "flex", minWidth: "900px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
        <div style={{ width: "220px", padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", borderRight: "1px solid var(--border-subtle)" }}>
          Production Line / Machine
        </div>
        <div style={{ flex: 1, display: "flex" }}>
          {hours.map((h) => (
            <div
              key={h}
              style={{
                flex: 1,
                textAlign: "center",
                fontSize: "10px",
                fontFamily: "var(--font-mono)",
                color: "var(--text-muted)",
                padding: "10px 0",
                borderRight: "1px dashed rgba(255,255,255,0.05)"
              }}
            >
              {h.toString().padStart(2, "0")}:00
            </div>
          ))}
        </div>
      </div>

      {/* Line Rows */}
      <div style={{ display: "flex", flexDirection: "column", minWidth: "900px" }}>
        {rows.map((line, lIdx) => (
          <div
            key={line.key}
            style={{
              display: "flex",
              alignItems: "center",
              borderBottom: lIdx < rows.length - 1 ? "1px solid var(--border-subtle)" : "none",
              minHeight: "68px"
            }}
          >
            {/* Line Title */}
            <div
              style={{
                width: "220px",
                padding: "14px 16px",
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-primary)",
                borderRight: "1px solid var(--border-subtle)",
                flexShrink: 0
              }}
            >
              {line.lineName}
            </div>

            {/* Timeline Track */}
            <div style={{ flex: 1, position: "relative", height: "46px", margin: "0 8px" }}>
              {/* Hour Grid lines */}
              <div style={{ position: "absolute", inset: 0, display: "flex", pointerEvents: "none" }}>
                {hours.map((h) => (
                  <div key={h} style={{ flex: 1, borderRight: "1px dashed rgba(255,255,255,0.04)" }} />
                ))}
              </div>

              {/* Current Time Indicator */}
              <div
                style={{
                  position: "absolute",
                  left: `${(currentHour / 24) * 100}%`,
                  top: "-10px",
                  bottom: "-10px",
                  width: "2px",
                  backgroundColor: "#38BDF8",
                  zIndex: 20,
                  boxShadow: "0 0 8px #38BDF8"
                }}
              >
                <div style={{ position: "absolute", top: 0, left: "-3px", width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#38BDF8" }} />
              </div>

              {/* Job Blocks */}
              {line.jobs.map((job) => {
                const leftPercent = (job.startHour / 24) * 100;
                const widthPercent = (job.duration / 24) * 100;

                return (
                  <div
                    key={job.id}
                    title={`${job.title} • ${job.status} • ${job.duration}h`}
                    style={{
                      position: "absolute",
                      left: `${leftPercent}%`,
                      width: `${widthPercent}%`,
                      top: "4px",
                      bottom: "4px",
                      backgroundColor: job.color,
                      borderRadius: "6px",
                      padding: "4px 8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      color: "#FFFFFF",
                      fontSize: "11px",
                      fontWeight: 600,
                      boxShadow: "0 2px 6px rgba(0,0,0,0.4)",
                      cursor: "pointer",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      zIndex: 10,
                      border: "1px solid rgba(255,255,255,0.2)"
                    }}
                    onMouseEnter={() => setHoveredJob(job)}
                    onMouseLeave={() => setHoveredJob(null)}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{job.title}</span>
                    <span style={{ fontSize: "9px", opacity: 0.8, fontFamily: "var(--font-mono)" }}>
                      {job.duration}h
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {(hoveredJob || unscheduledCount > 0) && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "8px 16px",
            borderTop: "1px solid var(--border-subtle)",
            backgroundColor: "var(--bg-card-subtle)",
            fontSize: "11px",
            color: "var(--text-secondary)",
            minWidth: "900px",
          }}
        >
          <span>
            {hoveredJob ? `${hoveredJob.title} — ${hoveredJob.status} (${hoveredJob.duration}h)` : ""}
          </span>
          {unscheduledCount > 0 && (
            <span>{unscheduledCount} unscheduled order{unscheduledCount === 1 ? "" : "s"} (no start time)</span>
          )}
        </div>
      )}
    </div>
  );
}
