import React, { useState, useRef, useEffect } from "react";
import {
  AlertTriangle,
  AlertOctagon,
  UserCheck,
  CheckCircle2,
  Clock,
  Filter,
  Search,
  ChevronRight,
  ExternalLink,
  Plus
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Drawer } from "../../components/common/Drawer";
import { Modal } from "../../components/common/Modal";
import { useExceptions } from "../../context/ExceptionContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { useNavigate, useSearchParams } from "react-router-dom";

function formatExceptionTime(exc) {
  if (exc.status === "Resolved") {
    if (exc.resolvedAt) {
      try {
        const d = new Date(exc.resolvedAt);
        const dateStr = d.toLocaleDateString([], { month: "short", day: "numeric" });
        const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        return `Closed: ${dateStr}, ${timeStr}`;
      } catch (e) {
        return "Closed";
      }
    }
    return "Closed";
  }

  if (exc.createdAt) {
    try {
      const created = new Date(exc.createdAt).getTime();
      const now = Date.now();
      const diffMs = Math.max(0, now - created);
      const diffMinutes = Math.max(1, Math.round(diffMs / 60000));
      if (diffMinutes < 60) {
        return `Open: ${diffMinutes}m`;
      }
      const hours = Math.floor(diffMinutes / 60);
      const mins = diffMinutes % 60;
      if (hours < 24) {
        return `Open: ${hours}h ${mins}m`;
      }
      const days = Math.floor(hours / 24);
      return `Open: ${days}d ${hours % 24}h`;
    } catch (e) {
      return "Open";
    }
  }
  return "Open";
}

