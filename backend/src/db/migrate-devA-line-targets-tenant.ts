import pg from "pg";
import { env } from "../config/env.js";

/**
 * Adds nullable tenant_id column + index to public.line_targets so all line_targets
 * queries can strictly filter by the authenticated tenant_id.
 */
async function migrateLineTargetsTenant() {
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      ALTER TABLE public.line_targets
      ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_line_targets_tenant_id
      ON public.line_targets (tenant_id);
    `);
    await client.query("COMMIT");
    console.log("Migration complete: public.line_targets.tenant_id ensured.");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

migrateLineTargetsTenant().catch((err) => {
  console.error("Migration failed:", err.message || err);
  process.exit(1);
});
