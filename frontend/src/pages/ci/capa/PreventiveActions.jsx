import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  CheckCircle2,
  Download,
  Plus,
  Lock,
  Search,
  X,
  Clock,
  Edit2,
  Trash2,
  Eye,
  ExternalLink,
  AlertTriangle
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Button } from "../../../components/common/Button";
import { Badge } from "../../../components/common/Badge";
import { StatCard } from "../../../components/common/StatCard";
import { useCI } from "../../../context/CIContext";
import { useApp } from "../../../context/AppContext";

const PREVENTION_METHODS = [
  "Machine Safety Check",
  "Operator Training",
  "Automatic Sensor Alert",
  "Quality Inspection",
  "Preventive Maintenance Schedule",
  "Other"
];

const isActionClosed = (status) =>
  status === "Completed" || status === "Verified" || status === "Verified & Closed" || status === "Closed";

const isActionVerified = (status) =>
  status === "Verified" || status === "Verified & Closed" || status === "Closed";

export function PreventiveActions() {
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

  useEffect(() => {
    refreshCapa?.();
  }, [refreshCapa]);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingAction, setEditingAction] = useState(null);
  const [selectedActionId, setSelectedActionId] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyForm, setVerifyForm] = useState({
    result: "Effective",
    notes: "",
    returnStatus: "In Progress"
  });

  const defaultDueDate = () => new Date(Date.now() + 14 * 86400000).toISOString().substring(0, 10);

  const [newAction, setNewAction] = useState({
    rcaId: investigations[0]?.id || "",
    description: "",
    actionType: "Preventive",
    owner: "",
    dueDate: defaultDueDate(),
    priority: "High",
    preventionMethod: ""
  });

  useEffect(() => {
    if (!newAction.rcaId && investigations.length > 0) {
      setNewAction((prev) => ({ ...prev, rcaId: investigations[0].id }));
    }
  }, [investigations, newAction.rcaId]);

  useEffect(() => {
    if (!newAction.owner && responsibleUsers.length > 0) {
      const preferred = responsibleUsers.find(
        (u) => u.name === currentUser || u.email === currentUser
      );
      setNewAction((prev) => ({ ...prev, owner: preferred ? preferred.name : responsibleUsers[0].name }));
    }
  }, [responsibleUsers, currentUser, newAction.owner]);

  const preventiveList = useMemo(() => {
    return capaActions.filter((c) => c.actionType === "Preventive");
  }, [capaActions]);

  const investigationMap = useMemo(() => {
    const map = {};
    investigations.forEach((inv) => {
      map[inv.id] = inv;
    });
    return map;
  }, [investigations]);

  const selectedAction = useMemo(() => {
    if (!selectedActionId) return null;
    return preventiveList.find((a) => a.id === selectedActionId) || null;
  }, [preventiveList, selectedActionId]);

  const openCount = useMemo(
    () => preventiveList.filter((a) => a.status === "Open" || a.status === "In Progress").length,
    [preventiveList]
  );

  const completedCount = useMemo(
    () => preventiveList.filter((a) => isActionClosed(a.status)).length,
    [preventiveList]
  );

  const validateCreateForm = () => {
    const errors = {};
    if (!newAction.rcaId) errors.rcaId = "Please select a related investigation.";
    if (!newAction.description.trim()) errors.description = "Please describe what will prevent this problem.";
    if (!newAction.owner.trim()) errors.owner = "Please enter the responsible person.";
    if (!newAction.dueDate) errors.dueDate = "Please select a due date.";
    if (!newAction.priority) errors.priority = "Please select a priority.";
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!validateCreateForm()) return;

    setIsSaving(true);
    try {
      const payload = {
        rcaId: newAction.rcaId,
        description: newAction.description.trim(),
        actionType: "Preventive",
        owner: newAction.owner.trim(),
        dueDate: newAction.dueDate,
        priority: newAction.priority,
        preventionMethod: newAction.preventionMethod || null
      };
      const created = await createCapaAction(payload);
      if (created) {
        setIsModalOpen(false);
        setFormErrors({});
        setNewAction({
          rcaId: investigations[0]?.id || "",
          description: "",
          actionType: "Preventive",
          owner: responsibleUsers[0]?.name || "",
          dueDate: defaultDueDate(),
          priority: "High",
          preventionMethod: ""
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editingAction || !editingAction.id) return;
    if (!editingAction.description?.trim() || !editingAction.owner?.trim() || !editingAction.dueDate) {
      addToast("Please fill all required fields.", "warning");
      return;
    }

    setIsSaving(true);
    try {
      await updateCapaAction(editingAction.id, {
        description: editingAction.description.trim(),
        owner: editingAction.owner.trim(),
        dueDate: editingAction.dueDate,
        priority: editingAction.priority,
        preventionMethod: editingAction.preventionMethod || null
      });
      setEditModalOpen(false);
      setEditingAction(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id, desc) => {
    if (window.confirm(`Are you sure you want to delete Preventive Action ${id} (${(desc || "").substring(0, 30)}...)?`)) {
      await deleteCapaAction(id);
      if (selectedActionId === id) setSelectedActionId(null);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!selectedAction) return;
    if (verifyForm.result === "Not Effective" && !verifyForm.notes.trim()) {
      addToast("Please enter verification notes explaining why it was not effective.", "warning");
      return;
    }

    setIsVerifying(true);
    try {
      const updated = await verifyCapaEffectiveness(
        selectedAction.id,
        verifyForm.result,
        verifyForm.notes.trim(),
        verifyForm.result === "Not Effective" ? verifyForm.returnStatus : undefined
      );
      if (updated) {
        setVerifyForm({
          result: "Effective",
          notes: "",
          returnStatus: "In Progress"
        });
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const openDetailModal = (action) => {
    setSelectedActionId(action.id);
    setVerifyForm({
      result: "Effective",
      notes: action.evidenceNotes || "",
      returnStatus: "In Progress"
    });
  };

  const handleExportCSV = () => {
    const headers = "Action ID,Related Investigation,Prevention Details,Prevention Method,Responsible Person,Due Date,Priority,Status,Verified By,Verification Date,Verification Notes\n";
    const rows = filteredActions
      .map((a) =>
        `"${a.id}","${a.rcaId || "-"}","${(a.description || "").replace(/"/g, '""')}","${a.preventionMethod || "-"}","${a.owner}","${a.dueDate}","${a.priority}","${a.status}","${a.verifiedBy || "-"}","${a.verificationDate || "-"}","${(a.evidenceNotes || "-").replace(/"/g, '""')}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Preventive_Actions_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Preventive actions exported to CSV.", "info");
  };

  const filteredActions = useMemo(() => {
    const today = new Date().toISOString().substring(0, 10);
    return preventiveList.filter((a) => {
      const isOverdue = !isActionClosed(a.status) && a.dueDate && a.dueDate < today;
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "OVERDUE"
          ? isOverdue
          : statusFilter === "Verified & Closed"
            ? isActionVerified(a.status)
            : a.status === statusFilter);

      const matchesPriority = priorityFilter === "ALL" || a.priority === priorityFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (a.description || "").toLowerCase().includes(q) ||
        (a.id || "").toLowerCase().includes(q) ||
        (a.owner || "").toLowerCase().includes(q) ||
        (a.rcaId && a.rcaId.toLowerCase().includes(q)) ||
        (a.preventionMethod && a.preventionMethod.toLowerCase().includes(q));

      return matchesStatus && matchesPriority && matchesSearch;
    });
  }, [preventiveList, statusFilter, priorityFilter, searchQuery]);

  const getStatusBadgeVariant = (status) => {
    if (isActionVerified(status)) return "emerald";
    if (status === "Completed") return "cyan";
    if (status === "In Progress") return "amber";
    return "gray";
  };

  const getPriorityBadgeVariant = (priority) => {
    if (priority === "Critical") return "rose";
    if (priority === "High") return "amber";
    if (priority === "Medium") return "cyan";
    return "gray";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Preventive Actions
            </h1>
            <Badge variant="cyan">{preventiveList.length} PREVENTIVE ACTIONS</Badge>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            Long-term safeguards and controls linked to investigations to prevent repeat problems.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => navigate("/ci/capa/verification")} style={{ fontSize: "12px", padding: "7px 12px" }}>
            Verify Action
          </Button>
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              setFormErrors({});
              setIsModalOpen(true);
            }}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            Add Preventive Action
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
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
          value={openCount.toString()}
          unit="Open & In Progress"
          icon={Clock}
          colorVariant="cyan"
          onClick={() => {
            setStatusFilter("Open");
            document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
        <StatCard
          title="Completed Actions"
          value={completedCount.toString()}
          unit="Completed & Verified"
          icon={CheckCircle2}
          colorVariant="emerald"
          onClick={() => {
            setStatusFilter("Completed");
            document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
        <StatCard
          title="Total Records"
          value={preventiveList.length.toString()}
          unit="All Database Records"
          icon={Lock}
          colorVariant="amber"
          onClick={() => {
            setStatusFilter("ALL");
            document.querySelector(".data-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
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
              placeholder="Search by Action ID, description, responsible person, or Investigation ID..."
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
              <option value="Verified & Closed">Verified & Closed</option>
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
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Prevention Details</th>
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
                    No preventive actions found. Click <strong>Add Preventive Action</strong> to create your first action.
                  </td>
                </tr>
              ) : (
                filteredActions.map((a) => {
                  const isOverdue = !isActionClosed(a.status) && a.dueDate && a.dueDate < new Date().toISOString().substring(0, 10);
                  const linkedInv = a.rcaId ? investigationMap[a.rcaId] : null;
                  const locked = isActionVerified(a.status);

                  return (
                    <tr
                      key={a.id}
                      onClick={() => openDetailModal(a)}
                      style={{
                        borderBottom: "1px solid var(--border-subtle)",
                        backgroundColor: isOverdue ? "rgba(239, 68, 68, 0.02)" : "transparent",
                        cursor: "pointer"
                      }}
                    >
                      <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontWeight: 700, whiteSpace: "nowrap" }}>
                        {a.id}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{a.description}</div>
                        {a.preventionMethod && (
                          <div style={{ marginTop: "3px" }}>
                            <span style={{ fontSize: "11px", color: "#8C5B23", backgroundColor: "#FDF6EB", padding: "1px 6px", borderRadius: "4px", fontWeight: 600 }}>
                              {a.preventionMethod}
                            </span>
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "12px 16px" }} onClick={(e) => e.stopPropagation()}>
                        {a.rcaId ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/ci/rca/investigations/${a.rcaId}`)}
                            style={{
                              background: "transparent",
                              border: "none",
                              padding: 0,
                              cursor: "pointer",
                              textAlign: "left",
                              color: "#8C5B23"
                            }}
                          >
                            <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              {a.rcaId} <ExternalLink size={11} />
                            </div>
                            {linkedInv && (
                              <div style={{ fontSize: "11px", color: "var(--text-muted)", maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {linkedInv.title}
                              </div>
                            )}
                          </button>
                        ) : (
                          <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>
                        {a.owner}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: isOverdue ? "#EF4444" : "var(--text-primary)", fontSize: "12px" }}>
                          {a.dueDate}
                        </div>
                        {isOverdue && <span style={{ fontSize: "10px", color: "#EF4444", fontWeight: 800 }}>OVERDUE</span>}
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant={getPriorityBadgeVariant(a.priority)}>{a.priority}</Badge>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <Badge variant={getStatusBadgeVariant(a.status)}>{a.status}</Badge>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <button
                            onClick={() => openDetailModal(a)}
                            title="View Details & Update Status"
                            style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#8C5B23", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <Eye size={13} />
                          </button>
                          {!locked && (
                            <button
                              onClick={() => {
                                setEditingAction({ ...a });
                                setEditModalOpen(true);
                              }}
                              title="Edit Preventive Action"
                              style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#0284C7", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                            >
                              <Edit2 size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(a.id, a.description)}
                            title="Delete Preventive Action"
                            style={{ width: "30px", height: "30px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", color: "#EF4444", border: "1px solid var(--border-subtle)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD PREVENTIVE ACTION MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "540px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <ShieldCheck size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add Preventive Action
                </h2>
              </div>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdd} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Related Investigation *</label>
                {investigations.length === 0 ? (
                  <div style={{ padding: "12px", borderRadius: "8px", border: "1px dashed #D97706", backgroundColor: "#FFFBEB", fontSize: "12px", color: "#92400E" }}>
                    No investigations are available yet.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        navigate("/ci/rca/investigations");
                      }}
                      style={{ background: "transparent", border: "none", color: "#B45309", fontWeight: 700, textDecoration: "underline", cursor: "pointer", padding: 0 }}
                    >
                      Create an Investigation first
                    </button>
                    .
                  </div>
                ) : (
                  <select
                    value={newAction.rcaId}
                    onChange={(e) => {
                      setNewAction({ ...newAction, rcaId: e.target.value });
                      if (formErrors.rcaId) setFormErrors({ ...formErrors, rcaId: "" });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Related Investigation --</option>
                    {investigations.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.id} — {inv.title}
                        {inv.assetName || inv.asset ? ` (${inv.assetName || inv.asset})` : ""}
                      </option>
                    ))}
                  </select>
                )}
                {formErrors.rcaId && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.rcaId}</div>}
              </div>

              <div>
                <label className="form-label">What Will Prevent This Problem? *</label>
                <textarea
                  rows={3}
                  placeholder="Describe the long-term control, training, sensor alert, or maintenance change to prevent recurrence..."
                  value={newAction.description}
                  onChange={(e) => {
                    setNewAction({ ...newAction, description: e.target.value });
                    if (formErrors.description) setFormErrors({ ...formErrors, description: "" });
                  }}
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
                    onChange={(e) => {
                      setNewAction({ ...newAction, owner: e.target.value });
                      if (formErrors.owner) setFormErrors({ ...formErrors, owner: "" });
                    }}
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
                    onChange={(e) => {
                      setNewAction({ ...newAction, dueDate: e.target.value });
                      if (formErrors.dueDate) setFormErrors({ ...formErrors, dueDate: "" });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                  {formErrors.dueDate && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.dueDate}</div>}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Priority *</label>
                  <select
                    value={newAction.priority}
                    onChange={(e) => {
                      setNewAction({ ...newAction, priority: e.target.value });
                      if (formErrors.priority) setFormErrors({ ...formErrors, priority: "" });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                  {formErrors.priority && <div style={{ color: "#DC2626", fontSize: "11px", marginTop: "4px" }}>{formErrors.priority}</div>}
                </div>

                <div>
                  <label className="form-label">Prevention Method (Optional)</label>
                  <select
                    value={newAction.preventionMethod}
                    onChange={(e) => setNewAction({ ...newAction, preventionMethod: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Method (Optional) --</option>
                    {PREVENTION_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ padding: "10px 12px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", fontSize: "11px", color: "var(--text-muted)" }}>
                Action ID, Created Date, Created By, and initial Status (<strong>Open</strong>) are assigned automatically.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSaving || investigations.length === 0}>
                  {isSaving ? "Saving..." : "Save Preventive Action"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PREVENTIVE ACTION MODAL */}
      {editModalOpen && editingAction && (
        <div className="modal-backdrop" onClick={() => setEditModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={18} color="#0284C7" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Preventive Action ({editingAction.id})
                </h2>
              </div>
              <button onClick={() => setEditModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSave} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">What Will Prevent This Problem? *</label>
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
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

                <div>
                  <label className="form-label">Prevention Method (Optional)</label>
                  <select
                    value={editingAction.preventionMethod || ""}
                    onChange={(e) => setEditingAction({ ...editingAction, preventionMethod: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- None --</option>
                    {PREVENTION_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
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
        <div className="modal-backdrop" onClick={() => setSelectedActionId(null)}>
          <div className="modal-content" style={{ maxWidth: "620px", margin: "16px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <ShieldCheck size={18} color="#C89547" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Preventive Action Details ({selectedAction.id})
                </h2>
                <Badge variant={getStatusBadgeVariant(selectedAction.status)}>{selectedAction.status}</Badge>
              </div>
              <button onClick={() => setSelectedActionId(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px", maxHeight: "80vh", overflowY: "auto" }}>
              {/* Metadata Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: "12px", padding: "12px", borderRadius: "10px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Related Investigation</div>
                  {selectedAction.rcaId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedActionId(null);
                        navigate(`/ci/rca/investigations/${selectedAction.rcaId}`);
                      }}
                      style={{ background: "transparent", border: "none", padding: 0, cursor: "pointer", color: "#8C5B23", fontWeight: 700, fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                    >
                      {selectedAction.rcaId} <ExternalLink size={12} />
                    </button>
                  ) : (
                    <div style={{ fontSize: "13px", fontWeight: 600 }}>—</div>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Responsible Person</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>{selectedAction.owner}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Due Date</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, fontFamily: "var(--font-mono)" }}>{selectedAction.dueDate}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Priority</div>
                  <Badge variant={getPriorityBadgeVariant(selectedAction.priority)}>{selectedAction.priority}</Badge>
                </div>
                {selectedAction.preventionMethod && (
                  <div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Prevention Method</div>
                    <div style={{ fontSize: "13px", fontWeight: 700, color: "#8C5B23" }}>{selectedAction.preventionMethod}</div>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Created Date</div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    {selectedAction.createdAt ? new Date(selectedAction.createdAt).toLocaleDateString() : "—"}
                  </div>
                </div>
                {selectedAction.createdBy && (
                  <div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>Created By</div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{selectedAction.createdBy}</div>
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", marginBottom: "4px" }}>
                  What Will Prevent This Problem?
                </div>
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid var(--border-subtle)", backgroundColor: "#FFFFFF", fontSize: "13px", color: "var(--text-primary)", lineHeight: 1.5 }}>
                  {selectedAction.description}
                </div>
              </div>

              {/* Status Workflow Controls */}
              {!isActionVerified(selectedAction.status) && selectedAction.status !== "Completed" && (
                <div style={{ padding: "14px", borderRadius: "10px", border: "1px solid var(--border-subtle)", backgroundColor: "#FFFDF9", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>Update Status</div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      Move this action through implementation before verification.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    {selectedAction.status === "Open" && (
                      <Button variant="primary" onClick={() => updateCapaStatus(selectedAction.id, "In Progress")}>
                        Start Work (In Progress)
                      </Button>
                    )}
                    {selectedAction.status === "In Progress" && (
                      <Button variant="primary" onClick={() => updateCapaStatus(selectedAction.id, "Completed", "Preventive action implemented")}>
                        Mark Completed
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Effectiveness Verification Workflow */}
              {selectedAction.status === "Completed" && (
                <form onSubmit={handleVerifySubmit} style={{ padding: "16px", borderRadius: "10px", border: "1px solid #C89547", backgroundColor: "#FFFDF7", display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <CheckCircle2 size={16} color="#C89547" />
                    <h3 style={{ fontSize: "14px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
                      Verify Action (Effectiveness Verification)
                    </h3>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: verifyForm.result === "Not Effective" ? "1fr 1fr" : "1fr", gap: "12px" }}>
                    <div>
                      <label className="form-label">Verification Result *</label>
                      <select
                        value={verifyForm.result}
                        onChange={(e) => setVerifyForm({ ...verifyForm, result: e.target.value })}
                        className="form-input"
                        style={{ backgroundColor: "#FFFFFF" }}
                      >
                        <option value="Effective">Effective</option>
                        <option value="Not Effective">Not Effective</option>
                      </select>
                    </div>

                    {verifyForm.result === "Not Effective" && (
                      <div>
                        <label className="form-label">Return Action To *</label>
                        <select
                          value={verifyForm.returnStatus}
                          onChange={(e) => setVerifyForm({ ...verifyForm, returnStatus: e.target.value })}
                          className="form-input"
                          style={{ backgroundColor: "#FFFFFF" }}
                        >
                          <option value="In Progress">In Progress</option>
                          <option value="Open">Open</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="form-label">
                      Verification Notes {verifyForm.result === "Not Effective" ? "*" : "(Optional)"}
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Record audit check, sensor check, or training confirmation..."
                      value={verifyForm.notes}
                      onChange={(e) => setVerifyForm({ ...verifyForm, notes: e.target.value })}
                      className="form-textarea"
                      style={{ backgroundColor: "#FFFFFF" }}
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                    <Button variant="primary" type="submit" disabled={isVerifying}>
                      {isVerifying
                        ? "Verifying..."
                        : verifyForm.result === "Effective"
                          ? "Confirm Effective & Close"
                          : `Return to ${verifyForm.returnStatus}`}
                    </Button>
                  </div>
                </form>
              )}

              {/* Verified & Closed Audit Summary */}
              {isActionVerified(selectedAction.status) && (
                <div style={{ padding: "14px", borderRadius: "10px", border: "1px solid #10B981", backgroundColor: "#ECFDF5", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#047857", fontWeight: 800, fontSize: "13px" }}>
                    <Lock size={14} /> Verified & Closed
                  </div>
                  <div style={{ fontSize: "12px", color: "#065F46" }}>
                    <strong>Verification Result:</strong> {selectedAction.effectivenessResult || "Effective"} &nbsp;|&nbsp;
                    <strong>Verified By:</strong> {selectedAction.verifiedBy || "System"} &nbsp;|&nbsp;
                    <strong>Verification Date:</strong> {selectedAction.verificationDate || "—"}
                  </div>
                  {selectedAction.evidenceNotes && (
                    <div style={{ fontSize: "12px", color: "#065F46" }}>
                      <strong>Verification Notes:</strong> {selectedAction.evidenceNotes}
                    </div>
                  )}
                </div>
              )}

              {selectedAction.effectivenessResult === "Not Effective" && !isActionVerified(selectedAction.status) && (
                <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #F59E0B", backgroundColor: "#FFFBEB", fontSize: "12px", color: "#92400E", display: "flex", alignItems: "flex-start", gap: "8px" }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
                  <div>
                    <strong>Previous Verification: Not Effective</strong> ({selectedAction.verificationDate || "—"} by {selectedAction.verifiedBy || "Reviewer"}).
                    {selectedAction.evidenceNotes ? ` Notes: ${selectedAction.evidenceNotes}` : ""}
                  </div>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--border-subtle)", paddingTop: "12px" }}>
                <Button variant="secondary" onClick={() => setSelectedActionId(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
