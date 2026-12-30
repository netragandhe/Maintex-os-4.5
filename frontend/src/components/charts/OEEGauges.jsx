import React from "react";

function toPct(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, num));
}

function fmtPct(val) {
  return val === null ? "—" : `${val.toFixed(1)}%`;
}

export function OEEGauges({ oee = null, availability = null, performance = null, quality = null }) {
  const oeeVal = toPct(oee);
  const availVal = toPct(availability);
  const perfVal = toPct(performance);
  const qualVal = toPct(quality);

  // SVG Circular Gauge helper
  const renderCircle = (val, radius, strokeWidth, color, bgTrack = "#1E293B") => {
    const circumference = 2 * Math.PI * radius;
    const safeVal = val === null ? 0 : val;
    const offset = circumference - (safeVal / 100) * circumference;

    return (
      <>
        <circle
          cx="100"
          cy="100"
          r={radius}
          fill="transparent"
          stroke={bgTrack}
          strokeWidth={strokeWidth}
        />
        <circle
          cx="100"
          cy="100"
          r={radius}
          fill="transparent"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 100 100)"
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
      </>
    );
  };

  const oeeSummary =
    oeeVal === null && availVal === null && perfVal === null && qualVal === null
      ? "OEE chart, no data recorded yet"
      : `OEE chart: Overall ${fmtPct(oeeVal)}, Availability ${fmtPct(availVal)}, Performance ${fmtPct(perfVal)}, Quality ${fmtPct(qualVal)}`;

  return (
    <div role="img" aria-label={oeeSummary} style={{ display: "flex", alignItems: "center", justifyContent: "space-around", flexWrap: "wrap", gap: "24px" }}>
      {/* Main Multi-Ring OEE Circle */}
      <div style={{ position: "relative", width: "100%", maxWidth: "200px", aspectRatio: "1 / 1", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg viewBox="0 0 200 200" aria-hidden="true" style={{ width: "100%", height: "auto", display: "block" }}>
          {/* Quality Ring (Outer) */}
          {renderCircle(qualVal, 85, 8, "#10B981")}
          {/* Performance Ring (Middle) */}
          {renderCircle(perfVal, 70, 8, "#38BDF8")}
          {/* Availability Ring (Inner) */}
          {renderCircle(availVal, 55, 8, "#F59E0B")}
        </svg>

        <div style={{ position: "absolute", textAlign: "center" }}>
          <span style={{ fontSize: "11px", textTransform: "uppercase", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.06em" }}>
            Total OEE
          </span>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: "28px", fontWeight: 800, color: oeeVal === null ? "var(--text-muted)" : "#38BDF8", lineHeight: 1 }}>
            {fmtPct(oeeVal)}
          </div>
          {oeeVal !== null && (
            <span style={{ fontSize: "10px", color: oeeVal >= 85 ? "#34D399" : "#F59E0B", fontWeight: 600 }}>
              {oeeVal >= 85 ? "World Class > 85%" : "Target > 85%"}
            </span>
          )}
        </div>
      </div>

      {/* Component Breakdown Cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: "10px", flex: "1 1 200px", minWidth: 0, width: "100%" }}>
        {/* Availability */}
        <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)" }}>
              <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#F59E0B", marginRight: "6px" }} />
              Availability
            </span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "14px", fontWeight: 700, color: availVal === null ? "var(--text-muted)" : "#F59E0B" }}>
              {fmtPct(availVal)}
            </span>
          </div>
          <div style={{ width: "100%", height: "4px", backgroundColor: "#1E293B", borderRadius: "2px", overflow: "hidden" }}>
            <div style={{ width: `${availVal ?? 0}%`, height: "100%", backgroundColor: "#F59E0B", borderRadius: "2px" }} />
          </div>
        </div>

        {/* Performance */}
        <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)" }}>
              <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#38BDF8", marginRight: "6px" }} />
              Performance
            </span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "14px", fontWeight: 700, color: perfVal === null ? "var(--text-muted)" : "#38BDF8" }}>
              {fmtPct(perfVal)}
            </span>
          </div>
          <div style={{ width: "100%", height: "4px", backgroundColor: "#1E293B", borderRadius: "2px", overflow: "hidden" }}>
            <div style={{ width: `${perfVal ?? 0}%`, height: "100%", backgroundColor: "#38BDF8", borderRadius: "2px" }} />
          </div>
        </div>

        {/* Quality */}
        <div style={{ padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)" }}>
              <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#10B981", marginRight: "6px" }} />
              Quality Rate
            </span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "14px", fontWeight: 700, color: qualVal === null ? "var(--text-muted)" : "#10B981" }}>
              {fmtPct(qualVal)}
            </span>
          </div>
          <div style={{ width: "100%", height: "4px", backgroundColor: "#1E293B", borderRadius: "2px", overflow: "hidden" }}>
            <div style={{ width: `${qualVal ?? 0}%`, height: "100%", backgroundColor: "#10B981", borderRadius: "2px" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
