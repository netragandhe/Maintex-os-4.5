import React, { useState, useRef, useEffect, useCallback } from "react";
import { apiClient } from "../../services/apiClient";
import { CLIENT_BRANDING } from "../../config/branding";
import {
  Search,
  Plus,
  Bell,
  Menu,
  Flame,
  User,
  Settings,
  LogOut,
  RefreshCw,
  CheckCheck,
  AlertTriangle,
  CheckCircle,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Building2
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { useMasterData } from "../../context/MasterDataContext";
import { useCurrentPlantName } from "../../hooks/useCurrentPlantName";
import { normalizeRoleDisplayName } from "../../utils/roleNormalizer";


// ── Notification helpers ─────────────────────────────────────────────
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function severityToType(severity) {
  if (!severity) return "info";
  const s = severity.toUpperCase();
  if (s === "CRITICAL") return "warning";
  if (s === "WARNING") return "warning";
  if (s === "INFO") return "info";
  return "info";
}

export function Header() {

  const {
    setIsSearchOpen,
    setIsQuickActionOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    addToast
  } = useApp();

  const navigate = useNavigate();
  const { currentRole, logout } = useRole();
  const { company } = useMasterData();
  const siteName = (useCurrentPlantName() || "").trim();
  const companyName = (
    currentRole?.user?.tenant?.name ||
    (currentRole?.user?.companyName && currentRole.user.companyName !== CLIENT_BRANDING.companyName
      ? currentRole.user.companyName
      : "") ||
    (currentRole?.user?.company && currentRole.user.company !== CLIENT_BRANDING.companyName
      ? currentRole.user.company
      : "") ||
    company?.name ||
    ""
  ).trim();
  const companySiteLabel = companyName
    ? (siteName ? `${companyName} - ${siteName}` : companyName)
    : siteName;
  const roleDisplayLabel = normalizeRoleDisplayName(currentRole?.user?.roleCode || currentRole?.id, currentRole?.label);

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);

  // Fetch notifications from backend and normalise shape
  const fetchNotifications = useCallback(async () => {
    try {
      const raw = await apiClient.get("/notifications");
      const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
      setNotifications(list.map((n) => ({
        id: n.id,
        title: n.title,
        desc: n.message,
        time: n.createdAt ? timeAgo(n.createdAt) : "",
        type: severityToType(n.severity),
        unread: !n.isRead,
        linkUrl: n.linkUrl,
        category: n.category,
      })));
    } catch {
      // Silently ignore — keep previous state
    }
  }, []);

  // Initial fetch + 30-second polling
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const profileDropdownRef = useRef(null);
  const notificationsDropdownRef = useRef(null);
  const profileButtonRef = useRef(null);
  const notificationsButtonRef = useRef(null);

  // Close dropdowns when clicking outside or pressing Escape
  useEffect(() => {
    function handleClickOutside(e) {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
        setShowProfileMenu(false);
      }
      if (notificationsDropdownRef.current && !notificationsDropdownRef.current.contains(e.target)) {
        setShowNotificationsMenu(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        if (showNotificationsMenu) {
          setShowNotificationsMenu(false);
          notificationsButtonRef.current?.focus();
        }
        if (showProfileMenu) {
          setShowProfileMenu(false);
          profileButtonRef.current?.focus();
        }
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showNotificationsMenu, showProfileMenu]);

  const handleLogout = (e) => {
    if (e) {
      e.stopPropagation();
    }
    setShowProfileMenu(false);
    if (logout) logout();
    addToast("Logged out successfully.", "info");
    navigate("/login");
  };

  const markAllRead = async () => {
    // Optimistic update
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    addToast("All notifications marked as read.", "success");
    try {
      await apiClient.patch("/notifications/read-all", {});
    } catch {
      // Revert on failure
      fetchNotifications();
    }
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header
      className="app-header"
      style={{
        position: "sticky",
        top: 0,
      }}
    >
      {/* Far Left: Branding Logo & Hamburger Menu Toggle */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexShrink: 0 }}>
        {/* Client Branding */}
        {CLIENT_BRANDING.logoUrl ? (
          <div
            style={{
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}
          >
            <img
              src={CLIENT_BRANDING.logoUrl}
              alt={CLIENT_BRANDING.companyName}
              style={{ height: "32px", maxWidth: "55px", objectFit: "contain" }}
            />
          </div>
        ) : null}

        {/* Branding Title */}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontSize: "13px", fontWeight: 900, letterSpacing: "-0.2px", color: "var(--text-primary, #261603)", lineHeight: 1, marginBottom: "2px", whiteSpace: "nowrap" }}>
              {CLIENT_BRANDING.primaryName} <span style={{ color: "#B27E33" }}>{CLIENT_BRANDING.accentName}</span>
            </span>
          </div>
          <span className="header-logo-subtext" style={{ fontSize: "8px", color: "var(--text-muted, #8C7B6E)", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, lineHeight: 1, whiteSpace: "nowrap" }}>
            {CLIENT_BRANDING.tagline}
          </span>
        </div>

        {/* Sidebar Toggle Button (3 Lines Menu Icon) */}
        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={window.innerWidth <= 1024 ? mobileMenuOpen : !sidebarCollapsed}
          onClick={() => {
            if (window.innerWidth <= 1024) {
              setMobileMenuOpen(!mobileMenuOpen);
            } else {
              setSidebarCollapsed(!sidebarCollapsed);
            }
          }}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "34px",
            height: "34px",
            borderRadius: "10px",
            backgroundColor: "#FFFFFF",
            border: "1px solid var(--border-subtle, #EFEAE2)",
            color: "var(--text-secondary, #6B5B4E)",
            cursor: "pointer",
            boxShadow: "0 1px 3px rgba(70, 45, 15, 0.04)",
            marginLeft: "4px",
            flexShrink: 0,
            transition: "all 0.15s ease"
          }}
          title="Toggle Sidebar Menu"
        >
          <Menu size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Center: Search Input Bar */}
      <div style={{ flex: 1, display: "flex", justifyContent: "center", maxWidth: "360px", minWidth: 0 }}>
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="header-search-box"
          aria-label="Global search"
          style={{
            width: "100%",
            height: "38px",
            backgroundColor: "#FFFFFF",
            border: "1px solid var(--border-subtle, #EFEAE2)",
            borderRadius: "14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "3px 4px 3px 14px",
            cursor: "pointer",
            boxShadow: "0 1px 4px rgba(70, 45, 15, 0.04)",
            transition: "all 0.15s ease",
            minWidth: 0
          }}
          title="Search anything (Cmd+K / Ctrl+K)"
        >
          <span className="header-search-text" style={{ fontSize: "13px", color: "var(--text-muted, #A09082)", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          </span>
          <span
            className="header-search-icon-btn"
            style={{
              width: "30px",
              height: "30px",
              borderRadius: "10px",
              background: "linear-gradient(180deg, #E2B670 0%, #C89547 100%)",
              color: "#261603",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}
          >
            <Search size={14} aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Far Right: Company - Site Badge, Active Role Badge, Notification Bell, User Avatar */}
      <div className="header-right-section" style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0, minWidth: 0 }}>
        {/* Live Company & Site Name Badge */}
        {companySiteLabel ? (
          <div
            className="header-site-badge"
            style={{
              height: "36px",
              padding: "0 10px",
              borderRadius: "10px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #EFEAE2)",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              color: "var(--text-primary, #261603)",
              boxShadow: "0 1px 3px rgba(70, 45, 15, 0.04)",
              fontSize: "12px",
              fontWeight: 700,
              whiteSpace: "nowrap",
              maxWidth: "clamp(120px, 34vw, 460px)",
              minWidth: 0,
              overflow: "hidden"
            }}
            title={companySiteLabel}
          >
            <Building2 size={14} color="#B27E33" style={{ flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {companySiteLabel}
            </span>
          </div>
        ) : null}

        {/* Read-only Active Role Badge */}
        {roleDisplayLabel ? (
          <div
            className="header-role-badge"
            style={{
              height: "36px",
              padding: "0 10px",
              borderRadius: "10px",
              backgroundColor: "#FFFFFF",
              border: "1px solid var(--border-subtle, #EFEAE2)",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              color: "var(--text-primary, #261603)",
              boxShadow: "0 1px 3px rgba(70, 45, 15, 0.04)",
              fontSize: "12px",
              fontWeight: 700,
              whiteSpace: "nowrap",
              maxWidth: "clamp(90px, 24vw, 170px)",
              overflow: "hidden"
            }}
            title={roleDisplayLabel}
          >
            <ShieldCheck size={15} color="#B27E33" style={{ flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {roleDisplayLabel}
            </span>
          </div>
        ) : null}

        {/* Notification Bell Dropdown */}
        <div ref={notificationsDropdownRef} style={{ position: "relative", flexShrink: 0 }}>
          <button
            ref={notificationsButtonRef}
            type="button"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            aria-haspopup="menu"
            aria-expanded={showNotificationsMenu}
            onClick={() => {
              setShowNotificationsMenu(!showNotificationsMenu);
              setShowProfileMenu(false);
            }}
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              backgroundColor: showNotificationsMenu ? "var(--bg-card-subtle, #FAF6F0)" : "#FFFFFF",
              border: showNotificationsMenu ? "1.5px solid #C89547" : "1px solid var(--border-subtle, #EFEAE2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              position: "relative",
              color: "#6B5B4E",
              boxShadow: "0 1px 3px rgba(70, 45, 15, 0.04)",
              flexShrink: 0,
              transition: "all 0.15s ease"
            }}
            title="Notifications"
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: "-4px",
                  right: "-4px",
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  backgroundColor: "#C89547",
                  color: "#FFFFFF",
                  fontSize: "9px",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "1.5px solid #FFFFFF"
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Popover Dropdown */}
          {showNotificationsMenu && (
            <div
              role="menu"
              aria-label="Notifications"
              className="notifications-dropdown-popover"
              style={{
                position: "absolute",
                right: 0,
                top: "46px",
                width: "310px",
                maxWidth: "calc(100vw - 24px)",
                backgroundColor: "#FFFFFF",
                border: "1px solid var(--border-highlight, #E2B670)",
                borderRadius: "14px",
                boxShadow: "0 14px 36px rgba(70, 45, 15, 0.15)",
                zIndex: 100,
                padding: "10px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                animation: "fadeIn 0.15s ease-out"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle, #EFEAE2)", paddingBottom: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary, #261603)" }}>
                  Notifications ({notifications.length})
                </span>
                <button
                  onClick={markAllRead}
                  style={{ background: "none", border: "none", color: "#B27E33", fontSize: "11px", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
                >
                  <CheckCheck size={12} />
                  Mark all read
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "240px", overflowY: "auto" }}>
                {notifications.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "20px 0", color: "var(--text-muted, #8C7B6E)", fontSize: "12px" }}>
                      No notifications
                    </div>
                  ) : notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      // Optimistic mark-as-read
                      setNotifications((prev) => prev.map((item) => item.id === n.id ? { ...item, unread: false } : item));
                      try {
                        await apiClient.patch(`/notifications/${n.id}/read`, {});
                      } catch { /* ignore */ }
                      if (n.linkUrl) {
                        setShowNotificationsMenu(false);
                        const roleId = currentRole?.id || "";
                        const rolePrefixMap = {
                          operator: ["/operator"],
                          line_lead: ["/linelead"],
                          supervisor: ["/supervisor"],
                          planner: ["/planner"],
                          warehouse: ["/warehouse", "/inventory", "/traceability"],
                          quality: ["/quality"],
                          ci_engineer: ["/ci"],
                          maintenance: ["/maintenance"],
                          executive: ["/executive"],
                          master_admin: ["/master"],
                          admin: ["/"],
                          plant_manager: ["/"],
                        };
                        const allowedPrefixes = rolePrefixMap[roleId] || ["/"];
                        const isCommonRoute = n.linkUrl.startsWith("/notifications") || n.linkUrl.startsWith("/profile");
                        const canOpenTarget = isCommonRoute || allowedPrefixes.some((p) => p === "/" || n.linkUrl.startsWith(p));

                        if (canOpenTarget) {
                          navigate(n.linkUrl);
                        } else {
                          navigate(roleId === "maintenance" ? "/maintenance/notifications" : "/notifications");
                        }
                      }
                    }}
                    style={{
                      padding: "8px 10px",
                      borderRadius: "8px",
                      backgroundColor: n.unread ? "rgba(200, 149, 71, 0.08)" : "transparent",
                      border: "1px solid",
                      borderColor: n.unread ? "rgba(200, 149, 71, 0.3)" : "transparent",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                      textAlign: "left",
                      width: "100%"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "12px", fontWeight: n.unread ? 800 : 600, color: "var(--text-primary, #261603)" }}>
                        {n.title}
                      </span>
                      <span style={{ fontSize: "10px", color: "var(--text-muted, #8C7B6E)" }}>{n.time}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: "11px", color: "var(--text-secondary, #6B5B4E)", lineHeight: 1.3 }}>
                      {n.desc}
                    </p>
                  </button>
                ))}

              </div>

              <div style={{ borderTop: "1px solid var(--border-subtle, #EFEAE2)", paddingTop: "8px", textAlign: "center" }}>
                <button
                  onClick={() => {
                    setShowNotificationsMenu(false);
                    navigate(currentRole?.id === "maintenance" ? "/maintenance/notifications" : "/notifications");
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#C89547",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    padding: "4px 8px",
                    borderRadius: "6px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  View full notifications center →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Profile Avatar & Dropdown */}
        <div ref={profileDropdownRef} style={{ position: "relative", flexShrink: 0 }}>
          <button
            ref={profileButtonRef}
            type="button"
            aria-label={`Profile menu (${currentRole?.user?.name || "User"})`}
            aria-haspopup="menu"
            aria-expanded={showProfileMenu}
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowNotificationsMenu(false);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "36px",
              height: "36px",
              padding: 0,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #E2B670 0%, #C89547 100%)",
              color: "#261603",
              border: showProfileMenu ? "2px solid #261603" : "1px solid #B27E33",
              cursor: "pointer",
              transition: "all 0.18s ease",
              boxShadow: "0 2px 8px rgba(178, 126, 51, 0.3)",
              fontWeight: 900,
              fontSize: "14px"
            }}
            title={`User Profile (${currentRole?.user?.name || "User"} - ${roleDisplayLabel || "Role"})`}
          >
            {currentRole?.user?.avatar || currentRole?.label?.charAt(0) || "U"}
          </button>

          {/* Profile Dropdown Menu */}
          {showProfileMenu && (
            <div
              role="menu"
              aria-label="Profile menu"
              className="profile-dropdown-popover"
              style={{
                position: "absolute",
                right: 0,
                top: "46px",
                width: "240px",
                maxWidth: "calc(100vw - 24px)",
                backgroundColor: "#FFFFFF",
                border: "1px solid var(--border-highlight, #E2B670)",
                borderRadius: "14px",
                boxShadow: "0 14px 36px rgba(70, 45, 15, 0.15)",
                zIndex: 100,
                padding: "8px",
                display: "flex",
                flexDirection: "column",
                gap: "3px",
                animation: "fadeIn 0.15s ease-out"
              }}
            >
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  backgroundColor: "var(--bg-card-subtle, #FAF6F0)",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "4px"
                }}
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
                    fontWeight: 900,
                    fontSize: "13px",
                    flexShrink: 0
                  }}
                >
                  {currentRole?.user?.avatar || currentRole?.label?.charAt(0) || "U"}
                </div>
                <div style={{ overflow: "hidden" }}>
                  <div style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary, #261603)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {currentRole?.user?.name || [currentRole?.user?.firstName, currentRole?.user?.lastName].filter(Boolean).join(" ") || currentRole?.user?.email || currentRole?.label || "User"}
                  </div>
                  <div style={{ fontSize: "11px", color: "#B27E33", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {roleDisplayLabel}{currentRole?.user?.companyName && currentRole?.user?.companyName !== "PlanForge" ? ` · ${currentRole.user.companyName}` : ""}
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  navigate(currentRole?.id === "maintenance" ? "/maintenance/profile" : "/profile");
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "transparent",
                  color: "var(--text-primary, #261603)",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "background-color 0.15s ease"
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-card-subtle, #FAF6F0)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                <User size={14} color="#C89547" /> My Profile
              </button>

              <div style={{ borderTop: "1px solid var(--border-subtle, #EFEAE2)", marginTop: "4px", paddingTop: "4px" }}>
                <button
                  onClick={handleLogout}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "none",
                    backgroundColor: "transparent",
                    color: "var(--red-500, #EF4444)",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                    textAlign: "left"
                  }}
                >
                  <LogOut size={14} /> Logout Session
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
