export interface CanonicalRoleDef {
  code: string;
  name: string;
  aliases: string[];
  isPrivileged?: boolean;
}

export const CANONICAL_ROLES: CanonicalRoleDef[] = [
  { code: "admin", name: "Company Admin", aliases: ["system_admin", "super_admin", "company admin", "system administrator", "system admin", "administrator"], isPrivileged: true },
  { code: "company_admin", name: "Company Admin", aliases: ["company_administrator", "company admin", "company administrator"], isPrivileged: true },
  { code: "plant_manager", name: "Plant Manager", aliases: ["plant manager"] },
  { code: "executive", name: "Executive", aliases: ["executive", "coo", "ceo"] },
  { code: "planner", name: "Planner", aliases: ["planner / scheduler", "production planner", "scheduler"] },
  { code: "supervisor", name: "Supervisor", aliases: ["operations supervisor", "production supervisor", "shift supervisor"] },
  { code: "line_lead", name: "Line Lead", aliases: ["line lead", "lead hand"] },
  { code: "operator", name: "Operator", aliases: ["line operator", "operator / line tech", "hmi operator"] },
  { code: "quality", name: "Quality", aliases: ["quality / qa", "qa_manager", "quality manager", "quality assurance", "qa manager", "quality analyst", "qa"] },
  { code: "warehouse", name: "Warehouse", aliases: ["warehouse / receiver", "warehouse specialist", "warehouse manager", "receiver"] },
  { code: "maintenance", name: "Maintenance", aliases: ["maintenance lead", "maintenance manager / lead", "maintenance tech", "maintenance technician"] },
  { code: "ci_engineer", name: "CI Engineer", aliases: ["ci / engineering", "ci engineer", "continuous improvement"] },
];

export const PRIVILEGED_ROLE_CODES = new Set([
  "master_admin",
  "super_admin",
  "system_admin",
  "admin",
  "company_admin",
  "company_administrator",
]);

export function normalizeRoleDisplayName(code?: string | null, rawName?: string | null): string {
  const cLower = String(code || "").trim().toLowerCase();
  const nLower = String(rawName || "").trim().toLowerCase();

  if (cLower === "master_admin" || nLower === "master admin" || nLower === "master administrator") {
    return "Master Admin";
  }

  for (const def of CANONICAL_ROLES) {
    if (
      cLower === def.code ||
      nLower === def.name.toLowerCase() ||
      def.aliases.includes(cLower) ||
      def.aliases.includes(nLower)
    ) {
      return def.name;
    }
  }

  return String(rawName || code || "Operator").trim();
}

export function normalizeRoleDescription(code?: string | null, description?: string | null): string {
  const roleLabel = normalizeRoleDisplayName(code, "");
  const raw = String(description || "").trim();
  if (roleLabel === "Company Admin") {
    if (!raw || /system\s+administrator|it\s*&\s*system\s+configuration/i.test(raw)) {
      return "Company Admin — manages users, roles, master data, organization setup, and company settings.";
    }
    return raw.replace(/System\s+Administrator/gi, "Company Admin");
  }
  return raw;
}

export function resolveRoleCodeFromInput(rawInput?: string | null): string | null {
  const clean = String(rawInput || "").trim().toLowerCase();
  if (!clean) return null;
  if (clean === "master_admin" || clean === "master admin" || clean === "master administrator") return "master_admin";

  const underscored = clean.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  for (const def of CANONICAL_ROLES) {
    if (
      clean === def.code ||
      underscored === def.code ||
      clean === def.name.toLowerCase() ||
      def.aliases.includes(clean) ||
      def.aliases.includes(underscored)
    ) {
      return def.code;
    }
  }
  return null;
}

export function isPrivilegedRole(codeOrName?: string | null): boolean {
  const clean = String(codeOrName || "").trim().toLowerCase();
  const underscored = clean.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (PRIVILEGED_ROLE_CODES.has(clean) || PRIVILEGED_ROLE_CODES.has(underscored)) return true;
  const resolved = resolveRoleCodeFromInput(clean);
  return resolved ? PRIVILEGED_ROLE_CODES.has(resolved) : false;
}
