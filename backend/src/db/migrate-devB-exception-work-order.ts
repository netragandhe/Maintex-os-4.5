import { pool } from "../config/database.js";

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`
      ALTER TABLE public.pm_exceptions
      ADD COLUMN IF NOT EXISTS work_order_id uuid REFERENCES public.work_orders(id) ON DELETE SET NULL;
    `);

    await client.query(`
      ALTER TABLE public.work_orders
      ALTER COLUMN asset_id DROP NOT NULL;
    `);

    await client.query("COMMIT");
    console.log("Migration devB-exception-work-order completed successfully.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Migration devB-exception-work-order failed:", err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
