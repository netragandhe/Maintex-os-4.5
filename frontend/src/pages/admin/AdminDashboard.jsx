import React, { useState } from "react";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Building2,
  Database,
  Cpu,
  HeartPulse,
  Lock,
  FileText,
  UploadCloud,
  FileSpreadsheet,
  Activity,
  AlertTriangle,
  RotateCcw,
  Plus,
  ArrowUpRight,
  Server,
  Zap,
  X,
  Clock,
  Sparkles,
  Eye,
  EyeOff
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { useAdmin } from "../../context/AdminContext";
import { useMasterData } from "../../context/MasterDataContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { useNavigate, useLocation } from "react-router-dom";
import { adminService } from "../../services/adminService";
import masterDataService from "../../services/masterDataService";
import { QuickCreateButton } from "../../components/common/QuickCreateButton";
import { CANONICAL_ROLE_NAMES, normalizeRoleDisplayName, isAdminRole } from "../../utils/roleNormalizer";
import { startQuickCreate, consumeQuickCreateResume } from "../../utils/quickCreateNav";
import { NO_DATA_LABEL, formatSiteLabel } from "../../utils/metricFormat";
import { getSkuCategoryLabel, formatSkuUom } from "../../utils/skuCategory";

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
      <span style={{ color: "#B27E33", fontSize: "10px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>{eyebrow}</span>
      <h2 style={{ margin: 0, color: "var(--text-primary)", fontSize: "16px", fontWeight: 800 }}>{title}</h2>
      {description && <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{description}</span>}
    </div>
  );
}

