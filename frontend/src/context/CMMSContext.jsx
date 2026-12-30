import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import maintenanceService from "../services/maintenanceService";
import masterDataService from "../services/masterDataService";
import iotService from "../services/iotService";
import { INITIAL_ASSETS, ASSET_HIERARCHY_TREE } from "../data/mockAssets";
import { INITIAL_WORK_ORDERS } from "../data/mockWorkOrders";
import { INITIAL_PM_SCHEDULES, INITIAL_PM_PLANS } from "../data/mockPMSchedules";
import { CHECKLIST_TEMPLATES, CHECKLIST_HISTORY } from "../data/mockChecklists";
import { INITIAL_BREAKDOWNS } from "../data/mockBreakdowns";
import { INITIAL_SOLUTIONS } from "../data/mockSolutions";
import { INITIAL_SPARE_PARTS, EQUIPMENT_BOMS, INITIAL_PARTS_REQUESTS } from "../data/mockSpareParts";
import { INITIAL_CALIBRATIONS, CALIBRATION_HISTORY } from "../data/mockCalibration";
import { INITIAL_FAILURE_CODES } from "../data/mockFailureCodes";
import { RELIABILITY_METRICS, REPEAT_FAILURES } from "../data/mockReliability";
import { INITIAL_EMPLOYEES, SKILLS_MATRIX } from "../data/mockLabour";
import { REPORT_TEMPLATES } from "../data/mockReports";
import { useRole } from "./RoleContext";

const CMMSContext = createContext();

