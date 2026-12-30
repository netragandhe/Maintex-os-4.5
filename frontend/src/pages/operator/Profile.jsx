import React, { useState, useEffect } from "react";
import { Edit2, Award } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { ESignaturePinCard } from "../../components/common/ESignaturePinCard";
import { Button } from "../../components/common/Button";
import { EditProfileModal } from "../../components/common/EditProfileModal";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { dashboardService } from "../../services/dashboardService";
import { normalizeRoleDisplayName } from "../../utils/roleNormalizer";

export function Profile() {
  const { addToast } = useApp();
  const { currentRole } = useRole();
  const sessionUser = currentRole?.user || {};
  const [isEditing, setIsEditing] = useState(false);
  const [profileData, setProfileData] = useState({
    name: sessionUser.name || "",
    title: normalizeRoleDisplayName(sessionUser.roleCode || currentRole?.id || "operator", sessionUser.role || currentRole?.label),
    employeeId: sessionUser.employeeId || "",
    email: sessionUser.email || "",
    phone: sessionUser.phone || "",
    plant: sessionUser.plant || "",
    shift: sessionUser.shift || ""
  });

  const [certifications, setCertifications] = useState([]);

  // Fetch profile on mount
  useEffect(() => {
    dashboardService.getOperatorProfile()
      .then(data => {
        if (data) {
          const sameUser =
            !sessionUser?.email ||
            !data.email ||
            data.email.toLowerCase() === sessionUser.email.toLowerCase();
          setProfileData({
            name: (sameUser ? data.name : sessionUser.name) || sessionUser.name || "",
            title: normalizeRoleDisplayName(
              sessionUser.roleCode || currentRole?.id || "operator",
              (sameUser ? data.title : (sessionUser.role || currentRole?.label)) || ""
            ),
            employeeId: (sameUser ? data.employeeId : sessionUser.employeeId) || "",
            email: (sameUser ? data.email : sessionUser.email) || sessionUser.email || "",
            phone: data.phone || sessionUser.phone || "",
            plant: data.plant || sessionUser.plant || "",
            shift: data.shift || sessionUser.shift || ""
          });
          if (data.certifications && Array.isArray(data.certifications)) {
            setCertifications(data.certifications);
          }
        }
      })
      .catch(err => console.warn("[OperatorProfile] Failed to fetch profile:", err.message));
  }, [sessionUser?.email]);

  const handleSaveProfile = async (data) => {
    try {
      const res = await dashboardService.updateOperatorProfile(data);
      const saved = res?.data?.data || res?.data || res;
      if (saved && typeof saved === "object") {
        setProfileData(prev => ({ ...prev, ...saved }));
      }
      addToast(res?.message || "Profile updated successfully.", "success");
    } catch (err) {
      addToast(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to update profile.", "error");
    }
  };

  const getInitials = (name) => {
    if (!name) return "—";
    const parts = name.trim().split(" ");
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "100%" }}>
      
      <div className="mobile-flex-col" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" , flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <h1 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
            User Profile & Account Settings
          </h1>
          <Badge variant="emerald">ACTIVE SESSION</Badge>
        </div>
        <Button variant="primary" icon={Edit2} onClick={() => setIsEditing(true)}>Edit Profile</Button>
      </div>

      <Card style={{ padding: "0", overflow: "hidden" }}>
        <div className="mobile-flex-col" style={{ padding: "24px", display: "flex", gap: "20px", alignItems: "center" }}>
          <div
            style={{
              width: "80px",
              height: "80px",
              minWidth: "80px",
              minHeight: "80px",
              borderRadius: "50%",
              backgroundColor: "#38BDF8",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#FFFFFF",
              fontSize: "28px",
              fontWeight: 800
            }}
          >
            {getInitials(profileData.name)}
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                {profileData.name || "—"}
              </h2>
              {profileData.shift && <Badge variant="cyan">{profileData.shift}</Badge>}
              {profileData.plant && <Badge variant="purple">{profileData.plant}</Badge>}
            </div>
            <span style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)", display: "block" }}>
              {normalizeRoleDisplayName(sessionUser.roleCode || currentRole?.id || "operator", profileData.title)}
            </span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "block", marginTop: "2px" }}>
              Employee ID: {profileData.employeeId || "—"}
            </span>
          </div>
        </div>
        
        <div style={{ height: "1px", backgroundColor: "var(--border-subtle)", width: "100%" }}></div>
        
        <div style={{ padding: "20px 24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "20px" }}>
          <div>
            <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "6px" }}>Email Address</span>
            <span style={{ fontSize: "13px", color: "var(--text-primary)" }}>{profileData.email || "—"}</span>
          </div>
          <div>
            <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "6px" }}>Phone / Extension</span>
            <span style={{ fontSize: "13px", color: "var(--text-primary)" }}>{profileData.phone || "—"}</span>
          </div>
          <div>
            <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "6px" }}>Assigned Plant Facility</span>
            <span style={{ fontSize: "13px", color: "var(--text-primary)" }}>{profileData.plant || "—"}</span>
          </div>
          <div>
            <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "6px" }}>Shift Assignment</span>
            <span style={{ fontSize: "13px", color: "var(--text-primary)" }}>{profileData.shift || "—"}</span>
          </div>
        </div>
      </Card>

      <Card>
        <h3 style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
          <Award size={18} color="#D97706" /> Qualifications & Certifications
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {certifications.map((cert, idx) => (
            <div
              key={idx}
              className="mobile-flex-col"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 16px",
                borderRadius: "6px",
                backgroundColor: "var(--bg-card-subtle)",
                border: "1px solid var(--border-subtle)",
                gap: "12px"
              }}
            >
              <div>
                <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", display: "block" }}>{cert.name}</span>
                <span style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px", display: "block" }}>{cert.desc}</span>
              </div>
              <Badge variant={cert.variant}>{cert.level}</Badge>
            </div>
          ))}
        </div>
      </Card>
      <ESignaturePinCard />
      <EditProfileModal
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        profileData={profileData}
        certifications={certifications}
        onSave={handleSaveProfile}
      />
    </div>
  );
}
