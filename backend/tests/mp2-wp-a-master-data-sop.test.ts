import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, roles, users, subscriptions, skus, boms, bomItems } from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";
import { productionService } from "../src/modules/production/production.service.js";

describe("MP-2 WP-A: Master Data Approval History (R05), BOM Snapshots (R06), SOP Lifecycle (R07)", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const suffix = crypto.randomUUID().slice(0, 8);
  let tenantId = "";
  let plantId = "";
  let adminToken = "";
  let qaToken = "";
  let supervisorToken = "";
  let adminUserId = "";

  beforeAll(async () => {
    app = await buildApp();

    const [t] = await db
      .insert(tenants)
      .values({ name: `MP2 WPA Co ${suffix}`, slug: `mp2-wpa-${suffix}`, code: `WPA-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
      .returning();
    tenantId = t.id;

    await db.insert(subscriptions).values({
      tenantId,
      planId: "enterprise",
      planName: "MaintenX OS Complete",
      amount: 0,
      status: "ACTIVE",
      currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
    });

    const [p] = await db
      .insert(plants)
      .values({ tenantId, code: `PLT-WPA-${suffix}`, name: "WPA Plant", city: "Chicago", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const makeRoleUser = async (roleCode: string) => {
      const [r] = await db.insert(roles).values({ tenantId, name: roleCode, code: roleCode }).returning();
      const [u] = await db
        .insert(users)
        .values({
          tenantId,
          plantId,
          roleId: r.id,
          email: `${roleCode}.wpa.${suffix}@test.local`,
          passwordHash: "not-used",
          firstName: roleCode,
          lastName: "User",
          status: "ACTIVE",
        })
        .returning();
      return {
        userId: u.id,
        token: app.jwt.sign({ userId: u.id, tenantId, plantId, role: roleCode, email: u.email }),
      };
    };

    const adm = await makeRoleUser("admin");
    adminToken = adm.token;
    adminUserId = adm.userId;
    qaToken = (await makeRoleUser("quality")).token;
    supervisorToken = (await makeRoleUser("supervisor")).token;
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.documents WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.bom_items WHERE bom_id IN (SELECT id FROM public.boms WHERE tenant_id = $1::uuid)", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.boms WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("R05: Records immutable change & approval history (actor, role, old/new values, reason) on SKU create & update", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/master-data/skus",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        skuCode: `SKU-R05-${suffix}`,
        name: "Original Jerky Pack",
        category: "FINISHED_GOOD",
        uom: "Packs",
        shelfLifeDays: 30,
        reason: "New product introduction",
      },
    });
    expect([200, 201]).toContain(createRes.statusCode);
    const createdSkuId = createRes.json()?.data?.id;
    expect(createdSkuId).toBeTruthy();

    const updateRes = await app.inject({
      method: "PUT",
      url: `/api/v1/master-data/skus/${createdSkuId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: "Revised Jerky Pack 250g",
        reason: "Label weight clarification",
        approvalStatus: "APPROVED",
      },
    });
    expect(updateRes.statusCode).toBe(200);

    const histRes = await app.inject({
      method: "GET",
      url: `/api/v1/master-data/audit-history?entityType=SKU&entityId=${createdSkuId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(histRes.statusCode).toBe(200);
    const logs = histRes.json()?.data || [];
    const updateEntry = logs.find((l: any) => l.action === "MASTER_DATA_SKU_UPDATE");
    expect(updateEntry).toBeTruthy();
    expect(updateEntry.oldValues?.name).toBe("Original Jerky Pack");
    expect(updateEntry.newValues?.reason).toBe("Label weight clarification");
    expect(updateEntry.newValues?.approvalStatus).toBe("APPROVED");
    expect(updateEntry.newValues?.actorRole).toBe("admin");
  });

  it("R06: Captures immutable BOM snapshot (with g->kg conversion) on production order so later BOM edits never mutate historical order", async () => {
    const [fg] = await db
      .insert(skus)
      .values({ tenantId, skuCode: `FG-R06-${suffix}`, name: "Beef Strip 250g", category: "FINISHED_GOOD", uom: "Packs" })
      .returning();
    const [rm] = await db
      .insert(skus)
      .values({ tenantId, skuCode: `RM-R06-${suffix}`, name: "Spice Mix", category: "RAW_MATERIAL", uom: "g" })
      .returning();

    const [bom] = await db
      .insert(boms)
      .values({
        tenantId,
        skuId: fg.id,
        bomNumber: `BOM-R06-${suffix}`,
        name: "Strip Recipe v1",
        version: "v1.0",
        batchSize: "100",
        batchUom: "Packs",
        yieldPercent: "98.00",
        approvalStatus: "Approved",
      })
      .returning();

    await db.insert(bomItems).values({
      bomId: bom.id,
      componentSkuId: rm.id,
      quantity: "500", // 500 g = 0.5 kg
      uom: "g",
      scrapPercentage: "2.00",
      sequence: 1,
    });

    const order: any = await productionService.createOrder(
      tenantId,
      plantId,
      {
        skuId: fg.id,
        bomId: bom.id,
        orderNumber: `PO-R06-${suffix}`,
        orderType: "PROCESSING",
        quantity: 100,
        uom: "Packs",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      },
      adminUserId
    );
    expect(order.bomSnapshot).toBeTruthy();
    expect(order.bomSnapshot.version).toBe("v1.0");
    expect(order.bomSnapshot.items[0].quantity).toBe(500);
    expect(order.bomSnapshot.items[0].quantityKg).toBe(0.5);

    // Mutate live BOM item to 900g -> historical order snapshot MUST remain 500g (0.5kg)!
    await db.update(bomItems).set({ quantity: "900" }).where(eq(bomItems.bomId, bom.id));
    const reloaded: any = await productionService.getOrderById(tenantId, order.id);
    expect(reloaded.bomSnapshot.items[0].quantity).toBe(500);
    expect(reloaded.bomSnapshot.items[0].quantityKg).toBe(0.5);
  });

  it("R07: Enforces SOP DRAFT->REVIEW->PUBLISHED->SUPERSEDED lifecycle, blocks overwriting published copies, and pins revision on orders", async () => {
    const docCode = `SOP-R07-${suffix}`;

    // 1. Create Draft v1.0
    const d1Res = await app.inject({
      method: "POST",
      url: "/api/v1/documents",
      headers: { authorization: `Bearer ${supervisorToken}` },
      payload: { docCode, title: "Thermal Kill SOP", category: "SOP", content: "Cook to 75C" },
    });
    expect(d1Res.statusCode).toBe(201);
    const d1 = d1Res.json().data;
    expect(d1.status).toBe("DRAFT");
    expect(d1.revisionNumber).toBe(1);

    // 2. Submit for Review
    const revRes = await app.inject({
      method: "POST",
      url: `/api/v1/documents/${d1.id}/submit-review`,
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    expect(revRes.statusCode).toBe(200);
    expect(revRes.json().data.status).toBe("REVIEW");

    // 3. Supervisor CANNOT publish (403); QA CAN publish (200)
    const supPub = await app.inject({
      method: "POST",
      url: `/api/v1/documents/${d1.id}/publish`,
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    expect(supPub.statusCode).toBe(403);

    const qaPub = await app.inject({
      method: "POST",
      url: `/api/v1/documents/${d1.id}/publish`,
      headers: { authorization: `Bearer ${qaToken}` },
    });
    expect(qaPub.statusCode).toBe(200);
    expect(qaPub.json().data.status).toBe("PUBLISHED");

    // 4. Published document CANNOT be silently overwritten (409) or deleted (409)
    const overwriteRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/documents/${d1.id}`,
      headers: { authorization: `Bearer ${qaToken}` },
      payload: { title: "Tampered SOP" },
    });
    expect(overwriteRes.statusCode).toBe(409);

    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/documents/${d1.id}`,
      headers: { authorization: `Bearer ${qaToken}` },
    });
    expect(delRes.statusCode).toBe(409);

    // 5. Production order created now pins v1.0
    const [sku] = await db
      .insert(skus)
      .values({ tenantId, skuCode: `FG-R07-${suffix}`, name: "SOP Product", category: "FINISHED_GOOD", uom: "Packs" })
      .returning();
    const order1: any = await productionService.createOrder(
      tenantId,
      plantId,
      {
        skuId: sku.id,
        sopCode: docCode,
        orderNumber: `PO-R07-1-${suffix}`,
        orderType: "PROCESSING",
        quantity: 20,
        uom: "Packs",
        plannedStart: new Date(),
        plannedEnd: new Date(Date.now() + 3600000),
      },
      adminUserId
    );
    expect(order1.sopDocumentId).toBe(d1.id);
    expect(order1.sopVersion).toBe("v1.0");

    // 6. Create & publish revision v2.0 -> v1.0 becomes SUPERSEDED, order1 STILL pins v1.0!
    const d2DraftRes = await app.inject({
      method: "POST",
      url: `/api/v1/documents/${d1.id}/revise`,
      headers: { authorization: `Bearer ${qaToken}` },
      payload: { content: "Cook to 78C", changeReason: "Updated CCP limit" },
    });
    expect(d2DraftRes.statusCode).toBe(201);
    const d2 = d2DraftRes.json().data;
    expect(d2.revisionNumber).toBe(2);

    const d2Pub = await app.inject({
      method: "POST",
      url: `/api/v1/documents/${d2.id}/publish`,
      headers: { authorization: `Bearer ${qaToken}` },
    });
    expect(d2Pub.statusCode).toBe(200);

    const hist = await app.inject({
      method: "GET",
      url: `/api/v1/documents/${docCode}/history`,
      headers: { authorization: `Bearer ${qaToken}` },
    });
    expect(hist.statusCode).toBe(200);
    const revs = hist.json().data;
    expect(revs.length).toBe(2);
    expect(revs[0].version).toBe("v2.0");
    expect(revs[0].status).toBe("PUBLISHED");
    expect(revs[1].version).toBe("v1.0");
    expect(revs[1].status).toBe("SUPERSEDED");
    expect(revs[1].supersededBy).toBe(d2.id);

    const order1Reloaded: any = await productionService.getOrderById(tenantId, order1.id);
    expect(order1Reloaded.sopDocumentId).toBe(d1.id);
    expect(order1Reloaded.sopVersion).toBe("v1.0");
  });
});
