import React, { useState } from "react";
import { useMasterAdmin } from "../../context/MasterAdminContext";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Building2, Users, CreditCard, Activity, AlertCircle, Plus, ShieldCheck, ArrowUpRight, ArrowDownRight, Headset, Clock, TrendingUp, DollarSign, Sparkles, UserCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AddCompanyModal } from "./companies/AddCompanyModal";
import apiClient from "../../services/apiClient";
import { getPlanDisplayName } from "../../config/branding";

export function MasterDashboard() {
  const { companies, users, activityLogs, dashboardData, loading, fetchDashboard } = useMasterAdmin();
  const navigate = useNavigate();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [demoRequests, setDemoRequests] = useState([]);

  const fetchDemoRequests = React.useCallback(async () => {
    try {
      const res = await apiClient.get("/master/demo-requests");
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setDemoRequests(list);
    } catch {
      setDemoRequests([]);
    }
  }, []);

  const handleDemoStatus = async (id, status) => {
    try {
      await apiClient.patch(`/master/demo-requests/${id}/status`, { status });
      setDemoRequests((prev) => prev.map((d) => (d.id === id ? { ...d, status } : d)));
    } catch {}
  };

  React.useEffect(() => {
    fetchDashboard?.();
    fetchDemoRequests();
  }, [fetchDashboard, fetchDemoRequests]);

  // Section 11: Standard SaaS Super Admin 10 Metrics
  const totalAdmins = dashboardData?.kpis?.totalAdmins ?? users.filter(u => u.role === "Company Admin").length;
  const activeAdmins = dashboardData?.kpis?.activeAdmins ?? totalAdmins;
  const freeTrialAdmins = dashboardData?.kpis?.freeTrialAdmins ?? companies.filter(c => c.subscription?.includes("Pilot") || c.subscription?.includes("Trial")).length;
  const expiredTrials = dashboardData?.kpis?.expiredTrials ?? 0;
  const activePaidPlans = dashboardData?.kpis?.activePaidPlans ?? companies.filter(c => Boolean(c.hasSubscription)).length;
  const expiredPaidPlans = dashboardData?.kpis?.expiredPaidPlans ?? 0;
  const totalRevenue = dashboardData?.kpis?.totalRevenue ?? 0;
  const monthlyRevenue = dashboardData?.kpis?.monthlyRevenue ?? 8748;
  const upcomingRenewals = dashboardData?.kpis?.upcomingRenewals ?? 0;
  const openSupportTickets = dashboardData?.kpis?.openSupportTickets ?? (dashboardData?.kpis?.pendingTickets ?? 1);
  const pendingTickets = openSupportTickets;

  const totalCompanies = dashboardData?.kpis?.totalCompanies ?? companies.length;
  const activeCompanies = dashboardData?.kpis?.activeCompanies ?? companies.filter(c => c.status === "Active").length;
  const suspendedCompanies = dashboardData?.kpis?.suspendedCompanies ?? companies.filter(c => c.status === "Suspended").length;
  const totalUsers = dashboardData?.kpis?.totalUsers ?? users.length;
  const systemAlerts = dashboardData?.kpis?.systemAlerts ?? 0;

  const planBreakdown = dashboardData?.planBreakdown || {};
  const enterpriseCount = planBreakdown["MaintenX OS Complete"] || planBreakdown["ENTERPRISE"] || 0;
  const bundlesCount = planBreakdown["Bundles"] || planBreakdown["STANDARD"] || 0;
  const individualCount = planBreakdown["Individual Modules"] || planBreakdown["STARTER"] || 0;

  const BarChart = ({ label, value, max, color }) => {
    const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 600, color: "var(--text-secondary)" , flexWrap: "wrap", gap: "10px" }}>
          <span>{label}</span>
          <span>{value}</span>
        </div>
        <div style={{ height: "8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "4px", overflow: "hidden" }}>
          <div style={{ width: `${percentage}%`, height: "100%", backgroundColor: color, borderRadius: "4px" }}></div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", paddingBottom: "40px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h1 style={{ fontSize: "28px", fontWeight: 800, color: "var(--text-primary)" }}>Platform Overview</h1>
        </div>
        {loading && (
          <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>Syncing with PostgreSQL...</span>
        )}
      </div>

      {/* PLATFORM KPIs (max 6, clickable) */}
      <div className="kpi-grid-responsive grid-3">
        <StatCard
          title="Total Admins"
          value={totalAdmins}
          description={`${activeAdmins} Active Administrators`}
          icon={Users}
          colorVariant="cyan"
          onClick={() => navigate("/master/company-admins")}
          className="cursor-pointer hover-card"
        />

        <StatCard
          title="Trial Companies"
          value={freeTrialAdmins}
          description={expiredTrials > 0 ? `${expiredTrials} Expired Trials` : "Active Free Trials"}
          icon={Sparkles}
          colorVariant={expiredTrials > 0 ? "rose" : "amber"}
          onClick={() => navigate("/master/companies")}
          className="cursor-pointer hover-card"
        />

        <StatCard
          title="Active Paid Plans"
          value={activePaidPlans}
          description={expiredPaidPlans > 0 ? `${expiredPaidPlans} Expired Subscriptions` : "100% Subscribed & Active"}
          icon={CreditCard}
          colorVariant="emerald"
          onClick={() => navigate("/master/subscriptions")}
          className="cursor-pointer hover-card"
        />

        <StatCard
          title="Total Revenue"
          value={`$${totalRevenue.toLocaleString()} CAD`}
          description={`Monthly Run-Rate: $${monthlyRevenue.toLocaleString()}`}
          icon={DollarSign}
          colorVariant="emerald"
          onClick={() => navigate("/master/payments")}
          className="cursor-pointer hover-card"
        />

        <StatCard
          title="Upcoming Renewals"
          value={upcomingRenewals}
          description="Expiring Within Next 30 Days"
          icon={Clock}
          colorVariant="amber"
          onClick={() => navigate("/master/subscriptions")}
          className="cursor-pointer hover-card"
        />

        <StatCard
          title="Open Support Tickets"
          value={openSupportTickets}
          description={openSupportTickets > 0 ? "Awaiting Super Admin Response" : "All Tickets Resolved"}
          icon={Headset}
          colorVariant="cyan"
          onClick={() => navigate("/master/support-tickets")}
          className="cursor-pointer hover-card"
        />
      </div>

      {/* Needs Your Action */}
      <Card style={{ padding: "16px" }}>
        <h3 style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-primary)", margin: "0 0 10px 0" }}>
          Needs your action
        </h3>
        {(() => {
          const actions = [];
          if (openSupportTickets > 0) {
            actions.push({ label: `${openSupportTickets} open support ticket(s) awaiting response`, path: "/master/support-tickets" });
          }
          if (expiredTrials > 0) {
            actions.push({ label: `${expiredTrials} expired trial(s) pending plan conversion`, path: "/master/companies" });
          }
          if (expiredPaidPlans > 0 || upcomingRenewals > 0) {
            actions.push({ label: `${expiredPaidPlans} expired / ${upcomingRenewals} upcoming subscription renewal(s)`, path: "/master/subscriptions" });
          }
          if (actions.length === 0) {
            return <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>No pending platform actions right now.</div>;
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

      {/* CHARTS & GRAPHS ROW - 2 columns on desktop, 1 column full-width on mobile */}
      <div className="grid-2-responsive" style={{ gap: "20px" }}>
        <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "18px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>Platform Usage Overview</h3>
          
          <BarChart label={`${getPlanDisplayName("MaintenX OS Complete")} Companies`} value={enterpriseCount} max={totalCompanies || 1} color="#8B5CF6" />
          <BarChart label="Bundles Plan Companies" value={bundlesCount} max={totalCompanies || 1} color="#2563EB" />
          <BarChart label="Individual Modules Companies" value={individualCount} max={totalCompanies || 1} color="#10B981" />
          
          <div style={{ borderTop: "1px solid var(--border-subtle)", marginTop: "8px", paddingTop: "14px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "8px", textAlign: "center" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title="Company Administrators">Company Admins</div>
              <div style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", marginTop: "2px" }}>{totalAdmins}</div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title="Pending Support Tickets">Pending Tickets</div>
              <div style={{ fontSize: "20px", fontWeight: 800, color: "#EF4444", marginTop: "2px" }}>{pendingTickets}</div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title="System Alerts">System Alerts</div>
              <div style={{ fontSize: "20px", fontWeight: 800, color: "#F59E0B", marginTop: "2px" }}>{systemAlerts}</div>
            </div>
          </div>
        </Card>

        <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
            <h3 style={{ fontSize: "16px", fontWeight: 800 }}>Recent Platform Activity</h3>
            <span style={{ fontSize: "12px", color: "#2563EB", cursor: "pointer", fontWeight: 600 }} onClick={() => navigate("/master/audit-logs")}>View Logs</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginTop: "4px" }}>
            {activityLogs.slice(0, 4).map((log, i) => (
              <div key={log.id} style={{ display: "flex", gap: "12px", alignItems: "flex-start", paddingBottom: i !== 3 ? "12px" : "0", borderBottom: i !== 3 ? "1px solid var(--border-subtle)" : "none" }}>
                <div style={{ padding: "8px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "50%", color: "#64748B", border: "1px solid var(--border-subtle)", flexShrink: 0 }}>
                  <Activity size={14} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: "13px", color: "var(--text-primary)" }}>{log.action}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", lineHeight: "1.4" }}>{log.details}</div>
                  <div style={{ fontSize: "10.5px", color: "var(--text-muted)", marginTop: "4px", fontWeight: 600 }}>{log.date}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* QUICK ACTIONS ROW - 2x2 on mobile, 4 on desktop */}
      <Card style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <h3 style={{ fontSize: "16px", fontWeight: 800 }}>SaaS Quick Management</h3>
        <div className="grid-2" style={{ gap: "10px" }}>
          <button onClick={() => setIsAddModalOpen(true)} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 14px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", borderRadius: "10px", cursor: "pointer", textAlign: "left", transition: "all 0.2s" }} onMouseOver={e => e.currentTarget.style.borderColor = "#2563EB"} onMouseOut={e => e.currentTarget.style.borderColor = "var(--border-subtle)"}>
            <div style={{ padding: "8px", backgroundColor: "rgba(37, 99, 235, 0.1)", color: "#2563EB", borderRadius: "8px", flexShrink: 0 }}><Plus size={18} /></div>
            <span style={{ fontWeight: 700, fontSize: "13px", color: "var(--text-primary)" }}>Add Company</span>
          </button>
          
          <button onClick={() => navigate("/master/company-admins")} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 14px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", borderRadius: "10px", cursor: "pointer", textAlign: "left", transition: "all 0.2s" }} onMouseOver={e => e.currentTarget.style.borderColor = "#10B981"} onMouseOut={e => e.currentTarget.style.borderColor = "var(--border-subtle)"}>
            <div style={{ padding: "8px", backgroundColor: "rgba(16, 185, 129, 0.1)", color: "#10B981", borderRadius: "8px", flexShrink: 0 }}><ShieldCheck size={18} /></div>
            <span style={{ fontWeight: 700, fontSize: "13px", color: "var(--text-primary)" }}>Manage Admins</span>
          </button>
          


          <button onClick={() => navigate("/master/support-tickets")} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 14px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", borderRadius: "10px", cursor: "pointer", textAlign: "left", transition: "all 0.2s" }} onMouseOver={e => e.currentTarget.style.borderColor = "#EF4444"} onMouseOut={e => e.currentTarget.style.borderColor = "var(--border-subtle)"}>
            <div style={{ padding: "8px", backgroundColor: "rgba(239, 68, 68, 0.1)", color: "#EF4444", borderRadius: "8px", flexShrink: 0 }}><Headset size={18} /></div>
            <span style={{ fontWeight: 700, fontSize: "13px", color: "var(--text-primary)" }}>Support Tickets</span>
          </button>
        </div>
      </Card>

      {/* Demo Requests from Public Landing Page */}
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
              Factory Demo Requests
            </h3>
            <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Public demo requests submitted from the landing page
            </p>
          </div>
          <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>
            {demoRequests.length} total
          </span>
        </div>
        {demoRequests.length === 0 ? (
          <p style={{ fontSize: "13px", color: "var(--text-muted)", padding: "12px 0" }}>
            No demo requests submitted yet.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "var(--text-muted)" }}>
                  <th style={{ padding: "8px 10px" }}>Full Name</th>
                  <th style={{ padding: "8px 10px" }}>Email</th>
                  <th style={{ padding: "8px 10px" }}>Plant / Company</th>
                  <th style={{ padding: "8px 10px" }}>Status</th>
                  <th style={{ padding: "8px 10px" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {demoRequests.slice(0, 10).map((req) => (
                  <tr key={req.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "10px", fontWeight: 600 }}>{req.fullName}</td>
                    <td style={{ padding: "10px" }}>{req.email}</td>
                    <td style={{ padding: "10px" }}>{req.plantName || "—"}</td>
                    <td style={{ padding: "10px", fontWeight: 600 }}>{req.status}</td>
                    <td style={{ padding: "10px", display: "flex", gap: "6px" }}>
                      {req.status !== "CONTACTED" && (
                        <button
                          type="button"
                          onClick={() => handleDemoStatus(req.id, "CONTACTED")}
                          style={{ padding: "4px 8px", fontSize: "11px", borderRadius: "6px", border: "1px solid var(--border-subtle)", cursor: "pointer" }}
                        >
                          Mark Contacted
                        </button>
                      )}
                      {req.status !== "SCHEDULED" && (
                        <button
                          type="button"
                          onClick={() => handleDemoStatus(req.id, "SCHEDULED")}
                          style={{ padding: "4px 8px", fontSize: "11px", borderRadius: "6px", border: "1px solid var(--border-subtle)", cursor: "pointer" }}
                        >
                          Schedule
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <AddCompanyModal 
        isOpen={isAddModalOpen} 
        onClose={() => setIsAddModalOpen(false)} 
      />
    </div>
  );
}

