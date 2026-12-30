import React, { useState, useEffect } from "react";
import { Edit2, ShieldCheck, Loader2 } from "lucide-react";
import { Card } from "../../components/common/Card";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EditProfileModal } from "../../components/common/EditProfileModal";
import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import executiveService from "../../services/executiveService";
import { normalizeRoleDisplayName } from "../../utils/roleNormalizer";

export function Profile() {
  const { addToast } = useApp();
  const { currentRole } = useRole() || {};
  const sessionUser = currentRole?.user || {};
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState({
    email: sessionUser.email || "",
    phone: sessionUser.phone || "",
    plant: sessionUser.plant || "",
    shift: sessionUser.shift || "",
    role: normalizeRoleDisplayName("executive", sessionUser.role || currentRole?.label),
    name: sessionUser.name || "",
    employeeId: sessionUser.employeeId || ""
  });

  const [certifications, setCertifications] = useState([]);
  const [permissions, setPermissions] = useState([]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await executiveService.getProfile();
      const data = res.data || res;
      if (data) {
        setProfileData({
          email: data.email || sessionUser.email || "",
          phone: data.phone || sessionUser.phone || "",
          plant: data.plant || sessionUser.plant || "",
          shift: data.shift || sessionUser.shift || "",
          role: normalizeRoleDisplayName("executive", data.role),
          name: data.name || sessionUser.name || "",
          employeeId: data.employeeId || sessionUser.employeeId || ""
        });
        if (Array.isArray(data.certifications)) {
          setCertifications(data.certifications);
        }
        if (Array.isArray(data.permissions)) {
          setPermissions(data.permissions);
        }
      }
    } catch (err) {
      console.error("Error loading profile:", err);
      addToast("Failed to load user profile", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const initials = (profileData.name || sessionUser.name || "")
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "—";

  const handleSaveProfile = async (data) => {
    try {
      const res = await executiveService.updateProfile(data);
      setProfileData(data);
      addToast(res.data?.message || "Profile updated successfully.", "success");
    } catch (err) {
      console.error("Error updating profile:", err);
      addToast("Failed to update profile", "error");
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

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "40px" }}>
          <Loader2 className="animate-spin" size={28} style={{ color: "var(--color-primary)" }} />
        </div>
      ) : (
        <>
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
                {initials}
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px", flexWrap: "wrap" }}>
                  <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>{profileData.name || "—"}</h2>
                  <Badge variant="cyan">Admin Authority</Badge>
                  <Badge variant="purple">Portfolio Lead</Badge>
                </div>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-primary)", display: "block" }}>{normalizeRoleDisplayName("executive", profileData.role)}</span>
                <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "block", marginTop: "2px" }}>Employee ID: {profileData.employeeId || "—"}</span>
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
              <ShieldCheck size={18} color="#D97706" /> Role & Permissions
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {permissions.length > 0 ? (
                permissions.map((perm, idx) => (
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
                    <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                      {typeof perm === "string" ? perm : perm.name || perm.code || "—"}
                    </span>
                    <Badge variant="emerald">Active</Badge>
                  </div>
                ))
              ) : certifications.length > 0 ? (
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
                    <Badge variant={cert.variant}>{cert.level}</Badge>
                  </div>
                ))
              ) : (
                <div style={{ padding: "12px 16px", borderRadius: "6px", backgroundColor: "var(--bg-card-subtle)", border: "1px solid var(--border-subtle)", fontSize: "13px", color: "var(--text-muted)" }}>
                  Role: <strong style={{ color: "var(--text-primary)" }}>{normalizeRoleDisplayName("executive", profileData.role)}</strong> (no granular permissions listed)
                </div>
              )}
            </div>
          </Card>
        </>
      )}

      <EditProfileModal
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        profileData={profileData}
        onSave={handleSaveProfile}
      />
    </div>
  );
}
