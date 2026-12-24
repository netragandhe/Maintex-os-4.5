import { pool } from "../config/database.js";
import { DEMO_TENANT_ID, DEMO_TENANT_NAME, seedDemoShifts } from "./seed-demo-company.js";

/**
 * Idempotently seeds A/B/C shifts strictly for the canonical demo tenant
 * ("Demo Meats Pvt Ltd", 00000000-0000-4000-8000-00000000d300).
 */
async function main() {
  const result = await seedDemoShifts(pool);
  console.log(`Shifts seeded for "${DEMO_TENANT_NAME}" (${DEMO_TENANT_ID}):`, result);
}

main()
  .catch((err) => {
    console.error("Failed to seed demo shifts:", err.message || err);
    process.exit(1);
  })
  .finally(() => pool.end().catch(() => {}));
