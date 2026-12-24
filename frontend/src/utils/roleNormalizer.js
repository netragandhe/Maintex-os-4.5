export const CANONICAL_ROLE_NAMES = [
  "System Administrator",
  "Company Administrator",
  "Plant Manager",
  "Planner / Scheduler",
  "Warehouse / Receiver",
  "Maintenance",
  "Operations Supervisor",
  "Line Lead",
  "Line Operator",
  "Quality / QA",
  "CI / Engineering",
  "Executive",
];

const ROLE_ALIAS_MAP = {
  master_admin: "Master Admin",
  "master admin": "Master Admin",
  "master administrator": "Master Admin",

  admin: "System Administrator",
  system_admin: "System Administrator",
  super_admin: "System Administrator",
  "system administrator": "System Administrator",

  company_admin: "Company Administrator",
  company_administrator: "Company Administrator",
  "company admin": "Company Administrator",
  "company administrator": "Company Administrator",

  plant_manager: "Plant Manager",
  "plant manager": "Plant Manager",

  planner: "Planner / Scheduler",
  "planner / scheduler": "Planner / Scheduler",
  scheduler: "Planner / Scheduler",

  warehouse: "Warehouse / Receiver",
  "warehouse / receiver": "Warehouse / Receiver",
  "warehouse specialist": "Warehouse / Receiver",
  receiver: "Warehouse / Receiver",

  maintenance: "Maintenance",
  "maintenance lead": "Maintenance",
  "maintenance manager / lead": "Maintenance",

  supervisor: "Operations Supervisor",
  "operations supervisor": "Operations Supervisor",
  "production supervisor": "Operations Supervisor",

  line_lead: "Line Lead",
  "line lead": "Line Lead",

  operator: "Line Operator",
  "line operator": "Line Operator",
  "operator / line tech": "Line Operator",

  quality: "Quality / QA",
  qa_manager: "Quality / QA",
  "quality / qa": "Quality / QA",
  "quality manager": "Quality / QA",
  "qa manager": "Quality / QA",
  "quality analyst": "Quality / QA",

  ci_engineer: "CI / Engineering",
  "ci / engineering": "CI / Engineering",

  executive: "Executive",
};

export function normalizeRoleDisplayName(codeOrName, fallbackName) {
  const key1 = String(codeOrName || "").trim().toLowerCase();
  if (key1 && ROLE_ALIAS_MAP[key1]) return ROLE_ALIAS_MAP[key1];
  const key2 = String(fallbackName || "").trim().toLowerCase();
  if (key2 && ROLE_ALIAS_MAP[key2]) return ROLE_ALIAS_MAP[key2];
  return String(fallbackName || codeOrName || "").trim();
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
    "system administrator",
    "company administrator",
    "master admin",
    "master administrator",
  ]);

  return candidates.some((val) => adminTokens.has(String(val || "").trim().toLowerCase()));
}
