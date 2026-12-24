import { pool } from "../config/database.js";
import { DEMO_TENANT_ID, DEMO_TENANT_NAME, seedDemoCompany } from "./seed-demo-company.js";
import { seedDemoSampleFlow } from "./seed-demo-sample-flow.js";

// Hardcoded safety guard: this script must NEVER delete any tenant other than Demo Meats Pvt Ltd.
const ALLOWED_DEMO_TENANT_ID = "00000000-0000-4000-8000-00000000d300";

function assertDemoTenantGuard(tenantId: string) {
  if (tenantId !== ALLOWED_DEMO_TENANT_ID || DEMO_TENANT_ID !== ALLOWED_DEMO_TENANT_ID) {
    throw new Error(`REFUSED: reset-demo-company only permits tenant ${ALLOWED_DEMO_TENANT_ID}, got ${tenantId}`);
  }
}

async function snapshotOtherTenantCounts(): Promise<Record<string, number>> {
  const { rows } = await pool.query(
    `SELECT t.id, t.name,
            (SELECT count(*)::int FROM public.production_orders po WHERE po.tenant_id = t.id) AS orders,
            (SELECT count(*)::int FROM public.users u WHERE u.tenant_id = t.id) AS users,
            (SELECT count(*)::int FROM public.assets a WHERE a.tenant_id = t.id) AS assets,
            (SELECT count(*)::int FROM public.skus s WHERE s.tenant_id = t.id) AS skus
       FROM public.tenants t
      WHERE t.id <> $1::uuid
      ORDER BY t.name`,
    [ALLOWED_DEMO_TENANT_ID]
  );
  const out: Record<string, number> = {};
  for (const r of rows) {
    out[`${r.name} (${r.id}):orders`] = r.orders;
    out[`${r.name} (${r.id}):users`] = r.users;
    out[`${r.name} (${r.id}):assets`] = r.assets;
    out[`${r.name} (${r.id}):skus`] = r.skus;
  }
  return out;
}

async function tableExists(client: any, tableName: string): Promise<boolean> {
  const r = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1 LIMIT 1`,
    [tableName]
  );
  return r.rows.length > 0;
}

async function hasColumn(client: any, tableName: string, columnName: string): Promise<boolean> {
  const r = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2 LIMIT 1`,
    [tableName, columnName]
  );
  return r.rows.length > 0;
}

type ResetOptions = {
  /** true/false forces the sample flow on/off; undefined = on, except on a *_test database. */
  sampleFlow?: boolean;
};

async function shouldSeedSampleFlow(option: boolean | undefined): Promise<boolean> {
  if (option !== undefined) return option;
  // Test databases get the bare seed: the test suites insert their own BAT-DM-* batches
  // (batch_number is globally unique) and assert on exact demo stock levels.
  const { rows } = await pool.query(`SELECT current_database() AS db`);
  return !String(rows[0]?.db || "").endsWith("_test");
}

