export interface NormalizedCategory {
  code: string;
  label: string;
}

const CATEGORY_MAP: Array<{ match: RegExp; code: string; label: string }> = [
  {
    match: /^(finished[_\s-]*goods?|fg|finished)$/i,
    code: "FINISHED_GOODS",
    label: "Finished Goods",
  },
  {
    match: /^(semi[_\s-]*finished|wip|work[_\s-]*in[_\s-]*progress)$/i,
    code: "SEMI_FINISHED",
    label: "Semi-Finished",
  },
  {
    match: /^(raw[_\s-]*materials?|raw[_\s-]*ingredients?|ingredients?|rm)$/i,
    code: "RAW_MATERIAL",
    label: "Raw Materials",
  },
  {
    match: /^(packaging([_\s-]*materials?)?|pkg)$/i,
    code: "PACKAGING",
    label: "Packaging",
  },
  {
    match: /^(consumables?|supplies|mro)$/i,
    code: "CONSUMABLE",
    label: "Consumables",
  },
];

export function normalizeSkuCategory(raw?: string | null): NormalizedCategory {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { code: "UNCATEGORISED", label: "Uncategorised" };
  }
  for (const entry of CATEGORY_MAP) {
    if (entry.match.test(trimmed)) {
      return { code: entry.code, label: entry.label };
    }
  }
  return { code: "UNCATEGORISED", label: "Uncategorised" };
}
