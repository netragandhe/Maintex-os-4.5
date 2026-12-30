import React, { useState, useEffect, useMemo } from "react";
import {
  Award,
  Search,
  Filter,
  Plus,
  Download,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  TrendingUp,
  Edit2,
  Users,
  Send
} from "lucide-react";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { StatCard } from "../../components/common/StatCard";
import { Modal } from "../../components/common/Modal";
import { useApp } from "../../context/AppContext";
import { SKILLS_LIST } from "../../data/mockLabour";
import dashboardService from "../../services/dashboardService";
import workforceService from "../../services/workforceService";
import masterDataService from "../../services/masterDataService";
import { CLIENT_BRANDING } from "../../config/branding";

export function SkillsTraining() {
  const { addToast } = useApp();

  const [skills, setSkills] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedLevel, setSelectedLevel] = useState("All");

  // Modals
  const [isAddSkillModalOpen, setIsAddSkillModalOpen] = useState(false);
  const [editSkill, setEditSkill] = useState(null);

  const [newSkill, setNewSkill] = useState({
    skillName: "",
    skillCategory: "Machine Operation",
    employee: "",
    employeeId: "",
    skillLevel: "Intermediate",
    certification: "ISO 22000 Operator",
    expiry: "2027-12-31",
    status: "Active"
  });

  const fetchSkills = async () => {
    try {
      const res = await dashboardService.getSupervisorSkills();
      const list = Array.isArray(res) ? res : (res?.data && Array.isArray(res.data) ? res.data : []);
      setSkills(list);
    } catch (err) {
      console.error("Failed to fetch supervisor skills:", err);
    }
  };

  const [qualList, setQualList] = useState([]);
  const [qualReminders, setQualReminders] = useState([]);
  const [staffOptions, setStaffOptions] = useState([]);
  const [isQualModalOpen, setIsQualModalOpen] = useState(false);
  const [savingQual, setSavingQual] = useState(false);
  const [qualError, setQualError] = useState("");
  const [newQual, setNewQual] = useState({
    employeeId: "",
    qualificationType: "HACCP",
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: "",
    reminderDays: 30
  });

  const loadQualifications = async () => {
    try {
      const [qRes, rRes, sRes] = await Promise.allSettled([
        workforceService.getQualifications(),
        workforceService.getQualificationReminders(),
        masterDataService.getStaff()
      ]);
      if (qRes.status === "fulfilled") {
        const rows = qRes.value?.data?.data || qRes.value?.data || [];
        setQualList(Array.isArray(rows) ? rows : []);
      }
      if (rRes.status === "fulfilled") {
        const rem = rRes.value?.data?.data || rRes.value?.data || [];
        setQualReminders(Array.isArray(rem) ? rem : []);
      }
      if (sRes.status === "fulfilled") {
        const st = sRes.value?.data?.data || sRes.value?.data || [];
        const list = Array.isArray(st) ? st : [];
        setStaffOptions(list);
        if (list[0]?.id) {
          setNewQual((prev) => (prev.employeeId ? prev : { ...prev, employeeId: list[0].id }));
        }
      }
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    fetchSkills();
    loadQualifications();
  }, []);

  const handleSaveQualification = async (e) => {
    e.preventDefault();
    setQualError("");
    setSavingQual(true);
    try {
      await workforceService.createQualification({
        employeeId: newQual.employeeId,
        qualificationType: newQual.qualificationType,
        issueDate: newQual.issueDate,
        expiryDate: newQual.expiryDate,
        reminderDays: Number(newQual.reminderDays) || 30
      });
      addToast("Qualification recorded.", "success");
      setIsQualModalOpen(false);
      await loadQualifications();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.data?.message || err?.message || "Failed to save qualification.";
      setQualError(msg);
      addToast(msg, "error");
    } finally {
      setSavingQual(false);
    }
  };

  const filteredSkills = useMemo(() => {
    return skills.filter((s) => {
      const matchesSearch =
        s.skillName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.employee.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.certification.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === "All" || s.skillCategory === selectedCategory;
      const matchesLevel = selectedLevel === "All" || s.skillLevel === selectedLevel;
      return matchesSearch && matchesCategory && matchesLevel;
    });
  }, [skills, searchQuery, selectedCategory, selectedLevel]);

  const handleAddSkill = async (e) => {
    e.preventDefault();
    if (!newSkill.skillName) return;

    try {
      const res = await dashboardService.addSupervisorSkill(newSkill);
      addToast(res.message || `Skill "${newSkill.skillName}" (${newSkill.skillLevel}) added for ${newSkill.employee}.`, "success");
      await fetchSkills();
      setIsAddSkillModalOpen(false);
      setNewSkill({
        skillName: "",
        skillCategory: "Machine Operation",
        employee: "",
        employeeId: "",
        skillLevel: "Intermediate",
        certification: "ISO 22000 Operator",
        expiry: "2027-12-31",
        status: "Active"
      });
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to add skill.", "error");
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editSkill) return;

    try {
      const res = await dashboardService.updateSupervisorSkillLevel(editSkill.id, editSkill);
      addToast(res.message || `Skill competency level for ${editSkill.employee} updated to ${editSkill.skillLevel}.`, "success");
      await fetchSkills();
      setEditSkill(null);
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || "Failed to update skill level.", "error");
    }
  };


  const handleExportCSV = () => {
    const headers = "Skill ID,Skill Name,Skill Category,Employee,Skill Level,Certification,Expiry,Status\n";
    const rows = skills
      .map(
        (s) =>
          `"${s.id}","${s.skillName}","${s.skillCategory}","${s.employee}","${s.skillLevel}","${s.certification}","${s.expiry}","${s.status}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${String(CLIENT_BRANDING?.companyName || "PlanForge").replace(/[^a-z0-9]+/gi, "_")}_Skills_Matrix_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    addToast("Skills matrix exported to CSV.", "info");
  };

  const getLevelBadgeVariant = (level) => {
    switch (level) {
      case "Expert":
        return "emerald";
      case "Advanced":
        return "cyan";
      case "Intermediate":
        return "indigo";
      case "Beginner":
      default:
        return "amber";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "1400px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "14px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "clamp(20px, 3vw, 24px)", fontWeight: 800, color: "var(--text-primary)" }}>
              Skills & Qualification Matrix
            </h1>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV}>
            Export Skills
          </Button>
          <Button variant="secondary" icon={Plus} onClick={() => { setQualError(""); setIsQualModalOpen(true); }}>
            + Add Qualification (R08)
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setIsAddSkillModalOpen(true)}>
            + Add Skill Record
          </Button>
        </div>
      </div>

      {/* KPI Tickers */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "14px" }}>
        <StatCard
          title="Expert Level"
          value={skills.filter((s) => s.skillLevel === "Expert").length}
          unit="Master Operators"
          icon={Award}
          colorVariant="emerald"
        />
        <StatCard
          title="Advanced Level"
          value={skills.filter((s) => s.skillLevel === "Advanced").length}
          unit="Independent Techs"
          icon={CheckCircle2}
          colorVariant="cyan"
        />
        <StatCard
          title="Intermediate Level"
          value={skills.filter((s) => s.skillLevel === "Intermediate").length}
          unit="Certified"
          icon={ShieldCheck}
          colorVariant="indigo"
        />
        <StatCard
          title="Beginner / Trainee"
          value={skills.filter((s) => s.skillLevel === "Beginner").length}
          unit="Trainees"
          icon={Users}
          colorVariant="amber"
        />
      </div>

      {/* Search & Filter Toolbar */}
      <Card style={{ padding: "14px 18px", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ position: "relative", minWidth: "240px", flex: "1 1 300px" }}>
            <Search
              size={16}
              style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}
            />
            <input
              type="text"
              placeholder="Search skill name, employee, or certification..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field"
              style={{ paddingLeft: "36px", width: "100%", height: "36px", fontSize: "12px" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)" }}>Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="input-field"
              style={{ fontSize: "12px", padding: "6px 10px", height: "36px" }}
            >
              <option value="All">All Categories</option>
              <option value="Machine Operation">Machine Operation</option>
              <option value="Packaging">Packaging</option>
              <option value="Processing">Processing</option>
              <option value="Quality / Sanitation">Quality / Sanitation</option>
              <option value="Maintenance Safety">Maintenance Safety</option>
            </select>

            <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", marginLeft: "4px" }}>Level:</span>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="input-field"
              style={{ fontSize: "12px", padding: "6px 10px", height: "36px" }}
            >
              <option value="All">All Skill Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="Expert">Expert</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Main Skills Table */}
      <Card style={{ padding: "0", backgroundColor: "#FFFFFF", border: "1px solid var(--border-subtle)", overflow: "hidden", width: "100%" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
              Shopfloor Competency Roster ({filteredSkills.length})
            </h3>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Detailed operator machine certifications, levels, and audit expiration dates.
            </span>
          </div>
        </div>

        <div className="data-table-container" style={{ overflowX: "auto", width: "100%" }}>
          <table className="data-table" style={{ width: "100%", minWidth: "920px", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ backgroundColor: "var(--bg-card-subtle)", textAlign: "left" }}>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>SKILL NAME</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>SKILL CATEGORY</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>EMPLOYEE</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>SKILL LEVEL</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>CERTIFICATION</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>EXPIRY DATE</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>STATUS</th>
                <th style={{ padding: "10px 14px", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", whiteSpace: "nowrap", textAlign: "right" }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredSkills.map((s) => (
                <tr key={s.id} style={{ borderBottom: "1px solid var(--border-subtle)", height: "46px" }}>
                  {/* Skill Name */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "13px" }}>{s.skillName}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{s.id}</div>
                  </td>

                  {/* Skill Category */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <Badge variant="slate">{s.skillCategory}</Badge>
                  </td>

                  {/* Employee */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "13px" }}>{s.employee}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{s.employeeId}</div>
                  </td>

                  {/* Skill Level (Beginner, Intermediate, Advanced, Expert) */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <Badge variant={getLevelBadgeVariant(s.skillLevel)} dot>
                      {s.skillLevel}
                    </Badge>
                  </td>

                  {/* Certification */}
                  <td style={{ padding: "8px 14px", fontSize: "12px", color: "#0284C7", fontWeight: 700, whiteSpace: "nowrap" }}>
                    {s.certification}
                  </td>

                  {/* Expiry */}
                  <td style={{ padding: "8px 14px", fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                    {s.expiry}
                  </td>

                  {/* Status */}
                  <td style={{ padding: "8px 14px", whiteSpace: "nowrap" }}>
                    <Badge variant={s.status === "Active" ? "emerald" : "amber"}>
                      {s.status}
                    </Badge>
                  </td>

                  {/* Actions */}
                  <td style={{ padding: "8px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                    <Button
                      variant="ghost"
                      size="xs"
                      icon={Edit2}
                      onClick={() => setEditSkill(s)}
                      style={{ padding: "4px 8px", fontSize: "11px", height: "28px" }}
                    >
                      Update Level
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 1. ADD SKILL MODAL */}
      <Modal
        isOpen={isAddSkillModalOpen}
        onClose={() => setIsAddSkillModalOpen(false)}
        title="Add Employee Skill & Qualification"
        subtitle="Operational Competency Registration"
        maxWidth="520px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddSkillModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Plus} onClick={handleAddSkill}>
              Save Skill
            </Button>
          </>
        }
      >
        <form onSubmit={handleAddSkill} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Skill Name
            </label>
            <input
              type="text"
              value={newSkill.skillName}
              onChange={(e) => setNewSkill({ ...newSkill, skillName: e.target.value })}
              placeholder="e.g. Automated High-Speed Capper Operation"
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
                value={newSkill.skillCategory}
                onChange={(e) => setNewSkill({ ...newSkill, skillCategory: e.target.value })}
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
                value={newSkill.skillLevel}
                onChange={(e) => setNewSkill({ ...newSkill, skillLevel: e.target.value })}
                className="input-field"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Employee
              </label>
              <input
                type="text"
                value={newSkill.employee}
                onChange={(e) => setNewSkill({ ...newSkill, employee: e.target.value })}
                className="input-field"
                required
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Certification
              </label>
              <input
                type="text"
                value={newSkill.certification}
                onChange={(e) => setNewSkill({ ...newSkill, certification: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
              Expiry Date
            </label>
            <input
              type="date"
              value={newSkill.expiry}
              onChange={(e) => setNewSkill({ ...newSkill, expiry: e.target.value })}
              className="input-field"
              required
            />
          </div>
        </form>
      </Modal>

      {/* 2. EDIT SKILL LEVEL MODAL */}
      <Modal
        isOpen={!!editSkill}
        onClose={() => setEditSkill(null)}
        title="Update Machine Qualification Level"
        subtitle={`Skill: ${editSkill?.skillName} • Operator: ${editSkill?.employee}`}
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditSkill(null)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Send} onClick={handleSaveEdit}>
              Update Level
            </Button>
          </>
        }
      >
        {editSkill && (
          <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Skill Level
              </label>
              <select
                value={editSkill.skillLevel}
                onChange={(e) => setEditSkill({ ...editSkill, skillLevel: e.target.value })}
                className="input-field"
              >
                <option value="Beginner">Beginner (Under Supervision)</option>
                <option value="Intermediate">Intermediate (Certified Operator)</option>
                <option value="Advanced">Advanced (Autonomous / Setup)</option>
                <option value="Expert">Expert (Lead / Trainer)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)", display: "block", marginBottom: "4px" }}>
                Certification Renewal Expiry
              </label>
              <input
                type="date"
                value={editSkill.expiry}
                onChange={(e) => setEditSkill({ ...editSkill, expiry: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </form>
        )}
      </Modal>

      {/* R08: Qualifications & Renewal Reminders */}
      <Card style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ fontSize: "15px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
              Employee Qualifications & Expiry Reminders (R08)
            </h3>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              {qualReminders.length} expiring or expired reminder(s)
            </div>
          </div>
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => { setQualError(""); setIsQualModalOpen(true); }}>
            Add Qualification
          </Button>
        </div>

        {qualReminders.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {qualReminders.map((r, idx) => (
              <Badge key={r.id || idx} variant={String(r.status || "").toUpperCase() === "EXPIRED" ? "rose" : "amber"}>
                {r.employeeName || r.employeeCode || "Employee"} — {r.qualificationType} ({r.status || "EXPIRING"}: {String(r.expiryDate || "").slice(0, 10)})
              </Badge>
            ))}
          </div>
        )}

        {qualList.length === 0 ? (
          <div style={{ fontSize: "12.5px", color: "var(--text-muted)", padding: "8px 0" }}>
            No qualifications recorded yet. Click Add Qualification to record employee certifications.
          </div>
        ) : (
          <div className="data-table-container" style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", fontSize: "12.5px" }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Qualification Type</th>
                  <th>Issue Date</th>
                  <th>Expiry Date</th>
                  <th>Reminder Days</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {qualList.map((q) => (
                  <tr key={q.id}>
                    <td style={{ fontWeight: 700 }}>{q.employeeName || q.employeeCode || "—"}</td>
                    <td>{q.qualificationType}</td>
                    <td>{q.issueDate ? String(q.issueDate).slice(0, 10) : "—"}</td>
                    <td>{q.expiryDate ? String(q.expiryDate).slice(0, 10) : "—"}</td>
                    <td>{q.reminderDays ?? 30} days</td>
                    <td>
                      <Badge variant={String(q.status || "").toUpperCase() === "EXPIRED" ? "rose" : String(q.status || "").toUpperCase() === "EXPIRING" ? "amber" : "emerald"}>
                        {q.status || "ACTIVE"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={isQualModalOpen}
        onClose={() => setIsQualModalOpen(false)}
        title="Add Employee Qualification"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button variant="secondary" onClick={() => setIsQualModalOpen(false)} disabled={savingQual}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveQualification} disabled={savingQual}>
              {savingQual ? "Saving..." : "Save Qualification"}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveQualification} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {qualError && (
            <div style={{ padding: "8px 10px", borderRadius: "6px", backgroundColor: "#FEF2F2", color: "#991B1B", fontSize: "12px", fontWeight: 700 }}>
              {qualError}
            </div>
          )}
          <div>
            <label htmlFor="qual-emp" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Employee *</label>
            <select id="qual-emp" className="input-field" required value={newQual.employeeId} onChange={(e) => setNewQual({ ...newQual, employeeId: e.target.value })}>
              <option value="">Select employee...</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.employeeCode || s.code || "Staff"})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qual-type" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Qualification Type *</label>
            <input id="qual-type" type="text" required className="input-field" value={newQual.qualificationType} onChange={(e) => setNewQual({ ...newQual, qualificationType: e.target.value })} placeholder="e.g. HACCP, Smokehouse, Allergen Control" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div>
              <label htmlFor="qual-issue" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Issue Date *</label>
              <input id="qual-issue" type="date" required className="input-field" value={newQual.issueDate} onChange={(e) => setNewQual({ ...newQual, issueDate: e.target.value })} />
            </div>
            <div>
              <label htmlFor="qual-expiry" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Expiry Date *</label>
              <input id="qual-expiry" type="date" required className="input-field" value={newQual.expiryDate} onChange={(e) => setNewQual({ ...newQual, expiryDate: e.target.value })} />
            </div>
          </div>
          <div>
            <label htmlFor="qual-rem" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px" }}>Reminder Days Before Expiry</label>
            <input id="qual-rem" type="number" min="1" className="input-field" value={newQual.reminderDays} onChange={(e) => setNewQual({ ...newQual, reminderDays: e.target.value })} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