export function ExceptionControlTower() {
  const { exceptions, loadError, addException, updateExceptionStatus, assignException, refreshExceptions } = useExceptions();

  useEffect(() => {
    refreshExceptions?.();
  }, [refreshExceptions]);
  const { addToast } = useApp();
  const { currentRole } = useRole();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetExceptionId = searchParams.get("id");

  const [selectedSeverity, setSelectedSeverity] = useState("ALL");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const listSectionRef = useRef(null);
  const scrollToList = () => listSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Drawer / Modal states
  const [activeDrawerException, setActiveDrawerException] = useState(null);

  useEffect(() => {
    if (!targetExceptionId || !Array.isArray(exceptions) || exceptions.length === 0) return;
    const match = exceptions.find((e) => String(e.id) === String(targetExceptionId));
    if (match) {
      setActiveDrawerException(match);
    }
  }, [targetExceptionId, exceptions]);
  const [assignModalException, setAssignModalException] = useState(null);
  const [newOwner, setNewOwner] = useState("");
  const [newEscalation, setNewEscalation] = useState("Level 1 (Shift Supervisor)");

  const [resolveModalException, setResolveModalException] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [resolverName, setResolverName] = useState("");

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSeverity, setNewSeverity] = useState("P2");
  const [newCat, setNewCat] = useState("Production At Risk");
  const [newStage, setNewStage] = useState("PROCESSING");
  const [newAssetOrOrder, setNewAssetOrOrder] = useState("");
  const [newImpact, setNewImpact] = useState("");

  const availableOwners = Array.from(
    new Set(
      exceptions
        .map((e) => e.owner)
        .filter((o) => o && o !== "Unassigned")
    )
  );

  const openAssignModal = (exc) => {
    setAssignModalException(exc);
    setNewOwner(exc.owner && exc.owner !== "Unassigned" ? exc.owner : "");
    setNewEscalation(exc.escalationLevel || "Level 1 (Shift Supervisor)");
  };

  const openResolveModal = (exc) => {
    setResolveModalException(exc);
    const existingCleanNotes = exc.resolutionNotes?.replace(/^\[Resolved by [^\]]+\]:\s*/, "") || "";
    setResolutionNotes(existingCleanNotes);
    const defaultSigner = currentRole?.user?.name 
      ? `${currentRole.user.name} (${currentRole.label || "Plant Manager"})` 
      : "Plant Manager";
    setResolverName(defaultSigner);
  };

  const filteredExceptions = exceptions.filter((exc) => {
    if (statusFilter === "RESOLVED" && exc.status !== "Resolved") return false;
    if (statusFilter === "ACTIVE" && exc.status === "Resolved") return false;
    if (selectedSeverity !== "ALL" && exc.severity !== selectedSeverity) return false;
    if (selectedCategory !== "ALL" && exc.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        exc.title?.toLowerCase().includes(q) ||
        exc.assetOrOrder?.toLowerCase().includes(q) ||
        exc.owner?.toLowerCase().includes(q) ||
        exc.id?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const p1Count = exceptions.filter((e) => e.severity === "P1" && e.status !== "Resolved").length;
  const p2Count = exceptions.filter((e) => e.severity === "P2" && e.status !== "Resolved").length;
  const p3Count = exceptions.filter((e) => e.severity === "P3" && e.status !== "Resolved").length;
  const resolvedCount = exceptions.filter((e) => e.status === "Resolved").length;

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignModalException) return;
    try {
      await assignException(assignModalException.id, newOwner, newEscalation);
      addToast(`Exception ${assignModalException.id} assigned to ${newOwner} (${newEscalation})`);
      setAssignModalException(null);
      if (activeDrawerException?.id === assignModalException.id) {
        setActiveDrawerException((prev) => ({ ...prev, owner: newOwner, escalationLevel: newEscalation, status: "In Review" }));
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to assign exception.", "error");
    }
  };

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!resolveModalException) return;
    const author = resolverName.trim() || currentRole?.user?.name || "Plant Manager";
    const fullNotes = `[Resolved by ${author}]: ${resolutionNotes.trim()}`;
    const nowIso = new Date().toISOString();
    try {
      await updateExceptionStatus(resolveModalException.id, "Resolved", fullNotes);
      addToast(`Exception ${resolveModalException.id} marked as Resolved by ${author}!`);
      setResolveModalException(null);
      setResolutionNotes("");
      if (activeDrawerException?.id === resolveModalException.id) {
        setActiveDrawerException((prev) => ({ 
          ...prev, 
          status: "Resolved", 
          resolutionNotes: fullNotes,
          resolvedAt: nowIso
        }));
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to resolve exception.", "error");
    }
  };

  const handleCreateException = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const newE = await addException({
        severity: newSeverity,
        category: newCat,
        stage: newStage,
        title: newTitle,
        assetOrOrder: newAssetOrOrder || "N/A",
        impactDescription: newImpact || "Escalated for immediate triage by shift command.",
        owner: "Unassigned",
        escalationLevel: newSeverity === "P1" ? "Level 3 (VP Operations)" : "Level 1 (Shift Supervisor)"
      });
      addToast(`Exception ${newE.id} logged in Control Tower!`);
      setIsCreateModalOpen(false);
      setNewTitle("");
      setNewImpact("");
      setNewAssetOrOrder("");
    } catch (err) {
      addToast(`Error logging exception: ${err.message}`, "error");
    }
  };

  const getSeverityBadge = (sev) => {
    switch (sev) {
      case "P1":
        return <Badge variant="rose">P1 - CRITICAL</Badge>;
      case "P2":
        return <Badge variant="amber">P2 - HIGH</Badge>;
      case "P3":
        return <Badge variant="cyan">P3 - MEDIUM</Badge>;
      case "P4":
        return <Badge variant="slate">P4 - LOW</Badge>;
      default:
        return <Badge variant="slate">{sev}</Badge>;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--text-primary)" }}>
              Alerts &amp; Control Tower
            </h1>
            <span
              onClick={() => setSelectedSeverity((prev) => (prev === "P1" ? "ALL" : "P1"))}
              style={{ cursor: "pointer" }}
              title="Click to filter Critical (P1) alerts"
            >
              <Badge variant={p1Count > 0 ? "rose" : "emerald"} dot>
                {p1Count > 0 ? `${p1Count} Critical Alerts Open` : "All Clear"}
              </Badge>
            </span>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
            Track active plant issues, assign team members, and mark problems as resolved.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Button variant="primary" icon={Plus} onClick={() => setIsCreateModalOpen(true)}>
            Report New Issue
          </Button>
        </div>
      </div>

      {/* Severity Ticker Cards */}
      <div className="grid-4">
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "ACTIVE" && selectedSeverity === "P1" ? "2px solid #DC2626" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Critical Alerts (P1)"
            value={p1Count.toString()}
            unit="active"
            trend={{ value: p1Count > 0 ? "Urgent" : "None", isPositive: p1Count === 0, text: p1Count > 0 ? "immediate action" : "all clear" }}
            icon={AlertOctagon}
            colorVariant="rose"
            onClick={() => {
              const next = selectedSeverity === "P1" && statusFilter === "ACTIVE" ? "ALL" : "P1";
              setSelectedSeverity(next);
              setStatusFilter(next === "ALL" ? "ALL" : "ACTIVE");
              scrollToList();
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "ACTIVE" && selectedSeverity === "P2" ? "2px solid #D97706" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="High Priority (P2)"
            value={p2Count.toString()}
            unit="active"
            trend={{ value: p2Count > 0 ? "4h Target" : "None", isPositive: p2Count === 0, text: p2Count > 0 ? "fix within 4 hrs" : "no high issues" }}
            icon={AlertTriangle}
            colorVariant="amber"
            onClick={() => {
              const next = selectedSeverity === "P2" && statusFilter === "ACTIVE" ? "ALL" : "P2";
              setSelectedSeverity(next);
              setStatusFilter(next === "ALL" ? "ALL" : "ACTIVE");
              scrollToList();
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "ACTIVE" && selectedSeverity === "P3" ? "2px solid #06B6D4" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Medium Warnings (P3)"
            value={p3Count.toString()}
            unit="active"
            trend={{ value: p3Count > 0 ? "24h Target" : "None", isPositive: true, text: p3Count > 0 ? "monitor today" : "no warnings" }}
            icon={Clock}
            colorVariant="cyan"
            onClick={() => {
              const next = selectedSeverity === "P3" && statusFilter === "ACTIVE" ? "ALL" : "P3";
              setSelectedSeverity(next);
              setStatusFilter(next === "ALL" ? "ALL" : "ACTIVE");
              scrollToList();
            }}
          />
        </div>
        <div
          style={{
            borderRadius: "10px",
            outline: statusFilter === "RESOLVED" ? "2px solid #059669" : "2px solid transparent",
            outlineOffset: "2px",
            transition: "outline-color 0.15s ease"
          }}
        >
          <StatCard
            title="Resolved Issues"
            value={resolvedCount.toString()}
            unit="closed"
            trend={{ value: resolvedCount > 0 ? "Closed" : "None", isPositive: true, text: resolvedCount > 0 ? "completed" : "none closed yet" }}
            icon={CheckCircle2}
            colorVariant="emerald"
            onClick={() => {
              setSelectedSeverity("ALL");
              setStatusFilter((prev) => (prev === "RESOLVED" ? "ALL" : "RESOLVED"));
              scrollToList();
            }}
          />
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", padding: "14px 20px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: "min(100%, 280px)" }}>
          <div style={{ position: "relative", width: "100%", maxWidth: "340px" }}>
            <Search size={15} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: "32px", height: "34px", fontSize: "12px" }}
              placeholder="Search issue, machine, or person..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Filter size={14} color="var(--text-muted)" />
            <select
              className="form-select"
              style={{ height: "34px", padding: "4px 10px", fontSize: "12px", width: "auto" }}
              value={selectedSeverity}
              onChange={(e) => {
                setStatusFilter("ALL");
                setSelectedSeverity(e.target.value);
              }}
            >
              <option value="ALL">All Priorities</option>
              <option value="P1">P1 - Critical</option>
              <option value="P2">P2 - High</option>
              <option value="P3">P3 - Medium</option>
              <option value="P4">P4 - Low</option>
            </select>
          </div>

          <select
            className="form-select"
            style={{ height: "34px", padding: "4px 10px", fontSize: "12px", width: "auto" }}
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="ALL">All Issue Types</option>
            {Array.from(new Set([
              ...exceptions.map((e) => e.category).filter(Boolean),
              "Production At Risk",
              "Quality / Food Safety",
              "Maintenance / Breakdown",
              "Material / Inventory",
              "Labour",
              "Customer / Shipment"
            ])).map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
      </Card>

      {/* Exception Queue List */}
      <div ref={listSectionRef} style={{ display: "flex", flexDirection: "column", gap: "12px", scrollMarginTop: "16px" }}>
        {loadError ? (
          <Card style={{ textAlign: "center", padding: "48px 24px" }}>
            <AlertTriangle size={40} style={{ color: "#D97706", margin: "0 auto 12px" }} />
            <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text-primary)" }}>
              Status unavailable
            </h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px", marginBottom: "14px" }}>
              {loadError}
            </p>
            <Button variant="secondary" onClick={() => refreshExceptions?.()}>
              Retry
            </Button>
          </Card>
        ) : filteredExceptions.length === 0 ? (
          <Card style={{ textAlign: "center", padding: "48px 24px" }}>
            <CheckCircle2 size={40} style={{ color: "#10B981", margin: "0 auto 12px" }} />
            <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text-primary)" }}>
              No Active Issues Found
            </h3>
            <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
              Everything is running normally. Click &quot;+ Report New Issue&quot; if you want to log a new problem.
            </p>
          </Card>
        ) : (
          filteredExceptions.map((exc) => {
            const isResolved = exc.status === "Resolved";

            return (
              <Card
                key={exc.id}
                interactive
                onClick={() => setActiveDrawerException(exc)}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  borderLeft: `4px solid ${exc.severity === "P1" ? "#EF4444" : exc.severity === "P2" ? "#F59E0B" : "#38BDF8"}`,
                  opacity: isResolved ? 0.7 : 1
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    {getSeverityBadge(exc.severity)}
                    <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
                      {exc.id}
                    </span>
                    {exc.stage && (
                      <Badge variant={exc.stage === "PROCESSING" ? "amber" : "cyan"}>
                        {exc.stage}
                      </Badge>
                    )}
                    <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 600 }}>
                      • {exc.category}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Badge variant={isResolved ? "emerald" : String(exc.status || "").toLowerCase() === "in review" ? "amber" : "rose"}>
                      {exc.status}
                    </Badge>
                    <span style={{ fontSize: "11px", color: isResolved ? "#10B981" : "var(--text-muted)", fontWeight: isResolved ? 600 : 400 }}>
                      {formatExceptionTime(exc)}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
                    {exc.title}
                  </h3>
                  {(exc.impactDescription || exc.impact || exc.description) &&
                    (exc.impactDescription || exc.impact || exc.description).trim() !== (exc.title || "").trim() && (
                    <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px" }}>
                      {exc.impactDescription || exc.impact || exc.description}
                    </p>
                  )}
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border-subtle)", fontSize: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "16px", color: "var(--text-muted)" }}>
                    <span>Machine / Order: <strong style={{ color: "var(--text-primary)" }}>{exc.assetOrOrder}</strong></span>
                    <span>Assigned To: <strong style={{ color: "#38BDF8" }}>{exc.owner}</strong></span>
                    <span>Priority Level: <strong style={{ color: "var(--text-secondary)" }}>{exc.escalationLevel}</strong></span>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    {!isResolved && (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={UserCheck}
                          onClick={(e) => {
                            e.stopPropagation();
                            openAssignModal(exc);
                          }}
                        >
                          {exc.owner && exc.owner !== "Unassigned" ? "Change Person" : "Assign Person"}
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          icon={CheckCircle2}
                          onClick={(e) => {
                            e.stopPropagation();
                            openResolveModal(exc);
                          }}
                        >
                          Mark Resolved
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={ChevronRight}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveDrawerException(exc);
                      }}
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Detail Drawer */}
      <Drawer
        isOpen={!!activeDrawerException}
        onClose={() => setActiveDrawerException(null)}
        title={`Issue Details: ${activeDrawerException?.id}`}
        subtitle={activeDrawerException?.category}
        width="540px"
        footer={
          activeDrawerException ? (
            activeDrawerException.status !== "Resolved" ? (
              <div style={{ display: "flex", gap: "10px" }}>
                <Button
                  variant="secondary"
                  icon={UserCheck}
                  onClick={() => openAssignModal(activeDrawerException)}
                >
                  {activeDrawerException.owner && activeDrawerException.owner !== "Unassigned" ? "Change Person" : "Assign Person"}
                </Button>
                <Button
                  variant="success"
                  icon={CheckCircle2}
                  onClick={() => openResolveModal(activeDrawerException)}
                >
                  Mark Resolved
                </Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setActiveDrawerException(null)}>
                Close
              </Button>
            )
          ) : null
        }
      >
        {activeDrawerException && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
              {getSeverityBadge(activeDrawerException.severity)}
              <Badge variant={activeDrawerException.status === "Resolved" ? "emerald" : "amber"}>
                {activeDrawerException.status}
              </Badge>
            </div>

            <div style={{ padding: "14px", borderRadius: "8px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)" }}>
              <h4 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>{activeDrawerException.title}</h4>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "6px", lineHeight: 1.6 }}>
                {activeDrawerException.impactDescription}
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Machine / Order:</span>
                <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{activeDrawerException.assetOrOrder}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Plant Area:</span>
                <span style={{ fontWeight: 600, color: activeDrawerException.stage === "PROCESSING" ? "#F59E0B" : "#38BDF8" }}>
                  {activeDrawerException.stage || "PACKAGING"}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Assigned Person:</span>
                <span style={{ fontWeight: 600, color: "#38BDF8" }}>{activeDrawerException.owner}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Priority Level:</span>
                <span style={{ fontWeight: 600, color: "#F59E0B" }}>{activeDrawerException.escalationLevel}</span>
              </div>
              {activeDrawerException.workOrderNumber && (
                <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                  <span style={{ color: "var(--text-muted)" }}>Linked Work Order:</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(`/maintenance/work-orders/${activeDrawerException.workOrderId || activeDrawerException.workOrderNumber}`);
                      setActiveDrawerException(null);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      fontWeight: 700,
                      fontFamily: "var(--font-mono)",
                      color: "#38BDF8",
                      textDecoration: "underline"
                    }}
                  >
                    {activeDrawerException.workOrderNumber}{activeDrawerException.workOrderStatus ? ` (${activeDrawerException.workOrderStatus})` : ""}
                  </button>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>Reported At:</span>
                <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                  {activeDrawerException.createdAt ? new Date(activeDrawerException.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Recently"}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ color: "var(--text-muted)" }}>
                  {activeDrawerException.status === "Resolved" ? "Resolved At:" : "Duration Active:"}
                </span>
                <span style={{ fontWeight: 600, color: activeDrawerException.status === "Resolved" ? "#10B981" : "var(--text-primary)" }}>
                  {activeDrawerException.status === "Resolved"
                    ? (activeDrawerException.resolvedAt ? new Date(activeDrawerException.resolvedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Verified Closed")
                    : formatExceptionTime(activeDrawerException).replace("Open: ", "")}
                </span>
              </div>
            </div>

            {/* Resolution Verification & Audit Sign-off Box */}
            {activeDrawerException.status === "Resolved" && (
              <div style={{ padding: "14px", borderRadius: "8px", backgroundColor: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.25)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#10B981", fontWeight: 700, fontSize: "13px" }}>
                  <CheckCircle2 size={16} />
                  <span>Resolution Sign-off & Audit Notes</span>
                </div>
                <p style={{ fontSize: "12px", color: "var(--text-primary)", marginTop: "8px", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                  {activeDrawerException.resolutionNotes || "Corrective actions verified and equipment returned to operational clearance."}
                </p>
              </div>
            )}

            {activeDrawerException.linkedRoute && (
              <Button
                variant="primary"
                icon={ExternalLink}
                style={{ width: "100%", marginTop: "10px" }}
                onClick={() => {
                  navigate(activeDrawerException.linkedRoute);
                  setActiveDrawerException(null);
                }}
              >
                {activeDrawerException.actionButtonLabel || "Go to Target Module"}
              </Button>
            )}
          </div>
        )}
      </Drawer>

      {/* Assign Modal */}
      <Modal
        isOpen={!!assignModalException}
        onClose={() => setAssignModalException(null)}
        title={assignModalException?.owner && assignModalException?.owner !== "Unassigned" ? "Change Assigned Person" : "Assign Person"}
        subtitle={`Choose who will handle issue ${assignModalException?.id}`}
      >
        <form onSubmit={handleAssign} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="form-group">
            <label className="form-label">Assign To</label>
            <input
              type="text"
              className="form-input"
              list="registered-owners-list"
              placeholder="Type owner name or select existing..."
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              required
            />
            {availableOwners.length > 0 && (
              <datalist id="registered-owners-list">
                {availableOwners.map((staff) => (
                  <option key={staff} value={staff} />
                ))}
              </datalist>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Priority Level</label>
            <select className="form-select" value={newEscalation} onChange={(e) => setNewEscalation(e.target.value)}>
              <option value="Level 1 (Shift Supervisor)">Level 1 (Shift Supervisor - Response in 30m)</option>
              <option value="Level 2 (Plant Ops Manager)">Level 2 (Plant Ops Manager - Response in 15m)</option>
              <option value="Level 3 (VP Operations & Safety)">Level 3 (VP Operations & Safety - Immediate Paging)</option>
            </select>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "12px" }}>
            <Button variant="secondary" onClick={() => setAssignModalException(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" icon={UserCheck}>
              Save Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Resolve Modal */}
      <Modal
        isOpen={!!resolveModalException}
        onClose={() => setResolveModalException(null)}
        title="Close & Resolve Issue"
        subtitle={`Enter what was fixed for ${resolveModalException?.id}`}
      >
        <form onSubmit={handleResolve} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="form-group">
            <label className="form-label">Resolved By</label>
            <input
              type="text"
              className="form-input"
              value={resolverName}
              onChange={(e) => setResolverName(e.target.value)}
              placeholder="e.g. Plant Manager"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">What Was Fixed? *</label>
            <textarea
              className="form-textarea"
              rows={4}
              placeholder="Describe the root cause fix, parts replaced, or QA clearance verification..."
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              required
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "12px" }}>
            <Button variant="secondary" onClick={() => setResolveModalException(null)}>
              Cancel
            </Button>
            <Button variant="success" type="submit" icon={CheckCircle2}>
              Mark Resolved
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create New Exception Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Report New Issue"
        subtitle="Submit a new plant issue or breakdown"
      >
        <form onSubmit={handleCreateException} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="form-group">
            <label className="form-label">Priority</label>
            <select className="form-select" value={newSeverity} onChange={(e) => setNewSeverity(e.target.value)}>
              <option value="P1">P1 - Critical (Immediate Production Halt Risk)</option>
              <option value="P2">P2 - High (Degraded Speed / 4h Window)</option>
              <option value="P3">P3 - Medium (Operational Warning / 24h Window)</option>
              <option value="P4">P4 - Low (Informational Discrepancy)</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Issue Type</label>
            <select className="form-select" value={newCat} onChange={(e) => setNewCat(e.target.value)}>
              <option value="Production At Risk">Production At Risk</option>
              <option value="Quality / Food Safety">Quality / Food Safety</option>
              <option value="Maintenance / Breakdown">Maintenance / Breakdown</option>
              <option value="Material / Inventory">Material / Inventory</option>
              <option value="Labour">Labour</option>
              <option value="Customer / Shipment">Customer / Shipment</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Plant Area</label>
            <select className="form-select" value={newStage} onChange={(e) => setNewStage(e.target.value)}>
              <option value="PROCESSING">PROCESSING</option>
              <option value="PACKAGING">PACKAGING</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Issue Title *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Smokehouse #2 Temp Drift"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Machine or Order</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. N & N Mixer 450 EF or Order #"
              value={newAssetOrOrder}
              onChange={(e) => setNewAssetOrOrder(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Details / Impact</label>
            <textarea
              className="form-textarea"
              rows={3}
              placeholder="Explain the operational consequence and immediate risk..."
              value={newImpact}
              onChange={(e) => setNewImpact(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "12px" }}>
            <Button variant="secondary" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" icon={Plus}>
              Submit Issue
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
