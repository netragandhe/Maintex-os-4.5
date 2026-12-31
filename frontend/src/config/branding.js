// Centralized client branding configuration.
// Set VITE_CLIENT_NAME / VITE_CLIENT_TAGLINE / VITE_CLIENT_LOGO_URL in env when client details are finalized.
export const CLIENT_BRANDING = {
  companyName: import.meta.env.VITE_CLIENT_NAME || "PlanForge",
  primaryName: import.meta.env.VITE_CLIENT_PRIMARY_NAME || "Plan",
  accentName: import.meta.env.VITE_CLIENT_ACCENT_NAME || "Forge",
  tagline: import.meta.env.VITE_CLIENT_TAGLINE || "Manufacturing Operations",
  logoUrl: import.meta.env.VITE_CLIENT_LOGO_URL || "",
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || "",
  supportPhone: import.meta.env.VITE_SUPPORT_PHONE || "",
  websiteUrl: import.meta.env.VITE_WEBSITE_URL || "",
  companyAddress: import.meta.env.VITE_COMPANY_ADDRESS || "",
};

// Display-only labels for stored plan identifiers (keep DB/API values unchanged).
export const PLAN_DISPLAY_LABELS = {
  "MaintenX OS Complete": `${CLIENT_BRANDING.companyName} Complete`,
};

export function getPlanDisplayName(planName) {
  if (!planName) return planName;
  return PLAN_DISPLAY_LABELS[planName] || planName;
}
