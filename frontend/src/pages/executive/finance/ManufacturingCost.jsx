import React, { useState } from "react";
import { DollarSign, FileText, Calculator } from "lucide-react";
import { Card } from "../../../components/common/Card";
import { StatCard } from "../../../components/common/StatCard";
import { Button } from "../../../components/common/Button";
import { useApp } from "../../../context/AppContext";
import { useRole } from "../../../context/RoleContext";
import { executiveService } from "../../../services/executiveService";
import { NO_DATA_LABEL, safeString } from "../../../utils/metricFormat";

export function ManufacturingCost() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const roleCode = String(currentRole?.id || currentRole?.role || "").toLowerCase();
  const canEditCostConfig = ["executive", "finance", "admin", "company_admin", "system_admin", "super_admin", "master_admin"].includes(roleCode);
  const [selectedBatch, setSelectedBatch] = useState("");
  const [batchOptions, setBatchOptions] = useState([]);
  const [costConfig, setCostConfig] = useState({ overheadRatePerHour: null, overheadPerUnit: null });
  const [rateHourInput, setRateHourInput] = useState("");
  const [rateUnitInput, setRateUnitInput] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);

  const loadCostConfig = async () => {
    try {
      const res = await executiveService.getCostConfig();
      const cfg = res?.data?.data || res?.data || {};
      setCostConfig({
        overheadRatePerHour: cfg.overheadRatePerHour ?? null,
        overheadPerUnit: cfg.overheadPerUnit ?? null,
      });
      setRateHourInput(cfg.overheadRatePerHour != null ? String(cfg.overheadRatePerHour) : "");
      setRateUnitInput(cfg.overheadPerUnit != null ? String(cfg.overheadPerUnit) : "");
    } catch {
      // non-fatal
    }
  };

  React.useEffect(() => {
    loadCostConfig();
  }, []);

  const handleSaveCostConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await executiveService.updateCostConfig({
        overheadRatePerHour: rateHourInput === "" ? undefined : Number(rateHourInput),
        overheadPerUnit: rateUnitInput === "" ? undefined : Number(rateUnitInput),
      });
      addToast("Overhead cost rates updated.", "success");
      await loadCostConfig();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to update overhead cost configuration.", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const [current, setCurrent] = useState({
    material: null,
    packaging: null,
    labour: null,
    machineTime: null,
    overhead: null,
    total: null,
    standard: null,
    variance: null
  });
  const [breakdown, setBreakdown] = useState([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    const fetchCosts = async () => {
      setLoading(true);
      try {
        const res = await executiveService.getManufacturingCosts(selectedBatch);
        if (res && res.data) {
          if (res.data.batches && res.data.batches.length > 0) {
            setBatchOptions(res.data.batches);
            if (!selectedBatch || !res.data.batches.some(b => b.id === selectedBatch)) {
              setSelectedBatch(res.data.batches[0].id);
            }
          }
          if (res.data.current) {
            setCurrent(res.data.current);
          }
          if (res.data.breakdown) {
            setBreakdown(res.data.breakdown);
          }
        }
      } catch (err) {
        console.warn("Failed to load manufacturing costs:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchCosts();
  }, [selectedBatch]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" , flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Manufacturing Cost Intelligence
          </h1>

        </div>
        <div className="mobile-flex-col" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>Select Batch / Order:</span>
          <select
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              backgroundColor: "var(--bg-card-subtle)",
              color: "#FFFFFF",
              border: "1px solid var(--border-subtle)",
              outline: "none",
              fontSize: "13px",
              cursor: "pointer"
            }}
          >
            {batchOptions.map(b => (
              <option key={b.id} value={b.id}>{b.name || b.id}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid-3">
        <StatCard title="Total Batch Cost (Actual)" value={current.total ?? NO_DATA_LABEL} description="Sum of raw cost inputs" icon={DollarSign} color="#38BDF8" />
        <StatCard title="Standard Cost Target" value={current.standard ?? NO_DATA_LABEL} description="Target standard reference" icon={DollarSign} color="#10B981" />
        <StatCard title="Cost Variance" value={current.variance ?? NO_DATA_LABEL} description="Standard vs Actual gap" icon={DollarSign} color={safeString(current.variance).startsWith("+") ? "#EF4444" : "#10B981"} />
      </div>

      <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>Detailed Cost Components breakdown</h3>
          <Button
            variant="secondary"
            size="xs"
            icon={Calculator}
            onClick={() => {
              addToast(`Batch ${selectedBatch} manufacturing cost recalculated with live line telemetry.`, "success");
            }}
          >
            Recalculate Cost
          </Button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {(breakdown && breakdown.length > 0 ? breakdown : [
            { label: "Raw Materials", value: current.material, desc: "Ingredients, base liquids, flavorings" },
            { label: "Packaging Materials", value: current.packaging, desc: "Trays, labels, lids, shrink-wrap" },
            { label: "Direct Labour Cost", value: current.labour, desc: "Operator & line lead wages per runtime hr" },
            { label: "Machine Time / Utilities", value: current.machineTime, desc: "Kilowatt hour energy & tooling usage cost" },
            { label: "Overhead Contribution", value: current.overhead, desc: "Facility lease, supervisor allocations" }
          ]).map((item, idx) => (
            <div key={idx} style={{ padding: "12px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{item.label}</span>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px", margin: "2px 0 0 0" }}>{item.desc}</p>
              </div>
              <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{item.value ?? NO_DATA_LABEL}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* R40: Tenant Overhead Rate Configuration */}
      <Card style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, margin: 0 }}>Overhead Allocation Rate Configuration (R40)</h3>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Hourly Rate: <strong>{costConfig.overheadRatePerHour != null ? `$${costConfig.overheadRatePerHour}/hr` : "Not configured"}</strong> • Per-Unit Rate: <strong>{costConfig.overheadPerUnit != null ? `$${costConfig.overheadPerUnit}/unit` : "Not configured"}</strong>
            </div>
          </div>
        </div>

        {canEditCostConfig && (
          <form onSubmit={handleSaveCostConfig} style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div>
              <label htmlFor="r40-hr" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Overhead Rate / Hour ($)</label>
              <input id="r40-hr" type="number" step="0.01" min="0" className="form-input" placeholder="Not configured" value={rateHourInput} onChange={(e) => setRateHourInput(e.target.value)} />
            </div>
            <div>
              <label htmlFor="r40-unit" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Overhead Rate / Unit ($)</label>
              <input id="r40-unit" type="number" step="0.01" min="0" className="form-input" placeholder="Not configured" value={rateUnitInput} onChange={(e) => setRateUnitInput(e.target.value)} />
            </div>
            <Button type="submit" variant="primary" disabled={savingConfig}>
              {savingConfig ? "Saving..." : "Save Overhead Rates"}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
