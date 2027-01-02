import React, { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Building2,
  Database,
  Cpu,
  HeartPulse,
  Lock,
  Sliders,
  FileText,
  UploadCloud,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  Flame,
  ShieldAlert,
  KeyRound,
  UserCheck,
  Server,
  Layers,
  Activity,
  Gauge,
  LineChart,
  BrainCircuit,
  AlertTriangle,
  Wrench,
  Factory,
  CalendarRange,
  Package,
  Boxes,
  DollarSign,
  SearchCode,
  ShoppingBag,
  Smartphone,
  Clock,
  Settings,
  Briefcase,
  Bell,
  User,
  Zap,
  AlertOctagon,
  FileCheck,
  Send,
  CheckSquare,
  ArrowDown,
  Trash2,
  TrendingUp,
  CheckCircle,
  RefreshCw,
  X,
  Truck,
  LogOut,
  FlaskConical,
  CreditCard,
  UserCog,
  Tag,
  Banknote,
  Headset,
  Award,
  BookOpen,
  Globe,
  Shuffle
} from "lucide-react";
import { getNavigationSection, NAVIGATION_SECTIONS, TAB_GROUPS, useRole } from "../../context/RoleContext";
import { useApp } from "../../context/AppContext";
import { useCMMS } from "../../context/CMMSContext";
import { useExceptions } from "../../context/ExceptionContext";
import { useMasterData } from "../../context/MasterDataContext";
import { normalizeRoleDisplayName } from "../../utils/roleNormalizer";

const iconMap = {
  LayoutDashboard,
  Gauge,
  LineChart,
  BrainCircuit,
  AlertTriangle,
  Wrench,
  Factory,
  CalendarRange,
  ShieldCheck,
  Package,
  Boxes,
  DollarSign,
  SearchCode,
  Users,
  ShoppingBag,
  FileText,
  FileSpreadsheet,
  Smartphone,
  Cpu,
  ShieldAlert,
  Clock,
  Layers,
  Settings,
  Briefcase,
  Bell,
  User,
  Zap,
  AlertOctagon,
  FileCheck,
  Send,
  CheckSquare,
  ArrowDown,
  Trash2,
  TrendingUp,
  CheckCircle,
  RefreshCw,
  X,
  Truck,
  Building2,
  Database,
  HeartPulse,
  Lock,
  Sliders,
  UploadCloud,
  Flame,
  KeyRound,
  UserCheck,
  Server,
  Activity,
  FlaskConical,
  CreditCard,
  UserCog,
  Tag,
  Banknote,
  Headset,
  Award,
  BookOpen,
  Globe,
  Shuffle
};

export function getGroupOrItemModule(item) {
  if (!item) return null;
  if (item.module) return item.module;
  const target = `${item.group || ""} ${item.label || ""} ${item.path || ""}`.toLowerCase();

  // Plan module
  if (
    target.includes("demand") ||
    target.includes("forecast") ||
    target.includes("mrp") ||
    target.includes("aps") ||
    target.includes("scheduler") ||
    target.includes("/planner")
  ) {
    return "plan";
  }

  // Verify / Quality module
  if (
    target.includes("quality") ||
    target.includes("sanitation") ||
    target.includes("pre-op") ||
    target.includes("ccp") ||
    target.includes("qa release") ||
    target.includes("disposition") ||
    target.includes("hold") ||
    target.includes("/quality")
  ) {
    return "verify";
  }

  // Maintain / CMMS module
  if (
    target.includes("maintain") ||
    target.includes("cmms") ||
    target.includes("work order") ||
    target.includes("breakdown") ||
    target.includes("calibration") ||
    target.includes("troubleshoot") ||
    target.includes("/maintenance")
  ) {
    return "maintain";
  }

  // Move / Warehouse module
  if (
    target.includes("move") ||
    target.includes("warehouse") ||
    target.includes("inventory") ||
    target.includes("purchasing") ||
    target.includes("receiving") ||
    target.includes("picking") ||
    target.includes("shipping") ||
    target.includes("stock") ||
    target.includes("/warehouse")
  ) {
    return "move";
  }

  // People / Workforce module
  if (
    target.includes("people") ||
    target.includes("labour") ||
    target.includes("workforce") ||
    target.includes("staffing")
  ) {
    return "people";
  }

  // Improve / CI module
  if (
    target.includes("improve") ||
    target.includes("kaizen") ||
    target.includes("rca") ||
    target.includes("capa") ||
    target.includes("ci project") ||
    target.includes("loss analysis") ||
    target.includes("/ci")
  ) {
    return "improve";
  }

  // Intelligence module
  if (
    target.includes("intelligence") ||
    target.includes("executive") ||
    target.includes("enterprise") ||
    target.includes("financial") ||
    target.includes("/executive") ||
    target.includes("/command-center")
  ) {
    return "intelligence";
  }

  // Produce module
  if (
    target.includes("production") ||
    target.includes("produce") ||
    target.includes("linelead") ||
    target.includes("operator") ||
    target.includes("recovery") ||
    target.includes("shift") ||
    target.includes("my-jobs") ||
    target.includes("work-instructions")
  ) {
    return "produce";
  }

  return null;
}

