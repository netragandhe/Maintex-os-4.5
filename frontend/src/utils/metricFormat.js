/**
 * Shared F23 missing-data and display formatters.
 * Missing values (null, undefined, "", sentinel strings) ALWAYS render as "No data".
 * A measured 0 renders as 0 (e.g. 0, 0%, $0.00).
 * Never emits "N/A%", "No data%", or "null%".
 */

export const NO_DATA_LABEL = "No data";

const SENTINEL_STRINGS = new Set([
  "",
  "n/a",
  "na",
  "no data",
  "null",
  "undefined",
  "nan",
  "—",
  "-",
]);

export function isMissingMetric(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === "number") return !Number.isFinite(value);
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase();
    return SENTINEL_STRINGS.has(trimmed);
  }
  return false;
}

export function safeString(value) {
  if (value === null || value === undefined) return "";
  return String(value);
}

export function formatMetric(value, options = {}) {
  const { prefix = "", suffix = "", decimals = null, locale = false } = options;
  if (isMissingMetric(value)) return NO_DATA_LABEL;

  if (typeof value === "number") {
    const formatted =
      typeof decimals === "number"
        ? value.toFixed(decimals)
        : locale
          ? value.toLocaleString()
          : String(value);
    return `${prefix}${formatted}${suffix}`;
  }

  const text = String(value).trim();
  if (decimals !== null && /^-?\d+(\.\d+)?$/.test(text)) {
    return `${prefix}${Number(text).toFixed(decimals)}${suffix}`;
  }
  return `${prefix}${text}${suffix}`;
}

export function formatPercent(value, decimals = null) {
  if (isMissingMetric(value)) return NO_DATA_LABEL;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.endsWith("%")) {
      const inner = trimmed.slice(0, -1).trim();
      if (isMissingMetric(inner)) return NO_DATA_LABEL;
      if (decimals !== null && /^-?\d+(\.\d+)?$/.test(inner)) {
        return `${Number(inner).toFixed(decimals)}%`;
      }
      return `${inner}%`;
    }
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      return `${decimals !== null ? n.toFixed(decimals) : trimmed}%`;
    }
    return NO_DATA_LABEL;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return NO_DATA_LABEL;
  return `${decimals !== null ? n.toFixed(decimals) : n}%`;
}

export function formatHours(value, decimals = null) {
  if (isMissingMetric(value)) return NO_DATA_LABEL;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.toLowerCase().endsWith("h")) {
      const inner = trimmed.slice(0, -1).trim();
      if (isMissingMetric(inner)) return NO_DATA_LABEL;
      return `${inner}h`;
    }
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      return `${decimals !== null ? n.toFixed(decimals) : trimmed}h`;
    }
    return trimmed;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return NO_DATA_LABEL;
  return `${decimals !== null ? n.toFixed(decimals) : n}h`;
}

export function formatCurrency(value, decimals = 2) {
  if (isMissingMetric(value)) return NO_DATA_LABEL;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("$") || trimmed.startsWith("-$") || trimmed.startsWith("+$")) {
      const numericPart = trimmed.replace(/[$,+\-\s]/g, "");
      if (isMissingMetric(numericPart)) return NO_DATA_LABEL;
      return trimmed;
    }
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      const abs = Math.abs(n).toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
      return n < 0 ? `-$${abs}` : `$${abs}`;
    }
    return trimmed;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return NO_DATA_LABEL;
  const abs = Math.abs(n).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return n < 0 ? `-$${abs}` : `$${abs}`;
}

export function formatProjectionNote(meta) {
  if (!meta || typeof meta !== "object") return NO_DATA_LABEL;
  const source = String(meta.source || "").trim();
  const assumptions = String(meta.assumptions || "").trim();
  if (!source && !assumptions) return NO_DATA_LABEL;
  if (source && assumptions) return `Source: ${source} • Assumptions: ${assumptions}`;
  return source ? `Source: ${source}` : `Assumptions: ${assumptions}`;
}

/**
 * Normalizes kg / Kg / KG to canonical lowercase "kg".
 */
export function formatUomDisplay(uom) {
  if (uom === null || uom === undefined) return "";
  const trimmed = String(uom).trim();
  if (trimmed.toLowerCase() === "kg") return "kg";
  return trimmed;
}

/**
 * N02: Display site/plant consistently as "name (code)" when both exist.
 */
export function formatSiteLabel(name, code) {
  const n = String(name || "").trim();
  const c = String(code || "").trim();
  if (n && c) {
    if (n.includes(`(${c})`)) return n;
    return `${n} (${c})`;
  }
  return n || c || "";
}
