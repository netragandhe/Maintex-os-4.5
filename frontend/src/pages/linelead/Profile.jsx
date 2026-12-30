import React, { useState, useEffect } from "react";
import { Edit2, Award } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { ESignaturePinCard } from "../../components/common/ESignaturePinCard";
import { Button } from "../../components/common/Button";
import { EditProfileModal } from "../../components/common/EditProfileModal";
import { useApp } from "../../context/AppContext";
import { dashboardService } from "../../services/dashboardService";
import { normalizeRoleDisplayName } from "../../utils/roleNormalizer";

export function Profile() {
  const { addToast } = useApp();
  const [isEditing, setIsEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [profileData, setProfileData] = useState({
    id: "",
    name: "",
    role: "",
    email: "",
    phone: "",
    plant: "",
    shift: ""
  });

  const [certifications, setCertifications] = useState([]);

  // Fetch profile details from backend on mount
  useEffect(() => {
    dashboardService.getUserProfile()
      .then(data => {
        if (data) {
          setProfileData(prev => ({ ...prev, ...data }));
          if (data.certifications && Array.isArray(data.certifications)) {
            setCertifications(data.certifications);
          }
        }
      })
      .catch(err => console.warn("[Profile] Failed to fetch profile from backend:", err.message));
  }, []);

  // ─── Save Profile Updates -> PUT /api/v1/dashboards/linelead/profile
  const handleSaveProfile = async (updatedData) => {
    setSavingProfile(true);
    try {
      const res = await dashboardService.updateUserProfile(updatedData);
      const saved = res?.data?.data || res?.data || res;
      if (saved && typeof saved === "object") {
        setProfileData(prev => ({ ...prev, ...saved }));
      }
      addToast(res?.message || "Profile updated successfully.", "success");
    } catch (err) {
      addToast(err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || "Failed to update profile.", "error");
    } finally {
      setSavingProfile(false);
    }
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
              backgroundColor: "#A855F7",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#0F172A",
              fontSize: "28px",
              fontWeight: 800
            }}
          >
            {profileData.name ? profileData.name.split(" ").map(n => n.charAt(0)).join("") : "—"}
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>{profileData.name || "—"}</h2>
              {profileData.shift && <Badge variant="cyan">{profileData.shift}</Badge>}
              {profileData.plant && <Badge variant="purple">{profileData.plant}</Badge>}
            </div>
            <span style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)", display: "block" }}>{normalizeRoleDisplayName("line_lead", profileData.role)}</span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "block", marginTop: "2px" }}>Employee ID: {profileData.id || "—"}</span>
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
          <Award size={18} color="#D97706" /> Roster Certifications & Qualifications
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {certifications.length === 0 ? (
            <p style={{ fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic", margin: 0 }}>
              No active certifications or qualifications assigned to this profile.
            </p>
          ) : (
            certifications.map((cert, idx) => (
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
                <Badge variant="emerald">{cert.level}</Badge>
              </div>
            ))
          )}
        </div>
      </Card>
      <ESignaturePinCard />
      <EditProfileModal
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        profileData={profileData}
        onSave={handleSaveProfile}
      />
    </div>
  );
}
