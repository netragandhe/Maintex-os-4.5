import { pool } from "../config/database.js";

/**
 * Idempotent migration: creates public.demand_history table to replace
 * the in-memory planningMemByTenant.demandHistory store.
 */
export async function migrateDevADemandHistory() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.demand_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
        record_code varchar(64),
        period varchar(64),
        sku_id uuid REFERENCES public.skus(id) ON DELETE SET NULL,
        product_code varchar(100),
        product_name varchar(255),
        uom varchar(50),
        forecasted_volume numeric(14, 4) NOT NULL DEFAULT 0,
        actual_shipped_volume numeric(14, 4) NOT NULL DEFAULT 0,
        variance varchar(50),
        model_accuracy varchar(50),
        otif_compliance varchar(50),
        created_at timestamp NOT NULL DEFAULT NOW(),
        updated_at timestamp NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_demand_history_tenant
      ON public.demand_history (tenant_id);
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_demand_history_tenant_sku
      ON public.demand_history (tenant_id, sku_id);
    `);
  } finally {
    client.release();
  }
}

if (process.argv[1]?.endsWith("migrate-devA-demand-history.ts")) {
  migrateDevADemandHistory()
    .then(() => {
      console.log("✅ public.demand_history table ensured.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ migrate-devA-demand-history failed:", err);
      process.exit(1);
    });
}
