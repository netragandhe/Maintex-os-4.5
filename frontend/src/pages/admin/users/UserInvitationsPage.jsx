import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  UserPlus,
  Send,
  Trash2,
  Eye,
  Pencil,
  CheckCircle2,
  Clock,
  Plus,
  X,
  Mail,
  ShieldCheck,
  Building2,
  Layers,
  AlertTriangle
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { useAdmin } from "../../../context/AdminContext";
import { useRole } from "../../../context/RoleContext";
import { useApp } from "../../../context/AppContext";
import adminService from "../../../services/adminService";
import masterDataService from "../../../services/masterDataService";
import { QuickCreateButton } from "../../../components/common/QuickCreateButton";
import { CANONICAL_ROLE_NAMES, normalizeRoleDisplayName, isAdminRole } from "../../../utils/roleNormalizer";
import { startQuickCreate, consumeQuickCreateResume } from "../../../utils/quickCreateNav";

export function UserInvitationsPage() {
  const { invitations = [], roles = [], setRoles, setInvitations, addInvitation, updateInvitation, resendInvitation, deleteInvitation } = useAdmin() || {};
  const { currentRole, role: authRole } = useRole() || {};
  const { addToast } = useApp() || { addToast: () => {} };
  const navigate = useNavigate();
  const location = useLocation();
  const canManageAdminResources = isAdminRole(currentRole || authRole);

  const [departmentsList, setDepartmentsList] = useState([]);

  const availableRoles = React.useMemo(() => {
    return (roles || [])
      .filter((r) => r.code !== "master_admin" && r.name !== "Master Admin")
      .map((r) => ({ ...r, name: normalizeRoleDisplayName(r.code, r.name) }));
  }, [roles]);

  useEffect(() => {
    adminService
      .getInvitations()
      .then((data) => {
        if (Array.isArray(data) && setInvitations) {
          setInvitations(data);
        }
      })
      .catch((err) => console.warn("Invitations load:", err.message));

    adminService
      .getRoles()
      .then((data) => {
        if (Array.isArray(data) && typeof setRoles === "function") {
          setRoles(data.filter((r) => r.code !== "master_admin" && r.name !== "Master Admin"));
        }
      })
      .catch(() => {});

    masterDataService
      .getDepartments()
      .then((res) => {
        const d = res?.data?.data || res?.data || res;
        if (Array.isArray(d)) setDepartmentsList(d);
      })
      .catch((err) => console.warn("Depts load:", err.message));

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result) {
        if (resume.targetField === "role") restored.role = resume.result.name || resume.result.label || "";
        if (resume.targetField === "department") restored.department = resume.result.name || resume.result.label || "";
      }
      if (resume.modalKey === "edit_invite") {
        setEditingInvite(restored._editingInvite || { id: resume.editingId });
        const { _editingInvite, ...clean } = restored;
        setEditForm((prev) => ({ ...prev, ...clean }));
      } else {
        setNewInvite((prev) => ({ ...prev, ...restored }));
        setIsModalOpen(true);
      }
    }
  }, [setInvitations]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingInvite, setViewingInvite] = useState(null);
  const [deletingInvite, setDeletingInvite] = useState(null);
  const [editingInvite, setEditingInvite] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [newInvite, setNewInvite] = useState({
    email: "",
    role: "Quality",
    department: ""
  });

  const [editForm, setEditForm] = useState({
    email: "",
    role: "Quality",
    department: "",
    status: "Pending"
  });

  const handleOpenEdit = (inv) => {
    setEditingInvite(inv);
    setEditForm({
      email: inv.email,
      role: normalizeRoleDisplayName(inv.roleCode, inv.role),
      department: inv.department || "",
      status: inv.status || "Pending"
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingInvite) return;
    try {
      setIsSubmitting(true);
      const targetId = editingInvite.id || editingInvite.email;
      if (updateInvitation) {
        await updateInvitation(targetId, editForm);
      } else {
        await adminService.updateInvitation(targetId, editForm);
      }
      if (setInvitations) {
        setInvitations((prev) =>
          prev.map((i) =>
            i.id === editingInvite.id || i.email?.toLowerCase() === editingInvite.email?.toLowerCase()
              ? { ...i, ...editForm }
              : i
          )
        );
      }
      addToast(`Invitation for ${editForm.email} successfully updated in database!`, "success");
      setEditingInvite(null);
    } catch (err) {
      addToast("Failed to update invitation: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async (id, email) => {
    try {
      if (resendInvitation) {
        await resendInvitation(id || email);
      } else {
        await adminService.resendInvitation(id || email);
      }
      addToast(`Magic sign-up link re-dispatched to ${email}.`, "info");
    } catch (err) {
      addToast("Failed to resend invite: " + err.message, "error");
    }
  };

  const handleConfirmRevoke = async () => {
    if (!deletingInvite) return;
    try {
      setIsSubmitting(true);
      const targetId = deletingInvite.id || deletingInvite.email;
      if (deleteInvitation) {
        await deleteInvitation(targetId);
      } else {
        await adminService.deleteInvitation(targetId);
      }
      if (setInvitations) {
        setInvitations((prev) =>
          prev.filter(
            (i) =>
              i.id !== deletingInvite.id &&
              i.id?.replace(/\s+/g, "") !== deletingInvite.id?.replace(/\s+/g, "") &&
              i.email?.toLowerCase() !== deletingInvite.email?.toLowerCase()
          )
        );
      }
      addToast(`Invitation for ${deletingInvite.email} successfully deleted from database!`, "success");
      setDeletingInvite(null);
    } catch (err) {
      addToast("Failed to revoke invite: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newInvite.email.trim()) {
      addToast("Please provide recipient email.", "warning");
      return;
    }

    try {
      setIsSubmitting(true);
      let created;
      if (addInvitation) {
        created = await addInvitation(newInvite);
      } else {
        created = await adminService.createInvitation(newInvite);
      }
      if (created && setInvitations) {
        setInvitations((prev) => [
          created,
          ...prev.filter(
            (i) =>
              i.id !== created.id &&
              i.email?.toLowerCase() !== created.email?.toLowerCase()
          ),
        ]);
      }
      addToast(`Invitation sent to ${newInvite.email} and saved in database!`, "success");
      setIsModalOpen(false);
      setNewInvite({ email: "", role: "Quality", department: "" });
    } catch (err) {
      addToast("Failed to send invitation: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1200px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Pending User Onboarding Invitations
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Send User Invite
          </Button>
        </div>
      </div>

      {/* KPI Tickers - 2x2 on mobile, 4 on desktop */}
      <div
        className="kpi-grid-responsive grid-4"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: "12px",
          width: "100%",
          minWidth: 0
        }}
      >
        <StatCard
          title="Pending Invitations"
          value={invitations.length.toString()}
          unit=""
          icon={Mail}
          colorVariant="amber"
        />
        <StatCard
          title="Avg Acceptance Time"
          value="4.2 hrs"
          unit=""
          icon={Clock}
          colorVariant="cyan"
        />
        <StatCard
          title="Invite Deliverability"
          value="100%"
          unit=""
          icon={CheckCircle2}
          colorVariant="emerald"
        />

      </div>

      {/* Invitations Table */}
      <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div className="data-table-container" style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", display: "block" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "650px" }}>
            <thead>
              <tr>
                <th>Invite ID</th>
                <th>Email Address</th>
                <th>Role</th>
                <th>Department</th>
                <th>Date Dispatched</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((i) => (
                <tr key={i.id}>
                  <td>
                    <span style={{ fontWeight: 800, color: "#8C5B23", fontFamily: "var(--font-mono)" }}>{i.id}</span>
                  </td>
                  <td>
                    <strong style={{ color: "var(--text-primary)" }}>{i.email}</strong>
                  </td>
                  <td>
                    <Badge variant="cyan">{normalizeRoleDisplayName(i.roleCode, i.role)}</Badge>
                  </td>
                  <td style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>{i.department}</td>
                  <td style={{ fontSize: "12px", color: "var(--text-muted)" }}>{i.sentDate}</td>
                  <td>
                    <Badge variant="amber">{i.status}</Badge>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button
                        onClick={() => setViewingInvite(i)}
                        title="View Invitation Details"
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          backgroundColor: "rgba(14, 165, 233, 0.1)",
                          color: "#0284C7",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        onClick={() => handleOpenEdit(i)}
                        title="Edit Invitation"
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          backgroundColor: "rgba(234, 179, 8, 0.1)",
                          color: "#CA8A04",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        onClick={() => handleResend(i.id, i.email)}
                        title="Resend Invite Link"
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          backgroundColor: "var(--bg-card-subtle)",
                          color: "var(--text-primary)",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        <Send size={13} />
                      </button>
                      <button
                        onClick={() => setDeletingInvite(i)}
                        title="Revoke / Delete Invitation"
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          backgroundColor: "rgba(220, 38, 38, 0.1)",
                          color: "#DC2626",
                          border: "1px solid var(--border-subtle)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* SEND INVITATION MODAL */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                Send User Invitation
              </h2>
              <button onClick={() => setIsModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={newInvite.email}
                  onChange={(e) => setNewInvite({ ...newInvite, email: e.target.value })}
                  className="form-input"
                  style={{ backgroundColor: "#FFFFFF" }}
                />
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                  <label className="form-label" style={{ marginBottom: 0 }}>Role *</label>
                  <QuickCreateButton
                    label="+ Add Role"
                    allowed={canManageAdminResources}
                    onClick={() =>
                      startQuickCreate(navigate, {
                        returnTo: location.pathname,
                        modalKey: "add_invite",
                        targetField: "role",
                        draft: newInvite,
                        targetRoute: "/roles",
                      })
                    }
                  />
                </div>
                <select
                  className="form-select"
                  value={newInvite.role}
                  onChange={(e) => setNewInvite({ ...newInvite, role: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  {availableRoles.length > 0 ? (
                    availableRoles.map((r) => (
                      <option key={r.id || r.name} value={r.name}>{r.name}</option>
                    ))
                  ) : (
                    CANONICAL_ROLE_NAMES.map((roleName) => (
                      <option key={roleName} value={roleName}>{roleName}</option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                  <label className="form-label" style={{ marginBottom: 0 }}>Department</label>
                  <QuickCreateButton
                    label="+ Add Department"
                    allowed={canManageAdminResources}
                    onClick={() =>
                      startQuickCreate(navigate, {
                        returnTo: location.pathname,
                        modalKey: "add_invite",
                        targetField: "department",
                        draft: newInvite,
                        targetRoute: "/organization/departments",
                      })
                    }
                  />
                </div>
                <select
                  className="form-select"
                  value={newInvite.department}
                  onChange={(e) => setNewInvite({ ...newInvite, department: e.target.value })}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  {departmentsList && departmentsList.length > 0 ? (
                    <>
                      <option value="">-- Select Department --</option>
                      {departmentsList.map((d) => {
                        const val = typeof d === "string" ? d : (d.name || d.code);
                        return (
                          <option key={d.id || d.departmentId || val} value={val}>
                            {val}
                          </option>
                        );
                      })}
                    </>
                  ) : (
                    <option value="">-- No Departments Registered --</option>
                  )}
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Dispatch Invite Link
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM REVOKE INVITATION MODAL */}
      {/* VIEW INVITATION DETAILS MODAL */}
      {viewingInvite && (
        <div className="modal-backdrop" onClick={() => setViewingInvite(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Eye size={18} color="#0284C7" />
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                  Invitation Details
                </h2>
              </div>
              <button onClick={() => setViewingInvite(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Invite ID</span>
                  <strong style={{ fontFamily: "var(--font-mono)", color: "#8C5B23" }}>{viewingInvite.id}</strong>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Status</span>
                  <Badge variant="amber">{viewingInvite.status}</Badge>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Recipient Email</span>
                  <strong style={{ color: "var(--text-primary)", fontSize: "13px" }}>{viewingInvite.email}</strong>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Assigned Role</span>
                  <Badge variant="cyan">{normalizeRoleDisplayName(viewingInvite.roleCode, viewingInvite.role)}</Badge>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Department</span>
                  <span style={{ color: "var(--text-primary)", fontSize: "13px" }}>{viewingInvite.department || "Operations"}</span>
                </div>
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block" }}>Dispatched Date</span>
                  <span style={{ color: "var(--text-secondary)", fontSize: "13px" }}>{viewingInvite.sentDate || "Recent"}</span>
                </div>
              </div>

              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "14px", display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button variant="secondary" onClick={() => setViewingInvite(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  icon={Send}
                  onClick={() => {
                    handleResend(viewingInvite.id, viewingInvite.email);
                    setViewingInvite(null);
                  }}
                >
                  Resend Link
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT INVITATION MODAL */}
      {editingInvite && (
        <div className="modal-backdrop" onClick={() => setEditingInvite(null)}>
          <div className="modal-content" style={{ maxWidth: "480px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div style={{ width: "28px", height: "28px", borderRadius: "50%", backgroundColor: "rgba(234, 179, 8, 0.12)", color: "#CA8A04", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Pencil size={14} />
                </div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                  Edit Invitation ({editingInvite.id})
                </h2>
              </div>
              <button onClick={() => setEditingInvite(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
                  Recipient Email
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid var(--border-subtle)",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontSize: "13px"
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", margin: 0 }}>
                      Role
                    </label>
                    <QuickCreateButton
                      label="+ Add Role"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_invite",
                          editingId: editingInvite?.id,
                          targetField: "role",
                          draft: { ...editForm, _editingInvite: editingInvite },
                          targetRoute: "/roles",
                        })
                      }
                    />
                  </div>
                  <select
                    value={normalizeRoleDisplayName(editForm.role, editForm.role)}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid var(--border-subtle)",
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-primary)",
                      fontSize: "13px"
                    }}
                  >
                    {availableRoles.length > 0 ? (
                      availableRoles.map((r) => (
                        <option key={r.id || r.name} value={r.name}>{r.name}</option>
                      ))
                    ) : (
                      CANONICAL_ROLE_NAMES.map((roleName) => (
                        <option key={roleName} value={roleName}>{roleName}</option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", margin: 0 }}>
                      Department
                    </label>
                    <QuickCreateButton
                      label="+ Add Department"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_invite",
                          editingId: editingInvite?.id,
                          targetField: "department",
                          draft: { ...editForm, _editingInvite: editingInvite },
                          targetRoute: "/organization/departments",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid var(--border-subtle)",
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-primary)",
                      fontSize: "13px"
                    }}
                  >
                    {departmentsList && departmentsList.length > 0 ? (
                      <>
                        <option value="">-- Select Department --</option>
                        {departmentsList.map((d) => {
                          const val = typeof d === "string" ? d : (d.name || d.code);
                          return (
                            <option key={d.id || d.departmentId || val} value={val}>
                              {val}
                            </option>
                          );
                        })}
                      </>
                    ) : (
                      <option value="">-- No Departments Registered --</option>
                    )}
                    {editForm.department && !departmentsList.some((d) => (d.name || d.code || d) === editForm.department) && (
                      <option value={editForm.department}>{editForm.department}</option>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "6px" }}>
                  Invitation Status
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid var(--border-subtle)",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                    fontSize: "13px"
                  }}
                >
                  <option value="Pending">Pending</option>
                  <option value="Accepted">Accepted</option>
                  <option value="Revoked">Revoked</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingInvite(null)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Update Invitation"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingInvite && (
        <div className="modal-backdrop" onClick={() => setDeletingInvite(null)}>
          <div className="modal-content" style={{ maxWidth: "420px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div style={{ width: "28px", height: "28px", borderRadius: "50%", backgroundColor: "rgba(220, 38, 38, 0.12)", color: "#DC2626", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <AlertTriangle size={15} />
                </div>
                <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                  Confirm Revoke Invitation
                </h2>
              </div>
              <button onClick={() => setDeletingInvite(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <p style={{ fontSize: "13px", color: "var(--text-primary)", lineHeight: 1.5, margin: 0 }}>
                Are you sure you want to revoke and delete the invitation for <strong>{deletingInvite.email}</strong>?
              </p>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", backgroundColor: "var(--bg-card-subtle)", padding: "10px 12px", borderRadius: "6px", border: "1px solid var(--border-subtle)" }}>
                The dispatched magic login link will expire and become invalidated.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setDeletingInvite(null)}>
                  Cancel
                </Button>
                <button
                  onClick={handleConfirmRevoke}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "6px",
                    backgroundColor: "#DC2626",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    fontSize: "12px",
                    border: "none",
                    cursor: "pointer"
                  }}
                >
                  Yes, Revoke Invite
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
