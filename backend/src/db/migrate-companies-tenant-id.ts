import { pool } from "../config/database.js";

async function runMigration() {
  console.log("🚀 Starting database migration for companies.tenant_id...");
  try {
    await pool.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "tenant_id" uuid REFERENCES "tenants"("id") ON DELETE CASCADE;

      CREATE INDEX IF NOT EXISTS "idx_companies_tenant_id" ON "companies"("tenant_id");
    `);
    console.log("✅ Ensured column 'tenant_id' and index 'idx_companies_tenant_id' on public.companies.");

    // Backfill from production_orders.company_id where unambiguous
    const poBackfill = await pool.query(`
      WITH matched AS (
        SELECT company_id, MIN(tenant_id::text)::uuid AS tenant_id
        FROM public.production_orders
        WHERE company_id IS NOT NULL AND tenant_id IS NOT NULL
        GROUP BY company_id
        HAVING COUNT(DISTINCT tenant_id) = 1
      )
      UPDATE public.companies c
      SET tenant_id = m.tenant_id, updated_at = NOW()
      FROM matched m
      WHERE c.id = m.company_id
        AND c.tenant_id IS NULL
      RETURNING c.id, c.code, c.name, c.tenant_id;
    `);
    console.log(`✅ Backfilled ${poBackfill.rowCount || 0} companies from production_orders.`);

    // Check if customer_orders has a company_id column before backfilling from it
    const coCol = await pool.query(`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'customer_orders' AND column_name = 'company_id';
    `);
    if ((coCol.rowCount || 0) > 0) {
      const coBackfill = await pool.query(`
        WITH matched AS (
          SELECT company_id, MIN(tenant_id::text)::uuid AS tenant_id
          FROM public.customer_orders
          WHERE company_id IS NOT NULL AND tenant_id IS NOT NULL
          GROUP BY company_id
          HAVING COUNT(DISTINCT tenant_id) = 1
        )
        UPDATE public.companies c
        SET tenant_id = m.tenant_id, updated_at = NOW()
        FROM matched m
        WHERE c.id = m.company_id
          AND c.tenant_id IS NULL
        RETURNING c.id, c.code, c.name, c.tenant_id;
      `);
      console.log(`✅ Backfilled ${coBackfill.rowCount || 0} companies from customer_orders.`);
    } else {
      console.log("ℹ️ Skipping customer_orders backfill (no company_id column on public.customer_orders).");
    }

    // Report unmatched rows
    const unmatched = await pool.query(`
      SELECT id, code, name, status
      FROM public.companies
      WHERE tenant_id IS NULL
      ORDER BY created_at DESC;
    `);
    console.log(`⚠️ Unmatched companies (tenant_id IS NULL): ${unmatched.rowCount || 0}`);
    for (const row of unmatched.rows) {
      console.log(`   - ${row.id} | ${row.code || "—"} | ${row.name}`);
    }
  } catch (error) {
    console.error("❌ Error running migration for companies.tenant_id:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();
