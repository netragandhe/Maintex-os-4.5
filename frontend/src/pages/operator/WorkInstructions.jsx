import React, { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { FileText, Printer, CheckCircle, Award, ShieldCheck, Briefcase, ClipboardList, ArrowRight } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function WorkInstructions() {
  const { addToast } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderNumberParam = searchParams.get("orderNumber");

  const [loading, setLoading] = useState(true);
  const [hasActiveOrder, setHasActiveOrder] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [allOrders, setAllOrders] = useState([]);
  const [sopData, setSopData] = useState({
    activeOrderNumber: "",
    productName: "",
    lineName: "",
    workInstructions: ""
  });
  const [steps, setSteps] = useState([]);

  const toSafeStr = (val, fallback = "") => {
    if (!val) return fallback;
    if (typeof val === "string") return val;
    if (typeof val === "object") return val.name || val.code || val.orderNumber || fallback;
    return String(val);
  };

  // Fetch live SOP status & active job details from backend on mount or when orderNumberParam changes
  useEffect(() => {
    setLoading(true);
    dashboardService.getWorkInstructions(orderNumberParam)
      .then((data) => {
        const resObj = data?.data || data || {};
        const orderNum = toSafeStr(resObj.activeOrderNumber || resObj.orderNumber, "");
        const isOrderPresent = Boolean(
          resObj.hasActiveOrder !== undefined ? resObj.hasActiveOrder : (orderNum && orderNum !== "No Assigned Order")
        );

        setHasActiveOrder(isOrderPresent);
        setAllOrders(Array.isArray(resObj.allOrders) ? resObj.allOrders : []);
        setSopData({
          activeOrderNumber: orderNum,
          productName: toSafeStr(resObj.productName, ""),
          lineName: toSafeStr(resObj.lineName, ""),
          workInstructions: toSafeStr(resObj.workInstructions, "")
        });
        setAcknowledged(Boolean(resObj.acknowledged));
        setSteps(Array.isArray(resObj.steps) ? resObj.steps : []);
      })
      .catch((err) => {
        console.warn("[WorkInstructions] Failed to fetch SOP status:", err.message);
        setHasActiveOrder(false);
      })
      .finally(() => setLoading(false));
  }, [orderNumberParam]);

  // ─── Acknowledge SOP -> POST /api/v1/dashboards/operator/work-instructions/acknowledge
  const handleAcknowledge = async () => {
    if (!hasActiveOrder || !sopData.activeOrderNumber) return;
    setAcknowledging(true);
    try {
      const res = await dashboardService.acknowledgeWorkInstructions({
        sopId: sopData.workInstructions,
        orderNumber: sopData.activeOrderNumber
      });
      setAcknowledged(true);
      addToast(res?.message || "SOP clearance acknowledged.", "success");
    } catch (err) {
      addToast(`Failed to acknowledge SOP: ${err.message}`, "error");
    } finally {
      setAcknowledging(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px", width: "100%", maxWidth: "1050px", margin: "0 auto", boxSizing: "border-box" }}>
      {/* Header & Controls */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: 0, flex: "1 1 auto" }}>
          <h1 style={{ fontSize: "clamp(18px, 4vw, 22px)", fontWeight: 800, color: "var(--text-primary)", margin: 0, letterSpacing: "-0.3px" }}>
            Work Instructions &amp; Digital SOPs
          </h1>
          <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: "4px 0 0 0" }}>
            {hasActiveOrder
              ? "Review the operating steps below and sign off SOP clearance before starting your job."
              : "SOP instructions load automatically once a production job is assigned to your line."}
          </p>
        </div>

        {hasActiveOrder && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            <Button variant="secondary" icon={Printer} onClick={() => window.print()} style={{ fontSize: "12px", height: "34px", padding: "6px 12px" }}>
              Print Manual
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <Card style={{ padding: "32px", textAlign: "center", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
          <span style={{ fontSize: "13px", color: "var(--text-muted)", fontWeight: 600 }}>Loading work instructions...</span>
        </Card>
      ) : !hasActiveOrder ? (
        /* CLEAN EMPTY STATE — NO BROKEN N/A OR PO-2026 CARDS */
        <Card style={{ backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "28px 24px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", paddingBottom: "16px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ width: "42px", height: "42px", borderRadius: "10px", backgroundColor: "#FDF8F0", border: "1px solid #E8C182", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33" }}>
                  <ClipboardList size={22} />
                </div>
                <div>
                  <h2 style={{ fontSize: "17px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                    No Active Job Assigned for SOP Review
                  </h2>
                  <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Follow these steps to load and sign off the SOP for your next production order.
                  </span>
                </div>
              </div>
              <Badge variant="amber">WAITING FOR JOB</Badge>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "14px" }}>
              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "#FDFBF8", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase", marginBottom: "6px" }}>Step 1</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Check Assigned Jobs</div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                  Open My Jobs to view orders scheduled by your Planner or Line Lead.
                </p>
              </div>

              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "#FDFBF8", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase", marginBottom: "6px" }}>Step 2</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Read &amp; Sign SOP</div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                  Select the order to review its step-by-step SOP and click Acknowledge SOP Clearance.
                </p>
              </div>

              <div style={{ padding: "16px", borderRadius: "10px", backgroundColor: "#FDFBF8", border: "1px solid #E8DDCF" }}>
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase", marginBottom: "6px" }}>Step 3</div>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "4px" }}>Start Job with PIN</div>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                  Once SOP is cleared, return to My Jobs and start the run using your 4-digit PIN.
                </p>
              </div>
            </div>

            <div>
              <Button variant="primary" icon={Briefcase} onClick={() => navigate("/operator/my-jobs")}>
                Open My Jobs →
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Active SOP Document Header Card */}
          <Card style={{ borderLeft: "4px solid #C89547", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", padding: "18px 20px", boxSizing: "border-box", minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", minWidth: 0, flex: "1 1 320px" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", backgroundColor: "#FDF8F0", border: "1px solid #E8C182", display: "flex", alignItems: "center", justifyContent: "center", color: "#B27E33", flexShrink: 0 }}>
                  <FileText size={20} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase" }}>
                      SELECTED ORDER:
                    </span>
                    {allOrders.length > 0 ? (
                      <select
                        value={sopData.activeOrderNumber}
                        onChange={(e) => navigate(`/operator/work-instructions?orderNumber=${encodeURIComponent(e.target.value)}`)}
                        style={{
                          padding: "3px 10px",
                          borderRadius: "6px",
                          border: "1px solid #E8DDCF",
                          backgroundColor: "#FDFBF8",
                          fontSize: "12px",
                          fontWeight: 800,
                          color: "var(--text-primary)",
                          cursor: "pointer"
                        }}
                      >
                        {allOrders.map((ord) => (
                          <option key={ord.id || ord.orderNumber} value={ord.orderNumber}>
                            {toSafeStr(ord.orderNumber)} — {toSafeStr(ord.productName, "Product")}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span style={{ backgroundColor: "#FDF8F0", color: "#8C5B23", border: "1px solid #E8C182", padding: "2px 8px", borderRadius: "6px", fontWeight: 800, fontSize: "12px", fontFamily: "var(--font-mono)" }}>
                        {sopData.activeOrderNumber}
                      </span>
                    )}
                    {sopData.lineName && <Badge variant="cyan">{sopData.lineName}</Badge>}
                  </div>

                  <h3 style={{ fontSize: "clamp(15px, 3.5vw, 17px)", fontWeight: 800, color: "var(--text-primary)", margin: 0, wordBreak: "break-word", lineHeight: 1.35 }}>
                    {sopData.workInstructions}
                  </h3>
                  {sopData.productName && (
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                      Product: <strong>{sopData.productName}</strong>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ flexShrink: 0 }}>
                {acknowledged ? (
                  <Badge variant="emerald" style={{ padding: "6px 12px", fontSize: "12px" }}>SOP Cleared &amp; Acknowledged</Badge>
                ) : (
                  <Badge variant="amber" style={{ padding: "6px 12px", fontSize: "12px" }}>Pending Acknowledgement</Badge>
                )}
              </div>
            </div>
          </Card>

          {/* Step by Step Procedures — Clean Single Card List */}
          <Card style={{ padding: "20px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
            <h4 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 14px 0" }}>
              Standard Operating Procedure Steps ({steps.length})
            </h4>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {steps.map((step, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                    padding: "14px 16px",
                    borderRadius: "10px",
                    backgroundColor: "#FDFBF8",
                    border: "1px solid #E8DDCF"
                  }}
                >
                  <div
                    style={{
                      width: "26px",
                      height: "26px",
                      borderRadius: "50%",
                      backgroundColor: acknowledged ? "#10B981" : "#C89547",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      fontWeight: 800,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      marginTop: "1px"
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                      <span style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
                        {String(step.title || "").replace(/^\d+\.\s*/, "")}
                      </span>
                      {step.isQualityGate && <Badge variant="amber">Critical Quality Gate</Badge>}
                    </div>
                    <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.55, margin: 0, wordBreak: "break-word" }}>
                      {step.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Single Clean Digital Compliance Sign-Off Card */}
          <Card style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", backgroundColor: acknowledged ? "rgba(16, 185, 129, 0.08)" : "#FDF8F0", border: acknowledged ? "1px solid rgba(16, 185, 129, 0.3)" : "2px solid #C89547", padding: "16px 20px", boxSizing: "border-box", minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: "1 1 240px", minWidth: 0 }}>
              <Award size={22} color={acknowledged ? "#10B981" : "#B27E33"} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: "13px", fontWeight: 700, color: acknowledged ? "#059669" : "#8C5B23", wordBreak: "break-word" }}>
                {acknowledged
                  ? `SOP cleared for order ${sopData.activeOrderNumber}. You can now start this job in My Jobs.`
                  : "I have read and agree to follow all operating and safety steps above."}
              </span>
            </div>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", flexShrink: 0 }}>
              {!acknowledged ? (
                <Button variant="success" icon={ShieldCheck} onClick={handleAcknowledge} disabled={acknowledging} style={{ fontSize: "13px", height: "38px", padding: "6px 16px", fontWeight: 800 }}>
                  {acknowledging ? "Saving..." : "Acknowledge SOP Clearance"}
                </Button>
              ) : (
                <>
                  <Badge variant="emerald" style={{ padding: "6px 12px" }}>
                    <CheckCircle size={13} style={{ marginRight: "4px" }} /> Acknowledged
                  </Badge>
                  <Button variant="primary" size="sm" onClick={() => navigate("/operator/my-jobs")}>
                    Go to My Jobs <ArrowRight size={14} />
                  </Button>
                </>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
