// Centralized client branding configuration.
// Set VITE_CLIENT_NAME / VITE_CLIENT_TAGLINE / VITE_CLIENT_LOGO_URL in env when client details are finalized.
export const CLIENT_BRANDING = {
  companyName: import.meta.env.VITE_CLIENT_NAME || "MaintenX OS",
  primaryName: import.meta.env.VITE_CLIENT_PRIMARY_NAME || "MaintenX",
  accentName: import.meta.env.VITE_CLIENT_ACCENT_NAME || "OS",
  tagline: import.meta.env.VITE_CLIENT_TAGLINE || "Manufacturing Cloud",
  logoUrl: import.meta.env.VITE_CLIENT_LOGO_URL || "",
};
