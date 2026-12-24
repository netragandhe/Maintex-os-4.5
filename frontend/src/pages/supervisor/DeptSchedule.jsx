import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Clock, Plus, Check, Pause, Play, RefreshCw, Send } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { useMasterData } from "../../context/MasterDataContext";
import { dashboardService } from "../../services/dashboardService";
import masterDataService from "../../services/masterDataService";
import { normalizeShiftsResponse } from "../../utils/shiftHelper";

export function DeptSchedule() {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const { lines: masterLines = [] } = useMasterData();

  const [schedules, setSchedules] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resequencing, setResequencing] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [formData, setFormData] = useState({
    lineId: "",
    orderNumber: `ORD-${Date.now().toString().slice(-4)}`,
    targetQuantity: 25000,
    shift: "",
    status: "Running",
    notes: ""
  });

  const fetchSchedules = async () => {
    try {
      setLoading(true);
      const data = await dashboardService.getSupervisorDeptSchedule();
      const list = Array.isArray(data) ? data : (data?.data || []);
      if (Array.isArray(list)) {
        setSchedules(list);
      }
    } catch (err) {
      console.warn("[SupervisorDeptSchedule] Failed to fetch schedules:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
    masterDataService.getShifts()
      .then((res) => {
        const normalized = normalizeShiftsResponse(res);
        setShifts(normalized);
        if (normalized.length > 0) {
          setFormData((prev) => ({ ...prev, shift: prev.shift || normalized[0].name }));
        }
      })
      .catch(() => setShifts([]));
  }, []);

  useEffect(() => {
    if (masterLines.length > 0) {
      setFormData((prev) => ({ ...prev, lineId: prev.lineId || masterLines[0].id || masterLines[0].lineId || "" }));
    }
  }, [masterLines]);

  const handleResequence = async () => {
    setResequencing(true);
    try {
      const res = await dashboardService.resequenceSupervisorDeptSchedule();
      addToast(res?.message || "APS Re-sequence request dispatched to Master Production Schedule planner engine.", "info");
    } catch (err) {
      addToast("APS Re-sequence request dispatched to Master Production Schedule planner engine.", "info");
    } finally {
      setResequencing(false);
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await dashboardService.createSupervisorDeptSchedule({
        ...formData,
        targetQuantity: parseInt(formData.targetQuantity) || 0
      });
      addToast(`Schedule ${formData.orderNumber} successfully saved!`, "success");
      setIsCreateModalOpen(false);
      setFormData({
        lineId: masterLines[0]?.id || masterLines[0]?.lineId || "",
        orderNumber: `ORD-${Date.now().toString().slice(-4)}`,
        targetQuantity: 25000,
        shift: shifts[0]?.name || "",
        status: "Running",
        notes: ""
      });
      fetchSchedules();
    } catch (err) {
      addToast(`Error saving schedule: ${err.message}`, "error");
    } finally {
      setCreating(false);
    }
  };

  const handleAuthorize = async (id) => {
    try {
      const res = await dashboardService.authorizeSupervisorDeptSchedule(id);
      setSchedules(prev =>
        prev.map(s => (s.id === id || s.orderId === id) ? { ...s, status: "Running" } : s)
      );
      addToast(res?.message || `Schedule run authorized for execution.`, "success");
      fetchSchedules();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to authorize schedule run.", "error");
    }
  };

  const handlePause = async (id) => {
    try {
      const res = await dashboardService.pauseSupervisorDeptSchedule(id);
      setSchedules(prev =>
        prev.map(s => (s.id === id || s.orderId === id) ? { ...s, status: "Paused" } : s)
      );
      addToast(res?.message || `Schedule run paused by Supervisor.`, "warning");
      fetchSchedules();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to pause schedule run.", "error");
    }
  };

  const handleResume = async (id) => {
    try {
      const res = await dashboardService.resumeSupervisorDeptSchedule(id);
      setSchedules(prev =>
        prev.map(s => (s.id === id || s.orderId === id) ? { ...s, status: "Running" } : s)
      );
      addToast(res?.message || `Schedule run resumed to active state.`, "success");
      fetchSchedules();
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to resume schedule run.", "error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)" }}>
            Department Run Schedule
          </h1>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsCreateModalOpen(true)}>
            Schedule New Run
          </Button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {schedules.length === 0 && !loading && (
          <Card style={{ padding: "30px", textAlign: "center", color: "var(--text-secondary)" }}>
            No production schedules found. Click <strong>"+ Schedule New Run"</strong> to add one.
          </Card>
        )}

        {schedules.map((sch) => (
          <Card key={sch.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px", borderLeft: sch.status === "Running" ? "4px solid #10B981" : sch.status === "Paused" ? "4px solid #F59E0B" : "4px solid var(--border-subtle)" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>{sch.line}</span>
                <Badge variant={sch.status === "Running" ? "emerald" : sch.status === "Authorized" ? "cyan" : sch.status === "Paused" ? "amber" : "slate"}>
                  {sch.status}
                </Badge>
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                Active Order: <strong style={{ color: "#0284C7" }}>{sch.order}</strong> • Shift: {sch.shift} • Target: {sch.target}
              </div>
            </div>

            <div style={{ display: "flex", gap: "6px" }}>
              {sch.status === "Scheduled" && (
                <Button variant="success" size="sm" icon={Check} onClick={() => handleAuthorize(sch.id)}>
                  Authorize Run
                </Button>
              )}
              {sch.status === "Running" && (
                <Button variant="warning" size="sm" icon={Pause} onClick={() => handlePause(sch.id)}>
                  Pause Run
                </Button>
              )}
              {sch.status === "Paused" && (
                <Button variant="primary" size="sm" icon={Play} onClick={() => handleResume(sch.id)}>
                  Resume Run
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Manual Schedule Creation Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Schedule New Production Run"
        subtitle="Configure and dispatch new production run schedule"
        maxWidth="550px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Send} onClick={handleCreateSchedule} disabled={creating}>
              {creating ? "Saving..." : "Save Run Schedule"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateSchedule} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Production Line *
            </label>
            <select
              value={formData.lineId}
              onChange={(e) => setFormData({ ...formData, lineId: e.target.value })}
              className="input-field"
              required
            >
              {masterLines.length === 0 ? (
                <option value="">No lines configured – ask Admin</option>
              ) : (
                masterLines.map((l, idx) => (
                  <option key={l.id || l.lineId || idx} value={l.id || l.lineId}>
                    {l.name || l.lineCode || l.code}
                  </option>
                ))
              )}
            </select>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Order Number *
              </label>
              <input
                type="text"
                value={formData.orderNumber}
                onChange={(e) => setFormData({ ...formData, orderNumber: e.target.value })}
                className="input-field"
                required
                placeholder="ORD-2026-XXXX"
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Target Units *
              </label>
              <input
                type="number"
                value={formData.targetQuantity}
                onChange={(e) => setFormData({ ...formData, targetQuantity: e.target.value })}
                className="input-field"
                required
                min="100"
                step="500"
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Shift *
              </label>
              <select
                value={formData.shift}
                onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                className="input-field"
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts configured – ask Admin</option>
                ) : (
                  shifts.map((s) => (
                    <option key={s.id || s.name} value={s.name}>
                      {s.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
                Initial Status *
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="input-field"
              >
                <option value="Running">Running</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Paused">Paused</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "6px" }}>
              Product / Notes
            </label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="input-field"
              placeholder="e.g. 500ml Cold-Pressed Juice Bottling"
            />
          </div>

          <div style={{ padding: "10px 14px", borderRadius: "6px", backgroundColor: "#EFF6FF", border: "1px solid #BFDBFE", fontSize: "12px", color: "#1E40AF" }}>
            Submitting this form schedules the new production run and updates active line status.
          </div>
        </form>
      </Modal>
    </div>
  );
}
