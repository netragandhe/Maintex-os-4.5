import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle,
  CheckCircle2,
  Download,
  ArrowRight,
  Plus,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Search,
  X,
  Check,
  Filter,
  CheckSquare,
  RotateCcw,
  Sparkles,
  Edit2,
  Trash2,
  Eye
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import { useCI } from "../../../context/CIContext";
import { useApp } from "../../../context/AppContext";
import { ciService } from "../../../services/ciService";

export function CorrectiveActions() {
  const navigate = useNavigate();
  const { addToast } = useApp();

  const {
    capaActions = [],
    createCapaAction,
    updateCapaAction,
    updateCapaStatus,
    verifyCapaEffectiveness,
    deleteCapaAction,
    refreshCapa,
    investigations = [],
    responsibleUsers = [],
    currentUser
  } = useCI();

  React.useEffect(() => {
    refreshCapa?.();
  }, [refreshCapa]);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingAction, setEditingAction] = useState(null);
  const [selectedAction, setSelectedAction] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [verifyForm, setVerifyForm] = useState({
    result: "Effective",
    notes: "",
    returnStatus: "In Progress"
  });

  const [newAction, setNewAction] = useState({
    rcaId: investigations[0]?.id || "",
    description: "",
    actionType: "Corrective",
    owner: "",
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().substring(0, 10),
    priority: "High"
  });

  React.useEffect(() => {
    if (!newAction.rcaId && investigations.length > 0) {
      setNewAction((prev) => ({ ...prev, rcaId: investigations[0].id }));
    }
  }, [investigations]);

  React.useEffect(() => {
    if (!newAction.owner && responsibleUsers.length > 0) {
      const preferred = responsibleUsers.find(
        (u) => u.name === currentUser || u.email === currentUser
      );
      setNewAction((prev) => ({ ...prev, owner: preferred ? preferred.name : responsibleUsers[0].name }));
    }
  }, [responsibleUsers, currentUser, newAction.owner]);

  const correctiveList = useMemo(() => {
    return capaActions.filter((c) => c.actionType === "Corrective");
  }, [capaActions]);

  const todayStr = new Date().toISOString().substring(0, 10);
  const isClosedStatus = (st) => st === "Completed" || st === "Verified" || st === "Verified & Closed" || st === "Closed";
  const isVerifiedStatus = (st) => st === "Verified" || st === "Verified & Closed" || st === "Closed";

  const overdueCorrectiveCount = useMemo(() => {
    return correctiveList.filter((a) => !isClosedStatus(a.status) && a.dueDate && a.dueDate < todayStr).length;
  }, [correctiveList, todayStr]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!newAction.rcaId) errors.rcaId = "Please select a Related Investigation.";
    if (!newAction.description.trim()) errors.description = "Please describe what needs to be fixed.";
    if (!newAction.owner.trim()) errors.owner = "Responsible Person is required.";
    if (!newAction.dueDate) errors.dueDate = "Due Date is required.";
    if (!newAction.priority) errors.priority = "Priority is required.";

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      addToast("Please fill in all required fields.", "warning");
      return;
    }

    setIsSaving(true);
    try {
      await createCapaAction({
        rcaId: newAction.rcaId,
        description: newAction.description.trim(),
        actionType: "Corrective",
        owner: newAction.owner.trim(),
        dueDate: newAction.dueDate,
        priority: newAction.priority
      });
      setIsModalOpen(false);
      setFormErrors({});
      setNewAction({
        rcaId: investigations[0]?.id || "",
        description: "",
        actionType: "Corrective",
        owner: currentUser?.name || currentUser?.email || "",
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString().substring(0, 10),
        priority: "High"
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editingAction || !editingAction.id) return;
    if (!editingAction.description?.trim() || !editingAction.owner?.trim()) {
      addToast("Description and Responsible Person are required.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      await updateCapaAction(editingAction.id, {
        description: editingAction.description.trim(),
        owner: editingAction.owner.trim(),
        dueDate: editingAction.dueDate,
        priority: editingAction.priority
      });
      setEditModalOpen(false);
      setEditingAction(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!selectedAction) return;
    if (!verifyForm.notes.trim()) {
      addToast("Please enter verification notes.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      const updated = await verifyCapaEffectiveness(
        selectedAction.id,
        verifyForm.result,
        verifyForm.notes.trim(),
        verifyForm.returnStatus
      );
      if (updated) setSelectedAction(updated);
      setVerifyForm({ result: "Effective", notes: "", returnStatus: "In Progress" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id, desc) => {
    if (window.confirm(`Are you sure you want to delete CAPA ${id} (${(desc || "").substring(0, 30)}...)?`)) {
      await deleteCapaAction(id);
    }
  };

  const handleExportCSV = () => {
    const headers = "Action ID,RCA ID,Description,Owner,Due Date,Priority,Status,Completion Date,Evidence Notes\n";
    const rows = filteredActions
      .map((a) => `"${a.id}","${a.rcaId || "-"}","${a.description}","${a.owner}","${a.dueDate}","${a.priority}","${a.status}","${a.completionDate || "-"}","${a.evidenceNotes || "-"}"`)
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Corrective_Actions_CAPA_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Corrective actions exported to CSV.", "info");
  };

  const filteredActions = useMemo(() => {
    return correctiveList.filter((a) => {
      const isOverdue = !isClosedStatus(a.status) && a.dueDate && a.dueDate < todayStr;
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "OVERDUE"
          ? isOverdue
          : statusFilter === "Verified & Closed"
            ? isVerifiedStatus(a.status)
            : a.status === statusFilter);

      const matchesPriority = priorityFilter === "ALL" || a.priority === priorityFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        a.description?.toLowerCase().includes(q) ||
        a.id?.toLowerCase().includes(q) ||
        a.owner?.toLowerCase().includes(q) ||
        (a.rcaId && a.rcaId.toLowerCase().includes(q));

      return matchesStatus && matchesPriority && matchesSearch;
    });
  }, [correctiveList, statusFilter, priorityFilter, searchQuery, todayStr]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Corrective Actions
            </h1>
            <Badge variant="cyan">{correctiveList.length} ACTIONS</Badge>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => navigate("/ci/capa/verification")} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Verify Action
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => { setFormErrors({}); setIsModalOpen(true); }} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add Corrective Action
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div
        className="kpi-grid-responsive"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Pending Actions"
          value={correctiveList.filter((a) => a.status === "Open" || a.status === "In Progress").length.toString()}
          unit="Open & In Progress"
          icon={Clock}
          colorVariant="cyan"
          onClick={() => { setStatusFilter("Open"); document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
        />
        <StatCard
          title="Overdue Actions"
          value={overdueCorrectiveCount.toString()}
          unit="Needs Attention"
          icon={AlertTriangle}
          colorVariant={overdueCorrectiveCount > 0 ? "rose" : "emerald"}
          onClick={() => { setStatusFilter("OVERDUE"); document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
        />
        <StatCard
          title="Completed Actions"
          value={correctiveList.filter((a) => isClosedStatus(a.status)).length.toString()}
          unit="Done / Verified"
          icon={CheckCircle2}
          colorVariant="emerald"
          onClick={() => { setStatusFilter("Completed"); document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
        />
      </div>

      {/* Main Table Card */}
      <Card
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid var(--border-subtle)",
          borderRadius: "14px",
          overflow: "hidden"
        }}
      >
        {/* Controls Bar */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            backgroundColor: "var(--bg-card-subtle)"
          }}
        >
          <div style={{ position: "relative", minWidth: "240px", flex: 1 }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }}
            />
            <input
              type="text"
              placeholder="Search action description, ID, owner or RCA ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{
                paddingLeft: "36px",
                backgroundColor: "#FFFFFF",
                fontSize: "12px",
                width: "100%"
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Statuses</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Verified & Closed">Verified &amp; Closed</option>
              <option value="OVERDUE">Overdue Only</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Priorities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Action ID</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Action Details</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Related Investigation</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Responsible Person</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Due Date</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Priority</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredActions.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: "36px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                    No corrective actions found. Click <strong>Add Corrective Action</strong> to create your first action.
                  </td>
                </tr>
              ) : (
                filteredActions.map((a) => {
                  const isOverdue = !isClosedStatus(a.status) && a.dueDate && a.dueDate < todayStr;
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedAction(a)}
                      style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: isOverdue ? "rgba(239, 68, 68, 0.02)" : "transparent", cursor: "pointer" }}
                    >
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontWeight: 700, whiteSpace: "nowrap" }}>
                      {a.id}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{a.description}</div>
                    </td>
                    <td style={{ padding: "12px 16px", fontFamily: "var(--font-mono)", fontWeight: 700, color: "#8C5B23" }}>
                      {a.rcaId || "Standalone CAPA"}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {a.owner}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: isOverdue ? "#EF4444" : "var(--text-primary)", fontSize: "12px" }}>
                        {a.dueDate}
                      </div>
                      {isOverdue && <span style={{ fontSize: "10px", color: "#EF4444", fontWeight: 800 }}>OVERDUE</span>}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant={a.priority === "Critical" ? "rose" : a.priority === "High" ? "amber" : "gray"}>
                        {a.priority}
                      </Badge>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant={a.status === "Verified" || a.status === "Closed" ? "emerald" : a.status === "Completed" ? "cyan" : "amber"}>
                        {a.status}
                      </Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <button
                          onClick={() => setSelectedAction(a)}
                          title="Open Action Details & Verify"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#8C5B23", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Eye size={13} />
                        </button>
                        {!isVerifiedStatus(a.status) && (
                          <button
                            onClick={() => {
                              setEditingAction({ ...a });
                              setEditModalOpen(true);
                            }}
                            title="Edit Action"
                            style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <Edit2 size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(a.id, a.description)}
                          title="Delete Action"
                          style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* CREATE CAPA MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <CheckCircle size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Corrective Action
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdd} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "12px", maxHeight: "82vh", overflowY: "auto" }}>
              <div>
                <label className="form-label">Related Investigation *</label>
                {investigations.length === 0 ? (
                  <div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "rgba(245, 158, 11, 0.1)", border: "1px solid rgba(245, 158, 11, 0.3)", fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" , flexWrap: "wrap" }}>
                    <span style={{ color: "#92400E" }}>No investigations found. Create an investigation first.</span>
                    <Button type="button" variant="secondary" size="sm" onClick={() => { setIsModalOpen(false); navigate("/ci/rca/investigations"); }} style={{ fontSize: "11px", whiteSpace: "nowrap" }}>
                      Go to Investigations
                    </Button>
                  </div>
                ) : (
                  <select
                    value={newAction.rcaId}
                    onChange={(e) => { setNewAction({ ...newAction, rcaId: e.target.value }); setFormErrors((p) => ({ ...p, rcaId: undefined })); }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Related Investigation --</option>
                    {investigations.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.id} — {inv.title} {inv.assetName ? `(${inv.assetName})` : ""}
                      </option>
                    ))}
                  </select>
                )}
                {formErrors.rcaId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.rcaId}</div>}
              </div>

              <div>
                <label className="form-label">What Needs to Be Fixed? *</label>
                <textarea
                  rows={3}
                  placeholder="Describe the issue and exact fix required (e.g., Replace worn steam seal and recalibrate temperature probe)"
                  value={newAction.description}
                  onChange={(e) => { setNewAction({ ...newAction, description: e.target.value }); setFormErrors((p) => ({ ...p, description: undefined })); }}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
                {formErrors.description && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.description}</div>}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Responsible Person *</label>
                  <select
                    value={newAction.owner}
                    onChange={(e) => { setNewAction({ ...newAction, owner: e.target.value }); setFormErrors((p) => ({ ...p, owner: undefined })); }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Responsible Person --</option>
                    {responsibleUsers.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}{u.roleName ? ` (${u.roleName})` : u.department ? ` (${u.department})` : ""}
                      </option>
                    ))}
                  </select>
                  {responsibleUsers.length === 0 && (
                    <div style={{ color: "#92400E", fontSize: "11px", marginTop: "4px" }}>No active users available from the directory.</div>
                  )}
                  {formErrors.owner && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.owner}</div>}
                </div>

                <div>
                  <label className="form-label">Due Date *</label>
                  <input
                    type="date"
                    value={newAction.dueDate}
                    onChange={(e) => { setNewAction({ ...newAction, dueDate: e.target.value }); setFormErrors((p) => ({ ...p, dueDate: undefined })); }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.dueDate && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.dueDate}</div>}
                </div>
              </div>

              <div>
                <label className="form-label">Priority *</label>
                <select
                  value={newAction.priority}
                  onChange={(e) => setNewAction({ ...newAction, priority: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              <div style={{ fontSize: "11px", color: "var(--text-muted)", backgroundColor: "var(--bg-card-subtle)", padding: "8px 10px", borderRadius: "6px" }}>
                Action ID, Created Date, Created By, and Initial Status (Open) are assigned automatically.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSaving || investigations.length === 0}>
                  {isSaving ? "Saving..." : "Add Corrective Action"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT CAPA MODAL */}
      {editModalOpen && editingAction && (
        <div className="modal-backdrop" onClick={() => setEditModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={18} color="#0284C7" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Corrective Action ({editingAction.id})
                </h2>
              </div>
              <button onClick={() => setEditModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSave} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">What Needs to Be Fixed? *</label>
                <textarea
                  rows={3}
                  required
                  value={editingAction.description || ""}
                  onChange={(e) => setEditingAction({ ...editingAction, description: e.target.value })}
                  className="form-textarea"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Responsible Person *</label>
                  <select
                    required
                    value={editingAction.owner || ""}
                    onChange={(e) => setEditingAction({ ...editingAction, owner: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Responsible Person --</option>
                    {editingAction.owner && !responsibleUsers.some((u) => u.name === editingAction.owner) && (
                      <option value={editingAction.owner}>{editingAction.owner}</option>
                    )}
                    {responsibleUsers.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}{u.roleName ? ` (${u.roleName})` : u.department ? ` (${u.department})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={editingAction.dueDate ? editingAction.dueDate.substring(0, 10) : ""}
                    onChange={(e) => setEditingAction({ ...editingAction, dueDate: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Priority *</label>
                <select
                  value={editingAction.priority || "High"}
                  onChange={(e) => setEditingAction({ ...editingAction, priority: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSaving}>
                  {isSaving ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ACTION DETAIL & EFFECTIVENESS VERIFICATION MODAL */}
      {selectedAction && (
        <div className="modal-backdrop" onClick={() => setSelectedAction(null)}>
          <div className="modal-content" style={{ maxWidth: "620px", margin: "16px", maxHeight: "88vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <ShieldCheck size={18} color="#8C5B23" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  {selectedAction.id} — Action Details
                </h2>
              </div>
              <button onClick={() => setSelectedAction(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px", fontSize: "12px" }}>
              <div style={{ backgroundColor: "var(--bg-card-subtle)", padding: "12px", borderRadius: "8px", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>What Needs to Be Fixed?</div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginTop: "4px" }}>{selectedAction.description}</div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: "10px" }}>
                <div><strong>Related Investigation:</strong><div>{selectedAction.rcaId || "-"}</div></div>
                <div><strong>Responsible Person:</strong><div>{selectedAction.owner}</div></div>
                <div><strong>Due Date:</strong><div>{selectedAction.dueDate}</div></div>
                <div><strong>Priority:</strong><div><Badge variant={selectedAction.priority === "Critical" ? "rose" : selectedAction.priority === "High" ? "amber" : "gray"}>{selectedAction.priority}</Badge></div></div>
                <div><strong>Status:</strong><div><Badge variant={isVerifiedStatus(selectedAction.status) ? "emerald" : selectedAction.status === "Completed" ? "cyan" : "amber"}>{selectedAction.status}</Badge></div></div>
                <div><strong>Created By:</strong><div>{selectedAction.createdBy || "-"}</div></div>
              </div>

              {/* Status Workflow Actions */}
              {!isVerifiedStatus(selectedAction.status) && (
                <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: "8px" }}>Update Status</div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {selectedAction.status === "Open" && (
                      <Button variant="secondary" size="sm" onClick={async () => { const u = await updateCapaStatus(selectedAction.id, "In Progress"); if (u) setSelectedAction(u); }}>
                        Mark In Progress
                      </Button>
                    )}
                    {(selectedAction.status === "Open" || selectedAction.status === "In Progress") && (
                      <Button variant="primary" size="sm" onClick={async () => { const u = await updateCapaStatus(selectedAction.id, "Completed", new Date().toISOString().substring(0, 10)); if (u) setSelectedAction(u); }}>
                        Mark Completed
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Effectiveness Verification */}
              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: "8px" }}>
                  Verify Action (Effectiveness Verification)
                </div>
                {isVerifiedStatus(selectedAction.status) ? (
                  <div style={{ backgroundColor: "rgba(5, 150, 105, 0.08)", border: "1px solid rgba(5, 150, 105, 0.25)", padding: "10px 12px", borderRadius: "8px" }}>
                    <div><strong>Verification Result:</strong> {selectedAction.effectivenessResult || "Effective"}</div>
                    <div><strong>Verified By:</strong> {selectedAction.verifiedBy || "-"}</div>
                    <div><strong>Verification Date:</strong> {selectedAction.verifiedAt || "-"}</div>
                    {selectedAction.evidenceNotes && <div><strong>Verification Notes:</strong> {selectedAction.evidenceNotes}</div>}
                  </div>
                ) : selectedAction.status !== "Completed" ? (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    Complete this action first before running Effectiveness Verification.
                  </div>
                ) : (
                  <form onSubmit={handleVerifySubmit} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px" }}>
                      <div>
                        <label className="form-label">Verification Result *</label>
                        <select
                          value={verifyForm.result}
                          onChange={(e) => setVerifyForm({ ...verifyForm, result: e.target.value })}
                          className="form-select"
                          style={{ backgroundColor: "#FFFFFF" }}
                        >
                          <option value="Effective">Effective (Mark Verified &amp; Closed)</option>
                          <option value="Not Effective">Not Effective (Return for Further Work)</option>
                        </select>
                      </div>
                      {verifyForm.result === "Not Effective" && (
                        <div>
                          <label className="form-label">Return to Status *</label>
                          <select
                            value={verifyForm.returnStatus}
                            onChange={(e) => setVerifyForm({ ...verifyForm, returnStatus: e.target.value })}
                            className="form-select"
                            style={{ backgroundColor: "#FFFFFF" }}
                          >
                            <option value="In Progress">In Progress</option>
                            <option value="Open">Open</option>
                          </select>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="form-label">Verification Notes *</label>
                      <textarea
                        rows={2}
                        placeholder="Describe check results confirming whether the fix solved the problem..."
                        value={verifyForm.notes}
                        onChange={(e) => setVerifyForm({ ...verifyForm, notes: e.target.value })}
                        className="form-textarea"
                        style={{ backgroundColor: "#FFFFFF" }}
                      />
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <Button variant="primary" type="submit" disabled={isSaving}>
                        {isSaving ? "Verifying..." : "Submit Verification"}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