async function resetDemoTenant(targetTenantId: string = ALLOWED_DEMO_TENANT_ID, options: ResetOptions = {}) {
  assertDemoTenantGuard(targetTenantId);

  const beforeOther = await snapshotOtherTenantCounts();
  const deletedCounts: Record<string, number> = {};

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const del = async (label: string, sqlText: string, params: any[]) => {
      const res = await client.query(sqlText, params);
      deletedCounts[label] = res.rowCount ?? 0;
    };

    const delByTenant = async (table: string) => {
      if (!(await tableExists(client, table))) return;
      if (!(await hasColumn(client, table, "tenant_id"))) return;
      await del(table, `DELETE FROM public.${table} WHERE tenant_id = $1::uuid`, [ALLOWED_DEMO_TENANT_ID]);
    };

    // 1. Child tables without tenant_id (delete via parent IDs first)
    if (await tableExists(client, "routing_steps")) {
      await del(
        "routing_steps",
        `DELETE FROM public.routing_steps WHERE routing_id IN (SELECT id FROM public.routings WHERE tenant_id = $1::uuid)`,
        [ALLOWED_DEMO_TENANT_ID]
      );
    }
    if (await tableExists(client, "bom_items")) {
      await del(
        "bom_items",
        `DELETE FROM public.bom_items WHERE bom_id IN (SELECT id FROM public.boms WHERE tenant_id = $1::uuid)`,
        [ALLOWED_DEMO_TENANT_ID]
      );
    }
    if (await tableExists(client, "spare_consumption")) {
      await del(
        "spare_consumption",
        `DELETE FROM public.spare_consumption
          WHERE spare_part_id IN (SELECT id FROM public.spare_parts WHERE tenant_id = $1::uuid)
             OR work_order_id IN (SELECT id FROM public.work_orders WHERE tenant_id = $1::uuid)
             OR asset_id IN (SELECT id FROM public.assets WHERE tenant_id = $1::uuid)`,
        [ALLOWED_DEMO_TENANT_ID]
      );
    }
    if (await tableExists(client, "user_roles")) {
      const userCol = (await hasColumn(client, "user_roles", "userId"))
        ? `"userId"`
        : (await hasColumn(client, "user_roles", "user_id"))
        ? "user_id"
        : null;
      if (userCol) {
        await del(
          "user_roles",
          `DELETE FROM public.user_roles WHERE ${userCol} IN (SELECT id FROM public.users WHERE tenant_id = $1::uuid)`,
          [ALLOWED_DEMO_TENANT_ID]
        );
      }
    }

    // 2. Tenant-scoped tables in FK-safe child -> parent order.
    // Note: pm_exceptions is intentionally deleted BEFORE work_orders (pm_exceptions.work_order_id).
    const orderedTables = [
      "digital_signatures",
      "audit_logs",
      "notifications",
      "pm_exceptions",
      "pm_shift_handoffs",
      "pm_hb_logs",
      "pm_recovery_plans",
      "pm_schedule_versions",
      "qa_audit_trail",
      "qa_notifications",
      "qa_disposition_records",
      "qa_approved_releases",
      "qa_release_queue",
      "qa_releases",
      "ccp_check_revisions",
      "ccp_checks",
      "preop_checks",
      "product_checks",
      "process_checks",
      "quality_holds",
      "quality_investigations",
      "ncrs",
      "capa_records",
      "deviations",
      "batch_quality_reviews",
      "batch_quality_records",
      "batch_history",
      "allergen_audits",
      "line_readiness",
      "cleaning_verifications",
      "sanitation_cip_steps",
      "sanitation_cip_config",
      "inventory_transactions",
      "raw_material_consumptions",
      "raw_material_consumption",
      "raw_material_reservations",
      "raw_material_allocations",
      "goods_receipts",
      "shipment_orders",
      "finished_goods",
      "wms_receiving",
      "warehouse_locations",
      "inventory_lots",
      "location_bins",
      "warehouses",
      "batch_labour_records",
      "batch_equipment_usage_records",
      "batch_scrap_loss_records",
      "batch_yield_records",
      "batch_processing_times",
      "batch_steps",
      "processing_batch_steps",
      "recipe_executions",
      "batches",
      "downtime_logs",
      "shift_logs",
      "shift_approvals",
      "production_orders",
      "aps_schedules",
      "mrp_requirements",
      "purchase_requisitions",
      "promotion_campaigns",
      "service_risks",
      "forecasts",
      "customer_orders",
      "calibrations",
      "maintenance_reports",
      "work_orders",
      "pm_schedules",
      "spare_parts",
      "failure_codes",
      "assets",
      "line_targets",
      "quality_specs",
      "routings",
      "boms",
      "skus",
      "suppliers",
      "shifts",
      "production_lines",
      "work_centers",
      "staff",
      "departments",
      "companies",
      "plants",
      "users",
      "roles",
      "tenant_modules",
      "subscriptions",
    ];

    for (const t of orderedTables) {
      if (t === "audit_logs") {
        if ((await tableExists(client, "audit_logs")) && (await hasColumn(client, "audit_logs", "tenant_id"))) {
          // audit_logs has an immutability trigger (trg_audit_logs_immutable) and ON DELETE RESTRICT FKs.
          // Inside this single transaction, temporarily disable the trigger ONLY to clear the hardcoded
          // demo tenant's rows, then immediately re-enable it (PostgreSQL DDL is transactional).
          const trgCheck = await client.query(
            `SELECT 1 FROM pg_trigger t
               JOIN pg_class c ON c.oid = t.tgrelid
               JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relname = 'audit_logs'
                AND t.tgname = 'trg_audit_logs_immutable' AND NOT t.tgisinternal
              LIMIT 1`
          );
          const hasTrigger = trgCheck.rows.length > 0;
          if (hasTrigger) {
            await client.query(`ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable`);
          }
          try {
            await del("audit_logs", `DELETE FROM public.audit_logs WHERE tenant_id = $1::uuid`, [
              ALLOWED_DEMO_TENANT_ID,
            ]);
          } finally {
            if (hasTrigger) {
              await client.query(`ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable`);
            }
          }
        }
        continue;
      }
      if (t === "location_bins") {
        if (await tableExists(client, "location_bins")) {
          await del(
            "location_bins",
            `DELETE FROM public.location_bins WHERE warehouse_id IN (SELECT id FROM public.warehouses WHERE tenant_id = $1::uuid)`,
            [ALLOWED_DEMO_TENANT_ID]
          );
        }
        continue;
      }
      await delByTenant(t);
    }

    // Finally delete the demo tenant row itself
    await del("tenants", `DELETE FROM public.tenants WHERE id = $1::uuid`, [ALLOWED_DEMO_TENANT_ID]);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  console.log(`Deleted counts for "${DEMO_TENANT_NAME}" (${ALLOWED_DEMO_TENANT_ID}):`);
  for (const [table, count] of Object.entries(deletedCounts)) {
    if (count > 0) console.log(`  - ${table}: ${count}`);
  }

  // Re-seed demo tenant cleanly
  const seeded = await seedDemoCompany();
  console.log(`Re-seeded "${DEMO_TENANT_NAME}" (${seeded.tenantId}) successfully.`);

  if (await shouldSeedSampleFlow(options.sampleFlow)) {
    const flow = await seedDemoSampleFlow(seeded);
    if (flow.seeded) {
      console.log("Seeded demo sample flow: BAT-DM-077994 (released + shipped), BAT-DM-003428 (on QA hold), BAT-DM-003501 (awaiting QA sign-off).");
    }
  } else {
    console.log("Demo sample flow not seeded (test database or --no-sample-flow). Pass --with-sample-flow to force it.");
  }

  const afterOther = await snapshotOtherTenantCounts();
  console.log("Other tenant row counts before reset:", beforeOther);
  console.log("Other tenant row counts after  reset:", afterOther);
  const unchanged = JSON.stringify(beforeOther) === JSON.stringify(afterOther);
  if (!unchanged) {
    throw new Error("SAFETY CHECK FAILED: Non-demo tenant row counts changed!");
  }
  console.log("Safety check PASSED: non-demo tenant row counts are identical before/after.");
}

if (process.argv[1]?.endsWith("reset-demo-company.ts")) {
  const args = process.argv.slice(2);
  const argTenantId = args.find((a) => !a.startsWith("--")) || ALLOWED_DEMO_TENANT_ID;
  const sampleFlow = args.includes("--with-sample-flow") ? true : args.includes("--no-sample-flow") ? false : undefined;
  resetDemoTenant(argTenantId, { sampleFlow })
    .catch((err) => {
      console.error("Reset demo failed:", err.message || err);
      process.exit(1);
    })
    .finally(() => pool.end().catch(() => {}));
}
