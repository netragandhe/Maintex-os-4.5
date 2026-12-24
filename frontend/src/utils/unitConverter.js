export const STANDARD_PLANNING_UOMS = ["KG", "LB", "Units", "Pallets"];

const BASE_FACTORS = {
  KG: { family: "WEIGHT", toBase: 1, canonical: "KG" },
  G: { family: "WEIGHT", toBase: 0.001, canonical: "G" },
  LB: { family: "WEIGHT", toBase: 0.45359237, canonical: "LB" },
  UNITS: { family: "COUNT", toBase: 1, canonical: "Units" },
  CASES: { family: "COUNT", toBase: 24, canonical: "Cases" },
  PALLETS: { family: "COUNT", toBase: 1200, canonical: "Pallets" },
  LITERS: { family: "VOLUME", toBase: 1, canonical: "Liters" },
  ML: { family: "VOLUME", toBase: 0.001, canonical: "mL" },
};

const ALIAS_MAP = {
  kg: "KG",
  kgs: "KG",
  kilogram: "KG",
  kilograms: "KG",
  g: "G",
  gm: "G",
  gms: "G",
  gram: "G",
  grams: "G",
  lb: "LB",
  lbs: "LB",
  pound: "LB",
  pounds: "LB",
  unit: "Units",
  units: "Units",
  ea: "Units",
  each: "Units",
  pc: "Units",
  pcs: "Units",
  piece: "Units",
  pieces: "Units",
  bottle: "Units",
  bottles: "Units",
  can: "Units",
  cans: "Units",
  case: "Cases",
  cases: "Cases",
  pallet: "Pallets",
  pallets: "Pallets",
  plt: "Pallets",
  l: "Liters",
  liter: "Liters",
  liters: "Liters",
  litre: "Liters",
  litres: "Liters",
  ml: "mL",
  milliliter: "mL",
  milliliters: "mL",
};

export function normalizeUom(raw, fallback = "Units") {
  const cleaned = String(raw ?? "").trim();
  if (!cleaned) return fallback;
  return ALIAS_MAP[cleaned.toLowerCase()] || cleaned;
}

export function standardizePlanningUom(raw) {
  const norm = normalizeUom(raw, "Units");
  if (STANDARD_PLANNING_UOMS.includes(norm)) return norm;
  if (norm === "G") return "KG";
  if (norm === "Cases") return "Units";
  return norm;
}

export function getUomOptions(dbUoms = [], currentUom = null) {
  const merged = new Map();
  for (const code of STANDARD_PLANNING_UOMS) {
    merged.set(code.toUpperCase(), code);
  }
  if (Array.isArray(dbUoms)) {
    for (const u of dbUoms) {
      const code = typeof u === "string" ? u : u?.code;
      if (!code) continue;
      const norm = standardizePlanningUom(code);
      if (!merged.has(norm.toUpperCase())) {
        merged.set(norm.toUpperCase(), norm);
      }
    }
  }
  if (currentUom) {
    const norm = normalizeUom(currentUom);
    if (!merged.has(norm.toUpperCase())) {
      merged.set(norm.toUpperCase(), norm);
    }
  }
  return Array.from(merged.values());
}

export function convertQuantity(quantity, fromUomRaw, toUomRaw, precision = 4) {
  const num = Number(quantity);
  const fromUom = String(fromUomRaw || "Units").trim() || "Units";
  const toUom = String(toUomRaw || fromUom).trim() || fromUom;
  const normFrom = normalizeUom(fromUom);
  const normTo = normalizeUom(toUom);

  if (!Number.isFinite(num)) {
    return {
      convertedQuantity: NaN,
      conversionFactor: NaN,
      compatible: false,
      error: "Quantity must be a valid number.",
    };
  }

  if (normFrom.toUpperCase() === normTo.toUpperCase()) {
    return {
      convertedQuantity: Number(num.toFixed(precision)),
      conversionFactor: 1,
      compatible: true,
    };
  }

  const fromDef = BASE_FACTORS[normFrom.toUpperCase()];
  const toDef = BASE_FACTORS[normTo.toUpperCase()];
  if (!fromDef || !toDef || fromDef.family !== toDef.family) {
    return {
      convertedQuantity: num,
      conversionFactor: 1,
      compatible: false,
      error: `Incompatible UOMs: ${fromUom} vs ${toUom}`,
    };
  }

  const factor = fromDef.toBase / toDef.toBase;
  return {
    convertedQuantity: Number((num * factor).toFixed(precision)),
    conversionFactor: Number(factor.toFixed(8)),
    compatible: true,
  };
}
