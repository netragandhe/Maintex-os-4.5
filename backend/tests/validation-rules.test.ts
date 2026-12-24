import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { db } from "../src/config/database.js";
import { tenants, plants, productionLines, users, skus, productionOrders, batches, inventoryLots, qualityHolds } from "../src/db/schema/index.js";
import { eq, sql } from "drizzle-orm";
import { masterDataService } from "../src/modules/master-data/masterData.service.js";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { ValidationError, NotFoundError } from "../src/shared/errors/AppError.js";
import { parsePositiveSpeed, isCountUnit, validateWholeNumberForCountUnit } from "../src/shared/utils/validationHelpers.js";
import {
  createCustomerOrderSchema,
  updateCustomerOrderSchema,
  createPromotionSchema,
  updatePromotionSchema,
  createPromotionCampaignSchema,
  createApsScheduleSchema,
  updateApsScheduleSchema,
  rescheduleApsScheduleSchema,
  createPurchaseRequisitionSchema,
  createShipmentSchema,
} from "../src/modules/planning/planning.schema.js";
import {
  createProductionOrderSchema,
  updateProductionOrderSchema,
  recordRawMaterialConsumptionSchema,
  recordScrapLossSchema,
} from "../src/modules/production/production.schema.js";
import { createLotSchema, createTransactionSchema } from "../src/modules/warehouse/warehouse.schema.js";
import { createWorkOrderSchema } from "../src/modules/maintenance/maintenance.schema.js";
import { createRoutingSchema, updateRoutingSchema } from "../src/modules/master-data/masterData.schema.js";
import { createQualityHoldSchema } from "../src/modules/quality/quality.schema.js";

const TENANT_ID = "00000000-0000-4000-8000-000000008801";
const PLANT_ID = "00000000-0000-4000-8000-000000008802";
const USER_ID = "00000000-0000-4000-8000-000000008803";
const SKU_ID = "00000000-0000-4000-8000-000000008804";
const PO_ID = "00000000-0000-4000-8000-000000008805";
const BATCH_ID = "00000000-0000-4000-8000-000000008806";
const LOT_ID = "00000000-0000-4000-8000-000000008807";
const LINE_CODE = "VAL-LINE-8801";
const LOT_NUM = "VAL-LOT-8801";
const BATCH_NUM = "VAL-BAT-8801";

