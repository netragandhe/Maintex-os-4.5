export const ROLE_LABEL_MAP = {
  master_admin: "Master Admin",
  admin: "Company Admin",
  company_admin: "Company Admin",
  system_admin: "Company Admin",
  super_admin: "Company Admin",
  plant_manager: "Plant Manager",
  executive: "Executive",
  planner: "Planner",
  supervisor: "Supervisor",
  line_lead: "Line Lead",
  operator: "Operator",
  quality: "Quality",
  qa_manager: "Quality",
  warehouse: "Warehouse",
  maintenance: "Maintenance",
  ci_engineer: "CI Engineer",
};

export const CANONICAL_ROLE_NAMES = [
  "Company Admin",
  "Plant Manager",
  "Executive",
  "Planner",
  "Supervisor",
  "Line Lead",
  "Operator",
  "Quality",
  "Warehouse",
  "Maintenance",
  "CI Engineer",
];

const ROLE_ALIAS_MAP = {
  master_admin: "Master Admin",
  "master admin": "Master Admin",
  "master administrator": "Master Admin",

  admin: "Company Admin",
  system_admin: "Company Admin",
  super_admin: "Company Admin",
  "system administrator": "Company Admin",
  "system admin": "Company Admin",

  company_admin: "Company Admin",
  company_administrator: "Company Admin",
  "company admin": "Company Admin",
  "company administrator": "Company Admin",

  plant_manager: "Plant Manager",
  "plant manager": "Plant Manager",

  planner: "Planner",
  "planner / scheduler": "Planner",
  "production planner": "Planner",
  scheduler: "Planner",

  warehouse: "Warehouse",
  "warehouse / receiver": "Warehouse",
  "warehouse specialist": "Warehouse",
  "warehouse manager": "Warehouse",
  receiver: "Warehouse",

  maintenance: "Maintenance",
  "maintenance lead": "Maintenance",
  "maintenance manager / lead": "Maintenance",
  "maintenance lead / manager": "Maintenance",
  "maintenance tech": "Maintenance",
  "maintenance technician": "Maintenance",

  supervisor: "Supervisor",
  "operations supervisor": "Supervisor",
  "production supervisor": "Supervisor",
  "shift supervisor": "Supervisor",

  line_lead: "Line Lead",
  "line lead": "Line Lead",
  "lead hand": "Line Lead",

  operator: "Operator",
  "line operator": "Operator",
  "operator / line tech": "Operator",
  "line lead / operator": "Operator",
  "hmi operator": "Operator",

  quality: "Quality",
  qa_manager: "Quality",
  "quality / qa": "Quality",
  "quality manager": "Quality",
  "quality assurance": "Quality",
  "qa manager": "Quality",
  "quality analyst": "Quality",
  qa: "Quality",

  ci_engineer: "CI Engineer",
  "ci / engineering": "CI Engineer",
  "ci engineer": "CI Engineer",
  "continuous improvement": "CI Engineer",

  executive: "Executive",
};

export function normalizeRoleDisplayName(codeOrName, fallbackName) {
  const key1 = String(codeOrName || "").trim().toLowerCase();
  if (key1 && ROLE_ALIAS_MAP[key1]) return ROLE_ALIAS_MAP[key1];
  const key2 = String(fallbackName || "").trim().toLowerCase();
  if (key2 && ROLE_ALIAS_MAP[key2]) return ROLE_ALIAS_MAP[key2];
  return String(fallbackName || codeOrName || "").trim();
}

export function normalizeRoleDescription(codeOrName, description) {
  const roleLabel = normalizeRoleDisplayName(codeOrName, "");
  const raw = String(description || "").trim();
  if (roleLabel === "Company Admin") {
    if (!raw || /system\s+administrator|it\s*&\s*system\s+configuration/i.test(raw)) {
      return "Company Admin — manages users, roles, master data, organization setup, and company settings.";
    }
    return raw.replace(/System\s+Administrator/gi, "Company Admin");
  }
  return raw.replace(/Packaging\s*&\s*Bottling/gi, "Packaging & Processing").replace(/\bBottling\b/gi, "Processing");
}

export function isAdminRole(roleInput) {
  if (!roleInput) return false;
  const candidates =
    typeof roleInput === "object"
      ? [
          roleInput.id,
          roleInput.code,
          roleInput.label,
          roleInput.name,
          roleInput.role,
          roleInput.roleName,
          roleInput.user?.roleCode,
          roleInput.user?.role,
        ]
      : [roleInput];

  const adminTokens = new Set([
    "master_admin",
    "admin",
    "super_admin",
    "system_admin",
    "company_admin",
    "company_administrator",
    "company admin",
    "system administrator",
    "company administrator",
    "master admin",
    "master administrator",
  ]);

  return candidates.some((val) => adminTokens.has(String(val || "").trim().toLowerCase()));
}
