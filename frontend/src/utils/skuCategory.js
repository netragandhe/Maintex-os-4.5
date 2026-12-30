/**
 * Shared F06 SKU category helpers matching docs/batch-2-api-contract.md.
 * Canonical category codes:
 *   FINISHED_GOODS, SEMI_FINISHED, RAW_MATERIAL, PACKAGING, CONSUMABLE, UNCATEGORISED
 */

export const SKU_CATEGORY_OPTIONS = [
  { code: "FINISHED_GOODS", label: "Finished Goods" },
  { code: "SEMI_FINISHED", label: "Semi-Finished" },
  { code: "RAW_MATERIAL", label: "Raw Materials" },
  { code: "PACKAGING", label: "Packaging" },
  { code: "CONSUMABLE", label: "Consumables" },
  { code: "UNCATEGORISED", label: "Uncategorised" },
];

const CODE_TO_LABEL = Object.fromEntries(
  SKU_CATEGORY_OPTIONS.map((c) => [c.code, c.label])
);

const ALIAS_TO_CODE = {
  finished_goods: "FINISHED_GOODS",
  "finished goods": "FINISHED_GOODS",
  "finished good": "FINISHED_GOODS",
  finished: "FINISHED_GOODS",
  fg: "FINISHED_GOODS",
  semi_finished: "SEMI_FINISHED",
  "semi-finished": "SEMI_FINISHED",
  "semi finished": "SEMI_FINISHED",
  wip: "SEMI_FINISHED",
  raw_material: "RAW_MATERIAL",
  raw_materials: "RAW_MATERIAL",
  "raw material": "RAW_MATERIAL",
  "raw materials": "RAW_MATERIAL",
  rm: "RAW_MATERIAL",
  ingredient: "RAW_MATERIAL",
  ingredients: "RAW_MATERIAL",
  packaging: "PACKAGING",
  "packaging material": "PACKAGING",
  "packaging materials": "PACKAGING",
  pkg: "PACKAGING",
  consumable: "CONSUMABLE",
  consumables: "CONSUMABLE",
  uncategorised: "UNCATEGORISED",
  uncategorized: "UNCATEGORISED",
};

export function getSkuCategoryCode(skuOrCategory) {
  if (skuOrCategory && typeof skuOrCategory === "object") {
    const rawCode = String(skuOrCategory.categoryCode || "").trim().toUpperCase();
    if (CODE_TO_LABEL[rawCode]) return rawCode;
    return getSkuCategoryCode(skuOrCategory.category);
  }
  const raw = String(skuOrCategory || "").trim();
  if (!raw) return "UNCATEGORISED";
  const upper = raw.toUpperCase();
  if (CODE_TO_LABEL[upper]) return upper;
  const mapped = ALIAS_TO_CODE[raw.toLowerCase()];
  return mapped || "UNCATEGORISED";
}

export function getSkuCategoryLabel(skuOrCategory) {
  const code = getSkuCategoryCode(skuOrCategory);
  return CODE_TO_LABEL[code] || "Uncategorised";
}

export function getFamilyLinkDisplay(sku) {
  if (!sku || typeof sku !== "object") return "Unassigned";
  const status = String(sku.familyLinkStatus || "").trim().toUpperCase();
  if (status === "UNMATCHED_REF") return "Unlinked group";
  if (status === "NONE") return "Unassigned";
  const familyName = String(sku.family || sku.familyName || "").trim();
  if (status === "LINKED") return familyName || "Linked group";
  return familyName || "Unassigned";
}

export function formatSkuUom(uom) {
  if (uom === null || uom === undefined) return "";
  const trimmed = String(uom).trim();
  if (trimmed.toLowerCase() === "kg") return "kg";
  return trimmed;
}
