import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Users,
  Search,
  Eye,
  Edit2,
  Award,
  BookOpen,
  LineChart,
  Calendar,
  Plus,
  Download,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Send,
  MoreHorizontal,
  ChevronDown,
  X,
  Trash2
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { StatCard } from "../../components/common/StatCard";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { useMasterData } from "../../context/MasterDataContext";
import { dashboardService } from "../../services/dashboardService";
import workforceService from "../../services/workforceService";
import { usePlantShifts } from "../../hooks/usePlantShifts";
import { CLIENT_BRANDING } from "../../config/branding";

export function Workforce() {
  const { addToast } = useApp();
  const { lines: masterLines = [] } = useMasterData();

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [selectedShift, setSelectedShift] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");

  const fetchWorkforce = async () => {
    setLoading(true);
    try {
      const data = await dashboardService.getSupervisorWorkforce();
      const list = Array.isArray(data) ? data : (data?.data || []);
      setEmployees(list);
    } catch (err) {
      console.warn("[SupervisorWorkforce] Failed to fetch workforce:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Purge legacy mock localStorage cache
    try {
      localStorage.removeItem("maintenx_workforce_employees");
    } catch (e) {}
    fetchWorkforce();
  }, []);

  // Dropdown menu state
  const [activeDropdownId, setActiveDropdownId] = useState(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setActiveDropdownId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Modals state
  const [viewEmployee, setViewEmployee] = useState(null);
  const [editEmployee, setEditEmployee] = useState(null);
  const [assignSkillModal, setAssignSkillModal] = useState(null);
  const [assignTrainingModal, setAssignTrainingModal] = useState(null);
  const [viewProductivityModal, setViewProductivityModal] = useState(null);
  const [viewShiftModal, setViewShiftModal] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const { shifts, currentShift, shiftsLoaded } = usePlantShifts();
  const defaultShiftName = currentShift?.name || shifts[0]?.name || "";

  // Form states
  const [newEmployee, setNewEmployee] = useState({
    id: "",
    name: "",
    role: "Operator",
    department: "Packaging",
    shift: "",
    skills: "HMI Diagnostics",
    skillLevel: "Intermediate",
    trainingStatus: "Up to Date",
    qualificationStatus: "In Qualification",
    status: "On Shift",
    phone: "",
    activeStation: ""
  });

  useEffect(() => {
    if (shiftsLoaded && defaultShiftName) {
      setNewEmployee((prev) => (prev.shift ? prev : { ...prev, shift: defaultShiftName }));
    }
  }, [shiftsLoaded, defaultShiftName]);

  const [skillForm, setSkillForm] = useState({
    skillName: "",
    skillCategory: "Machine Operation",
    skillLevel: "Advanced"
  });

  const [trainingForm, setTrainingForm] = useState({
    trainingProgram: "",
    trainingType: "Mandatory Safety",
    trainer: "",
    targetDate: ""
  });

  // Filtering
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const matchesSearch =
        (emp.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
        (emp.id || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
        (emp.role || "").toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDept = selectedDept === "All" || emp.department === selectedDept;
      const matchesShift = selectedShift === "All" || (emp.shift || "").includes(selectedShift);
      const matchesStatus = selectedStatus === "All" || (emp.status || "").toLowerCase() === selectedStatus.toLowerCase();
      return matchesSearch && matchesDept && matchesShift && matchesStatus;
    });
  }, [employees, searchQuery, selectedDept, selectedShift, selectedStatus]);

  // Handlers
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editEmployee) return;

    const formattedSkills = Array.isArray(editEmployee.skills)
      ? editEmployee.skills
      : typeof editEmployee.skills === "string" && editEmployee.skills
      ? editEmployee.skills.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    try {
      const res = await dashboardService.updateSupervisorWorkforceEmployee(editEmployee.id, {
        ...editEmployee,
        skills: formattedSkills,
        status: editEmployee.status,
        phone: editEmployee.phone ? editEmployee.phone.trim() : "",
        trainingStatus: editEmployee.trainingStatus,
        qualificationStatus: editEmployee.qualificationStatus
      });
      addToast(res?.message || `Employee ${editEmployee.name} updated successfully.`, "success");
      fetchWorkforce();
    } catch (err) {
      addToast(`Error updating employee: ${err.message}`, "error");
    }
    setEditEmployee(null);
  };

  const handleAssignSkill = async (e) => {
    e.preventDefault();
    if (!assignSkillModal) return;
    try {
      const res = await dashboardService.assignSupervisorWorkforceSkill(assignSkillModal.id, skillForm);
      addToast(res?.message || `Skill "${skillForm.skillName}" assigned to ${assignSkillModal.name}.`, "success");
      fetchWorkforce();
      setAssignSkillModal(null);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to assign skill.", "error");
    }
  };

  const handleAssignTraining = async (e) => {
    e.preventDefault();
    if (!assignTrainingModal) return;
    try {
      const res = await dashboardService.assignSupervisorWorkforceTraining(assignTrainingModal.id, trainingForm);
      addToast(res?.message || `Enrolled ${assignTrainingModal.name} in "${trainingForm.trainingProgram}".`, "success");
      fetchWorkforce();
      setAssignTrainingModal(null);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to enroll in training.", "error");
    }
  };

  const handleDeleteEmployee = async (emp) => {
    if (!window.confirm(`Are you sure you want to remove employee "${emp.name}" (${emp.employeeId || emp.id})?`)) {
      return;
    }
    try {
      const res = await dashboardService.deleteSupervisorWorkforceEmployee(emp.id);
      addToast(res?.message || `Employee removed successfully.`, "info");
      fetchWorkforce();
    } catch (err) {
      addToast(`Failed to remove employee: ${err.message}`, "error");
    }
  };

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    if (!newEmployee.name || !newEmployee.name.trim()) return;

    // Employee code: typed by the supervisor, or assigned by the server when blank.
    const uniqueId = newEmployee.id ? newEmployee.id.trim() : undefined;
    if (uniqueId && employees.some((emp) => emp.id === uniqueId || emp.employeeId === uniqueId)) {
      addToast(`Employee code ${uniqueId} is already in use.`, "warning");
      return;
    }

    const formattedSkills = Array.isArray(newEmployee.skills)
      ? newEmployee.skills
      : typeof newEmployee.skills === "string" && newEmployee.skills
      ? newEmployee.skills.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const added = {
      id: uniqueId,
      name: newEmployee.name.trim(),
      role: newEmployee.role || "Operator",
      department: newEmployee.department || "Packaging",
      shift: newEmployee.shift || defaultShiftName,
      skills: formattedSkills,
      skillLevel: newEmployee.skillLevel || "Intermediate",
      trainingStatus: newEmployee.trainingStatus || "Up to Date",
      qualificationStatus: newEmployee.qualificationStatus || "In Qualification",
      status: newEmployee.status || "On Shift",
      phone: newEmployee.phone ? newEmployee.phone.trim() : "",
      productivityScore: 0,
      unitsPerHour: 0,
      efficiency: "0%",
      hoursWorkedMonth: 0,
      activeStation: newEmployee.department ? `${newEmployee.department} Station` : "",
      avatar: newEmployee.name.trim().split(" ").map((n) => n[0]).join("").toUpperCase() || "OP"
    };

    try {
      const res = await dashboardService.addSupervisorWorkforceEmployee(added);
      addToast(res?.message || `Employee ${added.name} successfully registered!`, "success");
      fetchWorkforce();
    } catch (err) {
      addToast(`Error registering employee: ${err?.response?.data?.message || err.message}`, "error");
      return;
    }

    setIsAddModalOpen(false);
    setNewEmployee({
      id: "",
      name: "",
      role: "Operator",
      department: "Packaging",
      shift: defaultShiftName,
      skills: "HMI Diagnostics",
      skillLevel: "Intermediate",
      trainingStatus: "Up to Date",
      qualificationStatus: "In Qualification",
      status: "On Shift",
      phone: ""
    });
  };

  const handleExportCSV = () => {
    const headers = "Employee ID,Name,Role,Department,Shift,Skill Level,Training Status,Qualification Status,Status\n";
    const rows = employees
      .map(
        (e) =>
          `"${e.id}","${e.name}","${e.role}","${e.department}","${e.shift}","${e.skillLevel || 'Qualified'}","${e.trainingStatus}","${e.qualificationStatus}","${e.status}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${String(CLIENT_BRANDING?.companyName || "PlanForge").replace(/[^a-z0-9]+/gi, "_")}_Workforce_List_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Workforce employee list exported to CSV.", "info");
  };

  const [wfAssignments, setWfAssignments] = useState([]);
  const [isAssignShiftOpen, setIsAssignShiftOpen] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [assignAlternatives, setAssignAlternatives] = useState([]);
  const [assignForm, setAssignForm] = useState({
    employeeId: "",
    shiftId: "",
    lineId: "",
    workDate: new Date().toISOString().slice(0, 10)
  });

  const loadWfAssignments = async () => {
    try {
      const res = await workforceService.getAssignments();
      const rows = res?.data?.data || res?.data || [];
      setWfAssignments(Array.isArray(rows) ? rows : []);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    loadWfAssignments();
  }, []);

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    setAssignError("");
    setAssignAlternatives([]);
    setSavingAssignment(true);
    try {
      await workforceService.assignWorkerToShift({
        employeeId: assignForm.employeeId,
        shiftId: assignForm.shiftId,
        lineId: assignForm.lineId || undefined,
        workDate: assignForm.workDate
      });
      addToast("Worker assigned to shift.", "success");
      setIsAssignShiftOpen(false);
      await loadWfAssignments();
    } catch (err) {
      const data = err?.response?.data || err?.data || {};
      const msg = data?.message || data?.error?.message || err?.message || "Assignment blocked.";
      const alts = data?.details?.suggestedAlternatives || data?.suggestedAlternatives || data?.alternatives || [];
      setAssignError(msg);
      setAssignAlternatives(Array.isArray(alts) ? alts : []);
      addToast(msg, "error");
    } finally {
      setSavingAssignment(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto", boxSizing: "border-box" }}>
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "14px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(20px, 3vw, 24px)", fontWeight: 800, color: "var(--text-primary)" }}>
              Employee / Operator List
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV}>
            Export Roster
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setIsAddModalOpen(true)}>
            + Add Employee
          </Button>
        </div>
      </div>

      {/* KPI Overview Tickers */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "14px", width: "100%" }}>
        <StatCard
          title="Active On Shift"
          value={employees.filter((e) => e.status === "On Shift").length}
          unit="Operators"
          icon={Users}
          colorVariant="emerald"
        />
        <StatCard
          title="Training Compliance"
          value={employees.length > 0
            ? `${Math.round((employees.filter((e) => e.trainingStatus === "Up to Date").length / employees.length) * 100)}%`
            : "0%"}
          unit="Up to Date"
          icon={BookOpen}
          colorVariant="cyan"
        />
        <StatCard
          title="Fully Qualified"
          value={employees.filter((e) => e.qualificationStatus === "Fully Qualified").length}
          unit="Level 3 / Expert"
          icon={Award}
          colorVariant="indigo"
        />
        <StatCard
          title="Avg Plant Productivity"
          value={employees.length > 0
            ? `${(employees.reduce((sum, e) => sum + Number(e.productivityScore || 0), 0) / employees.length).toFixed(1)}%`
            : "0%"}
          unit="Efficiency"
          icon={LineChart}
          colorVariant="emerald"
        />
      </div>

      {/* Clean Responsive Filter Toolbar */}
      <Card style={{ padding: "14px 18px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
            gap: "12px",
            alignItems: "center",
            width: "100%"
          }}
        >
          {/* Search Box */}
          <div style={{ position: "relative", minWidth: 0, gridColumn: "span 1" }}>
            <Search
              size={15}
              style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}
            />
            <input
              type="text"
              placeholder="Search employee, ID, role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field"
              style={{ paddingLeft: "32px", width: "100%", height: "36px", fontSize: "12px", boxSizing: "border-box" }}
            />
          </div>

          {/* Department Filter */}
          <div style={{ minWidth: 0 }}>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="input-field"
              style={{ fontSize: "12px", height: "36px", width: "100%", padding: "6px 10px", boxSizing: "border-box" }}
            >
              <option value="All">All Departments</option>
              <option value="Packaging">Packaging</option>
              <option value="Processing">Processing</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Quality Assurance">Quality Assurance</option>
              <option value="Production">Production</option>
            </select>
          </div>

          {/* Shift Filter */}
          <div style={{ minWidth: 0 }}>
            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="input-field"
              style={{ fontSize: "12px", height: "36px", width: "100%", padding: "6px 10px", boxSizing: "border-box" }}
            >
              <option value="All">All Shifts</option>
              {shifts.length === 0 ? (
                <option value="" disabled>No shifts configured — add them in Admin &gt; Shifts</option>
              ) : (
                shifts.map((s) => (
                  <option key={s.id || s.name} value={s.name}>{s.label}</option>
                ))
              )}
            </select>
          </div>

          {/* Status Filter */}
          <div style={{ minWidth: 0 }}>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="input-field"
              style={{ fontSize: "12px", height: "36px", width: "100%", padding: "6px 10px", boxSizing: "border-box" }}
            >
              <option value="All">All Statuses</option>
              <option value="On Shift">On Shift</option>
              <option value="Active">Active</option>
              <option value="On Leave">On Leave</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Main Employee Table Card */}
      <Card style={{ padding: "0", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", overflow: "visible" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Workforce Roster ({filteredEmployees.length})
            </h3>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Registered operators with machine qualifications and quick actions.
            </span>
          </div>
        </div>

        <div className="data-table-container" style={{ overflowX: "auto", width: "100%", minHeight: "450px", paddingBottom: "80px" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "960px", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ backgroundColor: "var(--bg-card-subtle)", textAlign: "left" }}>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>EMPLOYEE & ID</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>ROLE & DEPT</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>SHIFT</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>SKILLS</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>TRAINING STATUS</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>QUALIFICATION</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>CURRENT STATUS</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap", textAlign: "right", minWidth: "150px" }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map((emp, index) => (
                <tr key={emp.id || index} style={{ borderBottom: "1px solid var(--border-subtle)", height: "48px" }}>
                  {/* Employee Name & ID */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <div
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "50%",
                          backgroundColor: "#0284C7",
                          color: "#FFFFFF",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 700,
                          fontSize: "11px",
                          flexShrink: 0
                        }}
                      >
                        {emp.avatar || (emp.name ? emp.name.substring(0, 2).toUpperCase() : "OP")}
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px", lineHeight: 1.2 }}>{emp.name}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{emp.id}</div>
                      </div>
                    </div>
                  </td>

                  {/* Role & Dept */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.2 }}>{emp.role}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{emp.department}</div>
                  </td>

                  {/* Shift */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <Badge variant={(emp.shift || "").includes("Day") || (emp.shift || "").includes("A") ? "cyan" : (emp.shift || "").includes("Evening") || (emp.shift || "").includes("B") ? "amber" : "indigo"}>
                      {emp.shift || "—"}
                    </Badge>
                  </td>

                  {/* Skills */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      {(Array.isArray(emp.skills) ? emp.skills : typeof emp.skills === "string" && emp.skills ? [emp.skills] : []).slice(0, 1).map((s, i) => (
                        <span
                          key={i}
                          style={{
                            fontSize: "10px",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            backgroundColor: "rgba(2, 132, 199, 0.08)",
                            color: "#0284C7",
                            fontWeight: 600,
                            maxWidth: "130px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            display: "inline-block"
                          }}
                          title={s}
                        >
                          {s}
                        </span>
                      ))}
                      {(Array.isArray(emp.skills) ? emp.skills : typeof emp.skills === "string" && emp.skills ? [emp.skills] : []).length > 1 && (
                        <span style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 700, whiteSpace: "nowrap" }}>
                          +{(Array.isArray(emp.skills) ? emp.skills : [emp.skills]).length - 1} more
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Training Status */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <Badge
                      variant={
                        emp.trainingStatus === "Up to Date"
                          ? "emerald"
                          : emp.trainingStatus === "In Progress"
                          ? "cyan"
                          : "amber"
                      }
                      dot
                    >
                      {emp.trainingStatus || "Up to Date"}
                    </Badge>
                  </td>

                  {/* Qualification Status */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        color:
                          emp.qualificationStatus === "Fully Qualified"
                            ? "#059669"
                            : emp.qualificationStatus === "Certified"
                            ? "#0284C7"
                            : "#D97706"
                      }}
                    >
                      {emp.qualificationStatus || "In Qualification"}
                    </span>
                  </td>

                  {/* Current Status */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <Badge
                      variant={
                        emp.status === "On Shift"
                          ? "emerald"
                          : emp.status === "Active"
                          ? "cyan"
                          : "slate"
                      }
                    >
                      {emp.status || "Active"}
                    </Badge>
                  </td>

                  {/* Clean Streamlined Actions (View, Edit + Actions Dropdown) */}
                  <td style={{ padding: "8px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", position: "relative" }} ref={activeDropdownId === emp.id ? dropdownRef : null}>
                      <Button
                        variant="ghost"
                        size="xs"
                        icon={Eye}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setViewEmployee(emp);
                        }}
                        title="View Full Profile"
                        style={{ padding: "4px 7px", fontSize: "11px", height: "28px" }}
                      >
                        View
                      </Button>

                      <Button
                        variant="ghost"
                        size="xs"
                        icon={Edit2}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditEmployee(emp);
                        }}
                        title="Edit Employee"
                        style={{ padding: "4px 7px", fontSize: "11px", height: "28px" }}
                      >
                        Edit
                      </Button>

                      <Button
                        variant="secondary"
                        size="xs"
                        icon={ChevronDown}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setActiveDropdownId((prev) => (prev === emp.id ? null : emp.id));
                        }}
                        title="More Actions (Skill, Training, Productivity, Shift)"
                        style={{ padding: "4px 8px", fontSize: "11px", height: "28px", fontWeight: 700 }}
                      >
                        Actions
                      </Button>

                      {/* Floating Dropdown Menu for Secondary Actions */}
                      {activeDropdownId === emp.id && (
                        <div
                          style={{
                            position: "absolute",
                            right: 0,
                            ...(index >= filteredEmployees.length - 3 && filteredEmployees.length > 3
                              ? { bottom: "calc(100% + 4px)" }
                              : { top: "calc(100% + 4px)" }),
                            zIndex: 999,
                            backgroundColor: "#FFFFFF",
                            border: "1px solid var(--border-subtle)",
                            borderRadius: "8px",
                            boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
                            minWidth: "170px",
                            display: "flex",
                            flexDirection: "column",
                            padding: "6px",
                            gap: "2px",
                            textAlign: "left"
                          }}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setAssignSkillModal(emp);
                              setActiveDropdownId(null);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "7px 10px",
                              borderRadius: "6px",
                              border: "none",
                              backgroundColor: "transparent",
                              cursor: "pointer",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "var(--text-primary)",
                              textAlign: "left",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-card-subtle)")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                          >
                            <Award size={14} color="#D97706" />
                            <span>Assign Skill</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setAssignTrainingModal(emp);
                              setActiveDropdownId(null);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "7px 10px",
                              borderRadius: "6px",
                              border: "none",
                              backgroundColor: "transparent",
                              cursor: "pointer",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "var(--text-primary)",
                              textAlign: "left",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-card-subtle)")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                          >
                            <BookOpen size={14} color="#0284C7" />
                            <span>Assign Training</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setViewProductivityModal(emp);
                              setActiveDropdownId(null);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "7px 10px",
                              borderRadius: "6px",
                              border: "none",
                              backgroundColor: "transparent",
                              cursor: "pointer",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "var(--text-primary)",
                              textAlign: "left",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-card-subtle)")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                          >
                            <LineChart size={14} color="#10B981" />
                            <span>View Productivity</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setViewShiftModal(emp);
                              setActiveDropdownId(null);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "7px 10px",
                              borderRadius: "6px",
                              border: "none",
                              backgroundColor: "transparent",
                              cursor: "pointer",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "var(--text-primary)",
                              textAlign: "left",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-card-subtle)")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                          >
                            <Calendar size={14} color="#6366F1" />
                            <span>View Shift</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleDeleteEmployee(emp);
                              setActiveDropdownId(null);
                            }}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "7px 10px",
                              borderRadius: "6px",
                              border: "none",
                              backgroundColor: "transparent",
                              cursor: "pointer",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "#EF4444",
                              textAlign: "left",
                              transition: "background 0.15s"
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#FEE2E2")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                          >
                            <Trash2 size={14} color="#EF4444" />
                            <span>Delete Employee</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredEmployees.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} style={{ padding: "40px", textAlign: "center", color: "var(--text-secondary)" }}>
                    No workforce employees registered yet. Click <strong>"+ Add Employee"</strong> to register one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 1. VIEW EMPLOYEE MODAL */}
      <Modal
        isOpen={!!viewEmployee}
        onClose={() => setViewEmployee(null)}
        title={`Employee Profile — ${viewEmployee?.name}`}
        subtitle={`ID: ${viewEmployee?.id} • Department: ${viewEmployee?.department}`}
        maxWidth="600px"
        footer={
          <Button variant="secondary" onClick={() => setViewEmployee(null)}>
            Close
          </Button>
        }
      >
        {viewEmployee && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  backgroundColor: "#0284C7",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: "16px"
                }}
              >
                {viewEmployee.avatar}
              </div>
              <div>
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>{viewEmployee.name}</h3>
                <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  {viewEmployee.role} • {viewEmployee.department}
                </span>
                <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
                  <Badge variant="cyan">{viewEmployee.shift}</Badge>
                  <Badge variant="emerald">{viewEmployee.status}</Badge>
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div style={{ padding: "12px", border: "1px solid var(--border-subtle)", borderRadius: "6px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Qualification Status</span>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "#059669", marginTop: "4px" }}>
                  {viewEmployee.qualificationStatus}
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>Level: {viewEmployee.skillLevel || 'Expert'}</div>
              </div>
              <div style={{ padding: "12px", border: "1px solid var(--border-subtle)", borderRadius: "6px" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Training Compliance</span>
                <div style={{ fontSize: "14px", fontWeight: 800, color: "#0284C7", marginTop: "4px" }}>
                  {viewEmployee.trainingStatus}
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>Facility: {viewEmployee.plant}</div>
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>Assigned Machine Competencies</h4>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {(Array.isArray(viewEmployee.skills) ? viewEmployee.skills : typeof viewEmployee.skills === "string" && viewEmployee.skills ? [viewEmployee.skills] : ["HMI Diagnostics"]).map((s, i) => (
                  <Badge key={i} variant="slate">{s}</Badge>
                ))}
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>Certifications & Audits</h4>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {(viewEmployee.certifications || ["OSHA 30", "HACCP Safety"]).map((c, i) => (
                  <Badge key={i} variant="cyan">{c}</Badge>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 2. EDIT EMPLOYEE MODAL */}
      <Modal
        isOpen={!!editEmployee}
        onClose={() => setEditEmployee(null)}
        title="Edit Employee Information"
        subtitle={`Updating record for ${editEmployee?.name} (${editEmployee?.id})`}
        maxWidth="520px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditEmployee(null)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Send} onClick={handleSaveEdit}>
              Save Changes
            </Button>
          </>
        }
      >
        {editEmployee && (
          <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Employee Full Name
              </label>
              <input
                type="text"
                value={editEmployee.name}
                onChange={(e) => setEditEmployee({ ...editEmployee, name: e.target.value })}
                className="input-field"
                required
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Role / Title
                </label>
                <input
                  type="text"
                  value={editEmployee.role}
                  onChange={(e) => setEditEmployee({ ...editEmployee, role: e.target.value })}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Department
                </label>
                <select
                  value={editEmployee.department}
                  onChange={(e) => setEditEmployee({ ...editEmployee, department: e.target.value })}
                  className="input-field"
                >
                  <option value="Packaging">Packaging</option>
                  <option value="Processing">Processing</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Quality Assurance">Quality Assurance</option>
                  <option value="Production">Production</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Assigned Shift
                </label>
                <select
                  value={editEmployee.shift}
                  onChange={(e) => setEditEmployee({ ...editEmployee, shift: e.target.value })}
                  className="input-field"
                >
                  {shifts.length === 0 ? (
                    <option value="">No shifts configured — add them in Admin &gt; Shifts</option>
                  ) : (
                    shifts.map((s) => (
                      <option key={s.id || s.name} value={s.name}>{s.label}</option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Current Status
                </label>
                <select
                  value={editEmployee.status}
                  onChange={(e) => setEditEmployee({ ...editEmployee, status: e.target.value })}
                  className="input-field"
                >
                  <option value="On Shift">On Shift</option>
                  <option value="Active">Active</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Phone Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. +91 98765 00000"
                  value={editEmployee.phone || ""}
                  onChange={(e) => setEditEmployee({ ...editEmployee, phone: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Training Status
                </label>
                <select
                  value={editEmployee.trainingStatus || "Up to Date"}
                  onChange={(e) => setEditEmployee({ ...editEmployee, trainingStatus: e.target.value })}
                  className="input-field"
                >
                  <option value="Up to Date">Up to Date</option>
                  <option value="Due Soon">Due Soon</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Qualification Level
                </label>
                <select
                  value={editEmployee.qualificationStatus || "In Qualification"}
                  onChange={(e) => setEditEmployee({ ...editEmployee, qualificationStatus: e.target.value })}
                  className="input-field"
                >
                  <option value="Fully Qualified">Fully Qualified</option>
                  <option value="Certified">Certified</option>
                  <option value="In Qualification">In Qualification</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                  Machine Skills (comma separated)
                </label>
                <input
                  type="text"
                  value={Array.isArray(editEmployee.skills) ? editEmployee.skills.join(", ") : (editEmployee.skills || "")}
                  onChange={(e) => setEditEmployee({ ...editEmployee, skills: e.target.value })}
                  className="input-field"
                  placeholder="e.g. High-Care Processing, Packaging HMI"
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Assigned Production Line / Machine Station
              </label>
              <select
                value={editEmployee.activeStation || ""}
                onChange={(e) => setEditEmployee({ ...editEmployee, activeStation: e.target.value })}
                className="input-field"
              >
                {masterLines.length === 0 ? (
                  <option value="">No lines configured – ask Admin</option>
                ) : (
                  masterLines.map((l) => {
                    const lineLabel = l.name || l.lineCode || l.code;
                    return (
                      <option key={l.id || l.lineId || lineLabel} value={lineLabel}>
                        {lineLabel}
                      </option>
                    );
                  })
                )}
              </select>
            </div>
          </form>
        )}
      </Modal>

      {/* 3. ASSIGN SKILL MODAL */}
      <Modal
        isOpen={!!assignSkillModal}
        onClose={() => setAssignSkillModal(null)}
        title="Assign Machine & Operational Skill"
        subtitle={`Employee: ${assignSkillModal?.name} (${assignSkillModal?.id})`}
        maxWidth="500px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignSkillModal(null)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Award} onClick={handleAssignSkill}>
              Assign Skill
            </Button>
          </>
        }
      >
        <form onSubmit={handleAssignSkill} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Skill Name
            </label>
            <input
              type="text"
              value={skillForm.skillName}
              onChange={(e) => setSkillForm({ ...skillForm, skillName: e.target.value })}
              className="input-field"
              required
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Skill Category
              </label>
              <select
                value={skillForm.skillCategory}
                onChange={(e) => setSkillForm({ ...skillForm, skillCategory: e.target.value })}
                className="input-field"
              >
                <option value="Machine Operation">Machine Operation</option>
                <option value="Packaging">Packaging</option>
                <option value="Processing">Processing</option>
                <option value="Quality / Sanitation">Quality / Sanitation</option>
                <option value="Maintenance Safety">Maintenance Safety</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Skill Level
              </label>
              <select
                value={skillForm.skillLevel}
                onChange={(e) => setSkillForm({ ...skillForm, skillLevel: e.target.value })}
                className="input-field"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* 4. ASSIGN TRAINING MODAL */}
      <Modal
        isOpen={!!assignTrainingModal}
        onClose={() => setAssignTrainingModal(null)}
        title="Assign Training Program"
        subtitle={`Employee: ${assignTrainingModal?.name} • Department: ${assignTrainingModal?.department}`}
        maxWidth="500px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignTrainingModal(null)}>
              Cancel
            </Button>
            <Button variant="primary" icon={BookOpen} onClick={handleAssignTraining}>
              Enroll in Training
            </Button>
          </>
        }
      >
        <form onSubmit={handleAssignTraining} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Training Program
            </label>
            <input
              type="text"
              value={trainingForm.trainingProgram}
              onChange={(e) => setTrainingForm({ ...trainingForm, trainingProgram: e.target.value })}
              className="input-field"
              required
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Training Type
              </label>
              <select
                value={trainingForm.trainingType}
                onChange={(e) => setTrainingForm({ ...trainingForm, trainingType: e.target.value })}
                className="input-field"
              >
                <option value="Mandatory Safety">Mandatory Safety</option>
                <option value="Technical Qualification">Technical Qualification</option>
                <option value="SOP Refresh">SOP Refresh</option>
                <option value="Onboarding">Onboarding</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Assigned Trainer
              </label>
              <input
                type="text"
                value={trainingForm.trainer}
                onChange={(e) => setTrainingForm({ ...trainingForm, trainer: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Target Completion Date
            </label>
            <input
              type="date"
              value={trainingForm.targetDate}
              onChange={(e) => setTrainingForm({ ...trainingForm, targetDate: e.target.value })}
              className="input-field"
              required
            />
          </div>
        </form>
      </Modal>

      {/* 5. VIEW PRODUCTIVITY MODAL */}
      <Modal
        isOpen={!!viewProductivityModal}
        onClose={() => setViewProductivityModal(null)}
        title={`Individual Productivity — ${viewProductivityModal?.name}`}
        subtitle={`Role: ${viewProductivityModal?.role} • Line Assignment: ${viewProductivityModal?.activeStation}`}
        maxWidth="540px"
        footer={
          <Button variant="secondary" onClick={() => setViewProductivityModal(null)}>
            Close
          </Button>
        }
      >
        {viewProductivityModal && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "12px" }}>
              <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", textAlign: "center" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Productivity Score</span>
                <div style={{ fontSize: "20px", fontWeight: 800, color: "#10B981", marginTop: "4px" }}>
                  {viewProductivityModal.productivityScore ?? 0}%
                </div>
              </div>
              <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", textAlign: "center" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Pacing Rate</span>
                <div style={{ fontSize: "20px", fontWeight: 800, color: "#0284C7", marginTop: "4px" }}>
                  {viewProductivityModal.unitsPerHour ?? 0}
                </div>
                <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>Units / Hour</span>
              </div>
              <div style={{ padding: "12px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px", textAlign: "center" }}>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Monthly Hours</span>
                <div style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>
                  {viewProductivityModal.hoursWorkedMonth ?? 0}h
                </div>
              </div>
            </div>

            <div style={{ padding: "14px", border: "1px solid var(--border-subtle)", borderRadius: "8px" }}>
              <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>Operational Efficiency Benchmark</h4>
              <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: 0 }}>
                Operator is currently operating at <strong>{viewProductivityModal.efficiency || '0%'}</strong> line yield standard with 0 quality holds and minimal micro-stoppage variance.
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* 6. VIEW SHIFT MODAL */}
      <Modal
        isOpen={!!viewShiftModal}
        onClose={() => setViewShiftModal(null)}
        title={`Shift Roster Assignment — ${viewShiftModal?.name}`}
        subtitle={`Shift: ${viewShiftModal?.shift || "—"} • Timing: ${viewShiftModal?.shiftTiming || (() => { const m = shifts.find((s) => s.name === viewShiftModal?.shift || s.label === viewShiftModal?.shift); return m?.startTime && m?.endTime ? `${m.startTime} - ${m.endTime}` : "—"; })()}`}
        maxWidth="500px"
        footer={
          <Button variant="secondary" onClick={() => setViewShiftModal(null)}>
            Close
          </Button>
        }
      >
        {viewShiftModal && (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ padding: "14px", backgroundColor: "var(--bg-card-subtle)", borderRadius: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                <span style={{ fontSize: "13px", fontWeight: 800, color: "var(--text-primary)" }}>{viewShiftModal.shift}</span>
                <Badge variant="emerald">{viewShiftModal.status}</Badge>
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "6px" }}>
                Scheduled Timing: <strong>{viewShiftModal.shiftTiming || (() => { const m = shifts.find((s) => s.name === viewShiftModal.shift || s.label === viewShiftModal.shift); return m?.startTime && m?.endTime ? `${m.startTime} - ${m.endTime}` : "—"; })()}</strong>
              </div>
            </div>

            <div style={{ padding: "14px", border: "1px solid var(--border-subtle)", borderRadius: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase" }}>Primary Station Assignment</span>
              <div style={{ fontSize: "14px", fontWeight: 800, color: "#0284C7", marginTop: "4px" }}>
                {viewShiftModal.activeStation || 'Line 1 Main Packaging Cell'}
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                Department: {viewShiftModal.department} • Facility: {viewShiftModal.plant}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 7. ADD EMPLOYEE MODAL */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Register New Factory Employee"
        subtitle={`${CLIENT_BRANDING.companyName} Workforce Directory`}
        maxWidth="540px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Plus} onClick={handleAddEmployee}>
              Register Employee
            </Button>
          </>
        }
      >
        <form onSubmit={handleAddEmployee} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Employee ID
              </label>
              <input
                type="text"
                value={newEmployee.id}
                onChange={(e) => setNewEmployee({ ...newEmployee, id: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Full Name
              </label>
              <input
                type="text"
                value={newEmployee.name}
                onChange={(e) => setNewEmployee({ ...newEmployee, name: e.target.value })}
                placeholder="e.g. Rachel Adams"
                className="input-field"
                required
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Role
              </label>
              <input
                type="text"
                value={newEmployee.role}
                onChange={(e) => setNewEmployee({ ...newEmployee, role: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Department
              </label>
              <select
                value={newEmployee.department}
                onChange={(e) => setNewEmployee({ ...newEmployee, department: e.target.value })}
                className="input-field"
              >
                <option value="Packaging">Packaging</option>
                <option value="Processing">Processing</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Quality Assurance">Quality Assurance</option>
                <option value="Production">Production</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Assigned Shift
              </label>
              <select
                value={newEmployee.shift}
                onChange={(e) => setNewEmployee({ ...newEmployee, shift: e.target.value })}
                className="input-field"
              >
                {shifts.length === 0 ? (
                  <option value="">No shifts configured — add them in Admin &gt; Shifts</option>
                ) : (
                  shifts.map((s) => (
                    <option key={s.id || s.name} value={s.name}>{s.label}</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Current Status
              </label>
              <select
                value={newEmployee.status}
                onChange={(e) => setNewEmployee({ ...newEmployee, status: e.target.value })}
                className="input-field"
              >
                <option value="On Shift">On Shift</option>
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Phone Number
              </label>
              <input
                type="text"
                placeholder="e.g. +91 98765 00000"
                value={newEmployee.phone}
                onChange={(e) => setNewEmployee({ ...newEmployee, phone: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Training Status
              </label>
              <select
                value={newEmployee.trainingStatus}
                onChange={(e) => setNewEmployee({ ...newEmployee, trainingStatus: e.target.value })}
                className="input-field"
              >
                <option value="Up to Date">Up to Date</option>
                <option value="Due Soon">Due Soon</option>
                <option value="In Progress">In Progress</option>
                <option value="Expired">Expired</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Qualification Level
              </label>
              <select
                value={newEmployee.qualificationStatus}
                onChange={(e) => setNewEmployee({ ...newEmployee, qualificationStatus: e.target.value })}
                className="input-field"
              >
                <option value="Fully Qualified">Fully Qualified</option>
                <option value="Certified">Certified</option>
                <option value="In Qualification">In Qualification</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Primary Skill
              </label>
              <input
                type="text"
                value={newEmployee.skills}
                onChange={(e) => setNewEmployee({ ...newEmployee, skills: e.target.value })}
                className="input-field"
                placeholder="e.g. Food Safety Level 4"
                required
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Assigned Production Line / Machine Station
            </label>
            <select
              value={newEmployee.activeStation || ""}
              onChange={(e) => setNewEmployee({ ...newEmployee, activeStation: e.target.value })}
              className="input-field"
            >
              {masterLines.length === 0 ? (
                <option value="">No lines configured – ask Admin</option>
              ) : (
                masterLines.map((l) => {
                  const lineLabel = l.name || l.lineCode || l.code;
                  return (
                    <option key={l.id || l.lineId || lineLabel} value={lineLabel}>
                      {lineLabel}
                    </option>
                  );
                })
              )}
            </select>
          </div>
        </form>
      </Modal>

      {/* R18: Shift Assignments & Capacity Checks */}
      <Card style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, margin: 0 }}>Shift Assignments & Capacity Checks (R18)</h3>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Blocks expired qualifications, double-booked workers, and overloaded packaging lines
            </div>
          </div>
          <Button variant="primary" size="sm" icon={Plus} onClick={() => { setAssignError(""); setAssignAlternatives([]); setIsAssignShiftOpen(true); }}>
            Assign Worker to Shift
          </Button>
        </div>

        {wfAssignments.length === 0 ? (
          <div style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>No shift assignments recorded yet.</div>
        ) : (
          <div className="data-table-container" style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", fontSize: "12.5px" }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee</th>
                  <th>Shift</th>
                  <th>Line</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {wfAssignments.map((a) => (
                  <tr key={a.id}>
                    <td>{a.workDate ? String(a.workDate).slice(0, 10) : "—"}</td>
                    <td style={{ fontWeight: 700 }}>{a.employeeName || a.employeeCode || "—"}</td>
                    <td>{a.shiftName || "—"}</td>
                    <td>{a.lineName || "—"}</td>
                    <td><Badge variant="emerald">{a.status || "ASSIGNED"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={isAssignShiftOpen}
        onClose={() => setIsAssignShiftOpen(false)}
        title="Assign Worker to Shift (R18)"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button variant="secondary" onClick={() => setIsAssignShiftOpen(false)} disabled={savingAssignment}>Cancel</Button>
            <Button variant="primary" onClick={handleCreateAssignment} disabled={savingAssignment}>
              {savingAssignment ? "Checking..." : "Assign Worker"}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleCreateAssignment} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {assignError && (
            <div style={{ padding: "10px", borderRadius: "8px", backgroundColor: "#FEF2F2", color: "#991B1B", fontSize: "12px" }}>
              <div style={{ fontWeight: 800 }}>{assignError}</div>
              {assignAlternatives.length > 0 && (
                <div style={{ marginTop: "6px" }}>
                  <strong>Suggested alternatives:</strong>{" "}
                  {assignAlternatives.map((alt) => alt.name || alt.lineName || alt.code || String(alt)).join(", ")}
                </div>
              )}
            </div>
          )}
          <div>
            <label htmlFor="assign-emp" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Employee *</label>
            <select id="assign-emp" required className="input-field" value={assignForm.employeeId} onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })}>
              <option value="">Select employee...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.name} ({emp.employeeCode || emp.role || "Staff"})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="assign-shift" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Shift *</label>
            <select id="assign-shift" required className="input-field" value={assignForm.shiftId} onChange={(e) => setAssignForm({ ...assignForm, shiftId: e.target.value })}>
              <option value="">Select shift...</option>
              {shifts.map((s) => (
                <option key={s.id || s.name} value={s.id}>{s.label || s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="assign-line" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Production Line</label>
            <select id="assign-line" className="input-field" value={assignForm.lineId} onChange={(e) => setAssignForm({ ...assignForm, lineId: e.target.value })}>
              <option value="">Select line (optional)...</option>
              {masterLines.map((l) => (
                <option key={l.id || l.lineId} value={l.id || l.lineId}>{l.name || l.lineCode || l.code}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="assign-date" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Work Date *</label>
            <input id="assign-date" type="date" required className="input-field" value={assignForm.workDate} onChange={(e) => setAssignForm({ ...assignForm, workDate: e.target.value })} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
