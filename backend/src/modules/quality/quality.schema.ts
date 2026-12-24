import { z } from "zod";

const numericActualValue = z.preprocess(
  (val) => (val === null || val === undefined || (typeof val === "string" && val.trim() === "") ? NaN : Number(val)),
  z.number({ invalid_type_error: "A valid numeric measured value is required." }).finite("A valid numeric measured value is required.")
);

export const recordCcpCheckSchema = z.object({
  batchId: z.string().optional(),
  batchNumber: z.string().optional(),
  skuId: z.string().optional(),
  specId: z.string().optional(),
  lineId: z.string().optional(),
  lineName: z.string().optional(),
  ccpCode: z.string().optional(),
  ccpName: z.string().optional(),
  targetValue: z.coerce.number().optional(),
  actualValue: numericActualValue,
  criticalLimitMin: z.coerce.number().optional(),
  criticalLimitMax: z.coerce.number().optional(),
  uom: z.string().default("°C"),
  notes: z.string().optional(),
  signaturePin: z.string().optional(),
  digitalPin: z.string().optional(),
  pin: z.string().optional(),
}).superRefine((data, ctx) => {
  const pin = String(data.signaturePin ?? data.digitalPin ?? data.pin ?? "").trim();
  if (!/^\d{4,6}$/.test(pin)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["signaturePin"],
      message: "A 4-6 digit electronic signature PIN is required.",
    });
  }
  if (!data.specId && (!data.ccpCode || data.ccpCode.trim().length < 2)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["ccpCode"],
      message: "Select a CCP specification (specId or ccpCode).",
    });
  }
});

export type RecordCcpCheckInput = z.infer<typeof recordCcpCheckSchema>;

export const qaBatchReleaseSchema = z.object({
  batchId: z.string().trim().min(2, "Batch ID or batch number is required."),
  disposition: z.enum(["RELEASED", "REJECTED", "REWORK", "QUARANTINED"]),
  signaturePin: z.string().min(4, "4-digit signature PIN required"),
  comments: z.string().optional(),
});

export type QaBatchReleaseInput = z.infer<typeof qaBatchReleaseSchema>;

export const createQualityHoldSchema = z.object({
  lotNumber: z.string().trim().min(2, "Lot number is required."),
  batchId: z.string().trim().optional(),
  reason: z.string().trim().min(2, "Hold reason is required."),
  severity: z.string().trim().default("HIGH"),
});

export type CreateQualityHoldInput = z.infer<typeof createQualityHoldSchema>;

export const createDeviationSchema = z.object({
  deviationNumber: z.string().optional(),
  title: z.string().min(3),
  description: z.string().min(3),
  category: z.string().default("PROCESS_DEVIATION"),
  severity: z.string().default("MAJOR"),
  holdId: z.string().optional(),
});

export type CreateDeviationInput = z.infer<typeof createDeviationSchema>;

export const startInvestigationSchema = z.object({
  devId: z.string().min(2),
  title: z.string().optional(),
  assignedTo: z.string().optional(),
});

export const saveInvestigationFindingSchema = z.object({
  invId: z.string().min(2),
  finding: z.string().min(2),
  rootCauseCategory: z.string().optional(),
  status: z.string().default("IN_PROGRESS"),
});

export const completeInvestigationSchema = z.object({
  invId: z.string().min(2),
  devId: z.string().optional(),
  summary: z.string().optional(),
});

export const createNcrSchema = z.object({
  ncrNumber: z.string().optional(),
  part: z.string().min(2),
  lotNumber: z.string().optional(),
  reason: z.string().min(3),
  severity: z.string().default("HIGH"),
  disposition: z.string().optional(),
});

export const reviewNcrSchema = z.object({
  id: z.string().min(2),
  status: z.string().optional(),
  disposition: z.string().optional(),
  comments: z.string().optional(),
});

export const reviewHoldSchema = z.object({
  holdId: z.string().min(2),
  action: z.enum(["RELEASE", "REWORK", "SCRAP", "REVIEW"]),
  notes: z.string().optional(),
});

// Older clients send the PIN as `pin` / `digitalPin` and the justification as `comments` / `notes`.
// Map those aliases onto the canonical fields; a PIN and a reason are still both required.
const normalizeHoldReleaseBody = (raw: unknown) => {
  if (!raw || typeof raw !== "object") return raw;
  const body = { ...(raw as Record<string, unknown>) };
  const firstText = (...vals: unknown[]) => {
    for (const v of vals) {
      if (v !== undefined && v !== null && String(v).trim() !== "") return String(v);
    }
    return undefined;
  };
  body.signaturePin = firstText(body.signaturePin, body.pin, body.digitalPin);
  body.reason = firstText(body.reason, body.comments, body.notes);
  return body;
};

export const releaseQualityHoldSchema = z.preprocess(
  normalizeHoldReleaseBody,
  z.object({
    holdId: z.string().trim().min(1).optional(),
    id: z.string().trim().min(1).optional(),
    reason: z.string({ required_error: "A release justification is required to lift a quality hold." })
      .trim().min(1, "A release justification is required to lift a quality hold."),
    signaturePin: z.string({ required_error: "Electronic signature PIN is required to release a quality hold." })
      .trim().min(1, "Electronic signature PIN is required to release a quality hold."),
  }).refine((data) => Boolean(data.holdId || data.id), {
    message: "Hold ID is required.",
    path: ["holdId"],
  })
);

export const reviewBatchSchema = z.object({
  batchId: z.string().min(2),
  comments: z.string().optional(),
  status: z.string().optional(),
});

export const submitPreOpSchema = z.object({
  line: z.string().min(1, "Production line is required."),
  batchRun: z.string().optional().default(""),
  officer: z.string().optional(),
  items: z.array(z.any()).optional(),
  checkpoints: z.array(z.any()).optional(),
  status: z.string().optional(),
  clearanceStatus: z.string().default("CLEARED"),
  signaturePin: z.string().optional(),
  digitalPin: z.string().optional(),
  pin: z.string().optional(),
}).superRefine((data, ctx) => {
  const pin = String(data.signaturePin ?? data.digitalPin ?? data.pin ?? "").trim();
  if (!/^\d{4,6}$/.test(pin)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["signaturePin"],
      message: "A 4-6 digit electronic signature PIN is required for Pre-Op clearance.",
    });
  }
});

export const submitSanitationSchema = z.object({
  loop: z.string().default("CIP Loop 01"),
  protocol: z.string().default("5-Step Full Thermal & Chemical CIP Cycle"),
  operator: z.string().default("Dr. Rachel Thorne (QA Manager & HACCP Lead)"),
  steps: z.array(z.any()).optional(),
  status: z.string().default("VERIFIED"),
});

export const clearAllergenAuditSchema = z.object({
  auditId: z.number().or(z.string()),
  runName: z.string().min(2),
  notes: z.string().optional(),
});

export const toggleLineReadinessSchema = z.object({
  lineId: z.number().or(z.string()),
  lineName: z.string().min(2),
  status: z.string(),
});

