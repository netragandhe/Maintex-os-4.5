import pg from "pg";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";

const TARGET_TENANT_NAME = "MaintenX Demo Meats";

const DEFAULT_SHIFTS = [
  { code: "SHIFT-A", name: "Shift A (Day)", startTime: "06:00", endTime: "14:00" },
  { code: "SHIFT-B", name: "Shift B (Evening)", startTime: "14:00", endTime: "22:00" },
  { code: "SHIFT-C", name: "Shift C (Night)", startTime: "22:00", endTime: "06:00" },
] as const;

export async function seedDemoMeatsShifts() {
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");

    // Strictly target only "MaintenX Demo Meats" — never touch other tenants.
    const tenantRes = await client.query(
      `SELECT id, name FROM public.tenants WHERE name = $1 ORDER BY created_at ASC`,
      [TARGET_TENANT_NAME]
    );
    if (tenantRes.rows.length === 0) {
      await client.query("ROLLBACK");
      throw new Error(`Tenant "${TARGET_TENANT_NAME}" not found in database.`);
    }

    const results: Array<{ tenantId: string; tenantName: string; plantId: string; plantName: string; inserted: number; skipped: number }> = [];

    for (const tenant of tenantRes.rows) {
      const plantsRes = await client.query(
        `SELECT id, code, name FROM public.plants WHERE tenant_id = $1::uuid ORDER BY created_at ASC`,
        [tenant.id]
      );

      for (const plant of plantsRes.rows) {
        const lineRes = await client.query(
          `SELECT name FROM public.production_lines
            WHERE tenant_id = $1::uuid AND plant_id = $2::uuid
            ORDER BY created_at ASC
            LIMIT 1`,
          [tenant.id, plant.id]
        );
        const lineName = lineRes.rows[0]?.name || "Processing Line 1";

        let inserted = 0;
        let skipped = 0;

        for (const shift of DEFAULT_SHIFTS) {
          const ins = await client.query(
            `INSERT INTO public.shifts (
               id, tenant_id, plant_id, code, name, start_time, end_time, is_active, line, shift_status
             )
             SELECT $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, true, $8, 'Scheduled'
              WHERE NOT EXISTS (
                SELECT 1 FROM public.shifts s
                 WHERE s.tenant_id = $2::uuid
                   AND s.plant_id = $3::uuid
                   AND (
                     UPPER(s.code) = UPPER($4)
                     OR (s.start_time = $6 AND s.end_time = $7)
                   )
              )
             RETURNING id`,
            [randomUUID(), tenant.id, plant.id, shift.code, shift.name, shift.startTime, shift.endTime, lineName]
          );
          if ((ins.rowCount ?? 0) > 0) inserted += 1;
          else skipped += 1;
        }

        results.push({
          tenantId: tenant.id,
          tenantName: tenant.name,
          plantId: plant.id,
          plantName: plant.name,
          inserted,
          skipped,
        });
      }
    }

    await client.query("COMMIT");
    return results;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

if (process.argv[1]?.endsWith("seed-demo-meats-shifts.ts")) {
  seedDemoMeatsShifts()
    .then((results) => {
      console.log(`Seeded shifts for "${TARGET_TENANT_NAME}":`, JSON.stringify(results, null, 2));
    })
    .catch((err) => {
      console.error("Failed to seed shifts:", err.message || err);
      process.exit(1);
    });
}
