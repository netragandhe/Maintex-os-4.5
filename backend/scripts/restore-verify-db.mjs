#!/usr/bin/env node
/**
 * PlanForge / MaintenX OS v4.5 — Post-Restore Database Integrity Verification (R52)
 * Strictly READ-ONLY check that verifies database identity, schema tables, inventory balance
 * integrity, role permission matrix presence, and audit_logs immutability triggers.
 */
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const dbUrl = process.env.VERIFY_DATABASE_URL || process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("ERROR: Set VERIFY_DATABASE_URL or DATABASE_URL.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: dbUrl });

try {
  const idRes = await pool.query(`SELECT current_database() AS db, inet_server_addr()::text AS host, inet_server_port() AS port`);
  const dbName = idRes.rows[0]?.db || "unknown";

  if (/prod/i.test(dbName) && process.env.ALLOW_PROD_VERIFY !== "true") {
    console.error(`BLOCKED: Refusing to run restore verification against production DB '${dbName}'.`);
    process.exit(2);
  }

  const tablesRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`);
  const migRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM public.__drizzle_migrations`).catch(() => ({ rows: [{ cnt: 0 }] }));
  const negInvRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM public.inventory_lots WHERE current_quantity < 0 OR reserved_quantity < 0`);
  const trigRes = await pool.query(`
    SELECT tgname FROM pg_trigger
     WHERE tgrelid = 'public.audit_logs'::regclass AND NOT tgisinternal
  `).catch(() => ({ rows: [] }));
  const tenantsRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM public.tenants`);
  const rolesRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM public.roles`);
  const auditRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM public.audit_logs`);

  const report = {
    verifiedAt: new Date().toISOString(),
    database: dbName,
    publicTableCount: tablesRes.rows[0].cnt,
    migrationsRecorded: migRes.rows[0].cnt,
    tenantsCount: tenantsRes.rows[0].cnt,
    rolesCount: rolesRes.rows[0].cnt,
    auditLogsCount: auditRes.rows[0].cnt,
    negativeInventoryLotCount: negInvRes.rows[0].cnt,
    auditImmutabilityTriggers: trigRes.rows.map((r) => r.tgname),
    passed:
      tablesRes.rows[0].cnt >= 100 &&
      negInvRes.rows[0].cnt === 0 &&
      trigRes.rows.length > 0,
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.passed ? 0 : 1);
} finally {
  await pool.end();
}
