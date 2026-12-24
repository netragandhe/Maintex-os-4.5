import React, { useState } from "react";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Info,
  Trash2,
  Check,
  Sliders,
  ExternalLink,
  X,
  Filter
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { useNavigate } from "react-router-dom";
import { maintenanceService } from "../../services/maintenanceService";

export function NotificationsPage() {
  const {
    notifications,
    unreadNotifCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearAllNotifications,
    refreshNotifications,
    userProfile,
    updateUserProfile
  } = useCMMS();
  const { addToast } = useApp();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (refreshNotifications) {
      refreshNotifications();
    }
  }, [refreshNotifications]);

  const [typeFilter, setTypeFilter] = useState("ALL");
  const [isPrefModalOpen, setIsPrefModalOpen] = useState(false);

  const filteredNotifs = notifications.filter((n) => {
    if (typeFilter === "ALL") return true;
    if (typeFilter === "UNREAD") return !n.read;
    return n.type === typeFilter;
  });

  const getNotifIcon = (type) => {
    switch (type) {
      case "critical":
        return <AlertOctagon size={18} color="#EF4444" />;
      case "warning":
        return <AlertTriangle size={18} color="#F59E0B" />;
      default:
        return <Info size={18} color="#38BDF8" />;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Notifications & Maintenance Alerts
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          {unreadNotifCount > 0 && (
            <Button
              variant="secondary"
              icon={Check}
              onClick={() => {
                markAllNotificationsAsRead();
                addToast("All notifications marked as read.", "success");
              }}
            >
              Mark All Read
            </Button>
          )}

          <Button variant="secondary" icon={Sliders} onClick={() => setIsPrefModalOpen(true)}>
            Alert Settings
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div className="grid-3" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "16px" }}>
        <StatCard
          title="Unread Alerts"
          value={unreadNotifCount.toString()}
          unit="Active"
          icon={Bell}
          colorVariant={unreadNotifCount > 0 ? "amber" : "emerald"}
          onClick={() => setTypeFilter("UNREAD")}
        />
        <StatCard
          title="Critical P1 Alarms"
          value={notifications.filter((n) => n.type === "critical").length.toString()}
          unit="Immediate"
          icon={AlertOctagon}
          colorVariant="rose"
          onClick={() => setTypeFilter("critical")}
        />
        <StatCard
          title="Warning Notifications"
          value={notifications.filter((n) => n.type === "warning").length.toString()}
          unit="Upcoming"
          icon={AlertTriangle}
          colorVariant="amber"
          onClick={() => setTypeFilter("warning")}
        />
      </div>

      {/* Filter Row and Notification Feed */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Button
              variant={typeFilter === "ALL" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setTypeFilter("ALL")}
            >
              All ({notifications.length})
            </Button>
            <Button
              variant={typeFilter === "UNREAD" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setTypeFilter("UNREAD")}
            >
              Unread ({unreadNotifCount})
            </Button>
            <Button
              variant={typeFilter === "critical" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setTypeFilter("critical")}
            >
              Critical
            </Button>
            <Button
              variant={typeFilter === "warning" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setTypeFilter("warning")}
            >
              Warnings
            </Button>
            <Button
              variant={typeFilter === "info" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setTypeFilter("info")}
            >
              Info
            </Button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {filteredNotifs.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)" }}>
              No notifications matching the selected filter.
            </div>
          ) : (
            filteredNotifs.map((n) => (
              <div
                key={n.id}
                style={{
                  backgroundColor: n.read ? "var(--bg-card-subtle, #FAF6F0)" : "rgba(200, 149, 71, 0.08)",
                  border: n.read ? "1px solid var(--border-subtle, #EFEAE2)" : "1.5px solid rgba(200, 149, 71, 0.35)",
                  borderRadius: "8px",
                  padding: "14px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  transition: "all 0.15s ease"
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", flex: 1, minWidth: "min(100%, 260px)" }}>
                  <div style={{ marginTop: "2px" }}>{getNotifIcon(n.type)}</div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary, #2B1D11)" }}>
                        {n.title}
                      </h3>
                      {!n.read && (
                        <span style={{ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: "#C89547" }} />
                      )}
                    </div>

                    <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px", lineHeight: 1.4 }}>
                      {n.message}
                    </p>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "6px", fontSize: "11px", color: "var(--text-muted)" }}>
                      <span>Category: <strong style={{ color: "var(--text-primary)" }}>{n.category}</strong></span>
                      <span>•</span>
                      <span>{n.timestamp}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {!n.read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        markNotificationAsRead(n.id);
                        addToast("Notification marked as read.", "info");
                      }}
                    >
                      Mark Read
                    </Button>
                  )}

                  {n.link && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={ExternalLink}
                      onClick={() => {
                        markNotificationAsRead(n.id);
                        if (n.actionText === "View Breakdown" || n.category === "Breakdowns" || n.link?.includes("breakdown")) {
                          navigate("/maintenance/breakdowns");
                        } else if (n.actionText === "Execute PM" || n.category === "Preventive Maintenance" || n.link?.includes("pm") || n.link?.includes("preventive")) {
                          navigate("/maintenance/pm-execute");
                        } else if (n.actionText === "Review Schedule" || n.category === "Calibration" || n.link?.includes("calibration") || n.link?.includes("calendar")) {
                          navigate("/maintenance/calendar");
                        } else if (n.actionText === "Inventory" || n.category === "Spare Parts" || n.link?.includes("spare-parts")) {
                          navigate("/maintenance/spare-parts");
                        } else if (n.actionText === "Open Work Order" || n.category === "Work Orders" || n.link?.includes("work-order")) {
                          navigate("/maintenance/work-orders");
                        } else if (n.link) {
                          navigate(n.link);
                        } else {
                          navigate("/maintenance");
                        }
                      }}
                    >
                      {n.actionText || "View Detail"}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* ALERT SETTINGS MODAL */}
      {isPrefModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-content" style={{ maxWidth: "480px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" , flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ fontSize: "18px", fontWeight: 800, color: "var(--text-primary)" }}>
                Notification & Alert Preferences
              </h2>
              <button onClick={() => setIsPrefModalOpen(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", backgroundColor: "var(--bg-card-subtle, #FAF6F0)", borderRadius: "8px", border: "1px solid var(--border-subtle, #EFEAE2)" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <strong style={{ color: "var(--text-primary, #2B1D11)", fontSize: "13px" }}>Critical P1 Breakdown SMS Alerts</strong>
                  <div style={{ fontSize: "11px", color: "var(--text-muted, #8C7B6E)" }}>Receive immediate SMS for line down events</div>
                </div>
                <input
                  type="checkbox"
                  checked={userProfile?.preferences?.smsUrgentAlerts ?? true}
                  onChange={(e) => {
                    updateUserProfile({
                      preferences: { ...userProfile?.preferences, smsUrgentAlerts: e.target.checked }
                    });
                    addToast("SMS alert preference updated.", "info");
                  }}
                  style={{ width: "18px", height: "18px", accentColor: "#C89547", cursor: "pointer" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", backgroundColor: "var(--bg-card-subtle, #FAF6F0)", borderRadius: "8px", border: "1px solid var(--border-subtle, #EFEAE2)" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <strong style={{ color: "var(--text-primary, #2B1D11)", fontSize: "13px" }}>PM Due & Overdue Email Digests</strong>
                  <div style={{ fontSize: "11px", color: "var(--text-muted, #8C7B6E)" }}>Daily 06:00 shift dispatch summaries</div>
                </div>
                <input
                  type="checkbox"
                  checked={userProfile?.preferences?.emailAlerts ?? true}
                  onChange={(e) => {
                    updateUserProfile({
                      preferences: { ...userProfile?.preferences, emailAlerts: e.target.checked }
                    });
                    addToast("Email alert preference updated.", "info");
                  }}
                  style={{ width: "18px", height: "18px", accentColor: "#C89547", cursor: "pointer" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", backgroundColor: "var(--bg-card-subtle, #FAF6F0)", borderRadius: "8px", border: "1px solid var(--border-subtle, #EFEAE2)" , flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <strong style={{ color: "var(--text-primary, #2B1D11)", fontSize: "13px" }}>IoT Anomaly Audio Alert</strong>
                  <div style={{ fontSize: "11px", color: "var(--text-muted, #8C7B6E)" }}>Sound audible alarm when vibration exceeds 3.5 mm/s</div>
                </div>
                <input
                  type="checkbox"
                  checked={userProfile?.preferences?.soundNotifications ?? true}
                  onChange={(e) => {
                    updateUserProfile({
                      preferences: { ...userProfile?.preferences, soundNotifications: e.target.checked }
                    });
                    addToast("Audio alert preference updated.", "info");
                  }}
                  style={{ width: "18px", height: "18px", accentColor: "#C89547", cursor: "pointer" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
                <Button variant="primary" onClick={() => setIsPrefModalOpen(false)}>
                  Save Preferences
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
