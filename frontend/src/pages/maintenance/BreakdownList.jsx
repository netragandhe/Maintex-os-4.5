import React, { useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  AlertTriangle,
  Plus,
  Clock,
  Wrench,
  CheckCircle2,
  DollarSign,
  Search,
  RotateCcw,
  ExternalLink,
  Edit,
  Eye,
  UserCheck,
  FileText,
  History,
  CheckSquare,
  SearchCode,
  ShieldAlert,
  ArrowRight,
  User,
  Filter,
  Trash2,
  X
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { StatCard } from "../../components/common/StatCard";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { DataTable } from "../../components/tables/DataTable";
import { Modal } from "../../components/common/Modal";
import { useCMMS } from "../../context/CMMSContext";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { isPathAllowedForRole } from "../../context/navAccess";
import { useMasterData } from "../../context/MasterDataContext";
import maintenanceService from "../../services/maintenanceService";
import { CLIENT_BRANDING } from "../../config/branding";

export function BreakdownList() {
  const { currentRole } = useRole() || {};
  const { employees = [] } = useMasterData() || {};
  const currentUserName = currentRole?.user?.name || "";
  const currentUserId = currentRole?.user?.id || "";
  const [eligibleTechnicians, setEligibleTechnicians] = useState([]);
  const [newFailureCodes, setNewFailureCodes] = useState([]);
  const [editFailureCodes, setEditFailureCodes] = useState([]);
  const [loadingNewCodes, setLoadingNewCodes] = useState(false);
  const [loadingEditCodes, setLoadingEditCodes] = useState(false);
  const [newFormError, setNewFormError] = useState("");
  const staffOptions = eligibleTechnicians;
  const exportPrefix = String(CLIENT_BRANDING?.companyName || "PlanForge").replace(/[^a-z0-9]+/gi, "_");
  const {
    breakdowns = [],
    setBreakdowns,
    reportBreakdown,
    updateBreakdown,
    updateBreakdownStatus,
    resolveBreakdown,
    deleteBreakdown,
    addWorkOrder,
    assets = []
  } = useCMMS();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const tableRef = useRef(null);
  const scrollToTable = () => {
    setTimeout(() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  React.useEffect(() => {
    const fetchBDs = async () => {
      try {
        const res = await maintenanceService.getBreakdowns();
        const list = Array.isArray(res) ? res : (res?.data || []);
        if (Array.isArray(list) && setBreakdowns) {
          setBreakdowns(list);
        }
      } catch (err) {
        console.warn("API breakdown fetch notice:", err.message || err);
      }
    };
    fetchBDs();
    maintenanceService.getTechnicians()
      .then((res) => {
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setEligibleTechnicians(list);
      })
      .catch(() => setEligibleTechnicians([]));
  }, [setBreakdowns]);

  // Filters State
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [stageFilter, setStageFilter] = useState("ALL"); // ALL | PROCESSING | PACKAGING
  const [searchQuery, setSearchQuery] = useState("");

  const getBreakdownStage = (b) => {
    if (b.stage === "PROCESSING" || b.stage === "PACKAGING") return b.stage;
    const str = `${b.assetName || ""} ${b.assetId || ""} ${b.line || ""}`.toLowerCase();
    if (
      str.includes("vessel") ||
      str.includes("mixer") ||
      str.includes("cooker") ||
      str.includes("blend") ||
      str.includes("pasteuriz") ||
      str.includes("tank") ||
      str.includes("kettle") ||
      str.includes("homogeniz") ||
      str.includes("agitator") ||
      str.includes("heat exchanger") ||
      str.includes("cip") ||
      str.includes("ferment") ||
      str.includes("batching") ||
      str.includes("formulation") ||
      str.includes("processing")
    ) {
      return "PROCESSING";
    }
    return "PACKAGING";
  };

  // Modals State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isCreateWOModalOpen, setIsCreateWOModalOpen] = useState(false);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [selectedBreakdown, setSelectedBreakdown] = useState(null);

  // New Breakdown Form State
  const [newForm, setNewForm] = useState({
    assetId: assets[0]?.id || "",
    symptom: "",
    failureCategory: "Mechanical",
    failureCode: "",
    severity: "High",
    reportedBy: currentUserName,
    technician: "",
    durationMinutes: 0,
    productionLossUnits: 0,
    downtimeCostUSD: 0
  });

  // Edit Breakdown Form State
  const [editForm, setEditForm] = useState({
    symptom: "",
    failureCategory: "Mechanical",
    failureCode: "",
    severity: "High",
    status: "Open",
    technician: "",
    reportedBy: "",
    durationMinutes: 0
  });

  // Assign Tech Form State
  const [assignTech, setAssignTech] = useState("");

  // Create WO Form State
  const [woForm, setWoForm] = useState({
    title: "",
    priority: "P2 - High",
    type: "Emergency",
    technician: ""
  });

  // Resolve Form State
  const [resolveForm, setResolveForm] = useState({
    resolutionNotes: "",
    rootCause: "",
    partsReplaced: "",
    downtimeMinutes: ""
  });

  React.useEffect(() => {
    let active = true;
    setLoadingNewCodes(true);
    maintenanceService.getFailureCodes(newForm.failureCategory)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setNewFailureCodes(list);
      })
      .catch(() => {
        if (active) setNewFailureCodes([]);
      })
      .finally(() => {
        if (active) setLoadingNewCodes(false);
      });
    return () => { active = false; };
  }, [newForm.failureCategory]);

  React.useEffect(() => {
    let active = true;
    if (!isEditModalOpen) return;
    setLoadingEditCodes(true);
    maintenanceService.getFailureCodes(editForm.failureCategory)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setEditFailureCodes(list);
      })
      .catch(() => {
        if (active) setEditFailureCodes([]);
      })
      .finally(() => {
        if (active) setLoadingEditCodes(false);
      });
    return () => { active = false; };
  }, [isEditModalOpen, editForm.failureCategory]);

  const isCurrentUserEligibleTech = useMemo(() => {
    return Boolean(currentUserId && eligibleTechnicians.some((t) => t.id === currentUserId));
  }, [currentUserId, eligibleTechnicians]);

  const resolveTechnicianLabel = (val) => {
    if (!val) return "Unassigned";
    const found = eligibleTechnicians.find((t) => t.id === val || t.name === val);
    return found ? found.name : val;
  };

  const formatDuration = (totalMinutes) => {
    const mins = Math.round(Number(totalMinutes) || 0);
    if (mins <= 0) return "0m";
    const days = Math.floor(mins / 1440);
    const hours = Math.floor((mins % 1440) / 60);
    const remMins = mins % 60;
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (remMins > 0 || parts.length === 0) parts.push(`${remMins}m`);
    return parts.join(" ");
  };

  // Active Count & Metrics
  const activeCount = breakdowns.filter((b) => b.status !== "Resolved" && b.status !== "Closed").length;
  const resolvedBreakdowns = breakdowns.filter((b) => b.status === "Resolved" || b.status === "Closed");
  const avgMttrMin = resolvedBreakdowns.length > 0
    ? Math.round(resolvedBreakdowns.reduce((sum, b) => sum + (Number(b.durationMinutes) || 0), 0) / resolvedBreakdowns.length)
    : 0;
  const getEffectiveDurationMin = (b) => {
    const stored = Number(b?.durationMinutes) || 0;
    const isClosed = b?.status === "Resolved" || b?.status === "Closed";
    if (!isClosed && b?.startTime) {
      let start;
      if (typeof b.startTime === "string") {
        start = !b.startTime.endsWith("Z") && !b.startTime.includes("+") && !b.startTime.slice(10).includes("-")
          ? new Date(b.startTime.replace(" ", "T") + "Z")
          : new Date(b.startTime);
      } else {
        start = new Date(b.startTime);
      }
      if (!isNaN(start.getTime())) {
        return Math.max(stored, Math.floor((Date.now() - start.getTime()) / 60000));
      }
    }
    return stored;
  };
  const totalDowntimeMin = breakdowns.reduce((sum, b) => sum + getEffectiveDurationMin(b), 0);
  const totalCostUSD = breakdowns.reduce((sum, b) => sum + (b.impact?.downtimeCostUSD || 0), 0);
  const processingBdCount = breakdowns.filter((b) => getBreakdownStage(b) === "PROCESSING").length;
  const packagingBdCount = breakdowns.filter((b) => getBreakdownStage(b) === "PACKAGING").length;

  // Helper for Severity normalization
  const getSeverity = (b) => b.severity || (b.impact?.safetyRisk === "Critical" ? "Critical" : "High");
  const getReportedBy = (b) => b.reportedBy || "Shift Line Operator";
  const getRelatedWO = (b) => b.linkedWorkOrder || b.relatedWorkOrder || "-";
  const getResolution = (b) => b.resolution || b.repairAction || (b.status === "Resolved" ? "Repaired and test run passed" : "Under investigation");

  // Local Timezone Formatter (converts UTC to local Indian Standard Time / user timezone)
  const formatBreakdownTime = (val) => {
    if (!val) return "-";
    try {
      let d;
      if (typeof val === "string") {
        if (!val.endsWith("Z") && !val.includes("+") && !val.slice(10).includes("-")) {
          d = new Date(val.replace(" ", "T") + "Z");
        } else {
          d = new Date(val);
        }
      } else {
        d = new Date(val);
      }
      if (isNaN(d.getTime())) return val;
      return d.toLocaleDateString(undefined, {
        day: "2-digit",
        month: "short",
        year: "numeric"
      }) + " " + d.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
    } catch {
      return val;
    }
  };

  // Live Downtime Calculator (calculates elapsed time from startTime for open breakdowns)
  const getDowntimeDisplay = (row) => {
    if (!row) return "0m";
    const isClosed = row.status === "Resolved" || row.status === "Closed";
    let mins = Number(row.durationMinutes) || 0;
    if (!isClosed && row.startTime) {
      try {
        let start;
        if (typeof row.startTime === "string") {
          if (!row.startTime.endsWith("Z") && !row.startTime.includes("+") && !row.startTime.slice(10).includes("-")) {
            start = new Date(row.startTime.replace(" ", "T") + "Z");
          } else {
            start = new Date(row.startTime);
          }
        } else {
          start = new Date(row.startTime);
        }
        if (!isNaN(start.getTime())) {
          const elapsed = Math.max(1, Math.floor((Date.now() - start.getTime()) / 60000));
          return formatDuration(elapsed);
        }
      } catch (_) {}
    }
    return formatDuration(mins);
  };

  // Filtered Breakdowns
  const filteredBreakdowns = useMemo(() => {
    return breakdowns.filter((b) => {
      const currentStatus = b.status || "Open";
      const currentSeverity = getSeverity(b);
      const currentStage = getBreakdownStage(b);
      const matchesStatus = statusFilter === "ALL" || currentStatus === statusFilter;
      const matchesSeverity = severityFilter === "ALL" || currentSeverity === severityFilter;
      const matchesStage = stageFilter === "ALL" || currentStage === stageFilter;
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        b.id?.toLowerCase().includes(query) ||
        b.assetName?.toLowerCase().includes(query) ||
        b.assetId?.toLowerCase().includes(query) ||
        b.symptom?.toLowerCase().includes(query) ||
        b.failureCategory?.toLowerCase().includes(query) ||
        b.failureCode?.toLowerCase().includes(query) ||
        b.technician?.toLowerCase().includes(query) ||
        b.line?.toLowerCase().includes(query);

      return matchesStatus && matchesSeverity && matchesStage && matchesSearch;
    });
  }, [breakdowns, statusFilter, severityFilter, stageFilter, searchQuery]);

  // Handlers
  const handleOpenReportModal = () => {
    setNewFormError("");
    setNewForm({
      assetId: assets[0]?.id || "",
      symptom: "",
      failureCategory: "Mechanical",
      failureCode: "",
      severity: "High",
      reportedBy: currentUserName,
      technician: isCurrentUserEligibleTech ? currentUserId : "",
      durationMinutes: 0,
      productionLossUnits: 0,
      downtimeCostUSD: 0
    });
    setIsReportModalOpen(true);
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!newForm.symptom.trim()) {
      setNewFormError("Please describe the breakdown symptom.");
      addToast("Please describe the breakdown symptom", "error");
      return;
    }
    setNewFormError("");
    const sev = String(newForm.severity || "").toUpperCase();
    const isCritical = sev === "CRITICAL";
    if (isCritical && !window.confirm("This is a Critical breakdown and will halt the line (mark asset DOWN). Continue?")) {
      return;
    }
    const asset = assets.find((a) => a.id === newForm.assetId || a.assetCode === newForm.assetId || a.dbId === newForm.assetId);
    const resolvedAssetId = asset?.dbId || asset?.assetCode || newForm.assetId;

    let newBD;
    try {
    newBD = await reportBreakdown({
      assetId: resolvedAssetId,
      assetName: asset?.name || newForm.assetId,
      plant: asset?.plant || "",
      department: asset?.department || "",
      line: asset?.line || null,
      failureCode: newForm.failureCode || undefined,
      failureCategory: newForm.failureCategory,
      symptom: newForm.symptom.trim(),
      severity: newForm.severity,
      status: "Open",
      reportedBy: newForm.reportedBy.trim(),
      technician: newForm.technician || undefined,
      durationMinutes: Number(newForm.durationMinutes) || 0,
      productionLossUnits: parseInt(newForm.productionLossUnits) || 0,
      downtimeCostUSD: parseInt(newForm.downtimeCostUSD) || 0,
      impact: {
        productionLossUnits: parseInt(newForm.productionLossUnits) || 0,
        downtimeCostUSD: parseInt(newForm.downtimeCostUSD) || 0,
        safetyRisk: newForm.severity,
        scrapRatePercent: 0
      }
    });
    } catch (err) {
      addToast(`Breakdown was not saved: ${err?.message || "server error"}`, "error");
      return;
    }

    addToast(
      isCritical
        ? `Breakdown ${newBD?.id || "reported"} saved in database! Line halted.`
        : `Breakdown ${newBD?.id || "reported"} saved in database! Breakdown logged – line running.`,
      isCritical ? "warning" : "info"
    );
    setIsReportModalOpen(false);
    setNewFormError("");
  };

  const handleOpenView = (bd) => {
    setSelectedBreakdown(bd);
    setIsViewModalOpen(true);
  };

  const handleOpenEdit = (bd) => {
    setSelectedBreakdown(bd);
    setEditForm({
      symptom: bd.symptom || "",
      failureCategory: bd.failureCategory || "Mechanical",
      failureCode: bd.failureCode || "",
      severity: getSeverity(bd),
      status: bd.status || "Open",
      technician: bd.technician || "",
      reportedBy: getReportedBy(bd),
      durationMinutes: bd.durationMinutes !== undefined ? bd.durationMinutes : 0
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!selectedBreakdown) return;
    await updateBreakdown(selectedBreakdown.id, {
      ...editForm,
      durationMinutes: Number(editForm.durationMinutes) || 0
    });
    addToast(`Breakdown ${selectedBreakdown.id} updated in database.`, "success");
    setIsEditModalOpen(false);
  };

  const handleOpenAssign = (bd) => {
    setSelectedBreakdown(bd);
    setAssignTech(bd.technicianId || bd.technician || (isCurrentUserEligibleTech ? currentUserId : ""));
    setIsAssignModalOpen(true);
  };

  const handleConfirmAssign = async (e) => {
    e.preventDefault();
    if (!selectedBreakdown) return;
    await updateBreakdown(selectedBreakdown.id, {
      technician: assignTech || undefined,
      status: selectedBreakdown.status === "Open" ? "Assigned" : selectedBreakdown.status
    });
    addToast(`Technician ${resolveTechnicianLabel(assignTech)} dispatched and saved in database.`, "success");
    setIsAssignModalOpen(false);
  };

  const handleOpenCreateWO = (bd) => {
    setSelectedBreakdown(bd);
    setWoForm({
      title: `Emergency Repair: ${bd.symptom || bd.assetName}`,
      priority: getSeverity(bd) === "Critical" ? "P1 - Critical" : "P2 - High",
      type: "Emergency",
      technician: bd.technicianId || bd.technician || (isCurrentUserEligibleTech ? currentUserId : "")
    });
    setIsCreateWOModalOpen(true);
  };

  const handleConfirmCreateWO = async (e) => {
    e.preventDefault();
    if (!selectedBreakdown) return;
    let createdWO;
    try {
    createdWO = await addWorkOrder({
      title: woForm.title,
      assetId: selectedBreakdown.assetId,
      assetName: selectedBreakdown.assetName,
      type: woForm.type,
      priority: woForm.priority,
      status: "In Progress",
      assignedTechnician: woForm.technician,
      description: `Generated from Breakdown ${selectedBreakdown.id}. Symptom: ${selectedBreakdown.symptom}`
    });
    } catch (err) {
      addToast(`Work order was not created: ${err?.message || "server error"}`, "error");
      return;
    }

    await updateBreakdown(selectedBreakdown.id, {
      linkedWorkOrder: createdWO?.woNumber || createdWO?.id,
      status: "In Progress"
    });

    addToast(`Work Order created and linked to ${selectedBreakdown.id}!`, "success");
    setIsCreateWOModalOpen(false);
  };

  const handleStartInvestigation = async (bd) => {
    await updateBreakdownStatus(bd.id, "Investigating", "Root cause investigation initiated.");
    addToast(`Investigation started for ${bd.id}. Status changed to 'Investigating'.`, "info");
  };

  const handleOpenResolve = (bd) => {
    setSelectedBreakdown(bd);
    setResolveForm({
      resolutionNotes: bd.repairAction || "",
      rootCause: bd.rootCause || "",
      partsReplaced: "",
      downtimeMinutes: bd.durationMinutes || ""
    });
    setIsResolveModalOpen(true);
  };

  const handleConfirmResolve = async (e) => {
    e.preventDefault();
    if (!selectedBreakdown) return;
    await resolveBreakdown(selectedBreakdown.id, {
      resolution: resolveForm.resolutionNotes,
      repairAction: resolveForm.resolutionNotes,
      rootCause: resolveForm.rootCause,
      durationMinutes: parseInt(resolveForm.downtimeMinutes) || 45,
      status: "Resolved"
    });
    addToast(`Breakdown ${selectedBreakdown.id} resolved in database! Machine returned to Operational state.`, "success");
    setIsResolveModalOpen(false);
  };

  const handleCloseBreakdown = async (bd) => {
    await updateBreakdownStatus(bd.id, "Closed", "Verified and closed by shift supervisor.");
    addToast(`Breakdown ${bd.id} verified and closed in database.`, "success");
  };

  const handleDeleteBreakdown = async (bd) => {
    await deleteBreakdown(bd.id);
    addToast(`Breakdown ${bd.id} deleted from database.`, "info");
  };

  // Severity Badge Helper
  const renderSeverityBadge = (sev) => {
    switch (sev) {
      case "Critical":
        return <Badge variant="rose">Critical</Badge>;
      case "High":
        return <Badge variant="amber">High</Badge>;
      case "Medium":
        return <Badge variant="cyan">Medium</Badge>;
      default:
        return <Badge variant="slate">{sev || "Standard"}</Badge>;
    }
  };

  // Status Badge Helper
  const renderStatusBadge = (st) => {
    switch (st) {
      case "Open":
        return <Badge variant="amber" dot>Open</Badge>;
      case "Investigating":
        return <Badge variant="cyan" dot>Investigating</Badge>;
      case "Assigned":
        return <Badge variant="blue">Assigned</Badge>;
      case "In Progress":
        return <Badge variant="cyan" dot>In Progress</Badge>;
      case "Resolved":
        return <Badge variant="emerald">Resolved</Badge>;
      case "Closed":
        return <Badge variant="slate">Closed</Badge>;
      default:
        return <Badge variant="slate">{st || "Open"}</Badge>;
    }
  };

  // Table Columns
  const columns = [
    {
      header: "Breakdown ID",
      accessor: "id",
      headerStyle: {
        width: "100%", maxWidth: "185px",
        minWidth: "185px",
        paddingLeft: "20px",
        whiteSpace: "nowrap"
      },
      cellStyle: {
        width: "100%", maxWidth: "185px",
        minWidth: "185px",
        paddingLeft: "20px",
        whiteSpace: "nowrap"
      },
      render: (val, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: "10px", whiteSpace: "nowrap" }}>
          <div style={{ padding: "8px", borderRadius: "8px", backgroundColor: "rgba(239, 68, 68, 0.12)", color: "#DC2626", flexShrink: 0 }}>
            <AlertOctagon size={16} />
          </div>
          <div style={{ whiteSpace: "nowrap" }}>
            <div style={{ fontWeight: 700, color: "var(--text-primary)", fontFamily: "var(--font-mono)", whiteSpace: "nowrap" }}>{row.id}</div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", whiteSpace: "nowrap" }}>{formatBreakdownTime(row.startTime)}</div>
          </div>
        </div>
      )
    },
    {
      header: "Asset & Line",
      accessor: "assetName",
      headerStyle: { minWidth: "170px" },
      cellStyle: { minWidth: "170px" },
      render: (val, row) => (
        <div>
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#38BDF8" }}>
            {row.assetId} — {row.assetName}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            {row.line || "Not mapped"} • {row.department || "—"}
          </div>
        </div>
      )
    },
    {
      header: "Failure Mode",
      accessor: "failureCategory",
      headerStyle: { minWidth: "140px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "140px", whiteSpace: "nowrap" },
      render: (val, row) => (
        <div>
          {row.failureCode ? (
            <Badge variant="rose">{row.failureCode}</Badge>
          ) : (
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>No code</span>
          )}
          <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
            {val || "—"}
          </div>
        </div>
      )
    },
    {
      header: "Stage",
      accessor: "stage",
      headerStyle: { minWidth: "120px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "120px", whiteSpace: "nowrap" },
      render: (_, row) => {
        const stg = getBreakdownStage(row);
        return stg === "PROCESSING" ? (
          <Badge variant="purple">Processing</Badge>
        ) : (
          <Badge variant="blue">Packaging</Badge>
        );
      }
    },
    {
      header: "Severity",
      accessor: "severity",
      headerStyle: { minWidth: "110px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "110px", whiteSpace: "nowrap" },
      render: (_, row) => renderSeverityBadge(getSeverity(row))
    },
    {
      header: "Status",
      accessor: "status",
      headerStyle: { minWidth: "130px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "130px", whiteSpace: "nowrap" },
      render: (val) => renderStatusBadge(val || "Open")
    },
    {
      header: "Downtime",
      accessor: "durationMinutes",
      headerStyle: { minWidth: "110px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "110px", whiteSpace: "nowrap" },
      render: (_, row) => (
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", fontWeight: 700, color: "#EF4444" }}>
          {getDowntimeDisplay(row)}
        </span>
      )
    },
    {
      header: "Assigned Tech",
      accessor: "technician",
      headerStyle: { minWidth: "140px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "140px", whiteSpace: "nowrap" },
      render: (val) => (
        <span style={{ fontSize: "12px", color: "var(--text-primary)", fontWeight: 500 }}>
          {val || "Unassigned"}
        </span>
      )
    },
    {
      header: "Related WO",
      accessor: "linkedWorkOrder",
      headerStyle: { minWidth: "130px", whiteSpace: "nowrap" },
      cellStyle: { minWidth: "130px", whiteSpace: "nowrap" },
      render: (_, row) => {
        const wo = getRelatedWO(row);
        const canOpenWo = wo !== "-" && isPathAllowedForRole(currentRole?.id, `/maintenance/work-orders/${wo}`, currentRole?.defaultRoute);
        return wo !== "-" ? (
          canOpenWo ? (
            <span
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/maintenance/work-orders/${wo}`);
              }}
              style={{ fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--accent-blue)", cursor: "pointer", textDecoration: "underline" }}
            >
              {wo}
            </span>
          ) : (
            <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
              {wo}
            </span>
          )
        ) : (
          <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>-</span>
        );
      }
    },
    {
      header: "Actions",
      accessor: "actions",
      sortable: false,
      headerStyle: {
        width: "100%", maxWidth: "280px",
        minWidth: "min(100%, 280px)",
        textAlign: "right",
        whiteSpace: "nowrap",
        paddingRight: "20px"
      },
      cellStyle: {
        width: "100%", maxWidth: "280px",
        minWidth: "min(100%, 280px)",
        textAlign: "right",
        whiteSpace: "nowrap",
        paddingRight: "20px"
      },
      render: (_, row) => {
        const status = row.status || "Open";
        const isClosed = status === "Closed";
        const isResolved = status === "Resolved";
        const isInvestigatingOrInProgress =
          status === "Investigating" || status === "In Progress" || status === "Active Repair";
        const isUnassigned = !row.technician || row.technician === "Unassigned";

        return (
          <div className="table-actions-strip" onClick={(e) => e.stopPropagation()}>
            {/* View */}
            <button
              type="button"
              className="table-btn table-btn-view"
              onClick={() => handleOpenView(row)}
              title="View Breakdown Dossier"
            >
              <Eye size={13} color="#C89547" />
              <span>View</span>
            </button>

            {/* Edit (if not closed) */}
            {!isClosed && (
              <button
                type="button"
                className="table-btn table-btn-edit"
                onClick={() => handleOpenEdit(row)}
                title="Edit Breakdown Details"
              >
                <Edit size={13} color="#8C5B23" />
                <span>Edit</span>
              </button>
            )}

            {/* Contextual: Assign (if open & unassigned) */}
            {status === "Open" && isUnassigned && (
              <button
                type="button"
                className="table-btn table-btn-assign"
                onClick={() => handleOpenAssign(row)}
                title="Assign Technician"
              >
                <UserCheck size={13} />
                <span>Assign</span>
              </button>
            )}

            {/* Contextual: + WO (if no linked work order & not closed) */}
            {(!row.linkedWorkOrder || row.linkedWorkOrder === "-") && !isClosed && (
              <button
                type="button"
                className="table-btn table-btn-wo"
                onClick={() => handleOpenCreateWO(row)}
                title="Generate Work Order"
              >
                <Plus size={12} />
                <span>+ WO</span>
              </button>
            )}

            {/* Contextual: Investigate (if open & assigned) */}
            {status === "Open" && !isUnassigned && (
              <button
                type="button"
                className="table-btn table-btn-investigate"
                onClick={() => handleStartInvestigation(row)}
                title="Start Diagnostic Investigation"
              >
                <SearchCode size={13} />
                <span>Investigate</span>
              </button>
            )}

            {/* Contextual: Resolve (if Investigating or In Progress) */}
            {isInvestigatingOrInProgress && (
              <button
                type="button"
                className="table-btn table-btn-resolve"
                onClick={() => handleOpenResolve(row)}
                title="Resolve Breakdown"
              >
                <CheckCircle2 size={13} />
                <span>Resolve</span>
              </button>
            )}

            {/* Contextual: Close (if Resolved) */}
            {isResolved && (
              <button
                type="button"
                className="table-btn table-btn-close"
                onClick={() => handleCloseBreakdown(row)}
                title="Verify & Close Breakdown"
              >
                <CheckSquare size={13} color="#6B5B4E" />
                <span>Close</span>
              </button>
            )}

            {/* Closed Tag */}
            {isClosed && (
              <span className="badge badge-slate" style={{ fontSize: "10px", padding: "2px 7px" }}>
                Closed
              </span>
            )}

            {/* Delete */}
            <button
              type="button"
              className="table-btn table-btn-delete"
              onClick={() => handleDeleteBreakdown(row)}
              title="Delete Breakdown Record"
              style={{ color: "#EF4444" }}
            >
              <Trash2 size={13} color="#EF4444" />
              <span>Delete</span>
            </button>
          </div>
        );
      }
    }
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1600px", margin: "0 auto", minWidth: 0 }}>
      {/* Top Header & Report Button */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", width: "100%" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(18px, 4vw, 24px)", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.3px", lineHeight: 1.2 }}>
              Breakdown Management
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button variant="danger" icon={AlertOctagon} onClick={handleOpenReportModal} style={{ fontSize: "12px", padding: "7px 14px" }}>
            + Report Breakdown
          </Button>
        </div>
      </div>

      {/* KPI Tickers Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: "12px",
          width: "100%"
        }}
      >
        <StatCard
          title="Open Breakdowns"
          value={activeCount.toString()}
          unit="active"
          icon={AlertOctagon}
          colorVariant="rose"
          style={statusFilter === "Open" ? { border: "2px solid #DC2626" } : undefined}
          onClick={() => { setStatusFilter((prev) => (prev === "Open" ? "ALL" : "Open")); scrollToTable(); }}
        />
        <StatCard
          title="Total Downtime"
          value={formatDuration(totalDowntimeMin)}
          unit=""
          icon={Clock}
          colorVariant="amber"
          onClick={() => { setStatusFilter("ALL"); setSeverityFilter("ALL"); scrollToTable(); }}
        />
        <StatCard
          title="Downtime Cost"
          value={`$${totalCostUSD.toLocaleString()}`}
          unit="USD"
          icon={DollarSign}
          colorVariant="rose"
          onClick={() => { setStatusFilter("ALL"); setSeverityFilter("ALL"); scrollToTable(); }}
        />
        <StatCard
          title="Avg Repair Time"
          value={formatDuration(avgMttrMin)}
          unit=""
          icon={CheckCircle2}
          colorVariant="cyan"
          style={statusFilter === "Resolved" ? { border: "2px solid #0284C7" } : undefined}
          onClick={() => { setStatusFilter((prev) => (prev === "Resolved" ? "ALL" : "Resolved")); scrollToTable(); }}
        />
      </div>

      {/* Filter Toolbar */}
      <Card style={{ padding: "14px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", flex: 1, minWidth: "min(100%, 260px)" }}>
            <div style={{ position: "relative", minWidth: "240px", flex: 1 }}>
              <input
                type="text"
                aria-label="Search breakdowns"
                placeholder="Search breakdown ID, asset, symptom, failure code, tech..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                style={{ fontSize: "12px", paddingLeft: "32px", height: "36px" }}
              />
              <Search size={14} style={{ position: "absolute", left: "10px", top: "11px", color: "var(--text-muted)" }} />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <label htmlFor="bdlist-status-filter" style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>Status:</label>
              <select
                id="bdlist-status-filter"
                className="form-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ fontSize: "12px", height: "36px", width: "auto" }}
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Investigating">Investigating</option>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <label htmlFor="bdlist-severity-filter" style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>Severity:</label>
              <select
                id="bdlist-severity-filter"
                className="form-select"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                style={{ fontSize: "12px", height: "36px", width: "auto" }}
              >
                <option value="ALL">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <label htmlFor="bdlist-stage-filter" style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>Area:</label>
              <select
                id="bdlist-stage-filter"
                className="form-select"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                style={{ fontSize: "12px", height: "36px", width: "auto", fontWeight: 700 }}
              >
                <option value="ALL">All Stages ({breakdowns.length})</option>
                <option value="PROCESSING">⚡ Processing Equipment ({processingBdCount})</option>
                <option value="PACKAGING">📦 Packaging Equipment ({packagingBdCount})</option>
              </select>
            </div>
          </div>

          {(statusFilter !== "ALL" || severityFilter !== "ALL" || stageFilter !== "ALL" || searchQuery) && (
            <Button
              variant="ghost"
              size="sm"
              icon={RotateCcw}
              onClick={() => {
                setStatusFilter("ALL");
                setSeverityFilter("ALL");
                setStageFilter("ALL");
                setSearchQuery("");
              }}
              style={{ fontSize: "12px" }}
            >
              Reset Filters
            </Button>
          )}
        </div>
      </Card>

      {/* Main DataTable */}
      <div ref={tableRef}>
      <Card style={{ padding: "16px 20px" }}>
        <DataTable
          title="Breakdown Records"
          columns={columns}
          data={filteredBreakdowns}
          searchPlaceholder="Search breakdown ID, asset, failure code, technician..."
          onRowClick={(row) => handleOpenView(row)}
          exportFilename={`${exportPrefix}_breakdown_register.csv`}
        />
      </Card>
      </div>

      {/* 1. Report Breakdown Modal */}
      <Modal
        isOpen={isReportModalOpen}
        onClose={() => { setIsReportModalOpen(false); setNewFormError(""); }}
        title="Report Unplanned Breakdown"
        subtitle={
          String(newForm.severity || "") === "Critical"
            ? "Halt machine operations and immediately dispatch maintenance team"
            : "Log the failure for maintenance follow-up — the line keeps running"
        }
      >
        <form onSubmit={handleSubmitReport} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="form-group">
            <label className="form-label">Asset / Machine Experiencing Failure *</label>
            <select
              className="form-select"
              value={newForm.assetId}
              onChange={(e) => setNewForm({ ...newForm, assetId: e.target.value })}
            >
              {assets.length === 0 && <option value="">No registered assets</option>}
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.id} — {a.name} ({a.line || "Not mapped"})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div className="form-group">
              <label className="form-label">Failure Type / Category</label>
              <select
                className="form-select"
                value={newForm.failureCategory}
                onChange={(e) => setNewForm({ ...newForm, failureCategory: e.target.value, failureCode: "" })}
              >
                <option value="Mechanical">Mechanical</option>
                <option value="Electrical">Electrical</option>
                <option value="Pneumatic">Pneumatic</option>
                <option value="Hydraulic">Hydraulic</option>
                <option value="Software / Automation">Software / Automation</option>
                <option value="Thermal">Thermal</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Failure Code (Optional)</label>
              <select
                className="form-select"
                value={newForm.failureCode}
                onChange={(e) => setNewForm({ ...newForm, failureCode: e.target.value })}
              >
                <option value="">
                  {loadingNewCodes
                    ? "Loading codes..."
                    : newFailureCodes.length === 0
                      ? "No codes configured"
                      : "None / Select failure code"}
                </option>
                {newFailureCodes.map((fc) => (
                  <option key={fc.id || fc.code} value={fc.code}>
                    {fc.code}: {fc.name || fc.description || fc.symptom || fc.category}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div className="form-group">
              <label className="form-label">Severity Level</label>
              <select
                className="form-select"
                value={newForm.severity}
                onChange={(e) => setNewForm({ ...newForm, severity: e.target.value })}
              >
                <option value="Critical">Critical (Immediate Line Halt)</option>
                <option value="High">High (Subsystem Degraded)</option>
                <option value="Medium">Medium (Minor Loss)</option>
                <option value="Low">Low (Non-urgent)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Reported By</label>
              <input
                type="text"
                className="form-input"
                value={newForm.reportedBy}
                onChange={(e) => setNewForm({ ...newForm, reportedBy: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="bd-new-symptom" className="form-label">Observed Symptom / Error Alarm *</label>
            <textarea
              id="bd-new-symptom"
              className="form-textarea"
              rows={3}
              aria-invalid={Boolean(newFormError)}
              aria-describedby={newFormError ? "bd-new-symptom-err" : undefined}
              placeholder="Describe observed symptom, alarm, or fault condition..."
              value={newForm.symptom}
              onChange={(e) => { setNewForm({ ...newForm, symptom: e.target.value }); if (newFormError) setNewFormError(""); }}
              required
            />
            {newFormError && (
              <div id="bd-new-symptom-err" role="alert" style={{ color: "#DC2626", fontSize: "12px", marginTop: "4px" }}>{newFormError}</div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div className="form-group">
              <label className="form-label">Assigned Technician</label>
              <select
                className="form-select"
                value={newForm.technician}
                onChange={(e) => setNewForm({ ...newForm, technician: e.target.value })}
              >
                <option value="">{staffOptions.length === 0 ? "No eligible technicians configured" : "-- Select Technician --"}</option>
                {staffOptions.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}{tech.email ? ` (${tech.email})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Downtime Duration (Minutes)</label>
              <input
                type="number"
                min="0"
                className="form-input"
                placeholder="e.g. 45 (or 0 if just stopped)"
                value={newForm.durationMinutes}
                onChange={(e) => setNewForm({ ...newForm, durationMinutes: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
            <Button variant="secondary" type="button" onClick={() => { setIsReportModalOpen(false); setNewFormError(""); }}>
              Cancel
            </Button>
            <Button variant="danger" type="submit" icon={AlertOctagon}>
              {String(newForm.severity || "") === "Critical" ? "Report Breakdown & Halt Line" : "Report Breakdown"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 2. View Breakdown Details Modal */}
      {selectedBreakdown && (
        <Modal
          isOpen={isViewModalOpen}
          onClose={() => setIsViewModalOpen(false)}
          title={`Breakdown Record: ${selectedBreakdown.id}`}
          subtitle={`${selectedBreakdown.assetName} (${selectedBreakdown.assetId})`}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "12px", borderBottom: "1px solid var(--border-subtle)", flexWrap: "wrap", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {renderStatusBadge(selectedBreakdown.status || "Open")}
                {renderSeverityBadge(getSeverity(selectedBreakdown))}
              </div>
              <span style={{ fontSize: "12px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                Reported: {selectedBreakdown.startTime}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px", fontSize: "13px" }}>
              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Asset / Machine:</span>
                <div style={{ fontWeight: 700, color: "var(--text-primary)", marginTop: "2px" }}>
                  {selectedBreakdown.assetName}
                </div>
                <div style={{ fontSize: "11px", color: "var(--accent-blue)", fontFamily: "var(--font-mono)" }}>
                  ID: {selectedBreakdown.assetId}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Line & Department:</span>
                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: "2px" }}>
                  {selectedBreakdown.line || "Not mapped"}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  {selectedBreakdown.department || "—"}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Failure Classification:</span>
                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: "2px" }}>
                  {selectedBreakdown.failureCategory || "—"}
                </div>
                <div style={{ fontSize: "11px", color: "#EF4444", fontFamily: "var(--font-mono)" }}>
                  Code: {selectedBreakdown.failureCode || "No code"}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Reported By:</span>
                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: "2px" }}>
                  {getReportedBy(selectedBreakdown)}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Assigned Technician:</span>
                <div style={{ fontWeight: 600, color: "#38BDF8", marginTop: "2px" }}>
                  {selectedBreakdown.technician || "Unassigned"}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Reported Time:</span>
                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: "2px" }}>
                  {formatBreakdownTime(selectedBreakdown.startTime)}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Downtime Duration:</span>
                <div style={{ fontWeight: 700, color: "#EF4444", marginTop: "2px", fontFamily: "var(--font-mono)" }}>
                  {getDowntimeDisplay(selectedBreakdown)}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Related Work Order:</span>
                <div style={{ fontWeight: 600, color: "var(--accent-blue)", marginTop: "2px", fontFamily: "var(--font-mono)" }}>
                  {getRelatedWO(selectedBreakdown)}
                </div>
              </div>

              <div>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>Production Impact:</span>
                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginTop: "2px" }}>
                  {selectedBreakdown.impact?.downtimeCostUSD != null ? `$${Number(selectedBreakdown.impact.downtimeCostUSD).toLocaleString()} USD` : "No data"}
                </div>
              </div>
            </div>

            <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
              <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 600 }}>Observed Symptom:</span>
              <p style={{ fontSize: "13px", color: "var(--text-primary)", marginTop: "4px", lineHeight: 1.4 }}>
                {selectedBreakdown.symptom}
              </p>
            </div>

            <div style={{ padding: "12px", borderRadius: "8px", backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
              <span style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 600 }}>Resolution / Repair Action:</span>
              <p style={{ fontSize: "13px", color: "var(--text-primary)", marginTop: "4px", lineHeight: 1.4 }}>
                {getResolution(selectedBreakdown)}
              </p>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px", flexWrap: "wrap", gap: "8px" }}>
              <div style={{ display: "flex", gap: "8px" }}>
                {(() => {
                  const assetId = selectedBreakdown.assetId;
                  const targetAssetPath = isPathAllowedForRole(currentRole?.id, `/maintenance/assets/${assetId}`, currentRole?.defaultRoute)
                    ? `/maintenance/assets/${assetId}`
                    : isPathAllowedForRole(currentRole?.id, `/maintenance/asset-detail/${assetId}`, currentRole?.defaultRoute)
                      ? `/maintenance/asset-detail/${assetId}`
                      : null;
                  return targetAssetPath ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setIsViewModalOpen(false);
                        navigate(targetAssetPath);
                      }}
                    >
                      View Asset Details
                    </Button>
                  ) : null;
                })()}
                {isPathAllowedForRole(currentRole?.id, "/maintenance/history", currentRole?.defaultRoute) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsViewModalOpen(false);
                      navigate("/maintenance/history");
                    }}
                  >
                    View History
                  </Button>
                )}
              </div>

              <Button variant="primary" size="sm" onClick={() => setIsViewModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* 3. Edit Breakdown Modal */}
      {selectedBreakdown && (
        <Modal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          title={`Edit Breakdown: ${selectedBreakdown.id}`}
          subtitle="Modify incident parameters and failure details"
        >
          <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div className="form-group">
                <label className="form-label">Failure Classification</label>
                <select
                  className="form-select"
                  value={editForm.failureCategory}
                  onChange={(e) => setEditForm({ ...editForm, failureCategory: e.target.value, failureCode: "" })}
                >
                  <option value="Mechanical">Mechanical</option>
                  <option value="Electrical">Electrical</option>
                  <option value="Pneumatic">Pneumatic</option>
                  <option value="Hydraulic">Hydraulic</option>
                  <option value="Software / Automation">Software / Automation</option>
                  <option value="Thermal">Thermal</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Failure Code (Optional)</label>
                <select
                  className="form-select"
                  value={editForm.failureCode}
                  onChange={(e) => setEditForm({ ...editForm, failureCode: e.target.value })}
                >
                  <option value="">
                    {loadingEditCodes
                      ? "Loading codes..."
                      : editFailureCodes.length === 0
                        ? "No codes configured"
                        : "None / Select failure code"}
                  </option>
                  {editForm.failureCode && !editFailureCodes.some((fc) => fc.code === editForm.failureCode) && (
                    <option value={editForm.failureCode}>{editForm.failureCode} (Current)</option>
                  )}
                  {editFailureCodes.map((fc) => (
                    <option key={fc.id || fc.code} value={fc.code}>
                      {fc.code}: {fc.name || fc.description || fc.symptom || fc.category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div className="form-group">
                <label className="form-label">Severity</label>
                <select
                  className="form-select"
                  value={editForm.severity}
                  onChange={(e) => setEditForm({ ...editForm, severity: e.target.value })}
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Status</label>
                <select
                  className="form-select"
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                >
                  <option value="Open">Open</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Assigned">Assigned</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div className="form-group">
                <label className="form-label">Reported By</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.reportedBy}
                  onChange={(e) => setEditForm({ ...editForm, reportedBy: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Assigned Technician</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.technician}
                  onChange={(e) => setEditForm({ ...editForm, technician: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Downtime Duration (Minutes) *</label>
              <input
                type="number"
                min="0"
                className="form-input"
                placeholder="e.g. 45"
                value={editForm.durationMinutes}
                onChange={(e) => setEditForm({ ...editForm, durationMinutes: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Symptom Description</label>
              <textarea
                className="form-textarea"
                rows={3}
                value={editForm.symptom}
                onChange={(e) => setEditForm({ ...editForm, symptom: e.target.value })}
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
              <Button variant="secondary" onClick={() => setIsEditModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit">
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* 4. Assign Technician Modal */}
      {selectedBreakdown && (
        <Modal
          isOpen={isAssignModalOpen}
          onClose={() => setIsAssignModalOpen(false)}
          title={`Assign Technician: ${selectedBreakdown.id}`}
          subtitle={`Dispatch specialist to resolve stoppage on ${selectedBreakdown.assetName}`}
        >
          <form onSubmit={handleConfirmAssign} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="form-group">
              <label className="form-label">Select Specialist *</label>
              <select
                className="form-select"
                value={assignTech}
                onChange={(e) => setAssignTech(e.target.value)}
              >
                <option value="">{staffOptions.length === 0 ? "No eligible technicians configured" : "-- Select Technician --"}</option>
                {assignTech && !staffOptions.some((t) => t.id === assignTech || t.name === assignTech) && (
                  <option value={assignTech}>{assignTech} (Current)</option>
                )}
                {staffOptions.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}{tech.email ? ` (${tech.email})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
              <Button variant="secondary" onClick={() => setIsAssignModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" icon={UserCheck}>
                Confirm Dispatch
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* 5. Create Work Order Modal */}
      {selectedBreakdown && (
        <Modal
          isOpen={isCreateWOModalOpen}
          onClose={() => setIsCreateWOModalOpen(false)}
          title={`Create Work Order from ${selectedBreakdown.id}`}
          subtitle={`Auto-links work order to ${selectedBreakdown.assetName}`}
        >
          <form onSubmit={handleConfirmCreateWO} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="form-group">
              <label className="form-label">Work Order Title</label>
              <input
                type="text"
                className="form-input"
                value={woForm.title}
                onChange={(e) => setWoForm({ ...woForm, title: e.target.value })}
                required
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div className="form-group">
                <label className="form-label">Priority</label>
                <select
                  className="form-select"
                  value={woForm.priority}
                  onChange={(e) => setWoForm({ ...woForm, priority: e.target.value })}
                >
                  <option value="P1 - Critical">P1 - Critical (Emergency)</option>
                  <option value="P2 - High">P2 - High</option>
                  <option value="P3 - Medium">P3 - Medium</option>
                  <option value="P4 - Low">P4 - Low</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Order Type</label>
                <select
                  className="form-select"
                  value={woForm.type}
                  onChange={(e) => setWoForm({ ...woForm, type: e.target.value })}
                >
                  <option value="Emergency">Emergency</option>
                  <option value="Corrective">Corrective</option>
                  <option value="Overhaul">Overhaul</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Assigned Technician</label>
              <input
                type="text"
                className="form-input"
                value={woForm.technician}
                onChange={(e) => setWoForm({ ...woForm, technician: e.target.value })}
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
              <Button variant="secondary" onClick={() => setIsCreateWOModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" icon={Plus}>
                Create & Link Work Order
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* 6. Resolve Breakdown Modal */}
      {selectedBreakdown && (
        <Modal
          isOpen={isResolveModalOpen}
          onClose={() => setIsResolveModalOpen(false)}
          title={`Resolve Breakdown: ${selectedBreakdown.id}`}
          subtitle={`Log repair notes and restore ${selectedBreakdown.assetName} to Operational state`}
        >
          <form onSubmit={handleConfirmResolve} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="form-group">
              <label className="form-label">Root Cause Identified</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Caustic CIP degradation of Viton seal causing bearing friction..."
                value={resolveForm.rootCause}
                onChange={(e) => setResolveForm({ ...resolveForm, rootCause: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Resolution Procedure / Action Taken *</label>
              <textarea
                className="form-textarea"
                rows={3}
                placeholder="Describe actions taken to restore machine to normal operating condition..."
                value={resolveForm.resolutionNotes}
                onChange={(e) => setResolveForm({ ...resolveForm, resolutionNotes: e.target.value })}
                required
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div className="form-group">
                <label className="form-label">Parts Replaced</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. BRG-6208, Viton Seal"
                  value={resolveForm.partsReplaced}
                  onChange={(e) => setResolveForm({ ...resolveForm, partsReplaced: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Actual Downtime (Minutes)</label>
                <input
                  type="number"
                  className="form-input"
                  value={resolveForm.downtimeMinutes}
                  onChange={(e) => setResolveForm({ ...resolveForm, downtimeMinutes: e.target.value })}
                  required
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
              <Button variant="secondary" onClick={() => setIsResolveModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" icon={CheckCircle2}>
                Confirm Resolution
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