export function AdminDashboard() {
  const { users = [], roles = [], invitations = [], activityLogs = [], setRoles, items = [], dataHealthStats = {}, addUser } = useAdmin() || {};
  const { skus: masterSkus = [], plants = [], setPlants, departments = [], setDepartments } = useMasterData() || {};
  const displaySkus = masterSkus.length > 0 ? masterSkus : items;
  const { currentRole, role: authRole } = useRole() || {};
  const { addToast } = useApp() || { addToast: () => {} };
  const navigate = useNavigate();
  const location = useLocation();
  const canManageAdminResources = isAdminRole(currentRole || authRole);

  const companyName = (currentRole?.user?.companyName && currentRole?.user?.companyName !== "PlanForge")
    ? currentRole.user.companyName
    : localStorage.getItem("maintenx_tenant_name") || "";

  const [loading, setLoading] = useState(false);
  const [isProvisionModalOpen, setIsProvisionModalOpen] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [liveMetrics, setLiveMetrics] = useState(null);
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [loadError, setLoadError] = useState("");

  const availableRoles = React.useMemo(() => {
    return (roles || [])
      .filter((r) => r.code !== "master_admin" && r.name !== "Master Admin")
      .map((r) => ({ ...r, name: normalizeRoleDisplayName(r.code, r.name) }));
  }, [roles]);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    roleId: "",
    role: "Maintenance",
    departmentId: "",
    department: "",
    plantId: "",
    status: "Active"
  });

  const loadDashboardMetrics = React.useCallback(() => {
    setLoading(true);
    setLoadError("");
    adminService.getDashboard().then((res) => {
      if (res && res.metrics) {
        setLiveMetrics(res.metrics);
        setLoadError("");
      } else {
        setLiveMetrics(null);
        setLoadError("Live administration metrics could not be loaded.");
      }
    }).catch((err) => {
      console.warn("Live metrics fetch error:", err);
      setLiveMetrics(null);
      setLoadError(err?.message || "Live administration metrics could not be loaded.");
    }).finally(() => {
      setLoading(false);
    });
  }, []);

  // Fetch Live Metrics & Organization Data on Mount + resume Quick-Create state if returning
  React.useEffect(() => {
    let isMounted = true;
    setLoading(true);
    adminService.getDashboard().then((res) => {
      if (isMounted) {
        if (res && res.metrics) {
          setLiveMetrics(res.metrics);
          setLoadError("");
        } else {
          setLiveMetrics(null);
          setLoadError("Live administration metrics could not be loaded.");
        }
      }
    }).catch((err) => {
      console.warn("Live metrics fetch error:", err);
      if (isMounted) {
        setLiveMetrics(null);
        setLoadError(err?.message || "Live administration metrics could not be loaded.");
      }
    }).finally(() => {
      if (isMounted) setLoading(false);
    });

    Promise.allSettled([
      masterDataService.getPlants(),
      masterDataService.getDepartments(),
      adminService.getRoles(),
    ]).then(([pRes, dRes, rRes]) => {
      if (!isMounted) return;
      if (pRes.status === "fulfilled") {
        const pList = pRes.value?.data !== undefined ? pRes.value.data : pRes.value;
        if (Array.isArray(pList) && typeof setPlants === "function") setPlants(pList);
      }
      if (dRes.status === "fulfilled") {
        const dList = dRes.value?.data?.data || dRes.value?.data || dRes.value;
        if (Array.isArray(dList) && typeof setDepartments === "function") setDepartments(dList);
      }
      if (rRes.status === "fulfilled" && Array.isArray(rRes.value) && typeof setRoles === "function") {
        setRoles(rRes.value.filter((r) => r.code !== "master_admin" && r.name !== "Master Admin"));
      }
    });

    const resume = consumeQuickCreateResume(location.pathname);
    if (resume) {
      const restored = { ...(resume.draft || {}) };
      if (resume.result) {
        if (resume.targetField === "plantId" && resume.result.id) restored.plantId = resume.result.id;
        if (resume.targetField === "departmentId") {
          restored.departmentId = resume.result.id || "";
          restored.department = resume.result.name || "";
        }
        if (resume.targetField === "roleId") {
          restored.roleId = resume.result.id || "";
          restored.role = resume.result.name || "";
        }
      }
      setFormData((prev) => ({ ...prev, ...restored }));
      setIsProvisionModalOpen(true);
    }
    return () => { isMounted = false; };
  }, []);

  const pendingApprovals = invitations.filter((invite) => invite.status === "Pending" || invite.status === "Pending Invite").length;
  const activeRolesCount = liveMetrics?.rolesCount != null ? liveMetrics.rolesCount : availableRoles.length;
  const activeUsersCount = liveMetrics?.activeUsers != null
    ? liveMetrics.activeUsers
    : users.filter((user) => user.status === "Active").length;

  const handleProvisionSubmit = async (e) => {
    e.preventDefault();
    if (isProvisioning) return;
    if (!formData.name.trim() || !formData.email.trim()) {
      addToast("Please provide both Full Name and Email Address.", "warning");
      return;
    }
    const trimmedPassword = (formData.password || "").trim();
    if (formData.status !== "Pending Invite" && trimmedPassword.length < 6) {
      addToast("Please enter a Security Password (min. 6 characters) or set Initial Status to Pending Invite.", "warning");
      return;
    }

    setIsProvisioning(true);
    try {
      const selectedPlant = plants.find((p) => p.id === formData.plantId) || plants[0];
      const matchedDept = departments.find((d) => (formData.departmentId && d.id === formData.departmentId) || d.name === formData.department);
      const matchedRole = availableRoles.find((r) => (formData.roleId && r.id === formData.roleId) || r.name === formData.role);
      await addUser({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: trimmedPassword || undefined,
        roleId: matchedRole?.id || formData.roleId || undefined,
        role: matchedRole?.name || formData.role,
        departmentId: matchedDept?.id || formData.departmentId || undefined,
        department: matchedDept?.name || formData.department || undefined,
        plantId: selectedPlant?.id || undefined,
        plant: selectedPlant ? selectedPlant.name.split(" - ")[0] : undefined,
        status: formData.status || "Active",
      });
      addToast(`New user ${formData.name} (${formData.role}) successfully provisioned into PostgreSQL Database!`, "success");
      setIsProvisionModalOpen(false);
      setFormData({
        name: "",
        email: "",
        password: "",
        roleId: availableRoles[0]?.id || "",
        role: availableRoles[0]?.name || "Maintenance",
        departmentId: "",
        department: "",
        plantId: plants[0]?.id || "",
        status: "Active"
      });
    } catch (err) {
      addToast(`Error provisioning user: ${err.message}`, "error");
    } finally {
      setIsProvisioning(false);
    }
  };

  return (
    <div className="admin-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", minWidth: 0 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div style={{ minWidth: "240px", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <div style={{ color: "#B27E33", fontSize: "11px", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "5px" }}>System administration</div>
            <h1 style={{ fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 850, color: "var(--text-primary)", letterSpacing: "-0.5px", lineHeight: 1.15, margin: 0 }}>
              Administration Overview
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => setIsProvisionModalOpen(true)}
            style={{ fontSize: "12px", padding: "7px 12px" }}
          >
            + Add User
          </Button>
        </div>
      </div>

      {loadError && (
        <div role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "10px 14px", borderRadius: "10px", backgroundColor: "rgba(220, 38, 38, 0.08)", color: "#991B1B", border: "1px solid rgba(220, 38, 38, 0.25)", fontSize: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><AlertTriangle size={15} /><span>{loadError}</span></div>
          <Button variant="secondary" size="sm" onClick={loadDashboardMetrics}>Retry</Button>
        </div>
      )}

      {/* Core administration KPI cards */}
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
        {/* 1. Total Users */}
        <StatCard
          title="Users"
          value={liveMetrics?.totalUsers != null ? liveMetrics.totalUsers.toString() : users.length.toString()}
          unit={`${activeUsersCount} active`}
          icon={Users}
          colorVariant="cyan"
          onClick={() => navigate("/users")}
        />

        <StatCard
          title="Roles & access"
          value={activeRolesCount}
          unit="Configured roles"
          icon={ShieldCheck}
          colorVariant="cyan"
          onClick={() => navigate("/roles")}
        />

        {/* 2. Master Data — Active vs Inactive SKUs */}
        <StatCard
          title="Active Items"
          value={
            loadError
              ? "Error"
              : liveMetrics?.activeSkusCount != null
                ? String(liveMetrics.activeSkusCount)
                : liveMetrics?.skusCount != null
                  ? String(liveMetrics.skusCount)
                  : NO_DATA_LABEL
          }
          unit={
            loadError
              ? "Request failed"
              : liveMetrics?.inactiveSkusCount != null
                ? `${liveMetrics.inactiveSkusCount} Inactive`
                : "Active Items"
          }
          icon={Database}
          colorVariant={loadError ? "rose" : "amber"}
          onClick={() => navigate("/master-data/items")}
        />

        {/* 2b. Inactive Items */}
        <StatCard
          title="Inactive Items"
          value={
            loadError
              ? "Error"
              : liveMetrics?.inactiveSkusCount != null
                ? String(liveMetrics.inactiveSkusCount)
                : NO_DATA_LABEL
          }
          unit={loadError ? "Request failed" : "Disabled SKUs"}
          icon={Database}
          colorVariant={loadError ? "rose" : "slate"}
          onClick={() => navigate("/master-data/items")}
        />

        {/* 3. Plants & Production Lines */}
        <StatCard
          title="Plants & Lines"
          value={
            loadError
              ? "Error"
              : liveMetrics?.sitesCount != null
                ? `${liveMetrics.sitesCount} Sites`
                : NO_DATA_LABEL
          }
          unit={
            loadError
              ? "Request failed"
              : liveMetrics?.linesCount != null
                ? `${liveMetrics.linesCount} Active Lines`
                : NO_DATA_LABEL
          }
          icon={Building2}
          colorVariant={loadError ? "rose" : "emerald"}
          onClick={() => navigate("/organization/plants")}
        />

        <StatCard
          title="Pending approvals"
          value={pendingApprovals}
          unit="User invitations"
          icon={Clock}
          colorVariant={pendingApprovals > 0 ? "amber" : "emerald"}
          onClick={() => navigate("/users")}
        />

        <StatCard
          title="System activity"
          value={activityLogs.length}
          unit="Recent log entries"
          icon={Activity}
          colorVariant="amber"
          onClick={() => navigate("/audit-logs")}
        />
      </div>

      {/* Needs Your Action */}
      <Card style={{ padding: "16px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          if (pendingApprovals > 0) {
            actions.push({ label: `${pendingApprovals} pending user invitation(s)`, path: "/users" });
          }
          if (!loadError && liveMetrics?.linesCount === 0) {
            actions.push({ label: "Configure production lines for your plant", path: "/organization/lines" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No pending administration actions right now.</div>;
          }
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {actions.map((a, idx) => (
                <div
                  key={idx}
                  onClick={() => navigate(a.path)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "8px", backgroundColor: "#FAF8F5", border: "1px solid var(--border-subtle)", cursor: "pointer", fontSize: "13px", fontWeight: 600, color: "var(--text-primary)" , flexWrap: "wrap", gap: "10px" }}
                >
                  <span>{a.label}</span>
                  <span style={{ fontSize: "12px", color: "#B27E33", fontWeight: 700 }}>Open →</span>
                </div>
              ))}
            </div>
          );
        })()}
      </Card>

      <SectionHeading eyebrow="Administration workspace" title="Management areas" description="Frequently used administration actions grouped by responsibility." />
      {/* Main Grid: Master data catalog */}
      <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "20px", width: "100%", minWidth: 0 }}>
        {/* Master SKUs List */}
        <Card style={{ padding: "18px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)" }}>
              Master data catalog ({displaySkus.length})
            </h3>
            <button
              onClick={() => navigate("/master-data/items")}
              style={{ fontSize: "11px", fontWeight: 700, color: "#8C5B23", background: "transparent", border: "none", cursor: "pointer" }}
            >
              View All →
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "220px", overflowY: "auto" }}>
            {displaySkus.length === 0 ? (
              <div style={{ padding: "24px", textAlign: "center", fontSize: "12px", color: "var(--text-muted)" }}>
                No SKUs found in database.
              </div>
            ) : (
              displaySkus.slice(0, 5).map((sku) => (
                <div
                  key={sku.id || sku.skuCode}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    backgroundColor: "var(--bg-card-subtle)",
                    border: "1px solid var(--border-subtle)"
                  }}
                >
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                      {sku.name}
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                      {sku.skuCode || sku.code} • {getSkuCategoryLabel(sku)}
                    </div>
                  </div>
                  <Badge variant="emerald">{formatSkuUom(sku.uom) || "Units"}</Badge>
                </div>
              ))
            )}
          </div>
        </Card>

      </div>

      {/* PROVISION USER MODAL */}
      {isProvisionModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsProvisionModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: "520px", margin: "16px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)", backgroundColor: "var(--bg-card-subtle)" , flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
                Add User
              </h2>
              <button onClick={() => setIsProvisionModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleProvisionSubmit} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="form-label">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Jordan Miller"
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Role Assignment *</label>
                    <QuickCreateButton
                      label="+ Add Role"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_user_dashboard",
                          targetField: "roleId",
                          draft: formData,
                          targetRoute: "/roles",
                        })
                      }
                    />
                  </div>
                  <select
                    className="form-select"
                    value={formData.roleId || formData.role}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = availableRoles.find((r) => r.id === val || r.name === val);
                      setFormData({ ...formData, roleId: matched?.id || "", role: matched?.name || val });
                    }}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {availableRoles.length > 0 ? (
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
                          modalKey: "add_user_dashboard",
                          targetField: "plantId",
                          draft: formData,
                          targetRoute: "/organization/plants",
                        })
                      }
                    />
                  </div>
                  <select
                    className="form-select"
                    value={formData.plantId || plants[0]?.id || ""}
                    onChange={(e) => setFormData({ ...formData, plantId: e.target.value })}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {plants.length === 0 ? (
                      <option value="">-- Add a Plant first --</option>
                    ) : (
                      plants.map((p) => (
                        <option key={p.id} value={p.id}>{formatSiteLabel(p.name, p.code)}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "12px" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" , flexWrap: "wrap", gap: "10px" }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Department</label>
                    <QuickCreateButton
                      label="+ Add Department"
                      allowed={canManageAdminResources}
                      onClick={() =>
                        startQuickCreate(navigate, {
                          returnTo: location.pathname,
                          modalKey: "add_user_dashboard",
                          targetField: "departmentId",
                          draft: formData,
                          targetRoute: "/organization/departments",
                        })
                      }
                    />
                  </div>
                  <select
                    className="form-select"
                    value={formData.departmentId || formData.department || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = departments.find((d) => String(d.id || d.name) === val || d.name === val);
                      setFormData({ ...formData, departmentId: matched?.id || "", department: matched?.name || val });
                    }}
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <option value="">-- Select Department --</option>
                    {departments.map((d) => (
                      <option key={d.id || d.name} value={d.id || d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Initial Status</label>
                  <select
                    className="form-select"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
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

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px", borderTop: "1px solid var(--border-subtle)", paddingTop: "14px" }}>
                <Button variant="secondary" onClick={() => setIsProvisionModalOpen(false)} disabled={isProvisioning}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={isProvisioning}>
                  {isProvisioning ? "Provisioning..." : "Provision User"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