export function CMMSProvider({ children }) {
  const { currentRole } = useRole() || {};
  const currentUserName = currentRole?.user?.name || null;
  const hasAuthToken = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_auth_token") || localStorage.getItem("flowstate_token")));
  const hasTenant = Boolean(typeof window !== "undefined" && (localStorage.getItem("maintenx_tenant_name") || localStorage.getItem("maintenx_tenant_id")));
  const isTenantActive = Boolean(hasTenant || hasAuthToken);

  // Helper for live-DB-only initial state (no mock/dummy/stale localStorage fallback)
  const getCMMSInitialState = (_key, fallback) => {
    return Array.isArray(fallback) ? [] : (fallback && typeof fallback === "object" ? {} : fallback);
  };

  // 1. Assets State — Unified with MasterDataContext / PostgreSQL Assets (no mock fallback)
  const [assets, setAssets] = useState([]);

  const [assetHierarchy, setAssetHierarchy] = useState(() => getCMMSInitialState("flowstate_asset_hierarchy", ASSET_HIERARCHY_TREE));

  // 2. Work Orders State — Dispatched from Fast Actions or DB
  const [workOrders, setWorkOrders] = useState(() => getCMMSInitialState("flowstate_work_orders", INITIAL_WORK_ORDERS));

  // 3. PM Plans & Schedules
  const [pmPlans, setPmPlans] = useState(() => getCMMSInitialState("flowstate_pm_plans", INITIAL_PM_PLANS));

  const [pmSchedules, setPmSchedules] = useState(() => getCMMSInitialState("flowstate_pm_schedules", INITIAL_PM_SCHEDULES));

  // Checklists
  const [checklistTemplates, setChecklistTemplates] = useState(() => getCMMSInitialState("flowstate_checklists_v2", CHECKLIST_TEMPLATES));

  const [checklistHistory, setChecklistHistory] = useState(() => getCMMSInitialState("flowstate_checklist_history", CHECKLIST_HISTORY));

  // 4. Breakdowns
  const [breakdowns, setBreakdowns] = useState(() => getCMMSInitialState("flowstate_breakdowns", INITIAL_BREAKDOWNS));

  // 5. Spare Parts & BOM & Requests
  const [spareParts, setSpareParts] = useState(() => getCMMSInitialState("flowstate_spare_parts", INITIAL_SPARE_PARTS));

  const [equipmentBOMs] = useState({});

  const [partsRequests, setPartsRequests] = useState(() => getCMMSInitialState("flowstate_parts_requests", INITIAL_PARTS_REQUESTS));

  // 6. Calibrations & History
  const [calibrations, setCalibrations] = useState(() => getCMMSInitialState("flowstate_calibrations", INITIAL_CALIBRATIONS));

  const [calibrationHistory, setCalibrationHistory] = useState(() => getCMMSInitialState("flowstate_calibration_history", CALIBRATION_HISTORY));

  // 7. Failure Codes
  const [failureCodes, setFailureCodes] = useState(() => getCMMSInitialState("flowstate_failure_codes", INITIAL_FAILURE_CODES));

  // 8. Troubleshooting & Verified Solutions
  const [solutions, setSolutions] = useState(() => getCMMSInitialState("flowstate_solutions", INITIAL_SOLUTIONS));

  // 9. Reliability
  const [repeatFailures, setRepeatFailures] = useState([]);
  const [reliabilityMetrics, setReliabilityMetrics] = useState({});

  // 10. Machine / IoT Live Simulation & Streaming
  const [isLiveTelemetryStreaming, setIsLiveTelemetryStreaming] = useState(true);
  const [telemetryByAsset, setTelemetryByAsset] = useState({});
  const [iotTelemetry, setIotTelemetry] = useState({
    vibration: 0,
    temperature: 0,
    pressure: 0,
    rpm: 0,
    powerKW: 0,
    flowRate: 0,
    status: "Offline",
    lastUpdated: "—"
  });

  // Subscribe to live SSE telemetry stream
  useEffect(() => {
    if (!isLiveTelemetryStreaming) return;

    const toPacketState = (d) => ({
      assetCode: d.assetCode || d.assetId || null,
      assetId: d.assetId || d.assetCode || null,
      vibration: d.vibration != null ? Number(d.vibration) : null,
      temperature: d.temperature != null ? Number(d.temperature) : null,
      pressure: d.pressure != null ? Number(d.pressure) : null,
      rpm: d.rpm != null ? Number(d.rpm) : null,
      powerKW: d.powerKw != null ? Number(d.powerKw) : null,
      flowRate: d.flowRate != null ? Number(d.flowRate) : null,
      status: d.status || "Normal",
      lastUpdated: new Date(d.timestamp || Date.now()).toLocaleTimeString()
    });

    const unsubscribe = iotService.connectLiveStream(
      (packet) => {
        if (packet.type === "TELEMETRY_UPDATE" && packet.data) {
          const mapped = toPacketState(packet.data);
          setIotTelemetry(mapped);
          if (mapped.assetCode || mapped.assetId) {
            setTelemetryByAsset((prev) => {
              const next = { ...prev };
              if (mapped.assetCode) next[mapped.assetCode] = mapped;
              if (mapped.assetId) next[mapped.assetId] = mapped;
              return next;
            });
          }
        } else if (packet.type === "SNAPSHOT" && Array.isArray(packet.data) && packet.data.length > 0) {
          const mapUpdates = {};
          packet.data.forEach((item) => {
            const mapped = toPacketState(item);
            if (mapped.assetCode) mapUpdates[mapped.assetCode] = mapped;
            if (mapped.assetId) mapUpdates[mapped.assetId] = mapped;
          });
          setTelemetryByAsset((prev) => ({ ...prev, ...mapUpdates }));
          setIotTelemetry(toPacketState(packet.data[0]));
        }
      },
      () => {}
    );

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [isLiveTelemetryStreaming]);

  // 11. Maintenance Labour
  const [employees, setEmployees] = useState([]);
  const [skillsMatrix] = useState(SKILLS_MATRIX);

  // 12. Reports
  const [reportTemplates] = useState(REPORT_TEMPLATES);

  // 13. Notifications - 100% Live DB state, purge legacy localStorage cache
  const [notifications, setNotifications] = useState(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("flowstate_notifications");
    }
    return [];
  });

  // 14. Profile - 100% Live PostgreSQL DB state (loaded via API / RoleContext)
  const [userProfile, setUserProfile] = useState(null);

  // Normalize Work Orders from database
  const normalizeWorkOrders = (rawList) => {
    if (!Array.isArray(rawList)) return [];
    return rawList.map((wo) => {
      const rawStatus = (wo.status || "Open").trim();
      let displayStatus = "Open";
      if (rawStatus.toUpperCase() === "IN_PROGRESS" || rawStatus.toUpperCase() === "IN PROGRESS") displayStatus = "In Progress";
      else if (rawStatus.toUpperCase() === "COMPLETED") displayStatus = "Completed";
      else if (rawStatus.toUpperCase() === "CLOSED") displayStatus = "Closed";
      else if (rawStatus.toUpperCase() === "ASSIGNED") displayStatus = "Assigned";
      else if (rawStatus.toUpperCase() === "WAITING_FOR_PARTS" || rawStatus.toUpperCase() === "WAITING FOR PARTS") displayStatus = "Waiting for Parts";
      else displayStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase();

      return {
        id: wo.woNumber || wo.id,
        dbId: wo.id,
        woNumber: wo.woNumber,
        title: wo.title,
        description: wo.description || "",
        symptom: wo.description || "",
        assetId: wo.asset?.assetCode || wo.asset?.id || wo.assetId || "",
        dbAssetId: wo.assetId || wo.asset?.id,
        assetCode: wo.asset?.assetCode,
        assetName: wo.asset?.name || (wo.assetId ? "—" : "Plant-wide (no asset)"),
        type: wo.type ? (wo.type.charAt(0).toUpperCase() + wo.type.slice(1).toLowerCase()) : "Corrective",
        priority: wo.priority || "P2 - High",
        status: displayStatus,
        rawStatus: wo.status,
        assignedTechnician: wo.assignedUser
          ? `${wo.assignedUser.firstName || ""} ${wo.assignedUser.lastName || ""}`.trim()
          : (wo.assignedTechnician || "Unassigned"),
        createdDate: wo.createdAt ? new Date(wo.createdAt).toISOString().substring(0, 10) : "",
        dueDate: wo.scheduledDate ? new Date(wo.scheduledDate).toISOString().substring(0, 10) : (wo.dueDate || ""),
        estimatedHours: wo.estimatedHours ? parseFloat(wo.estimatedHours) : null,
        actualHours: wo.actualHours != null && wo.actualHours !== "" ? parseFloat(wo.actualHours) : 0,
        resolution: wo.resolution || (wo.completedAt ? "Work completed & verified" : null),
        comments: wo.comments || [],
        partsRequired: wo.partsRequired || [],
        partsCost: wo.partsCost ?? 0,
        partsUsed: wo.partsUsed || "",
        toolsRequired: wo.toolsRequired || []
      };
    });
  };

  // Refresh Work Orders from Backend
  const refreshWorkOrders = useCallback(async () => {
    try {
      const res = await maintenanceService.getWorkOrders();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        const normalized = normalizeWorkOrders(list);
        setWorkOrders(normalized);
        return normalized;
      }
    } catch (err) {
      console.warn("maintenanceService.getWorkOrders refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Assets from Backend
  const refreshAssets = useCallback(async () => {
    try {
      const res = await masterDataService.getAssets();
      const raw = res?.data || res || [];
      if (Array.isArray(raw)) {
        const mapped = raw.map((a) => ({
          ...a,
          id: a.assetCode || a.assetId || a.id,
          assetCode: a.assetCode || a.assetId || a.id,
          dbId: a.dbId || (typeof a.id === "string" && a.id.includes("-") && a.id.length === 36 ? a.id : undefined),
          name: a.name,
          department: a.department || a.lineName || a.type || "General",
          line: a.lineName || a.line || "",
          status: a.status || "",
          health: a.health !== undefined && a.health !== null ? Number(a.health) : (a.healthPercent !== undefined && a.healthPercent !== null ? Number(a.healthPercent) : null),
          vibration: a.vibration !== undefined && a.vibration !== null ? Number(a.vibration) : null,
          temperature: a.temperature !== undefined && a.temperature !== null ? Number(a.temperature) : null,
          _raw: a,
        }));
        setAssets(mapped);
      }
    } catch (err) {
      console.warn("masterDataService.getAssets refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Reliability from Backend
  const refreshReliability = useCallback(async () => {
    try {
      const res = await maintenanceService.getReliabilityMetrics();
      const data = res?.data || res;
      if (data && data.plantOverall) {
        setReliabilityMetrics(data);
        if (Array.isArray(data.repeatFailures)) {
          setRepeatFailures(data.repeatFailures);
        }
        return data;
      }
    } catch (err) {
      console.warn("maintenanceService.getReliabilityMetrics refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Calibrations from Backend
  const refreshCalibrations = useCallback(async () => {
    try {
      const res = await maintenanceService.getCalibrations();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        setCalibrations(list);
        return list;
      }
    } catch (err) {
      console.warn("maintenanceService.getCalibrations refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Spare Parts from Backend
  const refreshSpareParts = useCallback(async () => {
    try {
      const res = await maintenanceService.getSpareParts();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        setSpareParts(list);
        return list;
      }
    } catch (err) {
      console.warn("maintenanceService.getSpareParts refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Troubleshooting Solutions from Backend
  const refreshSolutions = useCallback(async () => {
    try {
      const res = await maintenanceService.getTroubleshooting();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        setSolutions(list);
        return list;
      }
    } catch (err) {
      console.warn("maintenanceService.getTroubleshooting refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Notifications from Backend
  const refreshNotifications = useCallback(async () => {
    try {
      const res = await maintenanceService.getNotifications();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        setNotifications(list);
        return list;
      }
    } catch (err) {
      console.warn("maintenanceService.getNotifications refresh notice:", err.message || err);
    }
  }, []);

  // Refresh Profile from Backend
  const refreshProfile = useCallback(async () => {
    try {
      const res = await maintenanceService.getProfile();
      const profileData = res?.data || res;
      if (profileData && profileData.name) {
        setUserProfile(profileData);
        return profileData;
      }
    } catch (err) {
      console.warn("maintenanceService.getProfile refresh notice:", err.message || err);
    }
  }, []);

  // Synchronize CMMS Work Orders & PM Schedules with Fastify backend
  useEffect(() => {
    async function syncCMMSBackend() {
      try {
        const [remoteWOs, remotePMs, remoteSpares, remoteAssets, remoteBreakdowns, remoteReliability, remoteCalibrations, remoteSolutions, remoteNotifs, remoteProf, remoteTemplates, remoteFailureCodes] = await Promise.allSettled([
          maintenanceService.getWorkOrders(),
          maintenanceService.getPMSchedules(),
          maintenanceService.getSpareParts(),
          masterDataService.getAssets(),
          maintenanceService.getBreakdowns(),
          maintenanceService.getReliabilityMetrics(),
          maintenanceService.getCalibrations(),
          maintenanceService.getTroubleshooting(),
          maintenanceService.getNotifications(),
          maintenanceService.getProfile(),
          maintenanceService.getPMChecklistTemplates(),
          maintenanceService.getFailureCodes(),
        ]);

        if (remoteWOs.status === "fulfilled") {
          const list = Array.isArray(remoteWOs.value) ? remoteWOs.value : (remoteWOs.value?.data || []);
          if (Array.isArray(list)) {
            const normalized = normalizeWorkOrders(list);
            setWorkOrders(normalized);
          }
        }
        if (remotePMs.status === "fulfilled") {
          const list = Array.isArray(remotePMs.value) ? remotePMs.value : (remotePMs.value?.data || []);
          if (Array.isArray(list)) {
            setPmSchedules(list);
          }
        }
        if (remoteSpares.status === "fulfilled") {
          const list = Array.isArray(remoteSpares.value) ? remoteSpares.value : (remoteSpares.value?.data || []);
          if (Array.isArray(list)) {
            setSpareParts(list);
          }
        }
        if (remoteAssets.status === "fulfilled") {
          const raw = remoteAssets.value?.data || remoteAssets.value || [];
          if (Array.isArray(raw)) {
            const mapped = raw.map((a) => ({
              ...a,
              id: a.assetCode || a.assetId || a.id,
              assetCode: a.assetCode || a.assetId || a.id,
              name: a.name,
              department: a.department || a.lineName || a.type || "General",
              line: a.lineName || a.line || "",
              status: a.status || "",
              health: a.health !== undefined && a.health !== null ? Number(a.health) : (a.healthPercent !== undefined && a.healthPercent !== null ? Number(a.healthPercent) : null),
              vibration: a.vibration !== undefined && a.vibration !== null ? Number(a.vibration) : null,
              temperature: a.temperature !== undefined && a.temperature !== null ? Number(a.temperature) : null,
              _raw: a,
            }));
            setAssets(mapped);
          }
        }
        if (remoteTemplates.status === "fulfilled") {
          const list = Array.isArray(remoteTemplates.value) ? remoteTemplates.value : (remoteTemplates.value?.data || []);
          if (Array.isArray(list)) {
            setChecklistTemplates(list);
          }
        }
        if (remoteFailureCodes.status === "fulfilled") {
          const list = Array.isArray(remoteFailureCodes.value) ? remoteFailureCodes.value : (remoteFailureCodes.value?.data || []);
          if (Array.isArray(list)) {
            setFailureCodes(list);
          }
        }
        if (remoteBreakdowns.status === "fulfilled") {
          const list = Array.isArray(remoteBreakdowns.value) ? remoteBreakdowns.value : (remoteBreakdowns.value?.data || []);
          if (Array.isArray(list)) {
            setBreakdowns(list);
          }
        }
        if (remoteReliability.status === "fulfilled") {
          const data = remoteReliability.value?.data || remoteReliability.value;
          if (data && data.plantOverall) {
            setReliabilityMetrics(data);
            if (Array.isArray(data.repeatFailures)) {
              setRepeatFailures(data.repeatFailures);
            }
          }
        }
        if (remoteCalibrations.status === "fulfilled") {
          const list = Array.isArray(remoteCalibrations.value) ? remoteCalibrations.value : (remoteCalibrations.value?.data || []);
          if (Array.isArray(list)) {
            setCalibrations(list);
          }
        }
        if (remoteSolutions.status === "fulfilled") {
          const list = Array.isArray(remoteSolutions.value) ? remoteSolutions.value : (remoteSolutions.value?.data || []);
          if (Array.isArray(list)) {
            setSolutions(list);
          }
        }
        if (remoteNotifs.status === "fulfilled") {
          const list = Array.isArray(remoteNotifs.value) ? remoteNotifs.value : (remoteNotifs.value?.data || []);
          if (Array.isArray(list)) {
            setNotifications(list);
          }
        }
        if (remoteProf.status === "fulfilled") {
          const profileData = remoteProf.value?.data || remoteProf.value;
          if (profileData && profileData.name) {
            setUserProfile(profileData);
          }
        }
      } catch (err) {
        console.warn("CMMS backend sync fallback:", err.message);
      }
    }
    syncCMMSBackend();
  }, []);

  // Real-time synchronization with MasterDataContext asset changes
  useEffect(() => {
    const normalizeIncoming = (incoming) =>
      incoming.map((a) => ({
        ...a,
        id: a.assetCode || a.assetId || a.id,
        assetCode: a.assetCode || a.assetId || a.id,
        dbId: a.dbId || (typeof a.id === "string" && a.id.includes("-") && a.id.length === 36 ? a.id : undefined),
        name: a.name,
        type: a.type || a.model || "",
        department: a.department || a.lineName || a.type || "General",
        plant: a.plant || a.plantName || "",
        line: a.lineName || a.line || "",
        status: a.status || "",
        health: a.health !== undefined && a.health !== null ? Number(a.health) : (a.healthPercent !== undefined && a.healthPercent !== null ? Number(a.healthPercent) : null),
        vibration: a.vibration !== undefined && a.vibration !== null ? Number(a.vibration) : null,
        temperature: a.temperature !== undefined && a.temperature !== null ? Number(a.temperature) : null,
        _raw: a,
      }));

    const handleSyncAssets = (e) => {
      const incoming = e?.detail;
      if (Array.isArray(incoming) && incoming.length > 0) {
        setAssets(normalizeIncoming(incoming));
      }
    };

    window.addEventListener("maintenx:asset_updated", handleSyncAssets);
    window.addEventListener("storage", handleSyncAssets);
    return () => {
      window.removeEventListener("maintenx:asset_updated", handleSyncAssets);
      window.removeEventListener("storage", handleSyncAssets);
    };
  }, []);

  useEffect(() => {
    const handleTenantChanged = () => {
      setAssets([]);
      setAssetHierarchy([]);
      setWorkOrders([]);
      setPmPlans([]);
      setPmSchedules([]);
      setChecklistTemplates([]);
      setChecklistHistory([]);
      setBreakdowns([]);
      setSpareParts([]);
      setPartsRequests([]);
      setCalibrations([]);
      setCalibrationHistory([]);
      setFailureCodes([]);
      setSolutions([]);
      setRepeatFailures([]);
      setReliabilityMetrics({});
      const keys = [
        "flowstate_assets",
        "flowstate_asset_hierarchy",
        "flowstate_work_orders",
        "flowstate_pm_plans",
        "flowstate_pm_schedules",
        "flowstate_checklists",
        "flowstate_checklist_history",
        "flowstate_breakdowns",
        "flowstate_spare_parts",
        "flowstate_parts_requests",
        "flowstate_calibrations",
        "flowstate_calibration_history",
        "flowstate_failure_codes",
        "flowstate_solutions"
      ];
      keys.forEach((k) => localStorage.removeItem(k));
    };
    window.addEventListener("maintenx:tenant_changed", handleTenantChanged);
    window.addEventListener("maintenx:auth_ready", handleTenantChanged);
    return () => {
      window.removeEventListener("maintenx:tenant_changed", handleTenantChanged);
      window.removeEventListener("maintenx:auth_ready", handleTenantChanged);
    };
  }, []);

  // Dynamic MTTR / MTBF recalculation based on actual Breakdowns
  useEffect(() => {
    const resolvedBDs = breakdowns.filter(b => b.status === "Resolved" || b.status === "Closed");
    
    let totalDowntimeMin = 0;
    const assetFailureCounts = {};
    
    resolvedBDs.forEach(bd => {
       totalDowntimeMin += bd.durationMinutes || 0;
       assetFailureCounts[bd.assetId] = (assetFailureCounts[bd.assetId] || 0) + 1;
    });

    const breakdownCount = resolvedBDs.length;
    const mttrHrs = breakdownCount > 0 ? ((totalDowntimeMin / 60) / breakdownCount).toFixed(1) : null;
    const mtbfHrs = breakdownCount > 0 ? (720 / breakdownCount).toFixed(1) : null;

    setReliabilityMetrics(prev => ({
      ...prev,
      plantOverall: {
        ...prev.plantOverall,
        mttrHours: mttrHrs,
        mtbfHours: mtbfHrs,
        downtimeHours: (totalDowntimeMin / 60).toFixed(1)
      }
    }));
    
    // Also update asset 'recentFailuresCount'
    setAssets((prevAssets) => 
      prevAssets.map(a => ({
        ...a,
        recentFailuresCount: assetFailureCounts[a.id] || a.recentFailuresCount || 0
      }))
    );
  }, [breakdowns]);

  // Live telemetry comes strictly from SSE /iot/telemetry/stream (no fake simulation)

  const emitCmmsAssetSync = (nextAssets) => {
    if (typeof window !== "undefined") {
      queueMicrotask(() => {
        window.dispatchEvent(new CustomEvent("maintenx:cmms_asset_updated", { detail: nextAssets }));
      });
    }
  };

  // Asset Actions
  const addAsset = async (newAsset) => {
    // Blank id lets the server assign the next real asset code (AST-001, ...).
    const id = newAsset.id || undefined;
    const assetWithMeta = {
      ...newAsset,
      id,
      health: newAsset.health ?? null,
      status: newAsset.status || "Operational",
      installedDate: newAsset.installedDate || new Date().toISOString().substring(0, 10),
      openWorkOrders: 0,
      recentFailuresCount: 0,
      runtimeHours: newAsset.runtimeHours ?? 0,
      temperature: newAsset.temperature ?? null,
      vibration: newAsset.vibration ?? null,
      pressure: newAsset.pressure ?? null
    };

    try {
      const res = await masterDataService.createAsset({
        id: assetWithMeta.id,
        name: assetWithMeta.name,
        type: assetWithMeta.type,
        plant: assetWithMeta.plant,
        department: assetWithMeta.department,
        line: assetWithMeta.line,
        location: assetWithMeta.location,
        criticality: assetWithMeta.criticality,
        status: assetWithMeta.status,
        health: assetWithMeta.health,
        manufacturer: assetWithMeta.manufacturer,
        model: assetWithMeta.model,
        serialNumber: assetWithMeta.serialNumber,
        nameplatePower: assetWithMeta.nameplatePower,
        ratedSpeed: assetWithMeta.ratedSpeed,
        warrantyExpiry: assetWithMeta.warrantyExpiry,
        operatingHours: assetWithMeta.operatingHours ?? assetWithMeta.runtimeHours,
        commissionDate: assetWithMeta.commissionDate || assetWithMeta.installedDate,
        installedDate: assetWithMeta.installedDate,
        mtbf: assetWithMeta.mtbf,
        mttr: assetWithMeta.mttr,
      });
      const saved = res?.data ? { ...assetWithMeta, ...res.data } : assetWithMeta;
      setAssets((prev) => {
        const next = [saved, ...prev];
        emitCmmsAssetSync(next);
        return next;
      });
      return saved;
    } catch (err) {
      console.error("masterDataService.createAsset error:", err);
      throw err;
    }
  };

  const updateAssetStatus = async (assetId, newStatus, healthChange = 0) => {
    setAssets((prev) => {
      const next = prev.map((asset) => {
        if (asset.id === assetId || asset.dbId === assetId) {
          const updated = {
            ...asset,
            status: newStatus,
            health: Math.max(0, Math.min(100, asset.health + healthChange))
          };
          window.dispatchEvent(
            new CustomEvent("AssetStatusChanged", {
              detail: { assetId, status: newStatus, lineId: asset.lineId }
            })
          );
          return updated;
        }
        return asset;
      });
      emitCmmsAssetSync(next);
      return next;
    });
    try {
      await masterDataService.updateAsset(assetId, { status: newStatus, healthChange });
    } catch {
      maintenanceService.updateAsset(assetId, { status: newStatus, healthChange }).catch(() => {});
    }
  };

  const updateAsset = async (assetId, updatedFields) => {
    try {
      const res = await masterDataService.updateAsset(assetId, updatedFields);
      const serverAsset = res?.data || res;
      setAssets((prev) => {
        const next = prev.map((asset) => {
          if (asset.id === assetId || asset.dbId === assetId || asset.assetCode === assetId) {
            return {
              ...asset,
              ...(typeof serverAsset === "object" ? serverAsset : {}),
              ...updatedFields,
              id: asset.id,
              lastUpdated: new Date().toISOString().replace("T", " ").substring(0, 16)
            };
          }
          return asset;
        });
        emitCmmsAssetSync(next);
        return next;
      });
      return serverAsset;
    } catch (err) {
      console.warn("masterDataService.updateAsset error:", err.message);
      setAssets((prev) => {
        const next = prev.map((asset) => {
          if (asset.id === assetId || asset.dbId === assetId || asset.assetCode === assetId) {
            return {
              ...asset,
              ...updatedFields,
              id: asset.id,
              lastUpdated: new Date().toISOString().replace("T", " ").substring(0, 16)
            };
          }
          return asset;
        });
        emitCmmsAssetSync(next);
        return next;
      });
    }
  };

  const deleteAsset = async (assetId) => {
    setAssets((prev) => {
      const next = prev.filter((asset) => asset.id !== assetId && asset.dbId !== assetId);
      emitCmmsAssetSync(next);
      return next;
    });
    try {
      await masterDataService.deleteAsset(assetId);
    } catch (err) {
      console.warn("masterDataService.deleteAsset error:", err.message);
    }
  };

  // Work Order Actions
  const addWorkOrder = async (newWO) => {
    let createdFromBackend = null;
    const techToAssign = newWO.assignedTechnician || newWO.technician || newWO.assignedTo;
    if (!newWO.assetId) throw new Error("Select an asset before creating a work order.");
    {
      // Save first. If the server refuses, the caller gets the real error (no local placeholder work order).
      const res = await maintenanceService.createWorkOrder({
        assetId: newWO.assetId,
        title: newWO.title,
        description: newWO.description || newWO.symptom || newWO.issue || "",
        type: newWO.type || "Corrective",
        priority: newWO.priority || "HIGH",
        estimatedHours: Number(newWO.estimatedHours) || 2.0,
        dueDate: newWO.dueDate,
        scheduledDate: newWO.dueDate || newWO.scheduledDate,
        assignedTo: techToAssign,
        assignedTechnician: techToAssign,
        technician: techToAssign
      });
      createdFromBackend = res?.data || res;
    }
    if (!createdFromBackend?.id && !createdFromBackend?.woNumber) {
      throw new Error("The server did not confirm the new work order.");
    }

    const id = createdFromBackend.woNumber || createdFromBackend.id;
    const assignedTechName = createdFromBackend?.assignedUser
      ? `${createdFromBackend.assignedUser.firstName || ""} ${createdFromBackend.assignedUser.lastName || ""}`.trim()
      : (techToAssign || "Unassigned");

    const woWithMeta = {
      ...newWO,
      id,
      dbId: createdFromBackend?.id,
      woNumber: createdFromBackend?.woNumber || id,
      createdDate: new Date().toISOString().substring(0, 10),
      dueDate: newWO.dueDate || (createdFromBackend?.scheduledDate ? new Date(createdFromBackend.scheduledDate).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10)),
      status: newWO.status || "Open",
      priority: newWO.priority || "P2 - High",
      type: newWO.type || "Corrective",
      assignedTechnician: assignedTechName,
      partsRequired: newWO.partsRequired || [],
      toolsRequired: newWO.toolsRequired || [],
      comments: newWO.comments || []
    };
    setWorkOrders((prev) => [woWithMeta, ...prev]);

    if (newWO.assetId) {
      setAssets((prev) =>
        prev.map((a) => (a.id === newWO.assetId ? { ...a, openWorkOrders: (a.openWorkOrders || 0) + 1 } : a))
      );
    }

    await refreshWorkOrders();
    return woWithMeta;
  };

  const updateWorkOrder = async (woId, updateData) => {
    const techName = updateData.technician || updateData.assignedTechnician;
    setWorkOrders((prev) =>
      prev.map((wo) => {
        if (wo.id === woId || wo.dbId === woId || wo.woNumber === woId) {
          return {
            ...wo,
            ...updateData,
            title: updateData.title || wo.title,
            description: updateData.description || updateData.issue || wo.description,
            symptom: updateData.description || updateData.issue || wo.symptom,
            priority: updateData.priority || wo.priority,
            status: updateData.status || wo.status,
            assignedTechnician: techName || wo.assignedTechnician,
            dueDate: updateData.dueDate || wo.dueDate,
            actualHours: updateData.actualHours !== undefined ? Number(updateData.actualHours) : wo.actualHours,
            estimatedHours: updateData.estimatedHours !== undefined ? Number(updateData.estimatedHours) : wo.estimatedHours
          };
        }
        return wo;
      })
    );

    try {
      await maintenanceService.updateWorkOrder(woId, {
        title: updateData.title,
        description: updateData.description || updateData.issue,
        priority: updateData.priority,
        status: updateData.status,
        dueDate: updateData.dueDate,
        technician: techName,
        assignedTechnician: techName,
        assignedTo: updateData.assignedTo || techName,
        actualHours: updateData.actualHours !== undefined ? Number(updateData.actualHours) : undefined,
        estimatedHours: updateData.estimatedHours !== undefined ? Number(updateData.estimatedHours) : undefined
      });
      await refreshWorkOrders();
    } catch (err) {
      console.warn("maintenanceService.updateWorkOrder error:", err.message);
    }
  };

  const deleteWorkOrder = async (woId) => {
    setWorkOrders((prev) => prev.filter((wo) => wo.id !== woId && wo.dbId !== woId && wo.woNumber !== woId));

    try {
      await maintenanceService.deleteWorkOrder(woId);
      refreshWorkOrders();
    } catch (err) {
      console.warn("maintenanceService.deleteWorkOrder error:", err.message);
    }
  };

  const updateWorkOrderStatus = async (woId, newStatus, notes = "") => {
    setWorkOrders((prev) =>
      prev.map((wo) => {
        if (wo.id === woId || wo.dbId === woId || wo.woNumber === woId) {
          const updated = { ...wo, status: newStatus };
          if (notes) {
            updated.comments = [
              ...(wo.comments || []),
              {
                user: userProfile?.name || "Current User",
                time: new Date().toISOString().replace("T", " ").substring(0, 16),
                text: `Status updated to ${newStatus}: ${notes}`
              }
            ];
          }
          return updated;
        }
        return wo;
      })
    );

    try {
      await maintenanceService.updateWorkOrderStatus(woId, newStatus);
      refreshWorkOrders();
    } catch (err) {
      console.warn("maintenanceService.updateWorkOrderStatus:", err.message);
    }
  };

  const startWorkOrder = (woId) => {
    setWorkOrders((prev) =>
      prev.map((wo) => {
        if (wo.id === woId) {
          return {
            ...wo,
            status: "In Progress",
            actualStartTime: new Date().toISOString().replace("T", " ").substring(0, 16),
          };
        }
        return wo;
      })
    );
    maintenanceService.updateWorkOrderStatus(woId, "IN_PROGRESS").catch(err => console.warn("maintenanceService.startWorkOrder:", err.message));
  };

  const completeWorkOrder = async (woId, closureDetails = {}) => {
    setWorkOrders((prev) =>
      prev.map((wo) => {
        if (wo.id === woId || wo.dbId === woId || wo.woNumber === woId) {
          const endTime = new Date().toISOString().replace("T", " ").substring(0, 16);
          let durationMinutes = 0;
          if (wo.actualStartTime) {
             const start = new Date(wo.actualStartTime);
             const end = new Date(endTime);
             durationMinutes = Math.max(0, Math.floor((end - start) / 60000));
          }
          return {
            ...wo,
            ...closureDetails,
            status: closureDetails.status || "Completed",
            actualEndTime: endTime,
            durationMinutes: closureDetails.durationMinutes || durationMinutes,
          };
        }
        return wo;
      })
    );
    try {
      const targetStatus = closureDetails.status === "Closed" || closureDetails.status === "Verified" ? "CLOSED" : "COMPLETED";
      await maintenanceService.updateWorkOrder(woId, {
        status: targetStatus,
        ...(closureDetails.actualHours !== undefined ? { actualHours: closureDetails.actualHours } : {}),
        ...(closureDetails.resolution ? { resolution: closureDetails.resolution } : {}),
        ...(closureDetails.repairAction ? { repairAction: closureDetails.repairAction } : {}),
      });
      refreshWorkOrders();
    } catch (err) {
      console.warn("maintenanceService.completeWorkOrder:", err.message);
      maintenanceService.updateWorkOrderStatus(woId, "COMPLETED").catch(() => {});
    }
  };

  const addWorkOrderComment = async (woId, text) => {
    const authorName = userProfile?.name || "Maintenance Technician";
    const commentObj = {
      user: authorName,
      time: new Date().toISOString().replace("T", " ").substring(0, 16),
      text
    };
    setWorkOrders((prev) =>
      prev.map((wo) => {
        if (wo.id === woId || wo.dbId === woId || wo.woNumber === woId) {
          return {
            ...wo,
            comments: [...(wo.comments || []), commentObj]
          };
        }
        return wo;
      })
    );
    try {
      await maintenanceService.addWorkOrderComment(woId, { user: authorName, text });
    } catch (err) {
      console.warn("maintenanceService.addWorkOrderComment:", err.message);
    }
  };

  // PM Actions
  const addPMPlan = (newPlan) => {
    const id = newPlan.id || `PLAN-PM-${Math.floor(100 + Math.random() * 900)}`;
    const planWithMeta = {
      ...newPlan,
      id,
      status: "Active",
      createdDate: new Date().toISOString().substring(0, 10)
    };
    setPmPlans((prev) => [planWithMeta, ...prev]);
    return planWithMeta;
  };

  const refreshPMSchedules = useCallback(async () => {
    try {
      const res = await maintenanceService.getPMSchedules();
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (Array.isArray(list)) {
        setPmSchedules(list);
        return list;
      }
    } catch (err) {
      console.warn("refreshPMSchedules notice:", err.message || err);
    }
  }, []);

  const addPMSchedule = async (newSchedule) => {
    // No local fallback: a schedule that was not saved must not appear as if it were.
    {
      const res = await maintenanceService.createPMSchedule({
        title: newSchedule.title,
        assetId: newSchedule.assetId,
        assetName: newSchedule.assetName,
        frequency: newSchedule.frequency,
        status: newSchedule.status || "Upcoming",
        assignedTo: newSchedule.assignedTechnician || newSchedule.assignedTo,
        dueDate: newSchedule.dueNext || newSchedule.dueDate,
        templateId: newSchedule.templateId,
        priority: newSchedule.priority,
      });
      const created = res?.data || res;
      await refreshPMSchedules();
      return created;
    }
  };

  const updatePMSchedule = async (schedId, updateData) => {
    try {
      const res = await maintenanceService.updatePMSchedule(schedId, updateData);
      await refreshPMSchedules();
      return res?.data || res;
    } catch (err) {
      console.warn("Backend updatePMSchedule failed, using local fallback:", err.message);
      setPmSchedules((prev) =>
        prev.map((s) => (s.id === schedId || s.dbId === schedId || s.scheduleCode === schedId ? { ...s, ...updateData } : s))
      );
    }
  };

  const deletePMSchedule = async (schedId) => {
    try {
      await maintenanceService.deletePMSchedule(schedId);
      await refreshPMSchedules();
      return true;
    } catch (err) {
      console.warn("Backend deletePMSchedule failed, using local fallback:", err.message);
      setPmSchedules((prev) => prev.filter((s) => s.id !== schedId && s.dbId !== schedId && s.scheduleCode !== schedId));
    }
  };

  const updatePMScheduleStatus = async (schedId, newStatus, activeWoId = null) => {
    try {
      await maintenanceService.updatePMSchedule(schedId, { status: newStatus });
    } catch (err) {
      console.warn("Backend updatePMScheduleStatus sync failed:", err.message);
    }
    setPmSchedules((prev) =>
      prev.map((s) => {
        if (s.id === schedId || s.dbId === schedId || s.scheduleCode === schedId) {
          const updated = { ...s, status: newStatus };
          if (activeWoId) updated.activeWoId = activeWoId;
          return updated;
        }
        return s;
      })
    );
  };

  const addCalibrationRecord = async (recordData) => {
    if (!recordData.assetId) throw new Error("Select the instrument / asset that was calibrated.");
    if (!recordData.result) throw new Error("Enter the calibration result.");
    // The certificate number comes from the calibration provider's certificate; never invented here.
    const newRecord = {
      assetId: recordData.assetId,
      name: recordData.name || assets.find(a => a.id === recordData.assetId)?.name || "",
      lastCalibration: recordData.lastCalibration || new Date().toISOString().substring(0, 10),
      nextDueDate: recordData.nextDueDate,
      status: /fail/i.test(recordData.result) ? "Failed" : "Valid",
      certificate: (recordData.certificate || recordData.certificateNumber || "").trim() || null,
      technician: recordData.technician || userProfile?.name || currentUserName,
      result: recordData.result,
    };
    const res = await maintenanceService.createCalibration(newRecord);
    const saved = (res && res.id) ? res : (res?.data?.data || res?.data);
    if (!saved?.id) throw new Error("The server did not confirm the calibration record.");
    setCalibrations((prev) => [saved, ...prev.filter(c => c.id !== saved.id)]);
    if (refreshCalibrations) {
      await refreshCalibrations();
    }
    return saved;
  };

  const completeChecklistExecution = (executionResult) => {
    // Called only after the server saved the execution; reuse its id instead of inventing one.
    const newRecord = {
      id: executionResult.id || `exec-${Date.now()}`,
      templateId: executionResult.templateId,
      templateName: executionResult.templateName,
      assetId: executionResult.assetId,
      assetName: executionResult.assetName,
      executionDate: new Date().toISOString().replace("T", " ").substring(0, 16),
      technician: executionResult.technician || userProfile?.name || currentUserName,
      status: executionResult.hasFailures ? "Passed with Exceptions" : "Completed",
      score: executionResult.score ?? null,
      findings: executionResult.findings || ""
    };
    setChecklistHistory((prev) => [newRecord, ...prev]);

    // Update corresponding PM schedule lastCompleted
    setPmSchedules((prev) =>
      prev.map((s) => {
        if (s.assetId === executionResult.assetId) {
          return {
            ...s,
            status: executionResult.status || "Completed",
            lastCompleted: new Date().toISOString().replace("T", " ").substring(0, 16)
          };
        }
        return s;
      })
    );
    refreshReliability?.();
    return newRecord;
  };

  const addChecklistTemplate = async (templateData) => {
    try {
      const res = await maintenanceService.createPMChecklistTemplate(templateData);
      const created = res?.data || res;
      if (created && created.id) {
        setChecklistTemplates((prev) => [created, ...prev]);
        return created;
      }
    } catch (err) {
      console.warn("createPMChecklistTemplate error:", err.message);
    }
    const localTpl = { ...templateData, id: `CHK-${Date.now().toString().slice(-4)}` };
    setChecklistTemplates((prev) => [localTpl, ...prev]);
    return localTpl;
  };

  const handleFailedPMCheck = async ({ assetId, checklistName, checkItemLabel, actualValue, limitText, severity = "Critical", originalWoId }) => {
    let desc = `Immediate inspection and corrective action required following failed PM verification check.`;
    if (originalWoId) desc += `\nOriginating Work Order: ${originalWoId}`;

    const correctiveWO = await addWorkOrder({
      title: `Corrective: PM Check Failed - ${checkItemLabel}`,
      assetId,
      assetName: assets.find((a) => a.id === assetId)?.name || assetId,
      type: "Corrective",
      priority: severity === "Critical" ? "P1 - Critical" : "P2 - High",
      status: "Open",
      department: "Maintenance",
      assignedTechnician: userProfile?.name || currentUserName,
      failureCode: "",
      symptom: `Failed PM Check during '${checklistName}': ${checkItemLabel}. Actual: ${actualValue}, Limit: ${limitText}.`,
      description: desc
    });

    updateAssetStatus(assetId, severity === "Critical" ? "Out of Service" : "Degraded", -20);
    return correctiveWO;
  };

  // Breakdown Actions
  const reportBreakdown = async (breakdownData) => {
    // Save first; a breakdown appears in the list only once the server has recorded it.
    const res = await maintenanceService.reportBreakdown(breakdownData);
    const serverBD = res?.data || res;
    if (!serverBD || !(serverBD.id || serverBD.dbId)) {
      throw new Error("The server did not confirm the breakdown report.");
    }
    const newBD = {
      ...breakdownData,
      startTime: new Date().toISOString(),
      status: "Active Repair",
      durationMinutes: breakdownData.durationMinutes !== undefined ? Number(breakdownData.durationMinutes) : 0,
      ...serverBD,
    };
    setBreakdowns((prev) => [newBD, ...prev]);
    if (breakdownData.assetId && String(breakdownData.severity || "") === "Critical") {
      updateAssetStatus(breakdownData.assetId, "DOWN", -35);
    }
    refreshWorkOrders();
    if (refreshNotifications) refreshNotifications();
    return newBD;
  };

  const resolveBreakdown = async (breakdownId, repairDetails) => {
    const target = breakdowns.find(b => b.id === breakdownId || b.dbId === breakdownId || b.workOrderId === breakdownId || b.downtimeLogId === breakdownId);
    setBreakdowns((prev) =>
      prev.map((bd) => {
        if (bd.id === breakdownId || bd.dbId === breakdownId) {
          if (bd.assetId) {
            updateAssetStatus(bd.assetId, "Operational", +30);
          }
          const endTimeStr = new Date().toISOString();
          const start = new Date(bd.startTime || Date.now());
          const end = new Date(endTimeStr);
          const durationMinutes = Math.max(0, Math.floor((end - start) / 60000));
          return {
            ...bd,
            status: "Resolved",
            endTime: endTimeStr,
            durationMinutes: repairDetails?.durationMinutes !== undefined ? Number(repairDetails.durationMinutes) : durationMinutes,
            ...repairDetails
          };
        }
        return bd;
      })
    );

    try {
      const targetId = target?.dbId || target?.downtimeLogId || target?.workOrderId || breakdownId;
      await maintenanceService.resolveBreakdown(targetId, { ...repairDetails, breakdownId });
      refreshWorkOrders();
      if (refreshNotifications) refreshNotifications();
    } catch (err) {
      console.warn("maintenanceService.resolveBreakdown:", err.message);
    }
  };

  const updateBreakdown = async (breakdownId, updatedFields) => {
    const target = breakdowns.find(b => b.id === breakdownId || b.dbId === breakdownId || b.workOrderId === breakdownId || b.downtimeLogId === breakdownId);
    const normalizedFields = {
      ...updatedFields,
      ...(updatedFields.durationMinutes !== undefined && updatedFields.durationMinutes !== null && updatedFields.durationMinutes !== ""
        ? { durationMinutes: Number(updatedFields.durationMinutes) }
        : {})
    };
    setBreakdowns((prev) =>
      prev.map((bd) => (bd.id === breakdownId || bd.dbId === breakdownId ? { ...bd, ...normalizedFields } : bd))
    );
    try {
      const targetId = target?.dbId || target?.downtimeLogId || target?.workOrderId || breakdownId;
      await maintenanceService.updateBreakdown(targetId, { ...normalizedFields, breakdownId });
      refreshWorkOrders();
      if (refreshNotifications) refreshNotifications();
    } catch (err) {
      console.warn("maintenanceService.updateBreakdown:", err.message);
    }
  };

  const updateBreakdownStatus = async (breakdownId, newStatus, notes = "") => {
    const target = breakdowns.find(b => b.id === breakdownId || b.dbId === breakdownId || b.workOrderId === breakdownId || b.downtimeLogId === breakdownId);
    setBreakdowns((prev) =>
      prev.map((bd) => {
        if (bd.id === breakdownId || bd.dbId === breakdownId) {
          const updated = { ...bd, status: newStatus };
          if (newStatus === "Resolved" || newStatus === "Closed") {
            if (bd.assetId) {
              updateAssetStatus(bd.assetId, "Operational", +25);
            }
            if (!bd.endTime) {
              updated.endTime = new Date().toISOString().replace("T", " ").substring(0, 16);
            }
          }
          if (notes) {
            updated.resolution = notes;
          }
          return updated;
        }
        return bd;
      })
    );
    try {
      const targetId = target?.dbId || target?.downtimeLogId || target?.workOrderId || breakdownId;
      await maintenanceService.updateBreakdown(targetId, { status: newStatus, notes, breakdownId });
      if (refreshNotifications) refreshNotifications();
    } catch (err) {
      console.warn("maintenanceService.updateBreakdownStatus:", err.message);
    }
  };

  const deleteBreakdown = async (breakdownId) => {
    const target = breakdowns.find(b => b.id === breakdownId || b.dbId === breakdownId || b.workOrderId === breakdownId || b.downtimeLogId === breakdownId);
    setBreakdowns((prev) => prev.filter((bd) => bd.id !== breakdownId && bd.dbId !== breakdownId));
    try {
      const targetId = target?.dbId || target?.downtimeLogId || target?.workOrderId || breakdownId;
      await maintenanceService.deleteBreakdown(targetId);
    } catch (err) {
      console.warn("maintenanceService.deleteBreakdown error:", err.message);
    }
  };

  // Spare Parts Actions
  const addSparePart = async (newPart) => {
    const stock = Number(newPart.stock ?? newPart.currentStock ?? 0);
    const minStock = Number(newPart.minStock ?? newPart.minStockLevel ?? 5);
    const partWithMeta = {
      ...newPart,
      partNo: newPart.partNo || newPart.partNumber,
      stock,
      minStock,
      status: stock <= minStock ? "Low Stock" : "In Stock"
    };

    try {
      const res = await maintenanceService.createSparePart(partWithMeta);
      const saved = (res && res.id) ? res : (res?.data?.data || res?.data);
      if (saved && (saved.id || saved.partNo)) {
        setSpareParts((prev) => [saved, ...prev.filter(p => p.id !== saved.id && p.partNo !== saved.partNo)]);
        if (refreshSpareParts) {
          await refreshSpareParts();
        }
        return saved;
      }
    } catch (e) {
      console.warn("Could not save spare part to backend DB:", e.message);
    }

    setSpareParts((prev) => [partWithMeta, ...prev]);
    return partWithMeta;
  };

  const updateSparePart = async (partId, updateData) => {
    setSpareParts((prev) =>
      prev.map((part) => {
        if (part.id === partId || part.partNo === partId || part.partNumber === partId) {
          const updated = { ...part, ...updateData };
          const stock = Number(updated.stock ?? updated.currentStock ?? 0);
          const minStock = Number(updated.minStock ?? updated.minStockLevel ?? 5);
          return {
            ...updated,
            stock,
            minStock,
            status: stock <= minStock ? "Low Stock" : "In Stock"
          };
        }
        return part;
      })
    );

    try {
      await maintenanceService.updateSparePart(partId, updateData);
      if (refreshSpareParts) {
        await refreshSpareParts();
      }
    } catch (e) {
      console.warn("Could not update spare part in backend DB:", e.message);
    }
  };

  const deleteSparePart = async (partId) => {
    setSpareParts((prev) => prev.filter(p => p.id !== partId && p.partNo !== partId && p.partNumber !== partId));

    try {
      await maintenanceService.deleteSparePart(partId);
      if (refreshSpareParts) {
        await refreshSpareParts();
      }
    } catch (e) {
      console.warn("Could not delete spare part from backend DB:", e.message);
    }
  };

  const issueSparePart = async (partNo, qty = 1, workOrderId = "", assetId = "") => {
    let partName = partNo;
    setSpareParts((prev) =>
      prev.map((part) => {
        if (part.partNo === partNo || part.id === partNo) {
          partName = part.name;
          const updatedStock = Math.max(0, part.stock - qty);
          const status = updatedStock <= part.minStock ? "Low Stock" : "In Stock";
          const currentLinked = Array.isArray(part.linkedAssets)
            ? part.linkedAssets
            : (part.linkedAssets ? String(part.linkedAssets).split(',').map(s => s.trim()) : []);
          const newLinked = assetId && !currentLinked.includes(assetId)
            ? [...currentLinked, assetId]
            : currentLinked;

          return { ...part, stock: updatedStock, status, linkedAssets: newLinked };
        }
        return part;
      })
    );

    if (workOrderId) {
      setWorkOrders((prev) => 
        prev.map((wo) => {
          if (wo.id === workOrderId || wo.woNumber === workOrderId) {
            const newPart = { partNo, name: partName, qty, status: "Issued" };
            return {
              ...wo,
              partsRequired: [...(wo.partsRequired || []), newPart]
            };
          }
          return wo;
        })
      );
    }

    try {
      await maintenanceService.issueSparePart(workOrderId, { partNo, qty, assetId });
      if (refreshSpareParts) {
        await refreshSpareParts();
      }
      if (workOrderId) {
        await refreshWorkOrders();
      }
    } catch (e) {
      console.warn("Could not record spare part issuance in backend DB:", e.message);
    }
  };

  const returnSparePart = async (partNo, qty = 1) => {
    setSpareParts((prev) =>
      prev.map((part) => {
        if (part.partNo === partNo || part.id === partNo) {
          const updatedStock = part.stock + qty;
          const status = updatedStock <= part.minStock ? "Low Stock" : "In Stock";
          return { ...part, stock: updatedStock, status };
        }
        return part;
      })
    );

    try {
      await maintenanceService.issueSparePart("", { partNo, qty: -qty, action: "RETURN" });
      if (refreshSpareParts) {
        await refreshSpareParts();
      }
    } catch (e) {
      console.warn("Could not record spare part return in backend DB:", e.message);
    }
  };

  const restockSparePart = async (partNo, qty) => {
    const target = spareParts.find(p => p.partNo === partNo || p.id === partNo);
    const newStock = target ? (target.stock + qty) : qty;
    await updateSparePart(partNo, { stock: newStock });
  };

  // Parts Requests Actions
  const addPartsRequest = (requestData) => {
    const id = `REQ-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newReq = {
      ...requestData,
      id,
      requestDate: new Date().toISOString().replace("T", " ").substring(0, 16),
      status: "Pending",
      requestedBy: userProfile?.name || currentUserName
    };
    setPartsRequests((prev) => [newReq, ...prev]);
    return newReq;
  };

  const updatePartsRequestStatus = (reqId, newStatus) => {
    setPartsRequests((prev) =>
      prev.map((r) => {
        if (r.id === reqId) {
          if (newStatus === "Issued") {
            issueSparePart(r.partNo, r.qtyRequested, r.workOrderId);
          }
          return { ...r, status: newStatus };
        }
        return r;
      })
    );
  };

  // Calibration Actions
  const addCalibrationSchedule = (newCal) => {
    const id = `CAL-2026-${Math.floor(100 + Math.random() * 900)}`;
    const calWithMeta = {
      ...newCal,
      id,
      status: "Valid",
      statusColor: "emerald",
      isUserCreated: true
    };
    setCalibrations((prev) => [calWithMeta, ...prev]);
    return calWithMeta;
  };

  const recordCalibrationResult = (calId, resultData) => {
    const today = new Date().toISOString().substring(0, 10);
    setCalibrations((prev) =>
      prev.map((cal) => {
        if (cal.id === calId) {
          return {
            ...cal,
            lastCalibrationDate: today,
            status: resultData.passed ? "Valid" : "Failed",
            statusColor: resultData.passed ? "emerald" : "rose",
            resultError: resultData.errorVal || "+0.01",
            certificateNumber: resultData.certNo || `CERT-${Date.now().toString().slice(-6)}`
          };
        }
        return cal;
      })
    );

    const histEntry = {
      id: `CAL-HIST-${Date.now().toString().slice(-6)}`,
      calibrationId: calId,
      instrumentId: resultData.instrumentId || calId,
      instrumentName: resultData.instrumentName || "Calibrated Instrument",
      calibrationDate: today,
      technician: resultData.technician || userProfile?.name || currentUserName,
      standardUsed: resultData.standardUsed || "Primary Standard Unit",
      asFoundError: resultData.asFoundError || "+0.05",
      asLeftError: resultData.errorVal || "+0.01",
      result: resultData.passed ? "Passed" : "Failed - Requires Service",
      certificateNumber: resultData.certNo || `CERT-${Date.now().toString().slice(-6)}`
    };
    setCalibrationHistory((prev) => [histEntry, ...prev]);
  };

  // Failure Codes Actions
  const addFailureCode = async (newCode) => {
    try {
      const res = await maintenanceService.createFailureCode(newCode);
      const created = res?.data || res;
      if (created && created.code) {
        setFailureCodes((prev) => [created, ...prev]);
        return created;
      }
    } catch (err) {
      console.warn("maintenanceService.createFailureCode error:", err.message);
      throw err;
    }
    throw new Error("The server did not confirm the failure code.");
  };

  // Troubleshooting / Solutions Actions
  const addVerifiedSolution = async (solutionData) => {
    try {
      const res = await maintenanceService.createTroubleshootingSolution(solutionData);
      const serverSol = res?.data || res;
      if (serverSol && serverSol.id) {
        setSolutions((prev) => [serverSol, ...prev.filter((s) => s.id !== serverSol.id)]);
        return serverSol;
      }
    } catch (err) {
      console.warn("maintenanceService.createTroubleshootingSolution error:", err.message);
      throw err;
    }
    throw new Error("The server did not confirm the solution.");
  };

  const rateSolution = (solutionId) => {
    setSolutions((prev) =>
      prev.map((s) => (s.id === solutionId ? { ...s, successfulUsesCount: (s.successfulUsesCount || 1) + 1 } : s))
    );
  };

  // Labour Actions
  const logLabourHours = (employeeId, hours, taskName) => {
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id === employeeId) {
          return {
            ...emp,
            hoursWorkedMonth: (emp.hoursWorkedMonth || 160) + hours
          };
        }
        return emp;
      })
    );
  };

  // Notifications Actions
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const markNotificationAsRead = async (id) => {
    const previous = notifications;
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    try {
      await maintenanceService.markNotificationAsRead(id);
    } catch (err) {
      setNotifications(previous);
      console.warn("markNotificationAsRead API error:", err.message || err);
    }
  };

  const markAllNotificationsAsRead = async () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await maintenanceService.markAllNotificationsAsRead();
    } catch (err) {
      setNotifications(previous);
      console.warn("markAllNotificationsAsRead API error:", err.message || err);
    }
  };

  const clearAllNotifications = async () => {
    const previous = notifications;
    setNotifications([]);
    localStorage.removeItem("flowstate_notifications");
    try {
      await maintenanceService.clearAllNotifications();
    } catch (err) {
      setNotifications(previous);
      console.warn("clearAllNotifications API error:", err.message || err);
    }
  };

  const addNotification = (notif) => {
    const id = `NOTIF-${Date.now().toString().slice(-4)}`;
    setNotifications((prev) => [
      {
        ...notif,
        id,
        timestamp: "Just now",
        read: false
      },
      ...prev
    ]);
  };

  // Profile Actions
  const updateUserProfile = async (updatedProfile) => {
    setUserProfile((prev) => ({ ...prev, ...updatedProfile }));
    try {
      await maintenanceService.updateProfile(updatedProfile);
    } catch (e) {
      console.warn("updateProfile API notice:", e.message);
    }
  };

  return (
    <CMMSContext.Provider
      value={{
        // Assets
        assets,
        setAssets,
        assetHierarchy,
        addAsset,
        updateAsset,
        updateAssetStatus,
        deleteAsset,
        refreshAssets,

        // Work Orders
        workOrders,
        setWorkOrders,
        addWorkOrder,
        updateWorkOrder,
        deleteWorkOrder,
        refreshWorkOrders,
        updateWorkOrderStatus,
        startWorkOrder,
        completeWorkOrder,
        addWorkOrderComment,

        // PM
        pmPlans,
        addPMPlan,
        pmSchedules,
        setPmSchedules,
        addPMSchedule,
        updatePMSchedule,
        deletePMSchedule,
        refreshPMSchedules,
        updatePMScheduleStatus,
        checklistTemplates,
        addChecklistTemplate,
        checklistHistory,
        completeChecklistExecution,
        handleFailedPMCheck,

        // Breakdowns
        breakdowns,
        setBreakdowns,
        reportBreakdown,
        resolveBreakdown,
        updateBreakdown,
        updateBreakdownStatus,
        deleteBreakdown,

        // Spare Parts & BOM & Requests
        spareParts,
        setSpareParts,
        addSparePart,
        updateSparePart,
        deleteSparePart,
        refreshSpareParts,
        issueSparePart,
        returnSparePart,
        restockSparePart,
        equipmentBOMs,
        partsRequests,
        addPartsRequest,
        updatePartsRequestStatus,

        // Calibration
        calibrations,
        calibrationHistory,
        addCalibrationSchedule,
        recordCalibrationResult,
        addCalibrationRecord,
        refreshCalibrations,

        // Failure Codes
        failureCodes,
        addFailureCode,

        // Troubleshooting
        solutions,
        refreshSolutions,
        addVerifiedSolution,
        rateSolution,

        // Reliability
        repeatFailures,
        reliabilityMetrics,
        refreshReliability,

        // Machine / IoT
        iotTelemetry,
        telemetryByAsset,
        isLiveTelemetryStreaming,
        setIsLiveTelemetryStreaming,

        // Labour
        employees,
        skillsMatrix,
        logLabourHours,

        // Reports
        reportTemplates,

        // Notifications
        notifications,
        unreadNotifCount,
        refreshNotifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        clearAllNotifications,
        addNotification,

        // Profile
        userProfile,
        updateUserProfile,
        refreshProfile
      }}
    >
      {children}
    </CMMSContext.Provider>
  );
}

export const useCMMS = () => useContext(CMMSContext);
