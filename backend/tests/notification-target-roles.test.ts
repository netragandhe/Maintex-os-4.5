import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { pool } from "../src/config/database.js";
import { roleAliasesForNotifications } from "../src/modules/notifications/notifications.routes.js";

const ROLES = [
  "admin", "company_admin", "plant_manager", "supervisor", "line_lead", "operator",
  "planner", "quality", "warehouse", "maintenance", "ci_engineer", "executive",
] as const;

// Every targetRole value used in backend/src -> exactly the roles that must see it.
const EXPECTED: Record<string, readonly string[]> = {
  ALL: ROLES,
  CI: ["ci_engineer"],
  LINELEAD: ["line_lead"],
  MAINTENANCE: ["maintenance"],
  PLANNER: ["planner"],
  PRODUCTION: ["supervisor", "line_lead", "plant_manager"],
  QUALITY: ["quality"],
  SUPERVISOR: ["supervisor"],
  WAREHOUSE: ["warehouse"],
};

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "schema" ? [] : sourceFiles(full); // table definitions hold no values
    return entry.name.endsWith(".ts") ? [full] : [];
  });
}

/** Literals after "targetRole:" (including ternaries and || defaults) and in raw notification INSERTs. */
function targetRolesUsedInSource(): string[] {
  const found = new Set<string>();
  for (const file of sourceFiles(path.resolve(process.cwd(), "src"))) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/\btargetRole\s*:\s*([^,;}\n]+)/g)) {
      // In `x === "REWORK" ? "A" : "B"` the compared value is not a target role.
      const value = m[1].replace(/[!=]==?\s*["'][^"']*["']/g, "");
      for (const literal of value.matchAll(/["']([A-Za-z_]+)["']/g)) found.add(literal[1].toUpperCase());
    }
    for (const m of text.matchAll(/INSERT INTO (?:public\.)?notifications\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/gi)) {
      const index = m[1].split(",").map((c) => c.trim()).indexOf("target_role");
      const literal = index >= 0 ? m[2].split(",")[index]?.trim().match(/^'([^']+)'$/) : null;
      if (literal) found.add(literal[1].toUpperCase());
    }
  }
  return Array.from(found).sort();
}

