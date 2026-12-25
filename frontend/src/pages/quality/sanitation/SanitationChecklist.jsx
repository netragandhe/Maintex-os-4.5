import React, { useState, useEffect } from "react";
import { 
  CheckCircle2, 
  Save, 
  Sparkles, 
  Check, 
  X, 
  Factory, 
  Clock, 
  Thermometer, 
  Droplet, 
  ShieldCheck, 
  ClipboardCheck, 
  Printer,
  Download,
  CheckSquare
} from "lucide-react";
import { useApp } from "../../../context/AppContext";
import qualityService from "../../../services/qualityService";

export function SanitationChecklist() {
  const { addToast } = useApp();

  const [selectedLoop, setSelectedLoop] = useState("Smokehouse & Injector Sanitation Loop 01 (Ruhle & Smokehouse Racks)");
  const [sanitationType, setSanitationType] = useState("Thermal Wash & Alkaline Foam Sanitization Cycle (RC-21)");
  const [operatorName, setOperatorName] = useState("");
  const [steps, setSteps] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchSanitation = async () => {
    try {
      setLoading(true);
      const res = await qualityService.getSanitationChecklist();
      const data = res?.steps ? res : (res?.data?.steps ? res.data : (res?.data?.data?.steps ? res.data.data : (res?.data || res)));
      if (data) {
        if (Array.isArray(data.steps) && data.steps.length > 0) setSteps(data.steps);
        else setSteps([]);
        if (data.loop) setSelectedLoop(data.loop);
        if (data.protocol) setSanitationType(data.protocol);
        if (data.operator) setOperatorName(data.operator);
      }
    } catch (err) {
      console.warn("Could not load Sanitation checklist from API:", err.message);
      setSteps([]);
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    fetchSanitation();
  }, []);

  const completedCount = steps.filter(s => s.completed === true).length;
  const totalCount = steps.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleToggleStep = async (id, result) => {
    const updated = steps.map(step => step.id === id ? { ...step, completed: step.completed === result ? null : result } : step);
    setSteps(updated);
    try {
      await qualityService.saveSanitationProgress({ steps: updated, loop: selectedLoop, protocol: sanitationType });
    } catch (e) {
      console.warn("Auto-save sanitation step error:", e);
    }
  };

  const handleLogChange = (id, text) => {
    setSteps(prev =>
      prev.map(step => step.id === id ? { ...step, logValue: text } : step)
    );
  };

  const handleSaveLogs = async (e) => {
    e && e.preventDefault();
    if (completedCount < totalCount) {
      addToast(`Please complete all ${totalCount} CIP sanitation verification steps before final sign-off.`, "warning");
      return;
    }

    setIsSubmitting(true);
    try {
      await qualityService.submitSanitation({
        loop: selectedLoop,
        protocol: sanitationType,
        operator: operatorName,
        status: "PASS",
        steps
      });
      addToast("SANITATION VERIFIED: CIP cycle successfully logged and line sanitized for production.", "success");
    } catch (err) {
      console.warn("Sanitation save error:", err);
      addToast(err?.response?.data?.message || err?.message || "Failed to log sanitation verification.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportDossier = () => {
    const headers = "Step,Phase,Equipment,Specification,Chemical,Target Spec,Status,Verified Log\n";
    const rows = steps
      .map(s => `"${s.id}","${s.phase}","${s.equipment}","${s.spec}","${s.chemical}","${s.targetValue}","${s.completed ? 'COMPLETED' : 'PENDING'}","${s.logValue}"`)
      .join("\n");

    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Line_Sanitation_CIP_Report_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Line sanitation report exported to CSV.", "info");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%", width: "100%", fontFamily: "var(--font-sans, system-ui, sans-serif)", boxSizing: "border-box" }}>
      
      {/* Header Section */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", width: "100%" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 850, color: "#2B1D11", margin: 0, letterSpacing: "-0.3px" }}>
            Line Cleaning & Sanitation
          </h1>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            onClick={handleExportDossier}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "9px 15px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #E8DDCF)",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 750,
              color: "#261603",
              cursor: "pointer",
              boxShadow: "0 2px 6px rgba(40, 25, 10, 0.03)"
            }}
          >
            <Download size={15} color="#B27E33" /> Export CSV Log
          </button>

          <button
            type="button"
            onClick={handleSaveLogs}
            disabled={isSubmitting}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "9px 18px",
              background: "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)",
              color: "#261603",
              border: "none",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: "0 3px 10px rgba(200, 149, 71, 0.3)"
            }}
          >
            <Save size={16} /> Save & Sign CIP Logs
          </button>
        </div>
      </div>

      {/* KPI Tickers Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "14px", width: "100%" }}>
        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>TOTAL CIP PHASES</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <ClipboardCheck size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#2B1D11" }}>{totalCount} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>Critical Steps</span></div>
          <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>
            {totalCount > 0 ? `${totalCount}-Step Protocol` : "No CIP steps loaded"}
          </div>
        </div>

        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>COMPLETED CYCLES</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 900, color: "#B27E33" }}>{completedCount} / {totalCount}</div>
          <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>{progressPercent}% Complete</div>
        </div>

        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>ACTIVE CHEMICAL WASH</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <Droplet size={16} />
            </div>
          </div>
          {(() => {
            const chemStep = steps.find(s => s.chemical && s.chemical !== "Water");
            return chemStep ? (
              <>
                <div style={{ fontSize: "20px", fontWeight: 900, color: "#2B1D11" }}>{chemStep.chemical} <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>• {chemStep.targetValue || ""}</span></div>
                <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>{chemStep.phase}</div>
              </>
            ) : (
              <>
                <div style={{ fontSize: "20px", fontWeight: 900, color: "#2B1D11" }}>Idle <span style={{ fontSize: "13px", fontWeight: 600, color: "#6B5B4E" }}>• —</span></div>
                <div style={{ fontSize: "11px", color: "#8B6914", fontWeight: 700, marginTop: "4px" }}>No active chemical wash</div>
              </>
            );
          })()}
        </div>

        <div style={{ backgroundColor: "#FFFFFF", padding: "18px 20px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" , flexWrap: "wrap", gap: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary, #6B5B4E)" }}>SANITATION STATUS</span>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(200, 149, 71, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
              <Factory size={16} />
            </div>
          </div>
          <div style={{ fontSize: "18px", fontWeight: 900, color: "#B27E33", marginTop: "4px" }}>
            {totalCount === 0 ? "NOT STARTED" : (completedCount === totalCount ? "CIP CLEARED" : "CYCLE IN PROGRESS")}
          </div>
          <div style={{ fontSize: "11px", color: "#6B5B4E", fontWeight: 700, marginTop: "6px" }}>
            {totalCount > 0 ? selectedLoop : "No CIP cycles executed"}
          </div>
        </div>
      </div>

      {/* Target CIP Configuration Bar */}
      <div style={{ backgroundColor: "#FFFFFF", padding: "18px 22px", borderRadius: "14px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 8px rgba(40, 25, 10, 0.03)", display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", flex: 1 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "240px", flex: 1 }}>
            <label style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
              Target CIP Loop / Circuit:
            </label>
            <select
              value={selectedLoop}
              onChange={(e) => setSelectedLoop(e.target.value)}
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #E8DDCF",
                backgroundColor: "#F6F3EE",
                color: "#261603",
                fontSize: "13px",
                fontWeight: 700,
                outline: "none"
              }}
            >
              <option value="CIP Loop 01 (Rotary Filler & Intake Manifold)">CIP Loop 01 (Rotary Filler & Intake Manifold)</option>
              <option value="CIP Loop 02 (Plate Pasteurizer & Holding Tubes)">CIP Loop 02 (Plate Pasteurizer & Holding Tubes)</option>
              <option value="CIP Loop 03 (Brine Injection Tank 04)">CIP Loop 03 (Brine Injection Tank 04)</option>
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "240px", flex: 1 }}>
            <label style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
              Cleaning Protocol / Cycle Type:
            </label>
            <select
              value={sanitationType}
              onChange={(e) => setSanitationType(e.target.value)}
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #E8DDCF",
                backgroundColor: "#F6F3EE",
                color: "#261603",
                fontSize: "13px",
                fontWeight: 700,
                outline: "none"
              }}
            >
              <option value="5-Step Full Thermal & Chemical CIP Cycle">5-Step Full Thermal & Chemical CIP Cycle</option>
              <option value="3-Step Quick Caustic & Sanitizer CIP Flush">3-Step Quick Caustic & Sanitizer CIP Flush</option>
              <option value="Allergen Flush & Color Swap CIP Cycle">Allergen Flush & Color Swap CIP Cycle</option>
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "200px", flex: 1 }}>
            <label style={{ fontSize: "11.5px", fontWeight: 800, color: "#6B5B4E", textTransform: "uppercase" }}>
              Authorized Sanitation Lead:
            </label>
            <input
              type="text"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #E8DDCF",
                backgroundColor: "#F6F3EE",
                color: "#261603",
                fontSize: "13px",
                fontWeight: 700,
                outline: "none"
              }}
            />
          </div>
        </div>

      </div>

      {/* Structured Sanitation Table */}
      <div style={{ backgroundColor: "#FFFFFF", borderRadius: "16px", border: "1px solid var(--border-subtle, #E8DDCF)", boxShadow: "0 2px 10px rgba(40, 25, 10, 0.03)", overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #E8DDCF", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#FBF9F5", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 style={{ fontSize: "15.5px", fontWeight: 850, color: "#2B1D11", margin: 0 }}>
              Sanitation Phase Sequences & Parameter Verification
            </h2>
            <span style={{ fontSize: "12px", color: "#6B5B4E" }}>
              Verify chemical concentration, temperature, contact duration, and titration readings.
            </span>
          </div>
          <span style={{ fontSize: "12px", fontWeight: 800, color: "#B27E33", background: "rgba(200, 149, 71, 0.15)", padding: "5px 12px", borderRadius: "6px", border: "1px solid rgba(200, 149, 71, 0.3)" }}>
            {completedCount} of {totalCount} Phases Cleared
          </span>
        </div>

        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "1180px", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
            <thead>
              <tr style={{ backgroundColor: "#F6F3EE", borderBottom: "1px solid #E8DDCF" }}>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "22%" }}>Phase & Equipment Loop</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "24%" }}>Standard Operating Parameter</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "18%" }}>Chemical / Medium</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "12%", textAlign: "center" }}>Status Action</th>
                <th style={{ padding: "14px 18px", fontWeight: 800, color: "#2B1D11", width: "24%" }}>Verified Log Reading</th>
              </tr>
            </thead>
            <tbody>
              {steps.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: "36px 20px", textAlign: "center", color: "#6B5B4E" }}>
                    <div style={{ fontWeight: 800, fontSize: "14px", color: "#2B1D11" }}>
                      No CIP Sanitation Steps Configured
                    </div>
                    <div style={{ fontSize: "12.5px", marginTop: "6px", maxWidth: "520px", marginLeft: "auto", marginRight: "auto" }}>
                      CIP sanitation classes and cleaning protocols are configured in{" "}
                      <strong>Master Data → Sanitation &amp; Allergens</strong> (<code>/master-data/sanitation-allergens</code>).
                    </div>
                  </td>
                </tr>
              ) : (
                steps.map((step) => {
                const isDone = step.completed === true;

                return (
                  <tr 
                    key={step.id} 
                    style={{ 
                      borderBottom: "1px solid #F0E8DD",
                      backgroundColor: isDone ? "rgba(200, 149, 71, 0.04)" : "#FFFFFF",
                      transition: "background-color 0.15s ease"
                    }}
                  >
                    {/* Phase Info */}
                    <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                      <div style={{ fontWeight: 800, color: "#2B1D11", fontSize: "13.5px" }}>
                        {step.phase}
                      </div>
                      <div style={{ fontSize: "11.5px", color: "#6B5B4E", marginTop: "3px" }}>
                        Equipment: <strong style={{ color: "#2B1D11" }}>{step.equipment}</strong>
                      </div>
                    </td>

                    {/* Target Parameter */}
                    <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                      <div style={{ padding: "8px 12px", backgroundColor: "#F8F5F0", borderRadius: "8px", border: "1px solid #E8DDCF", fontSize: "12px", color: "#2B1D11", fontWeight: 650, lineHeight: 1.4 }}>
                        {step.spec}
                      </div>
                    </td>

                    {/* Chemical Agent Badge */}
                    <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                      <div style={{ 
                        display: "inline-block", 
                        padding: "6px 12px", 
                        borderRadius: "8px", 
                        backgroundColor: "rgba(200, 149, 71, 0.12)", 
                        color: "#8B6914", 
                        border: "1px solid rgba(200, 149, 71, 0.3)", 
                        fontSize: "12px", 
                        fontWeight: 750,
                        lineHeight: 1.35,
                        boxSizing: "border-box",
                        wordBreak: "break-word"
                      }}>
                        {step.chemical}
                      </div>
                    </td>

                    {/* Status Action Button */}
                    <td style={{ padding: "16px 18px", textAlign: "center", verticalAlign: "middle" }}>
                      <button
                        type="button"
                        onClick={() => handleToggleStep(step.id, true)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "6px",
                          width: "115px",
                          padding: "8px 14px",
                          borderRadius: "8px",
                          border: isDone ? "1px solid #B27E33" : "1px solid #E8DDCF",
                          background: isDone ? "linear-gradient(135deg, #E2B670 0%, #C89547 50%, #B27E33 100%)" : "#FFFFFF",
                          color: isDone ? "#1A0F02" : "#6B5B4E",
                          fontSize: "12px",
                          fontWeight: 800,
                          cursor: "pointer",
                          boxShadow: isDone ? "0 2px 8px rgba(200, 149, 71, 0.3)" : "0 1px 3px rgba(40, 25, 10, 0.04)",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <Check size={14} strokeWidth={isDone ? 3 : 2} /> {isDone ? "Completed" : "Verify"}
                      </button>
                    </td>

                    {/* Verified Log Reading Input */}
                    <td style={{ padding: "16px 18px", verticalAlign: "middle" }}>
                      <input
                        type="text"
                        placeholder="Log titration / temp reading..."
                        value={step.logValue || ""}
                        onChange={(e) => handleLogChange(step.id, e.target.value)}
                        onBlur={async () => {
                          try {
                            await qualityService.saveSanitationProgress({ steps, loop: selectedLoop, protocol: sanitationType, operator: operatorName });
                          } catch (e) {
                            console.warn("Auto-save log error:", e);
                          }
                        }}
                        style={{
                          width: "100%",
                          minWidth: "220px",
                          boxSizing: "border-box",
                          padding: "9px 12px",
                          borderRadius: "8px",
                          border: "1px solid #D8CBBA",
                          backgroundColor: "#FFFFFF",
                          color: "#261603",
                          fontSize: "12.5px",
                          fontWeight: 600,
                          outline: "none",
                          boxShadow: "inset 0 1px 2px rgba(0,0,0,0.02)"
                        }}
                      />
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