export function Sidebar() {
  const navigate = useNavigate();
  const { currentRole, logout, NAVIGATION_CONFIG, isModuleEnabled, setRoleById, ROLES } = useRole();
  const { sidebarCollapsed, setSidebarCollapsed, mobileMenuOpen, setMobileMenuOpen, addToast } = useApp();
  const location = useLocation();
  const isCollapsed = sidebarCollapsed && !mobileMenuOpen;

  React.useEffect(() => {
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  }, [location.pathname]);

  React.useEffect(() => {
    if (mobileMenuOpen && window.innerWidth <= 1024) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
    document.body.style.overflow = "";
  }, [mobileMenuOpen]);

  const cmmsContext = useCMMS();
  const { workOrders = [] } = cmmsContext || {};

  const masterDataContext = useMasterData();
  const { skus = [], boms = [], lines = [], assets: masterAssets = [], employees = [], qualitySpecs = [] } = masterDataContext || {};

  const exceptionContext = useExceptions();
  const { exceptions = [] } = exceptionContext || {};

  const activeWOCount = workOrders.filter((w) => w.status === "In Progress" || w.status === "Open").length;
  const openP1Count = exceptions.filter((e) => e.severity === "P1" || e.priority === "P1").length;

  // Collapsible sub-navigation groups
  const [openGroups, setOpenGroups] = useState({
    users: true,
    roles: true,
    org: true,
    productSetup: true,
    lineQualityMachines: true,
    masterData: true,
    "Master Data": true,
    integrations: true,
    dataHealth: true,
    Production: true,
    Planning: true,
    Inventory: true,
    Quality: true,
    CMMS: true,
    MAINTAIN: true,
    Maintain: true,
    Dashboards: true,
    Settings: true,
    Analytics: true,
    Demand: true,
    Forecast: true,
    MRP: true,
    APS: true,
    Receiving: true,
    Locations: true,
    Operations: true,
    Picking: true,
    Shipping: true,
    Sanitation: true,
    "Quality Checks": true,
    "Quality Events": true,
    "Batch Quality": true,
    "QA Release": true,
    Disposition: true,
    "RCA 2.0": true,
    CAPA: true,
    "Loss Analysis": true,
    "CI Projects": true,
    "Enterprise Performance": true,
    "Financial Intelligence": true,
    "Business Performance": true,
    "Risk & Opportunity": true,
    AI: true
  });

  const toggleGroup = (groupKey) => {
    if (sidebarCollapsed) setSidebarCollapsed(false);
    setOpenGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const isGroupActive = (paths) =>
    paths.some((p) => {
      if (location.pathname === p) return true;
      if (p && p !== "/" && p !== "/command-center" && p !== "/dashboard") {
        return location.pathname.startsWith(p.endsWith("/") ? p : p + "/");
      }
      return false;
    });

  // Auto-expand group when a child route is active
  React.useEffect(() => {
    const config = NAVIGATION_CONFIG[currentRole?.id] || [];
    config.forEach((item) => {
      if (item.group && item.items) {
        const groupPaths = item.items.map((i) => i.path);
        const active = groupPaths.some((p) => {
          if (location.pathname === p) return true;
          if (p && p !== "/" && p !== "/command-center" && p !== "/dashboard") {
            return location.pathname.startsWith(p.endsWith("/") ? p : p + "/");
          }
          return false;
        });
        if (active) {
          setOpenGroups((prev) => {
            if (prev[item.group]) return prev;
            return { ...prev, [item.group]: true };
          });
        }
      }
    });
  }, [location.pathname, currentRole?.id, NAVIGATION_CONFIG]);

  const isNavItemActive = (item, routerIsActive) => {
    if (routerIsActive) return true;
    const roleGroups = TAB_GROUPS[currentRole?.id] || [];
    const matchedGroup = roleGroups.find((g) => g.tabs.some((t) => t.path === item.path));
    if (
      matchedGroup &&
      matchedGroup.tabs.some(
        (t) => location.pathname === t.path || location.pathname.startsWith(t.path + "/")
      )
    ) {
      return true;
    }
    if (
      Array.isArray(item.activePrefixes) &&
      item.activePrefixes.some(
        (p) => location.pathname === p || location.pathname.startsWith(p + "/")
      )
    ) {
      return true;
    }
    return false;
  };

  const navItemStyle = ({ isActive }) => ({
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 14px",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: isActive ? 800 : 500,
    color: isActive ? "#1A0F02" : "var(--text-secondary)",
    background: isActive ? "linear-gradient(180deg, #C99649 0%, #B17E32 100%)" : "transparent",
    boxShadow: isActive ? "0 4px 14px rgba(177, 126, 50, 0.35)" : "none",
    border: isActive ? "1px solid #DFAC5E" : "1px solid transparent",
    textDecoration: "none",
    transition: "all 0.15s ease",
    whiteSpace: "nowrap",
    position: "relative"
  });

  const subNavItemStyle = ({ isActive }) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "8px 12px 8px 24px",
    borderRadius: "8px",
    fontSize: "12px",
    fontWeight: isActive ? 800 : 500,
    color: isActive ? "#1A0F02" : "var(--text-secondary)",
    background: isActive ? "linear-gradient(180deg, #C99649 0%, #B17E32 100%)" : "transparent",
    boxShadow: isActive ? "0 3px 10px rgba(177, 126, 50, 0.3)" : "none",
    border: isActive ? "1px solid #DFAC5E" : "1px solid transparent",
    textDecoration: "none",
    transition: "all 0.15s ease",
    whiteSpace: "nowrap"
  });

  const groupHeaderStyle = (active) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    padding: "8px 14px",
    borderRadius: "10px",
    border: "none",
    background: "transparent",
    fontSize: "13px",
    fontWeight: active ? 700 : 600,
    color: active ? "#2B1D11" : "var(--text-secondary)",
    backgroundColor: active ? "rgba(200, 149, 71, 0.12)" : "transparent",
    borderLeft: active ? "3px solid #C99649" : "3px solid transparent",
    cursor: "pointer",
    userSelect: "none",
    transition: "all 0.15s ease",
    whiteSpace: "nowrap",
    textAlign: "left",
    fontFamily: "inherit"
  });

  const renderBadge = (label) => {
    if (!label || typeof label !== "string") return null;
    if ((label === "Escalations" || label === "Exception Tower") && openP1Count > 0) {
      return (
        <span style={{ fontSize: "10px", backgroundColor: "#EF4444", color: "#FFFFFF", padding: "1px 6px", borderRadius: "10px", fontWeight: 700 }}>
          {openP1Count} P1
        </span>
      );
    }
    if (label === "Assets Registry" || label === "Asset Register") {
      return (
        <span style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 600 }}>
          {masterAssets.length || 24}
        </span>
      );
    }
    if (label.includes("SKU")) {
      return (
        <span style={{ fontSize: "10px", backgroundColor: "rgba(2, 132, 199, 0.12)", color: "#0284C7", padding: "1px 6px", borderRadius: "10px", fontWeight: 700 }}>
          {skus.length}
        </span>
      );
    }
    if (label.includes("BOM")) {
      return (
        <span style={{ fontSize: "10px", backgroundColor: "rgba(5, 150, 105, 0.12)", color: "#059669", padding: "1px 6px", borderRadius: "10px", fontWeight: 700 }}>
          {boms.length}
        </span>
      );
    }
    if (label.includes("Line")) {
      return (
        <span style={{ fontSize: "10px", backgroundColor: "rgba(139, 92, 246, 0.12)", color: "#8B5CF6", padding: "1px 6px", borderRadius: "10px", fontWeight: 700 }}>
          {lines.length}
        </span>
      );
    }
    if (label.includes("Staff") || label.includes("Skill")) {
      return (
        <span style={{ fontSize: "10px", backgroundColor: "rgba(200, 149, 71, 0.15)", color: "#8C5B23", padding: "1px 6px", borderRadius: "10px", fontWeight: 700 }}>
          {employees.length}
        </span>
      );
    }
    if (label.includes("QA Spec") || label.includes("Quality Spec")) {
      return (
        <span style={{ fontSize: "10px", backgroundColor: "rgba(5, 150, 105, 0.12)", color: "#059669", padding: "1px 6px", borderRadius: "10px", fontWeight: 700 }}>
          {qualitySpecs.length}
        </span>
      );
    }
    return null;
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="mobile-backdrop-overlay"
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          style={{
            position: "fixed",
            top: "calc(var(--header-height) + var(--safe-top))",
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(43, 29, 17, 0.45)",
            backdropFilter: "blur(4px)",
            zIndex: 990
          }}
        />
      )}

      <aside
        className={`app-sidebar ${mobileMenuOpen ? "mobile-open" : ""} ${isCollapsed ? "collapsed" : ""}`}
        style={{
          overflow: "hidden"
        }}
      >
        {/* TOP BRAND HEADER */}
        <div className="sidebar-scroll-area" style={{ flex: 1, minHeight: 0, overflowY: "scroll", overflowX: "hidden", scrollbarGutter: "stable" }}>
          {/* Header block (logo/collapse button) removed to save space */}

          {/* DYNAMIC NAVIGATION MENU ACCORDING TO ROLE */}
          <nav
            aria-label="Primary navigation"
            style={{
              padding: "12px 10px",
              display: "flex",
              flexDirection: "column",
              gap: "4px"
            }}
          >
            {/* Retain the legacy administrator markup as an unreachable fallback; the active admin UI uses NAVIGATION_CONFIG below. */}
            {currentRole?.id === "admin_legacy" ? (
              <>
                {/* 1. Dashboard */}
                <NavLink to="/dashboard" end style={navItemStyle} title="Dashboard">
                  <LayoutDashboard size={18} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span>1. Dashboard</span>}
                </NavLink>

                {/* 2. User Management */}
                <div>
                  <div
                    onClick={() => toggleGroup("users")}
                    style={groupHeaderStyle(isGroupActive(["/users"]))}
                    title="User Management"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <Users size={18} color="#B27E33" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>2. User Management</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.users ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.users && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/users" end style={subNavItemStyle}>
                        <span>Users</span>
                      </NavLink>
                      <NavLink to="/users/invitations" end style={subNavItemStyle}>
                        <span>User Invitations</span>
                      </NavLink>
                      <NavLink to="/users/status" end style={subNavItemStyle}>
                        <span>User Status</span>
                      </NavLink>
                      <NavLink to="/users/activity" end style={subNavItemStyle}>
                        <span>User Activity</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 3. Roles & Permissions */}
                <div>
                  <div
                    onClick={() => toggleGroup("roles")}
                    style={groupHeaderStyle(isGroupActive(["/roles"]))}
                    title="Roles & Permissions"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <ShieldCheck size={18} color="#10B981" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>3. Roles & Permissions</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.roles ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.roles && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/roles" end style={subNavItemStyle}>
                        <span>Roles</span>
                      </NavLink>
                      <NavLink to="/roles/permissions" end style={subNavItemStyle}>
                        <span>Permissions</span>
                      </NavLink>
                      <NavLink to="/roles/mapping" end style={subNavItemStyle}>
                        <span>Role Mapping</span>
                      </NavLink>
                      <NavLink to="/roles/approval-permissions" end style={subNavItemStyle}>
                        <span>Approval Permissions</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 4. Organization */}
                <div>
                  <div
                    onClick={() => toggleGroup("org")}
                    style={groupHeaderStyle(isGroupActive(["/organization"]))}
                    title="Organization"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <Building2 size={18} color="#C89547" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>4. Organization</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.org ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.org && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/organization/companies" end style={subNavItemStyle}>
                        <span>Companies</span>
                      </NavLink>
                      <NavLink to="/organization/plants" end style={subNavItemStyle}>
                        <span>Plants</span>
                      </NavLink>
                      <NavLink to="/organization/departments" end style={subNavItemStyle}>
                        <span>Departments</span>
                      </NavLink>
                      <NavLink to="/organization/lines" end style={subNavItemStyle}>
                        <span>Lines</span>
                      </NavLink>
                      <NavLink to="/organization/work-centers" end style={subNavItemStyle}>
                        <span>Work Centers</span>
                      </NavLink>
                      <NavLink to="/organization/shifts" end style={subNavItemStyle}>
                        <span>Shifts</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 5. Product Setup */}
                <div>
                  <div
                    onClick={() => toggleGroup("productSetup")}
                    style={groupHeaderStyle(isGroupActive(["/master-data/items", "/master-data/product-families", "/master-data/uom", "/master-data/packaging", "/master-data/bom", "/master-data/routings"]))}
                    title="Product Setup"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <Layers size={18} color="#8B5CF6" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>5. Product Setup</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.productSetup ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.productSetup && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/master-data/items" end style={subNavItemStyle}>
                        <span>Products & Materials</span>
                      </NavLink>
                      <NavLink to="/master-data/product-families" end style={subNavItemStyle}>
                        <span>Product Groups</span>
                      </NavLink>
                      <NavLink to="/master-data/uom" end style={subNavItemStyle}>
                        <span>Units (Kg, Pcs)</span>
                      </NavLink>
                      <NavLink to="/master-data/packaging" end style={subNavItemStyle}>
                        <span>Packaging</span>
                      </NavLink>
                      <NavLink to="/master-data/bom" end style={subNavItemStyle}>
                        <span>Product Recipes (BOM)</span>
                      </NavLink>
                      <NavLink to="/master-data/routings" end style={subNavItemStyle}>
                        <span>Production Steps</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 6. Line, Quality & Machines */}
                <div>
                  <div
                    onClick={() => toggleGroup("lineQualityMachines")}
                    style={groupHeaderStyle(isGroupActive(["/master-data/operations", "/master-data/work-centers", "/master-data/line-targets", "/master-data/changeover-matrix", "/master-data/sanitation-allergens", "/master-data/skills", "/master-data/quality-specs", "/master-data/ccp-limits", "/master-data/machine-capability"]))}
                    title="Line, Quality & Machines"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <Wrench size={18} color="#D97706" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>6. Line, Quality & Machines</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.lineQualityMachines ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.lineQualityMachines && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/master-data/operations" end style={subNavItemStyle}>
                        <span>Operations</span>
                      </NavLink>
                      <NavLink to="/master-data/work-centers" end style={subNavItemStyle}>
                        <span>Work Centers</span>
                      </NavLink>
                      <NavLink to="/master-data/line-targets" end style={subNavItemStyle}>
                        <span>Line Targets</span>
                      </NavLink>
                      <NavLink to="/master-data/changeover-matrix" end style={subNavItemStyle}>
                        <span>Setup & Cleaning Time</span>
                      </NavLink>
                      <NavLink to="/master-data/sanitation-allergens" end style={subNavItemStyle}>
                        <span>Cleaning & Allergens</span>
                      </NavLink>
                      <NavLink to="/master-data/skills" end style={subNavItemStyle}>
                        <span>Skills / Qualifications</span>
                      </NavLink>
                      <NavLink to="/master-data/quality-specs" end style={subNavItemStyle}>
                        <span>Quality Checks</span>
                      </NavLink>
                      <NavLink to="/master-data/ccp-limits" end style={subNavItemStyle}>
                        <span>Food Safety Limits</span>
                      </NavLink>
                      <NavLink to="/master-data/machine-capability" end style={subNavItemStyle}>
                        <span>Machines & Assets</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 7. Integrations */}
                <div>
                  <div
                    onClick={() => toggleGroup("integrations")}
                    style={groupHeaderStyle(isGroupActive(["/integrations"]))}
                    title="Integrations"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <Cpu size={18} color="#0284C7" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>7. Integrations</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.integrations ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.integrations && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/integrations/erp" end style={subNavItemStyle}>
                        <span>Accounting / ERP Sync</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 8. Data Check */}
                <div>
                  <div
                    onClick={() => toggleGroup("dataHealth")}
                    style={groupHeaderStyle(isGroupActive(["/data-health"]))}
                    title="Data Check"
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <HeartPulse size={18} color="#EF4444" style={{ flexShrink: 0 }} />
                      {!sidebarCollapsed && <span>8. Data Check</span>}
                    </div>
                    {!sidebarCollapsed && (
                      openGroups.dataHealth ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />
                    )}
                  </div>

                  {!sidebarCollapsed && openGroups.dataHealth && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                      <NavLink to="/data-health/missing-data" end style={subNavItemStyle}>
                        <span>Missing Info</span>
                      </NavLink>
                      <NavLink to="/data-health/duplicates" end style={subNavItemStyle}>
                        <span>Duplicate Records</span>
                      </NavLink>
                    </div>
                  )}
                </div>

                {/* 9. Security */}
                <NavLink to="/security" end style={navItemStyle} title="Security">
                  <Lock size={18} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span>9. Security</span>}
                </NavLink>

                {/* 10. Settings */}
                <NavLink to="/configuration" end style={navItemStyle} title="Settings">
                  <Sliders size={18} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span>10. Settings</span>}
                </NavLink>

                {/* 11. Activity History */}
                <NavLink to="/audit-logs" end style={navItemStyle} title="Activity History">
                  <FileText size={18} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span>11. Activity History</span>}
                </NavLink>

                {/* 12. Reports */}
                <NavLink to="/system-reports" end style={navItemStyle} title="Reports">
                  <FileSpreadsheet size={18} style={{ flexShrink: 0 }} />
                  {!sidebarCollapsed && <span>12. Reports</span>}
                </NavLink>

                {/* 13. Support & Helpdesk */}
                <NavLink to="/support" end style={navItemStyle} title="Support & Helpdesk">
                  <Headset size={18} style={{ flexShrink: 0 }} color="#0284C7" />
                  {!sidebarCollapsed && <span>13. Support</span>}
                </NavLink>
              </>
            ) : currentRole?.module && currentRole.module !== "admin" && typeof isModuleEnabled === "function" && isModuleEnabled(currentRole.module) === false ? (
              /* IF CURRENT ROLE MODULE IS LOCKED IN TENANT'S SUBSCRIPTION PLAN */
              <div
                style={{
                  padding: "20px 12px",
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  alignItems: "center",
                  backgroundColor: "rgba(200, 149, 71, 0.04)",
                  borderRadius: "12px",
                  border: "1px dashed rgba(200, 149, 71, 0.3)",
                  margin: "8px 4px"
                }}
              >
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "50%",
                    backgroundColor: "rgba(200, 149, 71, 0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#C89547"
                  }}
                >
                  <Lock size={20} />
                </div>
                <div>
                  <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>
                    Module Not In Plan
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", lineHeight: 1.4, marginTop: "4px" }}>
                    The <strong>{normalizeRoleDisplayName(currentRole?.user?.roleCode || currentRole?.id, currentRole?.label)}</strong> ({currentRole.module.toUpperCase()}) module is not included in your active subscription.
                  </div>
                </div>
                <div
                  style={{
                    fontSize: "10px",
                    color: "#8C5B23",
                    fontWeight: 700,
                    backgroundColor: "rgba(200, 149, 71, 0.12)",
                    padding: "4px 8px",
                    borderRadius: "6px"
                  }}
                >
                  Plan: {currentRole?.user?.tenant?.plan || currentRole?.user?.plan || "Plant Pilot"}
                </div>
                <button
                  onClick={() => {
                    if (logout) logout();
                    navigate("/login");
                  }}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#C89547",
                    color: "#FFFFFF",
                    border: "none",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(200, 149, 71, 0.25)"
                  }}
                >
                  Sign In with Another Account
                </button>
              </div>
            ) : (
              /* 2. OTHER ROLES: RENDER CONFIG DYNAMICALLY FILTERED BY SUBSCRIPTION PLAN */
              NAVIGATION_SECTIONS.map((section) => {
                const sectionItems = (NAVIGATION_CONFIG[currentRole?.id] || [])
                  .filter((item) => getNavigationSection(item) === section)
                  .filter((item) => {
                    if (currentRole?.id === "master_admin") return true;
                    const mod = getGroupOrItemModule(item);
                    return !(mod && typeof isModuleEnabled === "function" && isModuleEnabled(mod) === false);
                  });

                if (sectionItems.length === 0) return null;

                const sectionPaths = sectionItems.flatMap((item) => item.items ? item.items.map((child) => child.path) : [item.path]);
                const sectionActive = isGroupActive(sectionPaths);

                return (
                  <div key={section} style={{ marginBottom: "8px" }}>
                    {!isCollapsed && (
                      <div
                        style={{
                          padding: "10px 12px 5px",
                          color: sectionActive ? "#9A6A2A" : "var(--text-muted)",
                          fontSize: "10px",
                          fontWeight: 800,
                          letterSpacing: "0.11em",
                          textTransform: "uppercase"
                        }}
                      >
                        {section}
                      </div>
                    )}
                    {sectionItems.map((item, idx) => {
                      if (item.group) {
                        const visibleSubItems = item.items.filter((subItem) => {
                          if (currentRole?.id === "master_admin") return true;
                          const subMod = getGroupOrItemModule(subItem);
                          return !(subMod && typeof isModuleEnabled === "function" && isModuleEnabled(subMod) === false);
                        });

                        if (visibleSubItems.length === 0) return null;

                        const isGroupOpen = openGroups[item.group] ?? true;
                        const groupPaths = visibleSubItems.map((i) => i.path);
                        const active = isGroupActive(groupPaths);

                        return (
                          <div key={item.group || idx}>
                            <button
                              type="button"
                              aria-expanded={isGroupOpen}
                              onClick={() => toggleGroup(item.group)}
                              style={groupHeaderStyle(active)}
                              title={item.group}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                <Layers size={17} color={active ? "#B27E33" : "var(--text-secondary)"} aria-hidden="true" style={{ flexShrink: 0 }} />
                                {!isCollapsed && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{item.group}</span>}
                              </div>
                              {!isCollapsed && (
                                isGroupOpen ? <ChevronDown size={14} color="var(--text-muted)" aria-hidden="true" /> : <ChevronRight size={14} color="var(--text-muted)" aria-hidden="true" />
                              )}
                            </button>

                            {!isCollapsed && isGroupOpen && (
                              <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                                {visibleSubItems.map((subItem) => {
                                  const IconComp = iconMap[subItem.icon] || FileText;
                                  return (
                                    <NavLink key={subItem.path} to={subItem.path} end style={subNavItemStyle}>
                                      {({ isActive }) => (
                                        <>
                                          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                                            <IconComp size={14} color={isActive ? "#1A0F02" : "currentColor"} />
                                            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{subItem.label}</span>
                                          </div>
                                          {renderBadge(subItem.label)}
                                        </>
                                      )}
                                    </NavLink>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      }

                      const IconComp = iconMap[item.icon] || LayoutDashboard;
                      const isActiveCustom = isNavItemActive(
                        item,
                        location.pathname === item.path || (item.path !== "/" && location.pathname.startsWith(item.path + "/"))
                      );
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          end
                          aria-current={isActiveCustom ? "page" : undefined}
                          style={({ isActive }) => navItemStyle({ isActive: isNavItemActive(item, isActive) })}
                          title={item.label}
                        >
                          {({ isActive }) => {
                            const active = isNavItemActive(item, isActive);
                            return (
                              <>
                                <IconComp size={18} color={active ? "#1A0F02" : "currentColor"} style={{ flexShrink: 0 }} />
                                {!isCollapsed && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{item.label}</span>}
                                {!isCollapsed && renderBadge(item.label)}
                              </>
                            );
                          }}
                        </NavLink>
                      );
                    })}
                  </div>
                );
              })
            )}
          </nav>
        </div>

        {/* BOTTOM USER PROFILE CARD & ROLE IDENTIFIER */}
        <div
          style={{
            flexShrink: 0,
            borderTop: "1px solid var(--border-subtle)",
            backgroundColor: "var(--bg-card-subtle)",
            paddingBottom: "var(--safe-bottom)"
          }}
        >
          <div
            style={{
              padding: "12px",
              display: "flex",
              alignItems: "center",
              justifyContent: isCollapsed ? "center" : "space-between",
              gap: "8px"
            }}
          >
            {!isCollapsed ? (
              <button
                type="button"
                onClick={() => navigate(currentRole?.id === "maintenance" ? "/maintenance/profile" : "/profile")}
                style={{ display: "flex", alignItems: "center", gap: "10px", overflow: "hidden", cursor: "pointer", background: "transparent", border: "none", padding: 0, textAlign: "left", flex: 1, minWidth: 0, fontFamily: "inherit" }}
                title="View Profile & Credentials"
              >
                <div
                  style={{
                    width: "34px",
                    height: "34px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #E2B670 0%, #C89547 100%)",
                    color: "#261603",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "13px",
                    flexShrink: 0,
                    boxShadow: "0 2px 6px rgba(178, 126, 51, 0.25)"
                  }}
                >
                  {currentRole?.user?.avatar || currentRole?.label?.charAt(0) || "U"}
                </div>
                <div style={{ overflow: "hidden" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#2B1D11", whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                    {currentRole?.user?.name || [currentRole?.user?.firstName, currentRole?.user?.lastName].filter(Boolean).join(" ") || currentRole?.user?.email || currentRole?.label || "User"}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 600, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                    {normalizeRoleDisplayName(currentRole?.user?.roleCode || currentRole?.id, currentRole?.label)}
                  </div>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate(currentRole?.id === "maintenance" ? "/maintenance/profile" : "/profile")}
                aria-label={`View profile (${currentRole?.user?.name || "User"})`}
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #E2B670 0%, #C89547 100%)",
                  color: "#261603",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: "13px",
                  boxShadow: "0 2px 6px rgba(178, 126, 51, 0.25)",
                  cursor: "pointer",
                  border: "none"
                }}
                title={`${normalizeRoleDisplayName(currentRole?.user?.roleCode || currentRole?.id, currentRole?.label)} (${currentRole?.user?.name || "User"}) - View Profile`}
              >
                {currentRole?.user?.avatar || currentRole?.label?.charAt(0) || "U"}
              </button>
            )}

            {!isCollapsed && (
              <button
                type="button"
                aria-label="Logout"
                onClick={(e) => {
                  e.stopPropagation();
                  if (logout) logout();
                  addToast("Logged out successfully.", "info");
                  navigate("/login");
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                  padding: "6px",
                  borderRadius: "6px",
                  flexShrink: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}
                title="Logout Session"
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          {!isCollapsed && (
            <div style={{ padding: "0 16px 8px", fontSize: "10px", color: "var(--text-muted)", opacity: 0.75, fontFamily: "var(--font-mono)" }}>
              Build: {typeof __BUILD_COMMIT__ !== "undefined" ? String(__BUILD_COMMIT__).slice(0, 7) : "unknown"}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
