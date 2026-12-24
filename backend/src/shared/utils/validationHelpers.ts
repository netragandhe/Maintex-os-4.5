import { ValidationError } from "../errors/AppError.js";

/**
 * Shared list of discrete count-based Units of Measure (case-insensitive)
 * that must always be expressed as whole numbers (integers).
 */
export const COUNT_UNITS = [
  "packs",
  "pack",
  "units",
  "unit",
  "cases",
  "case",
  "bottles",
  "bottle",
  "pallets",
  "pallet",
  "each",
  "ea",
  "pcs",
  "pc",
  "pieces",
  "piece",
  "cans",
  "can",
] as const;

const COUNT_UNIT_SET = new Set<string>(COUNT_UNITS);

export function isCountUnit(uom: unknown): boolean {
  if (typeof uom !== "string") return false;
  return COUNT_UNIT_SET.has(uom.trim().toLowerCase());
}

/**
 * Validates that a quantity is an integer whenever its unit of measure is a count unit.
 * Returns `{ valid: true }` for non-count units (e.g. KG, L, LB) or empty/non-numeric inputs
 * (letting numeric/required checks report those separately).
 */
export function validateWholeNumberForCountUnit(
  quantity: unknown,
  uom: unknown,
  fieldLabel = "Quantity"
): { valid: boolean; message?: string } {
  if (!isCountUnit(uom)) return { valid: true };
  if (quantity === undefined || quantity === null || String(quantity).trim() === "") {
    return { valid: true };
  }
  const num = Number(quantity);
  if (!Number.isFinite(num)) return { valid: true };
  if (!Number.isInteger(num)) {
    const unitLabel = String(uom).trim();
    return {
      valid: false,
      message: `${fieldLabel} must be a whole number for unit "${unitLabel}".`,
    };
  }
  return { valid: true };
}

/**
 * Parses a positive numeric speed or rate value (e.g. 500, "36,000 BPH", "1200 BPM").
 * Rejects negative numbers, zero, and non-numeric strings instead of stripping "-".
 */
export function parsePositiveSpeed(raw: unknown, label = "Speed"): number {
  const str = String(raw ?? "").trim();
  if (!str) {
    throw new ValidationError(`${label} must be a positive number greater than 0.`);
  }
  const cleaned = str
    .replace(/,/g, "")
    .replace(
      /\s*(bph|bpm|upm|uph|units?\/hr|units?\/h|units?\/min|bottles?\/hour|bottles?\/hr|bottles?\/min|cases?\/hr|packs?\/hr|packs?\/min|\/hr|\/min|\/h|\/m)\s*$/i,
      ""
    )
    .trim();

  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    throw new ValidationError(`${label} must be a valid positive number greater than 0.`);
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    throw new ValidationError(`${label} must be greater than 0.`);
  }
  return num;
}

/**
 * Returns true if either bound is absent/unparseable, or if end is strictly after start.
 */
export function isEndAfterStart(start: unknown, end: unknown): boolean {
  if (!start || !end) return true;
  const startMs = new Date(String(start)).getTime();
  const endMs = new Date(String(end)).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return true;
  return endMs > startMs;
}

/**
 * Returns true if either bound is absent/unparseable, or if end is on or after start.
 */
export function isEndOnOrAfterStart(start: unknown, end: unknown): boolean {
  if (!start || !end) return true;
  const startMs = new Date(String(start)).getTime();
  const endMs = new Date(String(end)).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return true;
  return endMs >= startMs;
}
