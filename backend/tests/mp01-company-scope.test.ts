import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";
import { pool } from "../src/config/database.js";
import { FastifyInstance } from "fastify";
import { CORE_MODULES } from "../src/config/planModules.js";

const TENANT_DEMO = "00000000-0000-4000-8000-00000000e101";
const TENANT_QA = "00000000-0000-4000-8000-00000000e102";
const TENANT_EMPTY = "00000000-0000-4000-8000-00000000e103";

const COMP_DEMO = "00000000-0000-4000-8000-00000000c101";
const COMP_QA = "00000000-0000-4000-8000-00000000c102";
const COMP_LEGACY_NULL_1 = "00000000-0000-4000-8000-00000000c901";
const COMP_LEGACY_NULL_2 = "00000000-0000-4000-8000-00000000c902";

const PLANT_DEMO = "00000000-0000-4000-8000-00000000a101";
const PLANT_QA = "00000000-0000-4000-8000-00000000a102";
const PLANT_EMPTY = "00000000-0000-4000-8000-00000000a103";

const SKU_DEMO = "00000000-0000-4000-8000-00000000b101";
const SKU_QA = "00000000-0000-4000-8000-00000000b102";
const SKU_EMPTY = "00000000-0000-4000-8000-00000000b103";

const ROLE_PM_DEMO = "00000000-0000-4000-8000-00000000f101";
const ROLE_OP_DEMO = "00000000-0000-4000-8000-00000000f102";
const ROLE_ADMIN_DEMO = "00000000-0000-4000-8000-00000000f103";
const ROLE_PM_QA = "00000000-0000-4000-8000-00000000f104";
const ROLE_PM_EMPTY = "00000000-0000-4000-8000-00000000f105";

const USER_PM_DEMO = "00000000-0000-4000-8000-00000000d101";
const USER_OP_DEMO = "00000000-0000-4000-8000-00000000d102";
const USER_ADMIN_DEMO = "00000000-0000-4000-8000-00000000d103";
const USER_PM_QA = "00000000-0000-4000-8000-00000000d104";
const USER_PM_EMPTY = "00000000-0000-4000-8000-00000000d105";