describe("Notification target roles", () => {
  const tenantId = randomUUID();
  const plantId = randomUUID();
  const users = ROLES.map((role) => ({ role, userId: randomUUID(), roleId: randomUUID() }));
  let app: any;

  const headers = (role: string) => {
    const user = users.find((u) => u.role === role)!;
    const token = app.jwt.sign({ userId: user.userId, tenantId, plantId, role });
    return { Authorization: `Bearer ${token}` };
  };
  const titlesFor = async (role: string): Promise<string[]> => {
    const res = await app.inject({ method: "GET", url: "/api/v1/notifications", headers: headers(role) });
    expect(res.statusCode).toBe(200);
    return res.json().data.map((n: any) => n.title);
  };

  beforeAll(async () => {
    const dbName = String((await pool.query(`SELECT current_database() AS db_name`)).rows[0]?.db_name || "");
    if (!dbName.endsWith("_test")) throw new Error(`Refusing to write to non-test database "${dbName}"`);

    await pool.query(`INSERT INTO public.tenants (id, name, slug, status) VALUES ($1, 'Notif Roles Tenant', $2, 'ACTIVE')`, [tenantId, `notif-${tenantId}`]);
    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, timezone, is_active) VALUES ($1, $2, $3, 'Notif Roles Plant', 'Chicago', 'America/Chicago', true)`,
      [plantId, tenantId, `NTF-${tenantId.slice(0, 8)}`]
    );
    for (const u of users) {
      await pool.query(`INSERT INTO public.roles (id, tenant_id, code, name) VALUES ($1, $2, $3::varchar, $3::varchar)`, [u.roleId, tenantId, u.role]);
      await pool.query(
        `INSERT INTO public.users (id, tenant_id, plant_id, role_id, email, password_hash, first_name, last_name, status)
         VALUES ($1, $2, $3, $4, $5, 'hash', 'Notif', 'User', 'ACTIVE')`,
        [u.userId, tenantId, plantId, u.roleId, `${u.role}-${tenantId}@notif.test`]
      );
      await pool.query(`INSERT INTO public.user_roles ("userId", "roleId") VALUES ($1, $2)`, [u.userId, u.roleId]);
    }
    for (const target of Object.keys(EXPECTED)) {
      await pool.query(
        `INSERT INTO public.notifications (tenant_id, plant_id, title, message, category, severity, target_role, is_read)
         VALUES ($1, $2, $3, 'Target role test', 'SYSTEM', 'INFO', $4, false)`,
        [tenantId, plantId, `To ${target}`, target]
      );
    }
    app = await buildApp();
  });

  afterAll(async () => {
    if (app) await app.close();
    await pool.query(`DELETE FROM public.notifications WHERE tenant_id = $1`, [tenantId]);
    await pool.query(`DELETE FROM public.user_roles WHERE "userId" = ANY($1::uuid[])`, [users.map((u) => u.userId)]);
    for (const table of ["users", "roles", "plants"]) {
      await pool.query(`DELETE FROM public.${table} WHERE tenant_id = $1`, [tenantId]);
    }
    await pool.query(`DELETE FROM public.tenants WHERE id = $1`, [tenantId]);
  });

  it("covers every targetRole value used in backend/src", () => {
    // A new value in the source must be added to EXPECTED (and reach a real role) before this passes.
    expect(targetRolesUsedInSource()).toEqual(Object.keys(EXPECTED).sort());
  });

  it("every targetRole reaches at least one role and never an unrelated role", async () => {
    for (const [target, roles] of Object.entries(EXPECTED)) {
      expect(roles.length).toBeGreaterThan(0);
      expect(ROLES.filter((role) => roleAliasesForNotifications(role).includes(target)), target).toEqual(
        ROLES.filter((role) => roles.includes(role))
      );
    }
    for (const role of ROLES) {
      const expected = Object.keys(EXPECTED).filter((target) => EXPECTED[target].includes(role)).map((target) => `To ${target}`);
      expect((await titlesFor(role)).sort(), role).toEqual(expected.sort());
    }
  });

  it("read-all and clear-all only affect the calling user and never mutate or delete shared rows", async () => {
    const ciUser = users.find((u) => u.role === "ci_engineer")!;
    await app.inject({ method: "PATCH", url: "/api/v1/notifications/read-all", headers: headers("ci_engineer") });
    const read = await pool.query(
      `SELECT n.target_role
         FROM public.notification_reads nr
         JOIN public.notifications n ON n.id = nr.notification_id
        WHERE nr.tenant_id = $1 AND nr.user_id = $2 AND nr.read_at IS NOT NULL
        ORDER BY 1`,
      [tenantId, ciUser.userId]
    );
    expect(read.rows.map((r: any) => r.target_role)).toEqual(["ALL", "CI"]);

    // Shared is_read flag remains untouched for other users
    const sharedRead = await pool.query(`SELECT count(*)::int AS n FROM public.notifications WHERE tenant_id = $1 AND is_read = true`, [tenantId]);
    expect(sharedRead.rows[0].n).toBe(0);

    await app.inject({ method: "DELETE", url: "/api/v1/notifications/all", headers: headers("ci_engineer") });
    expect(await titlesFor("ci_engineer")).toEqual([]);
    expect(await titlesFor("supervisor")).toEqual(expect.arrayContaining(["To ALL", "To PRODUCTION", "To SUPERVISOR"]));
    const left = await pool.query(`SELECT count(*)::int AS n FROM public.notifications WHERE tenant_id = $1`, [tenantId]);
    expect(left.rows[0].n).toBe(Object.keys(EXPECTED).length);
  });
});