describe("Validation Rules: speeds, dates, fractional count units, and quality holds", () => {
  beforeAll(async () => {
    await db.insert(tenants).values({
      id: TENANT_ID,
      name: "Validation Test Tenant",
      slug: "validation-test-tenant-8801",
      status: "ACTIVE",
    }).onConflictDoNothing();

    await db.insert(plants).values({
      id: PLANT_ID,
      tenantId: TENANT_ID,
      code: "VAL-PLT-8802",
      name: "Validation Test Plant",
      city: "Chicago",
    }).onConflictDoNothing();

    await db.insert(users).values({
      id: USER_ID,
      tenantId: TENANT_ID,
      email: "val-test-8803@example.test",
      passwordHash: "unused-hash",
      firstName: "Val",
      lastName: "Tester",
      status: "ACTIVE",
    }).onConflictDoNothing();

    await db.insert(skus).values({
      id: SKU_ID,
      tenantId: TENANT_ID,
      skuCode: "VAL-SKU-8804",
      name: "Validation Test SKU",
      category: "FINISHED_GOODS",
      uom: "Packs",
    }).onConflictDoNothing();

    await db.insert(productionOrders).values({
      id: PO_ID,
      tenantId: TENANT_ID,
      plantId: PLANT_ID,
      orderNumber: "VAL-PO-8805",
      skuId: SKU_ID,
      targetQuantity: "100",
      plannedStart: new Date("2026-09-01T08:00:00Z"),
      plannedEnd: new Date("2026-09-01T16:00:00Z"),
      uom: "Packs",
      status: "PLANNED",
    }).onConflictDoNothing();

    await db.insert(batches).values({
      id: BATCH_ID,
      tenantId: TENANT_ID,
      plantId: PLANT_ID,
      batchNumber: BATCH_NUM,
      productionOrderId: PO_ID,
      skuId: SKU_ID,
      targetVolume: "100",
      uom: "Packs",
      status: "IN_PROGRESS",
    }).onConflictDoNothing();

    await db.insert(inventoryLots).values({
      id: LOT_ID,
      tenantId: TENANT_ID,
      plantId: PLANT_ID,
      skuId: SKU_ID,
      lotNumber: LOT_NUM,
      lotType: "FINISHED_GOOD",
      initialQuantity: "100",
      currentQuantity: "100",
      uom: "Packs",
      status: "RELEASED",
    }).onConflictDoNothing();
  });

  afterAll(async () => {
    await db.delete(qualityHolds).where(eq(qualityHolds.tenantId, TENANT_ID));
    await db.delete(inventoryLots).where(eq(inventoryLots.tenantId, TENANT_ID));
    await db.delete(batches).where(eq(batches.tenantId, TENANT_ID));
    await db.delete(productionOrders).where(eq(productionOrders.tenantId, TENANT_ID));
    await db.execute(sql`DELETE FROM public.lines WHERE code = ${LINE_CODE}`);
    await db.delete(productionLines).where(eq(productionLines.tenantId, TENANT_ID));
    await db.delete(skus).where(eq(skus.tenantId, TENANT_ID));
    await db.delete(users).where(eq(users.tenantId, TENANT_ID));
    await db.delete(plants).where(eq(plants.tenantId, TENANT_ID));
    await db.delete(tenants).where(eq(tenants.id, TENANT_ID));
  });

  describe("1. Negative, zero, and non-numeric speed validation", () => {
    it("parsePositiveSpeed rejects negative, zero, and non-numeric strings", () => {
      expect(() => parsePositiveSpeed(-500, "Rated speed")).toThrow(ValidationError);
      expect(() => parsePositiveSpeed("-500", "Rated speed")).toThrow(ValidationError);
      expect(() => parsePositiveSpeed("-500 BPH", "Rated speed")).toThrow(ValidationError);
      expect(() => parsePositiveSpeed("0", "Rated speed")).toThrow(ValidationError);
      expect(() => parsePositiveSpeed("abc", "Rated speed")).toThrow(ValidationError);
      expect(parsePositiveSpeed("36,000 BPH", "Rated speed")).toBe(36000);
      expect(parsePositiveSpeed(500, "Rated speed")).toBe(500);
    });

    it("createLine rejects ratedSpeedBPH = -500 and ratedSpeed = '-500 BPH'", async () => {
      await expect(
        masterDataService.createLine(TENANT_ID, {
          name: "Neg BPH Line",
          lineCode: LINE_CODE,
          plantId: PLANT_ID,
          ratedSpeedBPH: -500,
        })
      ).rejects.toThrow(ValidationError);

      await expect(
        masterDataService.createLine(TENANT_ID, {
          name: "Neg Text Line",
          lineCode: LINE_CODE,
          plantId: PLANT_ID,
          ratedSpeed: "-500 BPH",
        })
      ).rejects.toThrow(ValidationError);

      await expect(
        masterDataService.createLine(TENANT_ID, {
          name: "Zero Speed Line",
          lineCode: LINE_CODE,
          plantId: PLANT_ID,
          ratedSpeed: "0",
        })
      ).rejects.toThrow(ValidationError);
    });

    it("updateLine rejects negative speed and accepts positive speed", async () => {
      const created = await masterDataService.createLine(TENANT_ID, {
        name: "Valid Line",
        lineCode: LINE_CODE,
        plantId: PLANT_ID,
        ratedSpeed: "12,000 BPH",
      });
      expect(created.ratedSpeedBPH).toBe(12000);

      await expect(
        masterDataService.updateLine(TENANT_ID, created.id, { ratedSpeed: "-500" })
      ).rejects.toThrow(ValidationError);

      await expect(
        masterDataService.updateLine(TENANT_ID, created.id, { ratedSpeedBPH: -100 })
      ).rejects.toThrow(ValidationError);
    });

    it("createLineTarget rejects negative stdRunRate and targetRate", async () => {
      await expect(
        masterDataService.createLineTarget(TENANT_ID, { stdRunRate: -100 })
      ).rejects.toThrow(ValidationError);

      await expect(
        masterDataService.createLineTarget(TENANT_ID, { targetRate: "-250 BPM" })
      ).rejects.toThrow(ValidationError);
    });

    it("createRoutingSchema rejects non-positive stdRunRateBph", () => {
      expect(createRoutingSchema.safeParse({ stdRunRateBph: -100 }).success).toBe(false);
      expect(createRoutingSchema.safeParse({ stdRunRateBph: 0 }).success).toBe(false);
      expect(createRoutingSchema.safeParse({ stdRunRateBph: 12000 }).success).toBe(true);
    });
  });

  describe("2. Reversed date validation across schemas", () => {
    it("rejects end before start on planning promotions and APS schedules", () => {
      expect(
        createPromotionSchema.safeParse({ startDate: "2026-09-10", endDate: "2026-09-05" }).success
      ).toBe(false);
      expect(
        updatePromotionSchema.safeParse({ startDate: "2026-09-10", endDate: "2026-09-05" }).success
      ).toBe(false);
      expect(
        createPromotionCampaignSchema.safeParse({
          name: "Fall Promo",
          skuId: SKU_ID,
          upliftPercent: 10,
          startDate: "2026-09-10",
          endDate: "2026-09-05",
        }).success
      ).toBe(false);
      expect(
        createApsScheduleSchema.safeParse({
          startTime: "2026-09-10T10:00:00Z",
          endTime: "2026-09-10T08:00:00Z",
        }).success
      ).toBe(false);
      expect(
        updateApsScheduleSchema.safeParse({
          startTime: "2026-09-10T10:00:00Z",
          endTime: "2026-09-10T08:00:00Z",
        }).success
      ).toBe(false);
      expect(
        rescheduleApsScheduleSchema.safeParse({
          startTime: "2026-09-10T10:00:00Z",
          endTime: "2026-09-10T08:00:00Z",
        }).success
      ).toBe(false);
      // Valid order passes
      expect(
        createApsScheduleSchema.safeParse({
          startTime: "2026-09-10T08:00:00Z",
          endTime: "2026-09-10T12:00:00Z",
        }).success
      ).toBe(true);
    });

    it("rejects end before start on production orders, routings, and maintenance work orders", () => {
      expect(
        createProductionOrderSchema.safeParse({
          orderNumber: "PO-REV-1",
          skuId: SKU_ID,
          orderType: "PACKAGING",
          quantity: 100,
          uom: "Packs",
          plannedStart: "2026-09-10T12:00:00Z",
          plannedEnd: "2026-09-10T08:00:00Z",
        }).success
      ).toBe(false);

      expect(
        updateProductionOrderSchema.safeParse({
          actualStart: "2026-09-10T12:00:00Z",
          actualEnd: "2026-09-10T08:00:00Z",
        }).success
      ).toBe(false);

      expect(
        createRoutingSchema.safeParse({
          effectiveFrom: "2026-10-01",
          effectiveTo: "2026-09-01",
        }).success
      ).toBe(false);

      expect(
        updateRoutingSchema.safeParse({
          effectiveFrom: "2026-10-01",
          effectiveTo: "2026-09-01",
        }).success
      ).toBe(false);

      expect(
        createWorkOrderSchema.safeParse({
          title: "Pump Repair",
          scheduledDate: "2026-09-15",
          dueDate: "2026-09-10",
        }).success
      ).toBe(false);

      expect(
        createWorkOrderSchema.safeParse({
          title: "Same-day Pump Repair",
          scheduledDate: "2026-09-15",
          dueDate: "2026-09-15",
        }).success
      ).toBe(true);
    });
  });

  describe("3. Fractional count-unit validation across planning, production, and warehouse schemas", () => {
    it("shared helper recognizes count units and rejects fractional values", () => {
      for (const u of ["Packs", "Units", "Cases", "Bottles", "Pallets", "Each", "pcs"]) {
        expect(isCountUnit(u)).toBe(true);
        expect(validateWholeNumberForCountUnit(12.5, u).valid).toBe(false);
        expect(validateWholeNumberForCountUnit(12, u).valid).toBe(true);
      }
      expect(isCountUnit("KG")).toBe(false);
      expect(validateWholeNumberForCountUnit(12.5, "KG").valid).toBe(true);
    });

    it("rejects 12.5 Packs in planning schemas and allows 12.5 KG", () => {
      expect(
        createCustomerOrderSchema.safeParse({
          customer: "Acme",
          skuId: SKU_ID,
          quantity: 12.5,
          uom: "Packs",
        }).success
      ).toBe(false);

      expect(
        createCustomerOrderSchema.safeParse({
          customer: "Acme",
          skuId: SKU_ID,
          quantity: 12,
          uom: "Packs",
        }).success
      ).toBe(true);

      expect(
        createCustomerOrderSchema.safeParse({
          customer: "Acme",
          skuId: SKU_ID,
          quantity: 12.5,
          uom: "KG",
        }).success
      ).toBe(true);

      expect(
        updateCustomerOrderSchema.safeParse({ quantity: 3.5, uom: "Cases" }).success
      ).toBe(false);

      expect(
        createPurchaseRequisitionSchema.safeParse({ quantity: 2.5, uom: "Pallets" }).success
      ).toBe(false);

      expect(
        createShipmentSchema.safeParse({ pallets: 1.5 }).success
      ).toBe(false);
    });

    it("rejects fractional count units in production and warehouse schemas", () => {
      expect(
        createProductionOrderSchema.safeParse({
          orderNumber: "PO-FRAC-1",
          skuId: SKU_ID,
          orderType: "PACKAGING",
          quantity: 12.5,
          uom: "Packs",
        }).success
      ).toBe(false);

      expect(
        recordRawMaterialConsumptionSchema.safeParse({
          rawMaterialId: SKU_ID,
          inventoryLotId: LOT_ID,
          quantity: 4.5,
          uom: "Units",
        }).success
      ).toBe(false);

      expect(
        recordScrapLossSchema.safeParse({
          lossCategory: "DEFECT",
          quantity: 1.2,
          uom: "Bottles",
          reason: "Broken seal",
        }).success
      ).toBe(false);

      expect(
        createLotSchema.safeParse({
          skuId: SKU_ID,
          lotType: "FINISHED_GOOD",
          initialQuantity: 10.5,
          uom: "Cases",
        }).success
      ).toBe(false);

      expect(
        createTransactionSchema.safeParse({
          quantity: 2.5,
          uom: "pcs",
        }).success
      ).toBe(false);
    });
  });

  describe("4. Quality hold trim, batch 404, and tenant lot existence validation", () => {
    it("createQualityHoldSchema rejects whitespace-only reason and lotNumber", () => {
      expect(
        createQualityHoldSchema.safeParse({ lotNumber: LOT_NUM, reason: "   " }).success
      ).toBe(false);
      expect(
        createQualityHoldSchema.safeParse({ lotNumber: "   ", reason: "Spec failure" }).success
      ).toBe(false);
      const parsed = createQualityHoldSchema.safeParse({
        lotNumber: `  ${LOT_NUM}  `,
        reason: "  Temperature excursion  ",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.lotNumber).toBe(LOT_NUM);
        expect(parsed.data.reason).toBe("Temperature excursion");
      }
    });

    it("createQualityHold succeeds for a valid batch number and returns 404 for unknown reference", async () => {
      // Valid batch number as lotNumber (no separate inventory lot row needed)
      const holdByBatch = await qualityService.createQualityHold(
        TENANT_ID,
        PLANT_ID,
        { lotNumber: BATCH_NUM, reason: "QA review hold on batch", severity: "HIGH" },
        USER_ID
      );
      expect(holdByBatch).toBeTruthy();

      // Valid batchId with matching batchNumber
      const holdByBatchId = await qualityService.createQualityHold(
        TENANT_ID,
        PLANT_ID,
        { lotNumber: BATCH_NUM, batchId: BATCH_ID, reason: "Blocked during release review", severity: "HIGH" },
        USER_ID
      );
      expect(holdByBatchId).toBeTruthy();

      // Unknown batchId (UUID) -> 404
      await expect(
        qualityService.createQualityHold(
          TENANT_ID,
          PLANT_ID,
          { lotNumber: LOT_NUM, batchId: crypto.randomUUID(), reason: "Missing batch UUID", severity: "HIGH" },
          USER_ID
        )
      ).rejects.toThrow(NotFoundError);

      // Unknown batchId (code) -> 404
      await expect(
        qualityService.createQualityHold(
          TENANT_ID,
          PLANT_ID,
          { lotNumber: LOT_NUM, batchId: "NON-EXISTENT-BATCH", reason: "Missing batch code", severity: "HIGH" },
          USER_ID
        )
      ).rejects.toThrow(NotFoundError);

      // Unknown lot/batch reference without batchId -> 404
      await expect(
        qualityService.createQualityHold(
          TENANT_ID,
          PLANT_ID,
          { lotNumber: "MISSING-LOT-999", reason: "Missing lot", severity: "HIGH" },
          USER_ID
        )
      ).rejects.toThrow(NotFoundError);
    });
  });
});
