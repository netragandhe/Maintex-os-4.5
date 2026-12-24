import { z } from "zod";
import { isEndAfterStart } from "../../shared/utils/validationHelpers.js";

export const createSkuSchema = z.object({
  name: z.string({ required_error: "SKU name is required" }).min(2, "SKU name must be at least 2 characters"),
  skuCode: z.string().min(2).optional(),
  code: z.string().min(2).optional(),
  category: z.string().default("FINISHED_GOODS").optional(),
  familyId: z.string().optional(),
  uom: z.string().default("Units").optional(),
  barcode: z.string().optional(),
  standardCost: z.coerce.number().default(0).optional(),
  shelfLifeDays: z.coerce.number().default(365).optional(),
  minStockLevel: z.coerce.number().default(1000).optional(),
  maxStockLevel: z.coerce.number().default(50000).optional(),
}).passthrough();

export type CreateSkuInput = z.infer<typeof createSkuSchema>;

export const createPlantSchema = z.object({
  name: z.string({ required_error: "Plant name is required" }).min(2, "Plant name must be at least 2 characters"),
  code: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  timezone: z.string().optional(),
}).passthrough();

export type CreatePlantInput = z.infer<typeof createPlantSchema>;

export const createDepartmentSchema = z.object({
  name: z.string({ required_error: "Department name is required" }).min(2, "Department name must be at least 2 characters"),
  code: z.string().optional(),
  plantId: z.string().optional(),
}).passthrough();

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;

export const createBomSchema = z.object({
  skuId: z.string().uuid(),
  version: z.string().default("v1.0"),
  name: z.string().min(2),
  batchSize: z.coerce.number().default(10000),
  batchUom: z.string().default("Units"),
  yieldPercent: z.coerce.number().default(98.5),
  items: z.array(
    z.object({
      componentSkuId: z.string().uuid(),
      quantity: z.coerce.number().positive(),
      uom: z.string(),
      scrapPercentage: z.coerce.number().default(0),
      stage: z.string().default("MIXING"),
    })
  ),
});

export type CreateBomInput = z.infer<typeof createBomSchema>;

export const routingStepSchema = z.object({
  sequence: z.coerce.number().int().positive().optional(), // service assigns 10, 20, 30… when omitted
  operationCode: z.string().min(1),
  operationName: z.string().min(1),
  workCenterId: z.string().uuid().optional().nullable(),
  stdDurationMin: z.coerce.number().default(15),
  setupDurationMin: z.coerce.number().default(10),
  crewSize: z.coerce.number().default(2),
  isQualityGate: z.boolean().default(false),
  instructions: z.string().optional().nullable(),
});

const createRoutingBaseSchema = z.object({
  routingCode: z.string().optional().nullable(),
  skuId: z.string().optional().nullable(),
  lineId: z.string().optional().nullable(),
  plantId: z.string().optional().nullable(),
  revision: z.string().default("R1"),
  approvalStatus: z.string().default("Approved"),
  status: z.string().default("Active"),
  stdRunRateBph: z.coerce.number().positive("Standard run rate must be greater than 0").default(12000),
  setupDurationMin: z.coerce.number().min(0, "Setup duration cannot be negative").default(45),
  expectedYieldPct: z.coerce.number().default(98.50),
  effectiveFrom: z.string().optional().nullable(),
  effectiveTo: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  steps: z.array(routingStepSchema).optional().default([]),
});

export const createRoutingSchema = createRoutingBaseSchema.refine(
  (data) => isEndAfterStart(data.effectiveFrom, data.effectiveTo),
  {
    message: "Effective To date must be after Effective From date.",
    path: ["effectiveTo"],
  }
);

export const updateRoutingSchema = createRoutingBaseSchema.partial().refine(
  (data) => isEndAfterStart(data.effectiveFrom, data.effectiveTo),
  {
    message: "Effective To date must be after Effective From date.",
    path: ["effectiveTo"],
  }
);

export type CreateRoutingInput = z.infer<typeof createRoutingSchema>;
export type UpdateRoutingInput = z.infer<typeof updateRoutingSchema>;
export type RoutingStepInput = z.infer<typeof routingStepSchema>;

const optionalPositiveNumber = (msg: string) =>
  z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.number().finite().positive(msg).optional()
  );

const optionalNumber = () =>
  z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.number().finite().optional()
  );

export const createLineTargetSchema = z.object({
  targetId: z.string().trim().optional(),
  plantId: z.string().trim().optional(),
  lineId: z.string().trim().optional(),
  lineName: z.string().trim().optional(),
  skuId: z.string().trim().optional(),
  skuCode: z.string().trim().min(1, "SKU code is required."),
  skuName: z.string().trim().min(1, "SKU name is required."),
  shift: z.string().trim().optional(),
  targetQuantity: optionalPositiveNumber("Target quantity must be greater than 0."),
  stdRunRate: optionalPositiveNumber("Standard run rate must be greater than 0."),
  targetHB: z.string().trim().optional(),
  targetRate: z.union([z.string(), z.number()]).optional(),
  oeeTargetPct: optionalNumber(),
  plannedOEE: optionalNumber(),
  plannedUnitsPerHour: optionalPositiveNumber("Planned units per hour must be greater than 0."),
  plannedYieldPct: optionalNumber(),
  changeoverTimeMin: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.number().finite().min(0).optional()
  ),
  status: z.string().trim().optional(),
  effectiveDate: z.string().trim().optional(),
}).passthrough().refine(
  (data) => data.targetQuantity !== undefined || data.stdRunRate !== undefined,
  {
    message: "Target quantity or standard run rate is required.",
    path: ["targetQuantity"],
  }
);

export type CreateLineTargetInput = z.infer<typeof createLineTargetSchema>;

export const createChangeoverRuleSchema = z.object({
  id: z.string().trim().optional(),
  matrixId: z.string().trim().optional(),
  fromSkuId: z.string().trim().optional(),
  fromSkuCode: z.string().trim().min(1, "Origin SKU code (fromSkuCode) is required."),
  fromFamily: z.string().trim().optional(),
  toSkuId: z.string().trim().optional(),
  toSkuCode: z.string().trim().min(1, "Target SKU code (toSkuCode) is required."),
  toFamily: z.string().trim().optional(),
  changeoverDurationMin: z.coerce.number().finite().min(0).default(0),
  sanitationClass: z.string().trim().optional(),
  allergenCleaningRequired: z.boolean().optional(),
  notes: z.string().optional(),
  status: z.string().trim().optional(),
}).passthrough();

export type CreateChangeoverRuleInput = z.infer<typeof createChangeoverRuleSchema>;

