import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Wrench, Plus, ArrowLeft, Save, AlertCircle } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import maintenanceService from "../../services/maintenanceService";

export function CreateWorkOrder() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { assets, addWorkOrder, failureCodes, spareParts } = useCMMS();
  const { addToast } = useApp();
  const [technicians, setTechnicians] = useState([]);
  const [titleError, setTitleError] = useState("");
  const [qtyError, setQtyError] = useState("");

  React.useEffect(() => {
    maintenanceService
      .getTechnicians()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setTechnicians(list);
      })
      .catch(() => setTechnicians([]));
  }, []);

  const [assetId, setAssetId] = useState(searchParams.get("assetId") || assets[0]?.id || "");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("Corrective");
  const [priority, setPriority] = useState("P2 - High");
  const [technician, setTechnician] = useState("");
  const [failureCode, setFailureCode] = useState(failureCodes[0]?.code || "");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().substring(0, 10));
  const [symptom, setSymptom] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPartNo, setSelectedPartNo] = useState(spareParts[0]?.partNo || "");
  const [selectedPartQty, setSelectedPartQty] = useState(1);

  const selectedAsset = assets.find((a) => a.id === assetId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    let hasErr = false;
    if (!title.trim()) {
      setTitleError("Work order title is required.");
      hasErr = true;
    } else {
      setTitleError("");
    }
    const qtyNum = Number(selectedPartQty);
    if (selectedPartNo && (!Number.isFinite(qtyNum) || qtyNum <= 0 || !Number.isInteger(qtyNum))) {
      setQtyError("Quantity must be a whole number greater than 0.");
      hasErr = true;
    } else {
      setQtyError("");
    }
    if (hasErr) {
      addToast("Please fix the highlighted fields.", "warning");
      return;
    }

    const partObj = spareParts.find((p) => p.partNo === selectedPartNo);
    const selectedTech = technicians.find((t) => String(t.id) === String(technician));
    let newWO;
    try {
    newWO = await addWorkOrder({
      title: title.trim(),
      assetId,
      assetName: selectedAsset?.name || assetId,
      type,
      priority,
      department: selectedAsset?.department || "General",
      assignedTo: selectedTech?.id || undefined,
      assignedTechnician: selectedTech?.name || selectedTech?.fullName || selectedTech?.email || "Unassigned",
      dueDate,
      failureCode: failureCode ? `${failureCode} (${failureCodes.find(f => f.code === failureCode)?.name || ""})` : "",
      symptom: symptom.trim(),
      description: description.trim(),
      partsRequired: selectedPartNo
        ? [
            {
              partNo: partObj?.partNo || selectedPartNo,
              name: partObj?.name || "Replacement Component",
              qty: qtyNum,
              unitCost: partObj?.unitCost || 0,
              status: "Issued"
            }
          ]
        : []
    });
    } catch (err) {
      addToast(`Work order was not created: ${err?.message || "server error"}`, "error");
      return;
    }

    addToast(`Work Order ${newWO?.id || ""} created and dispatched!`);
    navigate(newWO?.id ? `/maintenance/work-orders/${newWO.id}` : "/maintenance/work-orders");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "1000px", margin: "0 auto", width: "100%" }}>
      {/* Header */}
      <div>
        <button
          onClick={() => navigate("/maintenance/work-orders")}
          className="btn btn-ghost"
          style={{ padding: "4px 8px", fontSize: "12px", marginBottom: "8px", display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <ArrowLeft size={14} /> Back to Work Orders
        </button>
        <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
          Create Maintenance Work Order
        </h1>
      </div>

      <form noValidate onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {/* Machine & Classification Card */}
        <Card>
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "16px" }}>
            1. Equipment & Work Classification
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "16px" }}>
            <div className="form-group">
              <label className="form-label">Target Asset *</label>
              <select className="form-select" value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} - {a.name} ({a.department})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Work Order Type</label>
              <select className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="Corrective">Corrective Repair</option>
                <option value="Preventive">Preventive Maintenance (PM)</option>
                <option value="Emergency Breakdown">Emergency Breakdown</option>
                <option value="Calibration">Calibration & Metrology</option>
                <option value="Inspection">Inspection & Condition Scan</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Priority Level</label>
              <select className="form-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="P1 - Critical">P1 - Critical (Immediate Production Halt Risk)</option>
                <option value="P2 - High">P2 - High (Action within 4 hours)</option>
                <option value="P3 - Medium">P3 - Medium (Action within 24 hours)</option>
                <option value="P4 - Low">P4 - Low (Next planned shutdown)</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="cwo-tech" className="form-label">Assigned Technician</label>
              <select id="cwo-tech" className="form-select" value={technician} onChange={(e) => setTechnician(e.target.value)}>
                <option value="">{technicians.length > 0 ? "-- Select Technician --" : "No eligible technicians configured"}</option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name || tech.fullName || tech.email}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        {/* Issue & Instructions Card */}
        <Card>
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "16px" }}>
            2. Problem Symptom & Scope
          </h3>

          <div className="form-group">
            <label htmlFor="cwo-title" className="form-label">Work Order Title *</label>
            <input
              id="cwo-title"
              type="text"
              className="form-input"
              placeholder="e.g. Replace Lower Spindle Bearing Cartridge"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError) setTitleError("");
              }}
              aria-required="true"
              aria-invalid={Boolean(titleError)}
              aria-describedby={titleError ? "cwo-title-err" : undefined}
              required
            />
            {titleError && (
              <div id="cwo-title-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                {titleError}
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Observed Symptom / Anomaly</label>
            <textarea
              className="form-textarea"
              rows={2}
              placeholder="e.g. Vibration amplitude increased to 4.8 mm/s on lower bearing accelerometer..."
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Detailed Work Instructions & LOTO Precautions</label>
            <textarea
              className="form-textarea"
              rows={4}
              placeholder="Step-by-step disassembly procedure, laser alignment tolerances, safety isolation..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </Card>

        {/* Spare Parts Reservation */}
        <Card>
          <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "16px" }}>
            3. Spare Parts Reservation
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "16px" }}>
            <div className="form-group">
              <label className="form-label">Select Spare Part</label>
              <select className="form-select" value={selectedPartNo} onChange={(e) => setSelectedPartNo(e.target.value)}>
                {spareParts.map((p) => (
                  <option key={p.partNo} value={p.partNo}>
                    {p.partNo} - {p.name} ({p.stock} in stock • ${p.unitCost})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="cwo-part-qty" className="form-label">Quantity</label>
              <input
                id="cwo-part-qty"
                type="number"
                min="1"
                max="20"
                step="1"
                className="form-input"
                value={selectedPartQty}
                onChange={(e) => {
                  setSelectedPartQty(e.target.value);
                  if (qtyError) setQtyError("");
                }}
                aria-invalid={Boolean(qtyError)}
                aria-describedby={qtyError ? "cwo-part-qty-err" : undefined}
              />
              {qtyError && (
                <div id="cwo-part-qty-err" role="alert" style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>
                  {qtyError}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Submit Actions */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
          <Button variant="secondary" onClick={() => navigate("/maintenance/work-orders")}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" icon={Save}>
            Create & Dispatch Work Order
          </Button>
        </div>
      </form>
    </div>
  );
}

