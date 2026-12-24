import React, { useState } from "react";
import { KeyRound, ShieldCheck, Eye, EyeOff } from "lucide-react";
import { Card } from "./Card";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { useApp } from "../../context/AppContext";
import { authService } from "../../services/authService";

export function ESignaturePinCard() {
  const { addToast } = useApp();
  const [currentPassword, setCurrentPassword] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentPassword) {
      addToast("Please enter your current account password.", "warning");
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      addToast("E-Signature PIN must be 4 to 6 digits (numbers only).", "warning");
      return;
    }
    if (pin !== confirmPin) {
      addToast("PIN and Confirm PIN do not match.", "warning");
      return;
    }

    setSaving(true);
    try {
      await authService.setSignaturePin(currentPassword, pin);
      addToast("21 CFR Part 11 E-Signature PIN updated successfully!", "success");
      setCurrentPassword("");
      setPin("");
      setConfirmPin("");
    } catch (err) {
      addToast(
        err?.response?.data?.message || err?.message || "Failed to update E-Signature PIN.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="21 CFR Part 11 E-Signature PIN"
      subtitle="Set or update your personal 4–6 digit digital signature PIN for QA batch releases, CCP sign-offs, and supervisor approvals."
      action={
        <Badge variant="amber" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
          <ShieldCheck size={12} /> Compliance Required
        </Badge>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px", maxWidth: "560px" }}>
        <div>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase", marginBottom: "6px" }}>
            Current Account Password *
          </label>
          <div style={{ position: "relative" }}>
            <input
              type={showPassword ? "text" : "password"}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter your login password to authorize PIN change"
              className="form-input"
              style={{ width: "100%", paddingRight: "38px" }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              style={{
                position: "absolute",
                right: "10px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "transparent",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer"
              }}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div>
            <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase", marginBottom: "6px" }}>
              New Signature PIN (4–6 Digits) *
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                maxLength={6}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="e.g. 4829"
                className="form-input"
                style={{ width: "100%", fontFamily: "var(--font-mono)", letterSpacing: "2px", paddingRight: "38px" }}
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? "Hide PIN" : "Show PIN"}
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer"
                }}
              >
                {showPin ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase", marginBottom: "6px" }}>
              Confirm Signature PIN *
            </label>
            <input
              type={showPin ? "text" : "password"}
              inputMode="numeric"
              maxLength={8}
              required
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Re-enter PIN"
              className="form-input"
              style={{ width: "100%", fontFamily: "var(--font-mono)", letterSpacing: "2px" }}
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-start", paddingTop: "4px" }}>
          <Button type="submit" variant="primary" icon={KeyRound} disabled={saving}>
            {saving ? "Saving PIN..." : "Set / Update E-Signature PIN"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
