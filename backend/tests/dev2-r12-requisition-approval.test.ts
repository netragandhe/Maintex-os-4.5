import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  roles,
  users,
  skus,
  purchaseRequisitions,
} from "../src/db/schema/index.js";
import { eq, and } from "drizzle-orm";

describe("DEV 2 — R12 Purchase Requisition Approval & PO Conversion", () => {
  let app: any;
  let tenantId: string;
  let plantId: string;
  let skuId: string;
  let plannerId: string;
  let plannerToken: string;
  let approverId: string;
  let approverToken: string;
  let operatorToken: string;
  const suffix = randomUUID().slice(0, 6).toUpperCase();

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const [t] = await db
      .insert(tenants)
      .values({
        name: `R12 Test Co ${suffix}`,
        slug: `r12-${suffix.toLowerCase()}`,
        code: `R12-${suffix}`,
        status: "ACTIVE",
        plan: "MaintenX OS Complete",
      })
      .returning();
    tenantId = t.id;

    const [p] = await db
      .insert(plants)
      .values({ tenantId, name: "R12 Main Plant", code: `PLT-R12-${suffix}`, city: "Test City", status: "ACTIVE" })
      .returning();
    plantId = p.id;

    const [s] = await db
      .insert(skus)
      .values({
        tenantId,
        skuCode: `PKG-R12-${suffix}`,
        name: "R12 Carton",
        category: "PACKAGING",
        uom: "Units",
        standardCost: "1.50",
      })
      .returning();
    skuId = s.id;

    const makeUser = async (code: string, tag: string) => {
      let [r] = await db.select().from(roles).where(and(eq(roles.tenantId, tenantId), eq(roles.code, code)));
      if (!r) [r] = await db.insert(roles).values({ tenantId, name: code, code }).returning();
      const [u] = await db
        .insert(users)
        .values({
          tenantId,
          plantId,
          roleId: r.id,
          email: `${tag}-${suffix}@r12.test`,
          passwordHash: "$2b$10$dummyhashfortestingonly12345678901234567890123456",
          firstName: tag,
          lastName: "R12",
          isActive: true,
        })
        .returning();
      return { id: u.id, token: app.jwt.sign({ userId: u.id, tenantId, plantId, role: code, email: u.email }) };
    };

    const pl = await makeUser("planner", "planner");
    const wh = await makeUser("warehouse", "warehouse");
    const op = await makeUser("operator", "operator");
    plannerId = pl.id;
    plannerToken = pl.token;
    approverId = wh.id;
    approverToken = wh.token;
    operatorToken = op.token;
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.purchase_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.purchase_requisitions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("blocks self-approval, blocks unapproved PO conversion, requires real supplier & price, prevents duplicate PO (409), and supports rejection", async () => {
    // 1. Create PR -> PENDING_APPROVAL with createdBy = plannerId
    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/planning/mrp/requisitions",
      headers: { authorization: `Bearer ${plannerToken}` },
      payload: {
        skuId,
        quantity: 30,
        uom: "Units",
        vendorName: "Midwest Box Co",
        priority: "HIGH",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdPr = JSON.parse(createRes.body).data;
    expect(createdPr.status).toBe("PENDING_APPROVAL");
    expect(createdPr.createdBy).toBe(plannerId);

    // 2. Role guard: operator cannot approve PR
    const opApproveRes = await app.inject({
      method: "POST",
      url: `/api/v1/planning/mrp/requisitions/${createdPr.id}/approve`,
      headers: { authorization: `Bearer ${operatorToken}` },
    });
    expect(opApproveRes.statusCode).toBe(403);

    // 3. Self-approval blocked
    const selfApproveRes = await app.inject({
      method: "POST",
      url: `/api/v1/planning/mrp/requisitions/${createdPr.id}/approve`,
      headers: { authorization: `Bearer ${plannerToken}` },
    });
    expect(selfApproveRes.statusCode).toBe(403);

    // 4. Unapproved conversion blocked
    const unapprovedConvRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${createdPr.id}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { supplierName: "Midwest Box Co", unitPrice: 1.5 },
    });
    expect(unapprovedConvRes.statusCode).toBe(422);

    // 5. Different authorized user approves PR -> audit_logs row written
    const approveRes = await app.inject({
      method: "POST",
      url: `/api/v1/planning/mrp/requisitions/${createdPr.id}/approve`,
      headers: { authorization: `Bearer ${approverToken}` },
    });
    expect(approveRes.statusCode).toBe(200);
    const approvedPr = JSON.parse(approveRes.body).data;
    expect(approvedPr.status).toBe("APPROVED");
    expect(approvedPr.approvedBy).toBe(approverId);

    // 6. Missing real supplier or zero price rejected
    const badPriceRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${createdPr.id}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { supplierName: "Midwest Box Co", unitPrice: 0 },
    });
    expect(badPriceRes.statusCode).toBe(400);

    const badSupplierRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${createdPr.id}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { supplierName: "Approved Supplier", unitPrice: 1.5 },
    });
    expect(badSupplierRes.statusCode).toBe(400);

    // 7. Valid conversion succeeds (201)
    const poRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${createdPr.id}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { supplierName: "Midwest Box Co", unitPrice: 1.5 },
    });
    expect(poRes.statusCode).toBe(201);
    const poData = JSON.parse(poRes.body).data;
    expect(poData.totalAmountUSD).toBe(45);

    // 8. Second conversion blocked with 409 Conflict
    const dupPoRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${createdPr.id}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { supplierName: "Midwest Box Co", unitPrice: 1.5 },
    });
    expect(dupPoRes.statusCode).toBe(409);

    // 9. Reject flow blocks approval & conversion
    const [pr2] = await db
      .insert(purchaseRequisitions)
      .values({
        tenantId,
        plantId,
        reqNumber: `PR-REJ-${suffix}`,
        skuId,
        quantity: "10",
        uom: "Units",
        status: "PENDING_APPROVAL",
        createdBy: plannerId,
      })
      .returning();

    const rejRes = await app.inject({
      method: "POST",
      url: `/api/v1/planning/mrp/requisitions/${pr2.id}/reject`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { reason: "Over budget" },
    });
    expect(rejRes.statusCode).toBe(200);
    expect(JSON.parse(rejRes.body).data.status).toBe("REJECTED");

    const convRejRes = await app.inject({
      method: "POST",
      url: `/api/v1/warehouse/purchase-orders/from-requisition/${pr2.id}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { supplierName: "Midwest Box Co", unitPrice: 1.5 },
    });
    expect(convRejRes.statusCode).toBe(422);
  }, 30000);
});
