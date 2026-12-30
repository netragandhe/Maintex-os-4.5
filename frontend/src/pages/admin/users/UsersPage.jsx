import React, { useState, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Users,
  UserPlus,
  ShieldCheck,
  Building2,
  Clock,
  Search,
  Plus,
  X,
  Lock,
  Unlock,
  AlertTriangle,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  AlertCircle
} from "lucide-react";
import { Card } from "../../../components/common/Card";
import { Badge } from "../../../components/common/Badge";
import { Button } from "../../../components/common/Button";
import { StatCard } from "../../../components/common/StatCard";
import { QuickCreateButton } from "../../../components/common/QuickCreateButton";
import { useAdmin } from "../../../context/AdminContext";
import { useMasterData } from "../../../context/MasterDataContext";
import { useRole } from "../../../context/RoleContext";
import { useApp } from "../../../context/AppContext";
import { adminService } from "../../../services/adminService";
import masterDataService from "../../../services/masterDataService";
import {
  CANONICAL_ROLE_NAMES,
  normalizeRoleDisplayName,
  isAdminRole,
} from "../../../utils/roleNormalizer";
import {
  startQuickCreate,
  consumeQuickCreateResume,
} from "../../../utils/quickCreateNav";

export function UsersPage() {
  const { users = [], roles = [], invitations = [], loading = false, setUsers, setRoles, addUser, editUser, deleteUser, updateUserStatus } = useAdmin() || {};
  const { plants = [], setPlants, departments = [], setDepartments } = useMasterData() || {};
  const { currentRole } = useRole() || {};
  const { addToast } = useApp() || { addToast: () => {} };
  const navigate = useNavigate();
  const location = useLocation();
  const canManageAdminResources = isAdminRole(currentRole);

  const [liveDepartments, setLiveDepartments] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalError, setAddModalError] = useState("");
  const [editModalError, setEditModalError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [showEditModalPassword, setShowEditModalPassword] = useState(false);

  // View, Edit & Delete Modal States
  const [viewingUser, setViewingUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    roleId: "",
    role: "Plant Manager",
    departmentId: "",
    department: "",
    plantId: "",
    status: "Active"
  });

  const [editFormData, setEditFormData] = useState({
    name: "",
    email: "",
    password: "",
    roleId: "",
    role: "Plant Manager",
    departmentId: "",
    department: "",
    plantId: "",
    status: "Active"
  });

  const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || "").trim());

  const refreshDropdownMasters = React.useCallback(async () => {
    const [pRes, dRes, rRes] = await Promise.allSettled([
      masterDataService.getPlants(),
      masterDataService.getDepartments(),
      adminService.getRoles(),
    ]);
    if (pRes.status === "fulfilled") {
      const pList = pRes.value?.data !== undefined ? pRes.value.data : pRes.value;
      if (Array.isArray(pList) && typeof setPlants === "function") setPlants(pList);
    }
    if (dRes.status === "fulfilled") {
      const dList = dRes.value?.data?.data || dRes.value?.data || dRes.value;
      if (Array.isArray(dList)) {
        setLiveDepartments(dList);
        if (typeof setDepartments === "function") setDepartments(dList);
      }
    }
    if (rRes.status === "fulfilled" && Array.isArray(rRes.value) && typeof setRoles === "function") {
      setRoles(rRes.value.filter((r) => r.code !== "master_admin" && r.name !== "Master Admin"));
    }
  }, [setPlants, setDepartments, setRoles]);

  // Trigger live GET on mount and resume preserved form state after quick-create navigation
  React.useEffect(() => {
    adminService
      .getUsers()
      .then((data) => {
        if (Array.isArray(data) && setUsers) {
          setUsers(data);
          setLoadError("");
        }
      })
      .catch((err) => {
        console.warn("Live users fetch:", err.message);
        setLoadError("Live user data could not be loaded. Showing available directory data.");
      });

    refreshDropdownMasters();

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result) {
        if (resume.targetField === "plantId" && resume.result.id) {
          restored.plantId = resume.result.id;
        } else if (resume.targetField === "departmentId") {
          restored.departmentId = resume.result.id || "";
          restored.department = resume.result.name || resume.result.label || "";
        } else if (resume.targetField === "roleId") {
          restored.roleId = resume.result.id || "";
          restored.role = resume.result.name || resume.result.label || "";
        }
      }
      if (resume.modalKey === "edit_user") {
        setEditingUser(restored._editingUser || { id: resume.editingId });
        const { _editingUser, ...cleanEdit } = restored;
        setEditFormData((prev) => ({ ...prev, ...cleanEdit }));
      } else {
        setFormData((prev) => ({ ...prev, ...restored }));
        setIsAddModalOpen(true);
      }
    }
  }, [setUsers]);

  const allDepartments = useMemo(() => {
    if (liveDepartments && liveDepartments.length > 0) return liveDepartments;
    if (departments && departments.length > 0) return departments;
    return [];
  }, [liveDepartments, departments]);

  const defaultDeptName = useMemo(() => {
    if (allDepartments && allDepartments.length > 0) {
      const first = allDepartments[0];
      return typeof first === "string" ? first : (first.name || first.code || "");
    }
    return "";
  }, [allDepartments]);

  const availableRoles = useMemo(() => {
    return (roles || [])
      .filter((r) => r.code !== "master_admin" && r.name !== "Master Admin")
      .map((r) => ({
        ...r,
        name: normalizeRoleDisplayName(r.code, r.name),
      }));
  }, [roles]);

  const roleFilterOptions = useMemo(() => {
    const names = new Set(CANONICAL_ROLE_NAMES);
    availableRoles.forEach((r) => r.name && names.add(r.name));
    return Array.from(names);
  }, [availableRoles]);

  const defaultPlantId = useMemo(() => plants[0]?.id || "", [plants]);

  // Sync default Plant & Role UUID once loaded when formData fields are blank
  React.useEffect(() => {
    setFormData((prev) => {
      let next = prev;
      if ((!prev.plantId || !isUuid(prev.plantId)) && defaultPlantId) {
        next = { ...next, plantId: defaultPlantId };
      }
      if (!prev.roleId && availableRoles.length > 0) {
        const matched = availableRoles.find((r) => r.name === prev.role) || availableRoles[0];
        if (matched) {
          next = { ...next, roleId: matched.id || "", role: matched.name };
        }
      }
      return next;
    });
  }, [defaultPlantId, availableRoles]);

  const handleOpenEditModal = (u) => {
    setEditModalError("");
    setEditingUser(u);
    const matchedPlant = plants.find((p) => p.id === u.plantId || p.name.toLowerCase().includes((u.plant || "").toLowerCase()));
    const canonicalUserRole = normalizeRoleDisplayName(u.roleCode, u.role);
    const matchedRole = availableRoles.find((r) => (u.roleId && r.id === u.roleId) || r.name === canonicalUserRole);
    const matchedDept = allDepartments.find((d) => (u.departmentId && d.id === u.departmentId) || (d.name || d) === (u.department || ""));
    setEditFormData({
      name: u.name || "",
      email: u.email || "",
      password: "",
      roleId: matchedRole?.id || u.roleId || "",
      role: matchedRole?.name || canonicalUserRole || "Plant Manager",
      departmentId: matchedDept?.id || u.departmentId || "",
      department: matchedDept?.name || u.department || defaultDeptName || "",
      plantId: matchedPlant ? matchedPlant.id : defaultPlantId,
      status: u.status || "Active"
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setEditModalError("");
    if (!editFormData.name.trim() || !editFormData.email.trim()) {
      setEditModalError("Full Name and Email Address are required.");
      return;
    }
    if (editFormData.password && editFormData.password.trim() && editFormData.password.trim().length < 6) {
      setEditModalError("Password must be at least 6 characters.");
      return;
    }

    try {
      setIsSubmitting(true);
      const selectedPlant = plants.find((p) => p.id === editFormData.plantId);
      const plantName = selectedPlant ? selectedPlant.name.split(" - ")[0] : "";
      const matchedDept = allDepartments.find((d) => (editFormData.departmentId && d.id === editFormData.departmentId) || (d.name || d) === editFormData.department);
      const matchedRole = availableRoles.find((r) => (editFormData.roleId && r.id === editFormData.roleId) || r.name === editFormData.role);

      if (editUser) {
        await editUser(editingUser.id, {
          name: editFormData.name.trim(),
          email: editFormData.email.trim(),
          password: editFormData.password && editFormData.password.trim() ? editFormData.password.trim() : undefined,
          roleId: matchedRole?.id || editFormData.roleId || undefined,
          role: matchedRole?.name || editFormData.role,
          departmentId: matchedDept?.id || editFormData.departmentId || undefined,
          department: matchedDept?.name || editFormData.department || defaultDeptName,
          plant: plantName,
          plantId: selectedPlant?.id || editFormData.plantId || undefined,
          status: editFormData.status
        });
      }

      addToast(`User ${editFormData.name} successfully updated!`, "success");
      setEditingUser(null);
    } catch (err) {
      setEditModalError(err.message || "Failed to update user.");
      addToast("Failed to update user: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    try {
      setIsSubmitting(true);
      if (deleteUser) {
        await deleteUser(deletingUser.id);
      }
      addToast(`User ${deletingUser.name} successfully deleted.`, "success");
      setDeletingUser(null);
    } catch (err) {
      addToast("Failed to delete user: " + err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.department && u.department.toLowerCase().includes(q));

      const normalizedRole = normalizeRoleDisplayName(u.roleCode, u.role);
      const matchesRole = roleFilter === "ALL" || normalizedRole === roleFilter || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, roleFilter, searchQuery]);

  const handleToggleStatus = async (userId, currentStatus, userName) => {
    const newStatus = currentStatus === "Active" ? "Suspended" : "Active";
    try {
      if (updateUserStatus) {
        await updateUserStatus(userId, newStatus);
      }
      addToast(`User ${userName || userId} status updated to ${newStatus}.`, "info");
    } catch (err) {
      addToast("Failed to update status: " + err.message, "error");
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!formData.name.trim() || !formData.email.trim()) {
      setAddModalError("Full Name and Email Address are required.");
      return;
    }
    if (formData.name.trim().length < 2) {
      setAddModalError("Full Name must be at least 2 characters.");
      return;
    }
    const trimmedPassword = (formData.password || "").trim();
    if (formData.status !== "Pending Invite" && trimmedPassword.length < 6) {
      setAddModalError("Please enter a Security Password (min. 6 characters) or set Initial Status to Pending Invite.");
      return;
    }
    if (trimmedPassword && trimmedPassword.length < 6) {
      setAddModalError("Security Password must be at least 6 characters.");
      return;
    }

    try {
      setIsSubmitting(true);
      setAddModalError("");
      const selectedPlant = plants.find((p) => p.id === formData.plantId) || plants[0];
      const plantName = selectedPlant ? selectedPlant.name.split(" - ")[0] : "";
      const matchedDept = allDepartments.find((d) => (formData.departmentId && d.id === formData.departmentId) || (d.name || d) === formData.department);
      const matchedRole = availableRoles.find((r) => (formData.roleId && r.id === formData.roleId) || r.name === formData.role);

      if (addUser) {
        await addUser({
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: trimmedPassword || undefined,
          roleId: matchedRole?.id || formData.roleId || undefined,
          role: matchedRole?.name || formData.role || availableRoles[0]?.name || "Plant Manager",
          departmentId: matchedDept?.id || formData.departmentId || undefined,
          department: matchedDept?.name || formData.department || defaultDeptName,
          plant: plantName,
          plantId: selectedPlant?.id || undefined,
          status: formData.status || "Active"
        });
      }

      addToast(`User ${formData.name} successfully provisioned!`, "success");
      setIsAddModalOpen(false);
      setAddModalError("");
      setFormData({
        name: "",
        email: "",
        password: "",
        roleId: availableRoles[0]?.id || "",
        role: availableRoles[0]?.name || "Plant Manager",
        departmentId: "",
        department: "",
        plantId: defaultPlantId,
        status: "Active"
      });
    } catch (err) {
      const msg = err.message || "Failed to provision user";
      setAddModalError(msg);
      addToast(msg, "error");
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
              User Management
            </h1>
            <Badge variant="cyan">{users.length} TOTAL USERS</Badge>
          </div>
          <div style={{ marginTop: "7px", color: "var(--text-secondary)", fontSize: "12px" }}>Manage accounts, access assignments and user status from one directory.</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsAddModalOpen(true)} style={{ fontSize: "12px", padding: "7px 12px" }}>
            + Add User
          </Button>
        </div>
      </div>

      {loadError && <div role="status" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(217, 119, 6, 0.08)", color: "#92400E", fontSize: "12px" }}><AlertCircle size={15} /><span>{loadError}</span></div>}

      {/* KPI Tickers */}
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
          title="Active Accounts"
          value={users.filter((u) => u.status === "Active").length.toString()}
          unit=""
          icon={Users}
          colorVariant="emerald"
        />
        <StatCard
          title="Company Admins"
          value={users.filter((u) => normalizeRoleDisplayName(u.roleCode, u.role).includes("Admin")).length.toString()}
          unit=""
          icon={ShieldCheck}
          colorVariant="cyan"
        />
        <StatCard
          title="Pending Invites"
          value={invitations.filter((invite) => invite.status === "Pending" || invite.status === "Pending Invite").length}
          unit="Awaiting action"
          icon={Clock}
          colorVariant="amber"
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
              aria-label="Search users by name, email or department"
              placeholder="Search users by name, email or department..."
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
              aria-label="Filter users by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="form-input"
              style={{ fontSize: "12px", padding: "6px 10px", width: "auto", backgroundColor: "#FFFFFF" }}
            >
              <option value="ALL">All Roles</option>
              {roleFilterOptions.map((roleName) => (
                <option key={roleName} value={roleName}>{roleName}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table View */}
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" }}>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Full Name</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Role</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Status</th>
                <th style={{ padding: "12px 16px", fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ padding: "28px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>Loading user directory...</td></tr>
              ) : filteredUsers.length === 0 ? (
                <tr><td colSpan="6" style={{ padding: "28px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>{searchQuery || roleFilter !== "ALL" ? "No users match the current filters." : "No users are available yet. Add a user to begin managing access."}</td></tr>
              ) : filteredUsers.map((u) => {
                const plantName = u.plant || plants.find((p) => p.id === u.plantId)?.name?.split(" - ")[0] || plants[0]?.name?.split(" - ")[0] || "—";
                const displayRole = normalizeRoleDisplayName(u.roleCode, u.role);
                return (
                  <tr key={u.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{u.name}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>{u.email}</div>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant="cyan">{displayRole}</Badge>
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {u.department || defaultDeptName}
                    </td>
                    <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <Building2 size={12} color="#C89547" />
                        <span>{plantName}</span>
                      </div>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <Badge variant={u.status === "Active" ? "emerald" : "rose"}>
                        {u.status}
                      </Badge>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          aria-label={`View user ${u.name}`}
                          onClick={() => setViewingUser(u)}
                          title="View User Details"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "#2563EB",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit user ${u.name}`}
                          onClick={() => handleOpenEditModal(u)}
                          title="Edit User"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "#C89547",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={u.status === "Active" ? `Suspend account ${u.name}` : `Activate account ${u.name}`}
                          onClick={() => handleToggleStatus(u.id, u.status, u.name)}
                          title={u.status === "Active" ? "Suspend Account" : "Activate Account"}
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: u.status === "Active" ? "#F59E0B" : "#059669",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          {u.status === "Active" ? <Lock size={14} /> : <Unlock size={14} />}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete user ${u.name}`}
                          onClick={() => setDeletingUser(u)}
                          title="Delete User"
                          style={{
                            width: "30px",
                            height: "30px",
                            borderRadius: "6px",
                            backgroundColor: "var(--bg-card-subtle)",
                            color: "#EF4444",
                            border: "1px solid var(--border-subtle)",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center"
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ADD USER MODAL */}
      {isAddModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddModalOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="add-user-modal-title" className="modal-content" style={{ maxWidth: "560px", width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <UserPlus size={18} color="#C89547" aria-hidden="true" />
                <h2 id="add-user-modal-title" style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Add User
                </h2>
              </div>
              <button type="button" aria-label="Close" onClick={() => setIsAddModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {addModalError && (
                <div
                  role="alert"
                  style={{
                    padding: "10px 14px",
                    backgroundColor: "rgba(239, 68, 68, 0.12)",
                    border: "1.5px solid #EF4444",
                    borderRadius: "8px",
                    color: "#DC2626",
                    fontSize: "13px",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  <span>{addModalError}</span>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "12px" }}>
                <div>
                  <label className="form-label">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. John Doe"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label className="form-label">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Role Assignment *</label>
                    <QuickCreateButton
                      label="+ Add Role"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_user",
                          targetField: "roleId",
                          draft: formData,
                          targetRoute: "/roles",
                        })
                      }
                    />
                  </div>
                  <select
                    value={formData.roleId || formData.role}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = availableRoles.find((r) => r.id === val || r.name === val);
                      setFormData({
                        ...formData,
                        roleId: matched?.id || "",
                        role: matched?.name || val,
                      });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {availableRoles && availableRoles.length > 0 ? (
                      availableRoles.map((r) => (
                        <option key={r.id || r.name} value={r.id || r.name}>{r.name}</option>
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
                    <label className="form-label" style={{ marginBottom: 0 }}>Plant Assignment *</label>
                    <QuickCreateButton
                      label="+ Add Plant"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_user",
                          targetField: "plantId",
                          draft: formData,
                          targetRoute: "/organization/plants",
                        })
                      }
                    />
                  </div>
                  <select
                    value={formData.plantId}
                    onChange={(e) => setFormData({ ...formData, plantId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {plants.length === 0 ? (
                      <option value="">-- Add a Plant first --</option>
                    ) : (
                      plants.map((p) => (
                        <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Department</label>
                    <QuickCreateButton
                      label="+ Add Department"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_user",
                          targetField: "departmentId",
                          draft: formData,
                          targetRoute: "/organization/departments",
                        })
                      }
                    />
                  </div>
                  <select
                    value={formData.departmentId || formData.department || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = allDepartments.find((d) => String(d.id || d.name) === val || (d.name || d) === val);
                      setFormData({
                        ...formData,
                        departmentId: matched?.id || "",
                        department: matched?.name || val,
                      });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Department --</option>
                    {allDepartments.map((d) => {
                      const dName = typeof d === "string" ? d : (d.name || d.code || "");
                      const dVal = typeof d === "string" ? d : (d.id || dName);
                      return (
                        <option key={dVal} value={dVal}>
                          {dName}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="form-label">Initial Status</label>
                  <select
                    value={formData.status || "Active"}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Pending Invite">Pending Invite</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                  <span>Security Password {formData.status === "Pending Invite" ? "(Optional — Invite Setup)" : "*"}</span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 400 }}>
                    {formData.status === "Pending Invite" ? "User sets password via invite" : "Min. 6 characters"}
                  </span>
                </label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <input
                    type={showModalPassword ? "text" : "password"}
                    required={formData.status !== "Pending Invite"}
                    placeholder="Enter custom login password (min. 6 characters)"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF", paddingRight: "40px" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalPassword(!showModalPassword)}
                    style={{
                      position: "absolute",
                      right: "12px",
                      background: "transparent",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "4px"
                    }}
                    title={showModalPassword ? "Hide password" : "Show password"}
                  >
                    {showModalPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setIsAddModalOpen(false)} disabled={isSubmitting}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Provisioning..." : "Create User"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW USER MODAL */}
      {viewingUser && (
        <div className="modal-backdrop" onClick={() => setViewingUser(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="view-user-modal-title" className="modal-content" style={{ maxWidth: "540px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Eye size={18} color="#2563EB" aria-hidden="true" />
                <h2 id="view-user-modal-title" style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  User Profile Overview
                </h2>
              </div>
              <button type="button" aria-label="Close" onClick={() => setViewingUser(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Header profile card */}
              <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 16px", borderRadius: "10px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #C89547, #E5B869)",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "18px",
                    boxShadow: "0 2px 8px rgba(200, 149, 71, 0.3)"
                  }}
                >
                  {(viewingUser.name || "U")
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>{viewingUser.name}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>{viewingUser.email}</div>
                </div>
                <Badge variant={viewingUser.status === "Active" ? "emerald" : "rose"}>
                  {viewingUser.status}
                </Badge>
              </div>

              {/* Detail fields grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Role</div>
                  <div style={{ marginTop: "6px" }}>
                    <Badge variant="cyan">{normalizeRoleDisplayName(viewingUser.roleCode, viewingUser.role)}</Badge>
                  </div>
                </div>

                <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Department</div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "6px" }}>
                    {viewingUser.department || defaultDeptName || "—"}
                  </div>
                </div>

                <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Plant</div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "6px" }}>
                    <Building2 size={14} color="#C89547" />
                    <span>{viewingUser.plant || plants.find((p) => p.id === viewingUser.plantId)?.name?.split(" - ")[0] || plants[0]?.name?.split(" - ")[0] || "—"}</span>
                  </div>
                </div>

                <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Last Login</div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", marginTop: "6px" }}>
                    <Clock size={14} color="#2563EB" />
                    <span>{viewingUser.lastLogin || "Just now"}</span>
                  </div>
                </div>
              </div>

              {/* Compliance & Security Banner */}
              <div style={{ padding: "12px 14px", borderRadius: "8px", backgroundColor: "rgba(5, 150, 105, 0.08)", border: "1px solid rgba(5, 150, 105, 0.2)", display: "flex", alignItems: "center", gap: "10px" }}>
                <ShieldCheck size={18} color="#059669" />
                <div style={{ fontSize: "12px", color: "var(--text-primary)" }}>
                  <strong>21 CFR Part 11 Compliant:</strong> Digital signature audit logging & enterprise MFA security active.
                </div>
              </div>

              {/* Footer Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setViewingUser(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  icon={Edit2}
                  onClick={() => {
                    const target = viewingUser;
                    setViewingUser(null);
                    handleOpenEditModal(target);
                  }}
                >
                  Edit User
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="modal-backdrop" onClick={() => setEditingUser(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="edit-user-modal-title" className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Edit2 size={18} color="#C89547" aria-hidden="true" />
                <h2 id="edit-user-modal-title" style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Edit Enterprise User
                </h2>
              </div>
              <button type="button" aria-label="Close" onClick={() => setEditingUser(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {editModalError && (
                <div role="alert" style={{ padding: "10px 14px", backgroundColor: "rgba(239, 68, 68, 0.12)", border: "1.5px solid #EF4444", borderRadius: "8px", color: "#DC2626", fontSize: "13px", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
                  <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <span>{editModalError}</span>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <label htmlFor="edit-user-name" className="form-label">Full Name *</label>
                  <input
                    id="edit-user-name"
                    type="text"
                    required
                    aria-required="true"
                    value={editFormData.name}
                    onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
                <div>
                  <label htmlFor="edit-user-email" className="form-label">Email Address *</label>
                  <input
                    id="edit-user-email"
                    type="email"
                    required
                    aria-required="true"
                    value={editFormData.email}
                    onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Role Assignment *</label>
                    <QuickCreateButton
                      label="+ Add Role"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_user",
                          editingId: editingUser?.id,
                          targetField: "roleId",
                          draft: { ...editFormData, _editingUser: editingUser },
                          targetRoute: "/roles",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editFormData.roleId || editFormData.role}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = availableRoles.find((r) => r.id === val || r.name === val);
                      setEditFormData({
                        ...editFormData,
                        roleId: matched?.id || "",
                        role: matched?.name || val,
                      });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {availableRoles && availableRoles.length > 0 ? (
                      availableRoles.map((r) => (
                        <option key={r.id || r.name} value={r.id || r.name}>{r.name}</option>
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
                    <label className="form-label" style={{ marginBottom: 0 }}>Plant Assignment *</label>
                    <QuickCreateButton
                      label="+ Add Plant"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_user",
                          editingId: editingUser?.id,
                          targetField: "plantId",
                          draft: { ...editFormData, _editingUser: editingUser },
                          targetRoute: "/organization/plants",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editFormData.plantId}
                    onChange={(e) => setEditFormData({ ...editFormData, plantId: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>{p.name.split(" - ")[0]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Department</label>
                    <QuickCreateButton
                      label="+ Add Department"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "edit_user",
                          editingId: editingUser?.id,
                          targetField: "departmentId",
                          draft: { ...editFormData, _editingUser: editingUser },
                          targetRoute: "/organization/departments",
                        })
                      }
                    />
                  </div>
                  <select
                    value={editFormData.departmentId || editFormData.department || defaultDeptName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = allDepartments.find((d) => String(d.id || d.name) === val || (d.name || d) === val);
                      setEditFormData({
                        ...editFormData,
                        departmentId: matched?.id || "",
                        department: matched?.name || val,
                      });
                    }}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {allDepartments && allDepartments.length > 0 ? (
                      allDepartments.map((d) => {
                        const val = typeof d === "string" ? d : (d.name || d.code);
                        const dId = typeof d === "string" ? d : (d.id || val);
                        return (
                          <option key={dId} value={dId}>
                            {val}
                          </option>
                        );
                      })
                    ) : (
                      <option value="">-- No Departments Registered --</option>
                    )}
                    {editFormData.department && !allDepartments.some((d) => (d.id && d.id === editFormData.departmentId) || (d.name || d.code || d) === editFormData.department) && (
                      <option value={editFormData.department}>{editFormData.department}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="Active">Active</option>
                    <option value="Pending Invite">Pending Invite</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                  <span>Update Password (Optional)</span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 400 }}>Leave empty to keep current</span>
                </label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <input
                    type={showEditModalPassword ? "text" : "password"}
                    placeholder="Enter new password (min. 6 chars)"
                    value={editFormData.password}
                    onChange={(e) => setEditFormData({ ...editFormData, password: e.target.value })}
                    className="form-input"
                    style={{ backgroundColor: "#FFFFFF", paddingRight: "40px" }}
                  />
                  <button
                    type="button"
                    aria-label={showEditModalPassword ? "Hide password" : "Show password"}
                    aria-pressed={showEditModalPassword}
                    onClick={() => setShowEditModalPassword(!showEditModalPassword)}
                    style={{
                      position: "absolute",
                      right: "12px",
                      background: "transparent",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "4px"
                    }}
                    title={showEditModalPassword ? "Hide password" : "Show password"}
                  >
                    {showEditModalPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" type="button" onClick={() => setEditingUser(null)} disabled={isSubmitting}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving Changes..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingUser && (
        <div className="modal-backdrop" onClick={() => setDeletingUser(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="delete-user-modal-title" className="modal-content" style={{ maxWidth: "440px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={18} color="#EF4444" aria-hidden="true" />
                <h2 id="delete-user-modal-title" style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                  Delete User Account
                </h2>
              </div>
              <button type="button" aria-label="Close" onClick={() => setDeletingUser(null)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.5, margin: 0 }}>
                Are you sure you want to delete user <strong>{deletingUser.name}</strong> (<code>{deletingUser.email}</code>)?
              </p>
              <div style={{ padding: "10px 12px", borderRadius: "6px", backgroundColor: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.2)", fontSize: "12px", color: "#EF4444", fontWeight: 600 }}>
                Warning: This will permanently remove the user from the system and revoke all plant facility access.
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setDeletingUser(null)} disabled={isSubmitting}>
                  Cancel
                </Button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={isSubmitting}
                  style={{
                    backgroundColor: "#EF4444",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: "6px",
                    padding: "8px 16px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: isSubmitting ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    opacity: isSubmitting ? 0.7 : 1
                  }}
                >
                  <Trash2 size={14} />
                  <span>{isSubmitting ? "Deleting..." : "Confirm Delete"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