describe("MP-01 (Bug 2): Company Scope & Tenant Data Isolation", () => {
  let app: FastifyInstance;
  let demoPmToken: string;
  let demoOpToken: string;
  let demoAdminToken: string;
  let qaPmToken: string;
  let emptyPmToken: string;
  let qaCreatedOrderId: string;
  let demoCreatedOrderId: string;

  beforeAll(async () => {
    // Hard safety guard: refuse to write unless connected to an isolated *_test database
    const dbCheck = await pool.query(`SELECT current_database() AS db_name`);
    const dbName = String(dbCheck.rows[0]?.db_name || "");
    if (!dbName.endsWith("_test")) {
      throw new Error(`Refusing to run MP-01 write tests against non-test database "${dbName}"`);
    }

    // Re-runnable: remove only this suite's own production orders from a previous run
    // (fixed order numbers would otherwise conflict with 409 on the second run).
    await pool.query(
      `DELETE FROM public.production_orders
        WHERE tenant_id IN ($1::uuid, $2::uuid, $3::uuid)
          AND order_number LIKE 'PO-MP01-%'`,
      [TENANT_DEMO, TENANT_QA, TENANT_EMPTY]
    );

    app = await buildApp();
    await app.ready();

    // Seed isolated test tenants, plants, companies (including NULL-tenant legacy companies), roles, users, permissions, and SKUs
    await pool.query(`
      INSERT INTO public.tenants (id, name, slug, status) VALUES
        ('${TENANT_DEMO}', 'Demo Meats Pvt Ltd', 'mp01-demo-meats', 'ACTIVE'),
        ('${TENANT_QA}', 'QA Manufacturing Co', 'mp01-qa-mfg', 'ACTIVE'),
        ('${TENANT_EMPTY}', 'Empty Org Corp', 'mp01-empty-org', 'ACTIVE')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.plans (id, name, modules) VALUES
        ('enterprise', 'Enterprise', '${JSON.stringify(CORE_MODULES)}'::jsonb)
      ON CONFLICT (id) DO NOTHING;
    `);

    for (const tid of [TENANT_DEMO, TENANT_QA, TENANT_EMPTY]) {
      await pool.query(`
        INSERT INTO public.subscriptions (tenant_id, plan_id, plan_name, billing_cycle, amount, status, current_period_start, current_period_end)
        SELECT '${tid}', 'enterprise', 'Enterprise', 'ANNUAL', '0.00', 'ACTIVE', NOW(), NOW() + interval '365 days'
        WHERE NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE tenant_id = '${tid}');
      `);
      for (const mod of CORE_MODULES) {
        await pool.query(`
          INSERT INTO public.tenant_modules (tenant_id, module_key, is_enabled)
          VALUES ('${tid}', '${mod}', true)
          ON CONFLICT DO NOTHING;
        `);
      }
    }

    await pool.query(`
      INSERT INTO public.companies (id, tenant_id, code, name, status) VALUES
        ('${COMP_DEMO}', '${TENANT_DEMO}', 'DM-CO-01', 'Demo Meats Pvt Ltd', 'Active'),
        ('${COMP_QA}', '${TENANT_QA}', 'QA-CO-01', 'QA Manufacturing Co', 'Active'),
        ('${COMP_LEGACY_NULL_1}', NULL, 'LEG-P2-01', 'P2 Co', 'Active'),
        ('${COMP_LEGACY_NULL_2}', NULL, 'LEG-QA-01', 'QA Manufacturing Co (Legacy)', 'Active')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.plants (id, tenant_id, code, name, city, timezone, is_active) VALUES
        ('${PLANT_DEMO}', '${TENANT_DEMO}', 'DM-PLT-01', 'Demo Processing Plant 1', 'Chicago', 'America/Chicago', true),
        ('${PLANT_QA}', '${TENANT_QA}', 'QA-PLT-01', 'QA Main Plant', 'Toronto', 'America/Toronto', true),
        ('${PLANT_EMPTY}', '${TENANT_EMPTY}', 'EM-PLT-01', 'Empty Org Plant', 'Austin', 'America/Chicago', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.skus (id, tenant_id, plant_id, sku_code, name, category, uom, is_active) VALUES
        ('${SKU_DEMO}', '${TENANT_DEMO}', '${PLANT_DEMO}', 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', 'FINISHED_GOODS', 'Packs', true),
        ('${SKU_QA}', '${TENANT_QA}', '${PLANT_QA}', 'QA-FG-01', 'QA Test Product', 'FINISHED_GOODS', 'Packs', true),
        ('${SKU_EMPTY}', '${TENANT_EMPTY}', '${PLANT_EMPTY}', 'EM-FG-01', 'Empty Org Product', 'FINISHED_GOODS', 'Packs', true)
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.roles (id, tenant_id, code, name) VALUES
        ('${ROLE_PM_DEMO}', '${TENANT_DEMO}', 'plant_manager', 'Plant Manager'),
        ('${ROLE_OP_DEMO}', '${TENANT_DEMO}', 'operator', 'Line Operator'),
        ('${ROLE_ADMIN_DEMO}', '${TENANT_DEMO}', 'admin', 'Company Admin'),
        ('${ROLE_PM_QA}', '${TENANT_QA}', 'plant_manager', 'Plant Manager'),
        ('${ROLE_PM_EMPTY}', '${TENANT_EMPTY}', 'plant_manager', 'Plant Manager')
      ON CONFLICT (id) DO NOTHING;
    `);

    // Grant production permissions to Plant Manager roles
    for (const action of ["view", "create", "edit", "delete"]) {
      const code = `production.${action}`;
      const permRes = await pool.query(`
        INSERT INTO public.permissions (code, module, action, description)
        VALUES ($1, 'production', $2, $3)
        ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description
        RETURNING id;
      `, [code, action, code]);
      const permId = permRes.rows[0].id;
      for (const roleId of [ROLE_PM_DEMO, ROLE_PM_QA, ROLE_PM_EMPTY]) {
        await pool.query(`
          INSERT INTO public.role_permissions (role_id, permission_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING;
        `, [roleId, permId]);
      }
    }

    await pool.query(`
      INSERT INTO public.users (id, tenant_id, plant_id, role_id, email, password_hash, first_name, last_name, status) VALUES
        ('${USER_PM_DEMO}', '${TENANT_DEMO}', '${PLANT_DEMO}', '${ROLE_PM_DEMO}', 'mp01-pm@demomeats.local', 'hash', 'Demo', 'PlantManager', 'ACTIVE'),
        ('${USER_OP_DEMO}', '${TENANT_DEMO}', '${PLANT_DEMO}', '${ROLE_OP_DEMO}', 'mp01-op@demomeats.local', 'hash', 'Demo', 'Operator', 'ACTIVE'),
        ('${USER_ADMIN_DEMO}', '${TENANT_DEMO}', '${PLANT_DEMO}', '${ROLE_ADMIN_DEMO}', 'mp01-admin@demomeats.local', 'hash', 'Demo', 'Admin', 'ACTIVE'),
        ('${USER_PM_QA}', '${TENANT_QA}', '${PLANT_QA}', '${ROLE_PM_QA}', 'mp01-pm@qamfg.local', 'hash', 'QA', 'PlantManager', 'ACTIVE'),
        ('${USER_PM_EMPTY}', '${TENANT_EMPTY}', '${PLANT_EMPTY}', '${ROLE_PM_EMPTY}', 'mp01-pm@emptyorg.local', 'hash', 'Empty', 'PlantManager', 'ACTIVE')
      ON CONFLICT (id) DO NOTHING;
    `);

    await pool.query(`
      INSERT INTO public.user_roles ("userId", "roleId") VALUES
        ('${USER_PM_DEMO}', '${ROLE_PM_DEMO}'),
        ('${USER_OP_DEMO}', '${ROLE_OP_DEMO}'),
        ('${USER_ADMIN_DEMO}', '${ROLE_ADMIN_DEMO}'),
        ('${USER_PM_QA}', '${ROLE_PM_QA}'),
        ('${USER_PM_EMPTY}', '${ROLE_PM_EMPTY}')
      ON CONFLICT DO NOTHING;
    `);

    demoPmToken = app.jwt.sign({ userId: USER_PM_DEMO, tenantId: TENANT_DEMO, plantId: PLANT_DEMO, role: "plant_manager" });
    demoOpToken = app.jwt.sign({ userId: USER_OP_DEMO, tenantId: TENANT_DEMO, plantId: PLANT_DEMO, role: "operator" });
    demoAdminToken = app.jwt.sign({ userId: USER_ADMIN_DEMO, tenantId: TENANT_DEMO, plantId: PLANT_DEMO, role: "admin" });
    qaPmToken = app.jwt.sign({ userId: USER_PM_QA, tenantId: TENANT_QA, plantId: PLANT_QA, role: "plant_manager" });
    emptyPmToken = app.jwt.sign({ userId: USER_PM_EMPTY, tenantId: TENANT_EMPTY, plantId: PLANT_EMPTY, role: "plant_manager" });
  });

  afterAll(async () => {
    await app.close();
  });

  describe("Scenario A — Demo Meats Plant Manager", () => {
    it("returns ONLY Demo Meats in company dropdown (excludes QA Manufacturing Co & NULL-tenant legacy companies)", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/v1/master-data/companies",
        headers: { authorization: `Bearer ${demoPmToken}` },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.data).toHaveLength(1);
      expect(body.data[0].id).toBe(COMP_DEMO);
      expect(body.data[0].name).toBe("Demo Meats Pvt Ltd");
    });

    it("defaults New Production Order companyId to Demo Meats when omitted and persists correctly", async () => {
      const start = new Date(Date.now() + 3600_000).toISOString();
      const end = new Date(Date.now() + 7200_000).toISOString();

      const res = await app.inject({
        method: "POST",
        url: "/api/v1/production/orders",
        headers: { authorization: `Bearer ${demoPmToken}` },
        payload: {
          orderNumber: "PO-MP01-DEMO-01",
          orderType: "PACKAGING",
          plantId: PLANT_DEMO,
          skuId: SKU_DEMO,
          targetQuantity: 100,
          uom: "Packs",
          plannedStart: start,
          plannedEnd: end,
        },
      });

      expect(res.statusCode).toBe(201);
      const order = res.json().data;
      demoCreatedOrderId = order.id;
      expect(order.companyId).toBe(COMP_DEMO);
      expect(order.companyName).toBe("Demo Meats Pvt Ltd");
      expect(order.tenantId).toBe(TENANT_DEMO);
    });
  });

  describe("Scenario B — QA Manufacturing Co", () => {
    it("returns ONLY QA Manufacturing Co and creates orders scoped to QA Manufacturing Co (zero Demo Meats exposure)", async () => {
      const listRes = await app.inject({
        method: "GET",
        url: "/api/v1/master-data/companies",
        headers: { authorization: `Bearer ${qaPmToken}` },
      });
      expect(listRes.statusCode).toBe(200);
      const companies = listRes.json().data;
      expect(companies).toHaveLength(1);
      expect(companies[0].id).toBe(COMP_QA);
      expect(companies[0].name).toBe("QA Manufacturing Co");

      const start = new Date(Date.now() + 3600_000).toISOString();
      const end = new Date(Date.now() + 7200_000).toISOString();
      const createRes = await app.inject({
        method: "POST",
        url: "/api/v1/production/orders",
        headers: { authorization: `Bearer ${qaPmToken}` },
        payload: {
          orderNumber: "PO-MP01-QA-01",
          orderType: "PACKAGING",
          plantId: PLANT_QA,
          skuId: SKU_QA,
          targetQuantity: 50,
          uom: "Packs",
          plannedStart: start,
          plannedEnd: end,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const order = createRes.json().data;
      qaCreatedOrderId = order.id;
      expect(order.companyId).toBe(COMP_QA);
      expect(order.companyName).toBe("QA Manufacturing Co");
    });
  });

  describe("Scenario C — Unauthorized Company ID, IDOR & Role Authorization", () => {
    it("rejects direct GET /master-data/companies/:id for another tenant's company and NULL-tenant legacy companies with 403", async () => {
      const resOther = await app.inject({
        method: "GET",
        url: `/api/v1/master-data/companies/${COMP_QA}`,
        headers: { authorization: `Bearer ${demoPmToken}` },
      });
      expect(resOther.statusCode).toBe(403);
      expect(JSON.stringify(resOther.json())).not.toContain("QA Manufacturing Co");

      const resLegacy = await app.inject({
        method: "GET",
        url: `/api/v1/master-data/companies/${COMP_LEGACY_NULL_1}`,
        headers: { authorization: `Bearer ${demoPmToken}` },
      });
      expect(resLegacy.statusCode).toBe(403);
      expect(JSON.stringify(resLegacy.json())).not.toContain("P2 Co");
    });

    it("rejects POST /production/orders with another tenant's companyId or NULL-tenant companyId with 403", async () => {
      const start = new Date(Date.now() + 3600_000).toISOString();
      const end = new Date(Date.now() + 7200_000).toISOString();

      for (const forbiddenCompId of [COMP_QA, COMP_LEGACY_NULL_1, COMP_LEGACY_NULL_2]) {
        const res = await app.inject({
          method: "POST",
          url: "/api/v1/production/orders",
          headers: { authorization: `Bearer ${demoPmToken}` },
          payload: {
            orderNumber: `PO-MP01-FORBID-${forbiddenCompId.slice(-4)}`,
            orderType: "PACKAGING",
            companyId: forbiddenCompId,
            plantId: PLANT_DEMO,
            skuId: SKU_DEMO,
            targetQuantity: 25,
            uom: "Packs",
            plannedStart: start,
            plannedEnd: end,
          },
        });
        expect(res.statusCode).toBe(403);
      }
    });

    it("rejects GET /production/orders?companyId=<unauthorized> with 403 and blocks cross-tenant GET /production/orders/:id with 404", async () => {
      const filterRes = await app.inject({
        method: "GET",
        url: `/api/v1/production/orders?companyId=${COMP_QA}`,
        headers: { authorization: `Bearer ${demoPmToken}` },
      });
      expect(filterRes.statusCode).toBe(403);

      const idorRes = await app.inject({
        method: "GET",
        url: `/api/v1/production/orders/${qaCreatedOrderId}`,
        headers: { authorization: `Bearer ${demoPmToken}` },
      });
      expect(idorRes.statusCode).toBe(404);
      expect(JSON.stringify(idorRes.json())).not.toContain("PO-MP01-QA-01");
    });

    it("rejects PUT /production/orders/:id reassigning companyId to another tenant's company with 403", async () => {
      const res = await app.inject({
        method: "PUT",
        url: `/api/v1/production/orders/${demoCreatedOrderId}`,
        headers: { authorization: `Bearer ${demoPmToken}` },
        payload: { companyId: COMP_QA },
      });
      expect(res.statusCode).toBe(403);
    });

    it("rejects cross-tenant PUT/DELETE /master-data/companies/:id even for tenant admin (403) and blocks operator from creating orders (403)", async () => {
      const putRes = await app.inject({
        method: "PUT",
        url: `/api/v1/master-data/companies/${COMP_QA}`,
        headers: { authorization: `Bearer ${demoAdminToken}` },
        payload: { name: "Hijacked Co" },
      });
      expect(putRes.statusCode).toBe(403);

      const delRes = await app.inject({
        method: "DELETE",
        url: `/api/v1/master-data/companies/${COMP_LEGACY_NULL_1}`,
        headers: { authorization: `Bearer ${demoAdminToken}` },
      });
      expect(delRes.statusCode).toBe(403);

      const opRes = await app.inject({
        method: "POST",
        url: "/api/v1/production/orders",
        headers: { authorization: `Bearer ${demoOpToken}` },
        payload: {
          orderNumber: "PO-MP01-OP-DENIED",
          orderType: "PACKAGING",
          plantId: PLANT_DEMO,
          skuId: SKU_DEMO,
          targetQuantity: 10,
          uom: "Packs",
          plannedStart: new Date(Date.now() + 3600_000).toISOString(),
          plannedEnd: new Date(Date.now() + 7200_000).toISOString(),
        },
      });
      expect(opRes.statusCode).toBe(403);
    });
  });

  describe("Scenario D — Empty / Missing Company Assignment & Legacy Preservation", () => {
    it("returns empty company list [] for a tenant with no assigned companies and never falls back to another company", async () => {
      const listRes = await app.inject({
        method: "GET",
        url: "/api/v1/master-data/companies",
        headers: { authorization: `Bearer ${emptyPmToken}` },
      });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json().data).toEqual([]);

      const start = new Date(Date.now() + 3600_000).toISOString();
      const end = new Date(Date.now() + 7200_000).toISOString();
      const createRes = await app.inject({
        method: "POST",
        url: "/api/v1/production/orders",
        headers: { authorization: `Bearer ${emptyPmToken}` },
        payload: {
          orderNumber: "PO-MP01-EMPTY-01",
          orderType: "PACKAGING",
          plantId: PLANT_EMPTY,
          skuId: SKU_EMPTY,
          targetQuantity: 10,
          uom: "Packs",
          plannedStart: start,
          plannedEnd: end,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const order = createRes.json().data;
      expect(order.companyId).toBeNull();
      expect(order.companyName).toBe("Empty Org Corp");
      expect(order.companyName).not.toContain("Demo Meats");
      expect(order.companyName).not.toContain("QA Manufacturing");
    });

    it("preserves legacy NULL-tenant company rows intact in the database without deletion or reassignment", async () => {
      const res = await pool.query(
        `SELECT id, tenant_id, name FROM public.companies WHERE id IN ($1, $2) ORDER BY id`,
        [COMP_LEGACY_NULL_1, COMP_LEGACY_NULL_2]
      );
      expect(res.rows).toHaveLength(2);
      expect(res.rows[0].tenant_id).toBeNull();
      expect(res.rows[1].tenant_id).toBeNull();
    });
  });
});
