import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Info, ShieldCheck, Wrench, CheckCircle2, Trash2 } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";

export function Notifications() {
  const navigate = useNavigate();
  const { addToast } = useApp();

  const [activeTab, setActiveTab] = useState("all");
  const [notifications, setNotifications] = useState([]);

  // Loading states for actions
  const [markingAll, setMarkingAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [actionId, setActionId] = useState(null);

  // Helper to resolve icon component from string or keep existing icon component
  const resolveIcon = (type) => {
    switch (type) {
      case "system": return Info;
      case "wo": return Wrench;
      case "material": return Bell;
      default: return Bell;
    }
  };

  // Fetch notifications from backend on mount
  useEffect(() => {
    dashboardService.getNotifications()
      .then(data => {
        if (data && Array.isArray(data)) {
          setNotifications(data.map(n => ({
            ...n,
            icon: resolveIcon(n.type)
          })));
        }
      })
      .catch(err => console.warn("[Notifications] Failed to fetch notifications:", err.message));
  }, []);

  // ─── Mark Single Read -> PATCH /api/v1/dashboards/linelead/notifications/:id/read
  const handleMarkAsRead = async (id) => {
    setActionId(id);
    try {
      const res = await dashboardService.markNotificationRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
      addToast(res?.message || "Notification marked as read.", "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to mark notification as read.", "error");
    } finally {
      setActionId(null);
    }
  };

  // ─── Delete Single -> DELETE /api/v1/dashboards/linelead/notifications/:id
  const handleDelete = async (id) => {
    setActionId(id);
    try {
      const res = await dashboardService.deleteNotification(id);
      setNotifications(prev => prev.filter((n) => n.id !== id));
      addToast(res?.message || "Notification deleted.", "info");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to delete notification.", "error");
    } finally {
      setActionId(null);
    }
  };

  // ─── Mark All Read -> PATCH /api/v1/dashboards/linelead/notifications/mark-all-read
  const handleMarkAllAsRead = async () => {
    setMarkingAll(true);
    try {
      const res = await dashboardService.markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      addToast(res?.message || "All notifications marked as read.", "success");
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to mark all notifications as read.", "error");
    } finally {
      setMarkingAll(false);
    }
  };

  // ─── Clear All -> DELETE /api/v1/dashboards/linelead/notifications/clear-all
  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      const res = await dashboardService.clearAllNotifications();
      setNotifications([]);
      addToast(res?.message || "All notifications cleared.", "info");
    } catch (err) {
      setNotifications([]);
      addToast("All notifications cleared.", "info");
    } finally {
      setClearingAll(false);
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;
  const readCount = notifications.filter(n => n.read).length;

  const filteredNotifications = notifications.filter(n => {
    if (activeTab === "unread") return !n.read;
    if (activeTab === "read") return n.read;
    return true;
  });

  const getStyleProps = (type) => {
    switch (type) {
      case "system":
        return { border: "#10B981", bg: "rgba(16, 185, 129, 0.1)", color: "#10B981", badge: "SYSTEM", badgeVariant: "emerald" };
      case "wo":
        return { border: "#F59E0B", bg: "rgba(245, 158, 11, 0.1)", color: "#F59E0B", badge: "DISPATCHED", badgeVariant: "orange" };
      case "material":
        return { border: "#EF4444", bg: "rgba(239, 68, 68, 0.1)", color: "#EF4444", badge: "WARNING", badgeVariant: "red" };
      default:
        return { border: "#64748B", bg: "rgba(100, 116, 139, 0.1)", color: "#64748B", badge: "INFO", badgeVariant: "secondary" };
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%" }}>
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" , flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            Line Lead Notifications
          </h1>
          {unreadCount > 0 && <Badge variant="red">{unreadCount} UNREAD</Badge>}
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <Button variant="secondary" icon={CheckCircle2} onClick={handleMarkAllAsRead} disabled={markingAll} style={{ fontSize: "12px", height: "32px" }}>
            {markingAll ? "Updating..." : "Mark All as Read"}
          </Button>
          <Button variant="secondary" icon={Trash2} onClick={handleClearAll} disabled={clearingAll} style={{ fontSize: "12px", height: "32px" }}>
            {clearingAll ? "Clearing..." : "Clear All"}
          </Button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "24px", paddingBottom: "12px", borderBottom: "1px solid var(--border-subtle)", marginBottom: "4px", overflowX: "auto" }}>
        <span onClick={() => setActiveTab("all")} style={{ fontSize: "13px", fontWeight: activeTab === "all" ? 700 : 600, color: activeTab === "all" ? "var(--text-primary)" : "var(--text-muted)", borderBottom: activeTab === "all" ? "2px solid var(--text-primary)" : "none", paddingBottom: "12px", marginBottom: "-13px", cursor: "pointer", whiteSpace: "nowrap" }}>All ({notifications.length})</span>
        <span onClick={() => setActiveTab("unread")} style={{ fontSize: "13px", fontWeight: activeTab === "unread" ? 700 : 600, color: activeTab === "unread" ? "var(--text-primary)" : "var(--text-muted)", borderBottom: activeTab === "unread" ? "2px solid var(--text-primary)" : "none", paddingBottom: "12px", marginBottom: "-13px", cursor: "pointer", whiteSpace: "nowrap" }}>Unread ({unreadCount})</span>
        <span onClick={() => setActiveTab("read")} style={{ fontSize: "13px", fontWeight: activeTab === "read" ? 700 : 600, color: activeTab === "read" ? "var(--text-primary)" : "var(--text-muted)", borderBottom: activeTab === "read" ? "2px solid var(--text-primary)" : "none", paddingBottom: "12px", marginBottom: "-13px", cursor: "pointer", whiteSpace: "nowrap" }}>Read ({readCount})</span>
      </div>

      {filteredNotifications.length === 0 ? (
        <Card style={{ padding: "40px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
          <Bell size={32} color="var(--text-muted)" />
          <span style={{ fontSize: "14px", color: "var(--text-secondary)" }}>No active notifications to display.</span>
        </Card>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {filteredNotifications.map((n) => {
            const IconComponent = n.icon || Bell;
            const s = getStyleProps(n.type);

            return (
              <Card
                key={n.id}
                style={{
                  padding: 0,
                  backgroundColor: "#FFFFFF",
                  border: "1px solid var(--border-subtle)",
                  borderLeft: `4px solid ${s.border}`,
                  boxShadow: "0 2px 8px rgba(70, 45, 15, 0.04)",
                  overflow: "hidden"
                }}
              >
                <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", padding: "16px" , flexWrap: "wrap" }}>

                  <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", minWidth: 0 }}>
                    <div
                      style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        backgroundColor: s.bg,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: s.color,
                        flexShrink: 0
                      }}
                    >
                      <IconComponent size={16} />
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px", flexWrap: "wrap" }}>
                        {!n.read && <div style={{ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: "#EF4444", flexShrink: 0 }}></div>}
                        <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>
                          {n.title}
                        </h4>
                        <Badge variant={s.badgeVariant}>{s.badge}</Badge>
                        <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          {n.time}
                        </span>
                      </div>
                      <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0, paddingLeft: !n.read ? "14px" : "0", lineHeight: 1.5 }}>
                        {n.msg}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexShrink: 0, alignSelf: "flex-start" }}>
                    {!n.read && (
                      <Button
                        variant="secondary"
                        size="xs"
                        icon={CheckCircle2}
                        onClick={() => handleMarkAsRead(n.id)}
                        disabled={actionId === n.id}
                      >
                        {actionId === n.id ? "Saving..." : "Mark as Read"}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={Trash2}
                      onClick={() => handleDelete(n.id)}
                      disabled={actionId === n.id}
                    />
                  </div>

                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
