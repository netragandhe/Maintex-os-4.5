import React, { useState, useEffect } from "react";
import { CheckCircle, Save, RefreshCw } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { useApp } from "../../../context/AppContext";
import warehouseService from "../../../services/warehouseService";

export function CycleCounts() {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(false);
  const [part, setPart] = useState("");
  const [sysCount, setSysCount] = useState(0);
  const [actCount, setActCount] = useState(0);

  const fetchCycleCounts = async () => {
    try {
      const res = await warehouseService.getOpsCycleCounts();
      const data = res?.data || res;
      if (data?.part !== undefined) setPart(data.part);
      if (data?.systemCount !== undefined) setSysCount(data.systemCount);
      if (data?.actualCount !== undefined) setActCount(data.actualCount);
    } catch (err) {
      console.warn("Backend cycle counts fetch fallback:", err.message);
    }
  };

  useEffect(() => {
    fetchCycleCounts();
  }, []);

  const handleCycleCount = async (e) => {
    e.preventDefault();
    const variance = Number(actCount) - Number(sysCount);
    setLoading(true);

    try {
      const res = await warehouseService.recordOpsCycleCount({
        targetMaterial: part,
        systemStockCount: Number(sysCount),
        physicalActualCount: Number(actCount),
        variance
      });
      const data = res?.data || res;
      addToast(data?.message || `Cycle count for ${part} logged. Variance: ${variance}.`, "success");
      await fetchCycleCounts();
    } catch (apiErr) {
      addToast(apiErr?.response?.data?.message || apiErr.message || "Failed to log cycle count.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
          Inventory Cycle Counting
        </h1>
        <button
          onClick={fetchCycleCounts}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 12px",
            background: "rgba(200, 149, 71, 0.12)",
            border: "1px solid rgba(200, 149, 71, 0.25)",
            borderRadius: "8px",
            color: "#C89547",
            fontWeight: 600,
            fontSize: "12.5px",
            cursor: "pointer"
          }}
        >
          <RefreshCw size={13} /> Sync Targets
        </button>
      </div>

      <form onSubmit={handleCycleCount}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 700, color: "#FFFFFF" }}>
            Perform Cycle Count
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                Target Material
              </label>
              <input
                type="text"
                value={part}
                onChange={(e) => setPart(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                System Stock Count
              </label>
              <input
                type="number"
                value={sysCount}
                onChange={(e) => setSysCount(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: "11px", color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                Physical Actual Count
              </label>
              <input
                type="number"
                value={actCount}
                onChange={(e) => setActCount(e.target.value)}
                className="input-field"
                style={{ width: "100%" }}
                required
              />
            </div>
          </div>

          <Button type="submit" variant="primary" icon={Save} style={{ marginTop: "6px" }} disabled={loading}>
            {loading ? "Logging Count..." : "Confirm Cycle Count"}
          </Button>
        </Card>
      </form>
    </div>
  );
}
export default CycleCounts;
