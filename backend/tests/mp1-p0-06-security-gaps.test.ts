import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, roles, users, skus, auditLogs } from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";
import { adminService } from "../src/modules/admin/admin.service.js";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";

describe("MP-1 P0-06: Cross-Cutting Security Gaps (IDOR, Audit Immutability, Dock QA Bypass, Error Sanitization)", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantA = "";
  let tenantB = "";
  let plantA = "";
  let plantB = "";
  let skuA = "";
  let skuB = "";
  let adminAToken = "";
  let adminAId = "";

  beforeAll(async () => {
    app = await buildApp();

    const [tA] = await db
      .insert(tenants)
      .values({ name: `MP1 SecA ${suffix}`, slug: `mp1-seca-${suffix}`, code: `SECA-${suffix}`, status: "ACTIVE" })
      .returning();
    const [tB] = await db
      .insert(tenants)
      .values({ name: `MP1 SecB ${suffix}`, slug: `mp1-secb-${suffix}`, code: `SECB-${suffix}`, status: "ACTIVE" })
      .returning();
    tenantA = tA.id;
    tenantB = tB.id;

    const [pA] = await db.insert(plants).values({ tenantId: tenantA, code: `PA-${suffix}`, name: "Plant A", city: "Austin" }).returning();
    const [pB] = await db.insert(plants).values({ tenantId: tenantB, code: `PB-${suffix}`, name: "Plant B", city: "Denver" }).returning();
    plantA = pA.id;
    plantB = pB.id;

    const [sA] = await db.insert(skus).values({ tenantId: tenantA, skuCode: `SKU-A-${suffix}`, name: "Beef A", category: "RAW_MATERIAL", uom: "KG" }).returning();
    const [sB] = await db.insert(skus).values({ tenantId: tenantB, skuCode: `SKU-B-${suffix}`, name: "Beef B", category: "RAW_MATERIAL", uom: "KG" }).returning();
    skuA = sA.id;
    skuB = sB.id;

    const [rA] = await db.insert(roles).values({ tenantId: tenantA, name: "admin", code: "admin" }).returning();
    const [uA] = await db
      .insert(users)
      .values({
        tenantId: tenantA,
        plantId: plantA,
        roleId: rA.id,
        email: `admin.sec.${suffix}@a.test`,
        passwordHash: "not-used",
        firstName: "Admin",
        lastName: "SecA",
        status: "ACTIVE",
      })
      .returning();
    adminAId = uA.id;
    adminAToken = app.jwt.sign({
      userId: uA.id,
      tenantId: tenantA,
      plantId: plantA,
      role: "admin",
      email: uA.email,
    });
  }, 20000);

  afterAll(async () => {
    await pool.query("DELETE FROM public.goods_receipts WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.inventory_transactions WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.inventory_lots WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.purchase_orders WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.skus WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.users WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.roles WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.plants WHERE tenant_id IN ($1::uuid, $2::uuid)", [tenantA, tenantB]).catch(() => {});
    await pool.query("DELETE FROM public.tenants WHERE id IN ($1::uuid, $2::uuid) AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantA, tenantB]).catch(() => {});
    await app.close();
  });

  it("blocks modifying or deleting audit logs at service and HTTP layers (403) and tenant-scopes getActivityLogs", async () => {
    const [logB] = await db
      .insert(auditLogs)
      .values({
        tenantId: tenantB,
        action: "SECRET_TENANT_B_EVENT",
        entityType: "Tenant",
        entityId: tenantB,
      })
      .returning();

    // Service-level immutability
    await expect(adminService.updateActivityLog(tenantA, logB.id, { action: "TAMPERED" })).rejects.toMatchObject({ statusCode: 403 });
    await expect(adminService.updateAuditLog(tenantA, logB.id, { action: "TAMPERED" })).rejects.toMatchObject({ statusCode: 403 });
    await expect(adminService.deleteAuditLog(tenantA, logB.id)).rejects.toMatchObject({ statusCode: 403 });

    // HTTP-level immutability
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/admin/audit-logs/${logB.id}`,
      headers: { authorization: `Bearer ${adminAToken}` },
      payload: { action: "TAMPERED" },
    });
    expect(patchRes.statusCode).toBe(403);

    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/admin/audit-logs/${logB.id}`,
      headers: { authorization: `Bearer ${adminAToken}` },
    });
    expect(delRes.statusCode).toBe(403);

    // Tenant A getActivityLogs MUST NOT see Tenant B's audit log
    const logsA = await adminService.getActivityLogs(tenantA);
    expect(logsA.some((l: any) => l.entityId === tenantB || String(l.action || "").includes("SECRET"))).toBe(false);

    // Missing tenantId returns empty array (no unscoped fallback)
    expect(await adminService.getActivityLogs(undefined)).toEqual([]);
  });

  it("blocks cross-tenant SKU IDOR on PO receiving and prevents qaStatus='Released' dock bypass (R14)", async () => {
    const poNum = `PO-SEC-${suffix}`;
    await warehouseService.createPurchaseOrder(tenantA, {
      poNumber: poNum,
      supplierName: "Secure Supplier",
      items: [{ itemName: "Beef A", orderedQty: 50, unit: "KG", unitPrice: 8 }],
    });

    // 1. Cross-tenant SKU IDOR attempt (Tenant A passing Tenant B's skuB) -> 403 ForbiddenError
    await expect(
      warehouseService.receiveFromPurchaseOrder(tenantA, plantA, {
        poNumber: poNum,
        lineIndex: 0,
        skuId: skuB,
        receivingQuantity: 10,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    // 2. Caller attempts to bypass incoming QA by passing qaStatus: "Released" -> lot MUST still be QUARANTINED!
    const received: any = await warehouseService.receiveFromPurchaseOrder(tenantA, plantA, {
      poNumber: poNum,
      lineIndex: 0,
      skuId: skuA,
      receivingQuantity: 20,
      lotNumber: `LOT-SEC-QA-${suffix}`,
      qaStatus: "Released",
    });
    expect(received.lot?.status || received.lotStatus || received.status).toBe("QUARANTINED");
  });

  it("normalizes malformed UUID / PG errors to 400 and never leaks raw SQL or stack traces", async () => {
    const badRes = await app.inject({
      method: "PATCH",
      url: "/api/v1/documents/not-a-valid-uuid",
      headers: { authorization: `Bearer ${adminAToken}` },
      payload: { title: "Bad ID" },
    });
    expect(badRes.statusCode).toBe(400);
    const bodyText = badRes.body;
    expect(bodyText).not.toMatch(/select\s+|update\s+|invalid input syntax for type uuid/i);
  });
});
