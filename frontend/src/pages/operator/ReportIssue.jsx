import React, { useState, useEffect } from "react";
import { AlertOctagon, Send, FileWarning, ShieldAlert, AlertTriangle, PhoneCall } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { useExceptions } from "../../context/ExceptionContext";
import { useCMMS } from "../../context/CMMSContext";
import { useMasterData } from "../../context/MasterDataContext";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function ReportIssue() {
  const { refreshExceptions } = useExceptions() || {};
  const { assets } = useCMMS();
  const { workCenters = [], lines = [] } = useMasterData() || {};
  const { addToast } = useApp();

  const [issueType, setIssueType] = useState("Mechanical breakdown");
  const [assetId, setAssetId] = useState("");
  const [assetError, setAssetError] = useState("");
  const [severity, setSeverity] = useState("P1");
  const [description, setDescription] = useState("");
  const [issueCategories, setIssueCategories] = useState([
    "Mechanical breakdown",
    "Safety risk / Near miss",
    "Allergen / Sanitation defect",
    "Raw material stockout",
    "Quality CCP Deviation",
  ]);
  const [activeHazards, setActiveHazards] = useState(0);

  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);
  const [hazardType, setHazardType] = useState("Major Pneumatic Leak / High Pressure Hazard");

  const [dbEquipmentList, setDbEquipmentList] = useState([]);

  // Build unified station/equipment options: DB assets -> CMMS assets -> Master Data work centers & lines
  const availableAssets = React.useMemo(() => {
    if (dbEquipmentList.length > 0) return dbEquipmentList;
    if (Array.isArray(assets) && assets.length > 0) return assets;
    const wcOptions = (Array.isArray(workCenters) ? workCenters : []).map((wc) => ({
      id: wc.id || wc.workCenterId || wc.code,
      name: wc.name || wc.code,
      assetCode: wc.code || wc.workCenterCode || wc.id,
    }));
    if (wcOptions.length > 0) return wcOptions;
    return (Array.isArray(lines) ? lines : []).map((ln) => ({
      id: ln.id || ln.lineId || ln.lineCode || ln.code,
      name: ln.name || ln.lineCode,
      assetCode: ln.lineCode || ln.code || ln.id,
    }));
  }, [dbEquipmentList, assets, workCenters, lines]);

  // Keep empty until user explicitly selects an asset; clear if selected asset disappears
  useEffect(() => {
    if (assetId && availableAssets.length > 0 && !availableAssets.some((a) => String(a.id) === String(assetId))) {
      setAssetId("");
    }
  }, [availableAssets, assetId]);

  // Loading states
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [triggeringEmergency, setTriggeringEmergency] = useState(false);

  // Fetch issue configuration & active hazard status on mount
  useEffect(() => {
    dashboardService.getReportIssueStatus()
      .then((res) => {
        const payload = res?.data || res;
        if (payload?.categories && Array.isArray(payload.categories) && payload.categories.length > 0) {
          setIssueCategories(payload.categories);
        }
        if (typeof payload?.activeHazards === "number") {
          setActiveHazards(payload.activeHazards);
        }
        const assetList = payload?.assets || res?.assets;
        if (assetList && Array.isArray(assetList) && assetList.length > 0) {
          setDbEquipmentList(assetList);
        }
      })
      .catch((err) => console.warn("[ReportIssue] Failed to fetch issue status:", err.message));
  }, []);

  // ─── Submit Issue Ticket -> POST /api/v1/dashboards/operator/report-issue/submit
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!assetId) {
      setAssetError("Please select an affected station or equipment.");
      addToast("Please select an affected station or equipment before submitting.", "warning");
      return;
    }
    setAssetError("");

    const selectedAsset = availableAssets.find((a) => String(a.id) === String(assetId));
    if (!selectedAsset) {
      setAssetError("Selected station or equipment is not available.");
      addToast("Please choose a valid station or equipment.", "warning");
      return;
    }

    setSubmittingIssue(true);
    try {
      const res = await dashboardService.submitReportIssue({
        issueType,
        assetId,
        severity,
        description
      });

      await refreshExceptions?.();
      const ticketLabel = res?.ticketId || res?.id || "";
      const woSuffix = res?.workOrderNumber ? ` (Work Order: ${res.workOrderNumber})` : "";
      const toastMsg = res?.message
        ? (res?.workOrderNumber && !res.message.includes(res.workOrderNumber) ? `${res.message}${woSuffix}` : res.message)
        : `Critical ${severity} Exception Ticket ${ticketLabel} logged for ${selectedAsset.name}.${woSuffix}`;
      addToast(toastMsg, "danger");
      setDescription("");
      setAssetId("");
      setAssetError("");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to log exception ticket.", "error");
    } finally {
      setSubmittingIssue(false);
    }
  };

  // ─── Trigger Emergency Call -> POST /api/v1/dashboards/operator/report-issue/emergency-call
  const handleTriggerEmergencyCall = async (e) => {
    e.preventDefault();
    setTriggeringEmergency(true);
    try {
      const res = await dashboardService.triggerEmergencyCall({ hazardType });
      await refreshExceptions?.();
      const ticketLabel = res?.ticketId || res?.id || "";
      const woSuffix = res?.workOrderNumber ? ` (Work Order: ${res.workOrderNumber})` : "";
      const toastMsg = res?.message
        ? (res?.workOrderNumber && !res.message.includes(res.workOrderNumber) ? `${res.message}${woSuffix}` : res.message)
        : `EMERGENCY ALERT ${ticketLabel}: Pager broadcast dispatched to Maintenance Tech Lead & Safety Officer for "${hazardType}".${woSuffix}`;
      addToast(toastMsg, "danger");
      setIsEmergencyModalOpen(false);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to dispatch emergency alert.", "error");
    } finally {
      setTriggeringEmergency(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Report Operational Issue & Safety Exception
          </h1>
        </div>

        <Button variant="danger" icon={PhoneCall} onClick={() => setIsEmergencyModalOpen(true)}>
          Trigger Emergency Maintenance Call
        </Button>
      </div>

      <form noValidate onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Card style={{ display: "flex", flexDirection: "column", gap: "18px", padding: "24px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "12px" }}>
            <div style={{ width: "30px", height: "30px", borderRadius: "8px", backgroundColor: "rgba(239, 68, 68, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#DC2626" }}>
              <ShieldAlert size={16} />
            </div>
            <div>
              <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Log Incident or Exception Ticket
              </h3>
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                Notify Line Leads, Maintenance dispatchers, and Plant Supervisors immediately
              </span>
            </div>
          </div>

          {/* Grid for selectors */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "16px" }}>
            {/* Issue Type */}
            <div>
              <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Issue Classification
              </label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="input-field"
              >
                {issueCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Select Asset */}
            <div>
              <label htmlFor="report-issue-asset" style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Affected Station / Equipment *
              </label>
              <select
                id="report-issue-asset"
                value={assetId}
                onChange={(e) => {
                  setAssetId(e.target.value);
                  if (assetError) setAssetError("");
                }}
                required
                aria-required="true"
                aria-invalid={Boolean(assetError)}
                aria-describedby={assetError ? "report-issue-asset-error" : undefined}
                className="input-field"
              >
                {availableAssets.length === 0 ? (
                  <option value="">No stations/equipment found (Add Assets or Lines in Master Data)</option>
                ) : (
                  <>
                    <option value="">-- Select affected station / equipment --</option>
                    {availableAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.assetCode || a.id})
                      </option>
                    ))}
                  </>
                )}
              </select>
              {assetError && (
                <div id="report-issue-asset-error" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                  {assetError}
                </div>
              )}
            </div>

            {/* Severity */}
            <div>
              <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
                Incident Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="input-field"
              >
                <option value="P1">P1 - Immediate Stop & Dispatch Required</option>
                <option value="P2">P2 - High Urgency (Production Bottleneck)</option>
                <option value="P3">P3 - Medium (Log & Watch)</option>
                <option value="P4">P4 - Low / Informational</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", display: "block", marginBottom: "6px" }}>
              Issue Description & Symptoms
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field"
              style={{ minHeight: "84px" }}
              placeholder="Provide exact details of what occurred..."
              required
            />
          </div>
        </Card>

        <Button type="submit" variant="danger" icon={Send} disabled={submittingIssue} style={{ width: "fit-content", padding: "10px 28px", alignSelf: "center" }}>
          {submittingIssue ? "Logging..." : "Log Issue Ticket"}
        </Button>
      </form>

      {/* Emergency Maintenance Call Modal */}
      <Modal
        isOpen={isEmergencyModalOpen}
        onClose={() => setIsEmergencyModalOpen(false)}
        title="Emergency Maintenance & Safety Alert Broadcast"
        subtitle="Broadcast Priority P1 Alarm to On-Duty Maintenance Team"
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEmergencyModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" icon={PhoneCall} onClick={handleTriggerEmergencyCall} disabled={triggeringEmergency}>
              {triggeringEmergency ? "Dispatching..." : "Dispatch Immediate Broadcast"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleTriggerEmergencyCall} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Emergency Hazard Category
            </label>
            <select
              value={hazardType}
              onChange={(e) => setHazardType(e.target.value)}
              className="input-field"
            >
              <option value="Major Pneumatic Leak / High Pressure Hazard">Major Pneumatic Leak / High Pressure Hazard</option>
              <option value="Electrical Short / Smoke Anomaly">Electrical Short / Smoke Anomaly</option>
              <option value="Structural Guard Slip / Interlock Failure">Structural Guard Slip / Interlock Failure</option>
              <option value="Chemical / CIP Spray Leak Emergency">Chemical / CIP Spray Leak Emergency</option>
            </select>
          </div>

          <div style={{ padding: "10px", borderRadius: "6px", backgroundColor: "#FFF5F5", border: "1px solid #FED7D7", fontSize: "12px", color: "#C53030" }}>
            Triggering an emergency call immediately alerts On-Call Maintenance Engineers and logs a P1 Critical Incident ticket.
          </div>
        </form>
      </Modal>
    </div>
  );
}
