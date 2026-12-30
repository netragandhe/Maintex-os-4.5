import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";
import { db, pool } from "../src/config/database.js";
import {
  tenants,
  plants,
  subscriptions,
  roles,
  users,
  skus,
  assets,
  productionLines,
  productionOrders,
  batches,
  workOrders,
  pmSchedules,
  calibrations,
  downtimeLogs,
} from "../src/db/schema/index.js";
import { eq } from "drizzle-orm";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";
import { executiveService } from "../src/modules/executive/executive.service.js";
import { ciService } from "../src/modules/ci/ci.service.js";
import { calculateSafeOEE } from "../src/shared/engines/oeeEngine.js";

describe("MP-2 WP-E: Maintenance Return-to-Service, PM Trigger-Once, Calibrations, Costing Overhead, OEE & RCA/CAPA Gates (R35–R43)", () => {
  let app: any;
  let tenantId: string;
  let plantId: string;
  let lineId: string;
  let assetId: string;
  let skuId: string;
  let techId: string;
  let supId: string;
  let execToken: string;
  let maintToken: string;
  const suffix = randomUUID().slice(0, 6).toUpperCase();

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const [t] = await db
      .insert(tenants)
      .values({ name: `MP2 WPE Co ${suffix}`, slug: `mp2e-${suffix.toLowerCase()}`, code: `MP2E-${suffix}`, status: "ACTIVE", plan: "MaintenX OS Complete" })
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

    const [p] = await db.insert(plants).values({ tenantId, name: "WPE Plant", code: `PLTE-${suffix}`, city: "Chicago", status: "ACTIVE" }).returning();
    plantId = p.id;

    const [ln] = await db.insert(productionLines).values({ tenantId, plantId, name: "Line E1", code: `LNE-${suffix}`, status: "ACTIVE" }).returning();
    lineId = ln.id;

    const [ast] = await db.insert(assets).values({ tenantId, plantId, lineId, assetCode: `AST-E-${suffix}`, name: "Packaging Sealer E1", status: "DOWN" }).returning();
    assetId = ast.id;

    const [sku] = await db.insert(skus).values({ tenantId, skuCode: `FG-E-${suffix}`, name: "Beef Strip Pack", category: "FINISHED_GOOD", uom: "Cases", shelfLifeDays: 60, standardCost: "12.50" }).returning();
    skuId = sku.id;

    const makeUser = async (code: string, tag: string) => {
      const [r] = await db.insert(roles).values({ tenantId, name: code, code }).returning();
      const [u] = await db.insert(users).values({
        tenantId,
        plantId,
        roleId: r.id,
        email: `${tag}-${suffix}@mp2e.test`,
        passwordHash: "$2b$10$dummyhashfortestingonly12345678901234567890123456",
        firstName: tag,
        lastName: "User",
        isActive: true,
      }).returning();
      return { id: u.id, token: app.jwt.sign({ userId: u.id, tenantId, plantId, role: code, email: u.email }) };
    };

    const tech = await makeUser("maintenance", "tech");
    const sup = await makeUser("supervisor", "sup");
    const exec = await makeUser("executive", "exec");
    techId = tech.id;
    supId = sup.id;
    maintToken = tech.token;
    execToken = exec.token;
  }, 20000);

  afterAll(async () => {
    if (tenantId) {
      await pool.query("DELETE FROM public.pm_executions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.pm_schedules WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.calibrations WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.work_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.downtime_logs WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.ci_capa_actions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.ci_rca_hypotheses WHERE rca_id IN (SELECT id FROM public.ci_rca_investigations WHERE tenant_id = $1::uuid)", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.ci_rca_evidence WHERE rca_id IN (SELECT id FROM public.ci_rca_investigations WHERE tenant_id = $1::uuid)", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.ci_rca_investigations WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.batches WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_orders WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.assets WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.production_lines WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.skus WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.users WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.roles WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.plants WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.subscriptions WHERE tenant_id = $1::uuid", [tenantId]).catch(() => {});
      await pool.query("DELETE FROM public.tenants WHERE id = $1::uuid AND id NOT IN (SELECT tenant_id FROM public.audit_logs)", [tenantId]).catch(() => {});
    }
    await app.close();
  });

  it("R35, R36 & R37: Equipment returns to OPERATIONAL only after independent sign-off; PM triggers once & requires evidence; calibration/MTBF never fabricate defaults", async () => {
    // 1. Breakdown + WO assigned to tech
    const [dt] = await db.insert(downtimeLogs).values({
      tenantId,
      plantId,
      lineId,
      assetId,
      category: "Mechanical",
      reasonCode: "SEAL-JAM",
      startTime: new Date(Date.now() - 30 * 60000),
      comments: "Heat sealer jaw jammed",
    }).returning();

    const [wo] = await db.insert(workOrders).values({
      tenantId,
      plantId,
      assetId,
      woNumber: `WO-E-${suffix}`,
      title: "Fix sealer jaw",
      type: "EMERGENCY_BREAKDOWN",
      priority: "P1",
      status: "IN_PROGRESS",
      assignedTo: techId,
    } as any).returning();
    await pool.query(`UPDATE public.work_orders SET downtime_log_id = $1::uuid WHERE id = $2::uuid`, [dt.id, wo.id]);

    // Resolve breakdown -> asset must be PENDING_VERIFICATION, NOT OPERATIONAL!
    const resBreakdown = await maintenanceService.resolveBreakdown(tenantId, dt.id, {
      resolution: "Replaced sealing element and aligned jaws",
    });
    expect(resBreakdown.assetStatus).toBe("PENDING_VERIFICATION");
    const [astPending] = await db.select().from(assets).where(eq(assets.id, assetId));
    expect(astPending.status).toBe("PENDING_VERIFICATION");

    // Self sign-off by tech blocked
    await expect(maintenanceService.signOffWorkOrder(tenantId, wo.id, { notes: "Self sign" }, techId)).rejects.toThrow(/cannot sign it off/i);

    // Independent sign-off by supervisor returns asset to OPERATIONAL
    const signed = await maintenanceService.signOffWorkOrder(tenantId, wo.id, { notes: "Verified safe restart" }, supId);
    expect(signed.assetReturnedToService).toBe(true);
    const [astOp] = await db.select().from(assets).where(eq(assets.id, assetId));
    expect(astOp.status).toBe("OPERATIONAL");

    // R36: PM schedule due yesterday -> trigger-due creates 1 execution; second call creates 0 (trigger-once!)
    const yesterday = new Date(Date.now() - 86400000);
    await db.insert(pmSchedules).values({
      tenantId,
      plantId,
      assetId,
      scheduleCode: `PM-E-${suffix}`,
      title: "Weekly Seal Lubrication",
      frequency: "WEEKLY",
      intervalDays: 7,
      nextDueDate: yesterday,
      checklistTemplate: ["Inspect belt", "Lubricate jaw"],
    } as any);

    const trig1 = await maintenanceService.triggerDuePmTasks(tenantId);
    expect(trig1.triggeredCount).toBe(1);
    const trig2 = await maintenanceService.triggerDuePmTasks(tenantId);
    expect(trig2.triggeredCount).toBe(0);

    const execs = await maintenanceService.listPmExecutions(tenantId);
    expect(execs[0].isOverdue).toBe(true);
    expect(execs[0].displayStatus).toBe("OVERDUE");

    // Completing PM without evidence -> rejected (400)
    await expect(maintenanceService.completePmExecution(tenantId, execs[0].id, {}, techId)).rejects.toThrow(/evidence/i);

    // Completing PM with evidence -> COMPLETED & next due date advanced
    const donePm = await maintenanceService.completePmExecution(tenantId, execs[0].id, {
      evidenceNotes: "Lubricated jaw & verified seal temp 165C",
    }, techId);
    expect(donePm.status).toBe("COMPLETED");

    // R37: Overdue calibration must NOT say "PASS - Within Tolerance"
    await db.insert(calibrations).values({
      tenantId,
      plantId,
      assetId,
      instrumentName: "Core Temp Probe 01",
      certificateNumber: `CERT-${suffix}`,
      calibrationDate: new Date(Date.now() - 400 * 86400000),
      nextDueDate: new Date(Date.now() - 10 * 86400000),
      status: "VALID",
    });
    const cals = await maintenanceService.listCalibrations(tenantId);
    expect(cals[0].status).toBe("OVERDUE");
    expect(cals[0].result).not.toContain("PASS");

    // Reliability on invalid tenant returns null instead of hardcoded 720.0 / 95.0%
    const emptyRel = await maintenanceService.getReliabilityMetrics("not-a-uuid");
    expect(emptyRel.plantOverall.mtbfHours).toBeNull();
    expect(emptyRel.plantOverall.oee).toBeNull();
  });

  it("R40 & R41: Costing uses actual equivalent output + configurable overhead rate (null when unconfigured); Safe OEE distinguishes null vs 0", async () => {
    const [po] = await db.insert(productionOrders).values({
      tenantId,
      plantId,
      skuId,
      lineId,
      orderNumber: `ORD-COST-${suffix}`,
      orderType: "PROCESSING",
      targetQuantity: "100",
      uom: "Cases",
      plannedStart: new Date(),
      plannedEnd: new Date(Date.now() + 86400000),
      status: "COMPLETED",
    }).returning();

    const [b] = await db.insert(batches).values({
      tenantId,
      plantId,
      skuId,
      productionOrderId: po.id,
      batchNumber: `BAT-COST-${suffix}`,
      targetVolume: "100",
      actualVolume: "80",
      uom: "Cases",
      status: "COMPLETED",
    }).returning();

    // Unconfigured overhead -> overheadCost is null, standardCostTarget uses actual equivalent output (80 * 12.50 = 1000)
    const c1 = await executiveService.calculateActualProductionCost(tenantId, b.batchNumber);
    expect(c1.overheadCost).toBeNull();
    expect(c1.overheadConfigured).toBe(false);
    expect(c1.standardCostTarget).toBe(1000);

    // Configure overhead rate ($2.00 / unit) via API -> overheadCost = 160
    const cfgRes = await app.inject({
      method: "PUT",
      url: "/api/v1/executive/cost-config",
      headers: { authorization: `Bearer ${execToken}` },
      payload: { overheadPerUnit: 2.0 },
    });
    expect(cfgRes.statusCode).toBe(200);

    const c2 = await executiveService.calculateActualProductionCost(tenantId, b.batchNumber);
    expect(c2.overheadConfigured).toBe(true);
    expect(c2.overheadCost).toBe(160);

    // R41: Safe OEE distinguishes missing data (null) vs measured 0%
    const missingOee = calculateSafeOEE({ plannedProductionMinutes: 0, downtimeMinutes: 0, idealCycleTimeSeconds: 0, totalUnitsProduced: 0, goodUnitsProduced: 0 });
    expect(missingOee.overallOEEPercent).toBeNull();
    expect(missingOee.hasSufficientData).toBe(false);

    const zeroGoodOee = calculateSafeOEE({ plannedProductionMinutes: 60, downtimeMinutes: 0, idealCycleTimeSeconds: 1, totalUnitsProduced: 100, goodUnitsProduced: 0 });
    expect(zeroGoodOee.overallOEEPercent).toBe(0);
    expect(zeroGoodOee.hasSufficientData).toBe(true);

    const realOee = calculateSafeOEE({ plannedProductionMinutes: 100, downtimeMinutes: 10, idealCycleTimeSeconds: 6, totalUnitsProduced: 900, goodUnitsProduced: 810 });
    // A = 90%, P = (900*6)/(90*60) = 100%, Q = 810/900 = 90% => OEE = 81.0%
    expect(realOee.availabilityPercent).toBe(90);
    expect(realOee.performancePercent).toBe(100);
    expect(realOee.qualityPercent).toBe(90);
    expect(realOee.overallOEEPercent).toBe(81);
  });

  it("R42 & R43: RCA requires documented evidence before confirming root cause; CAPA blocks unverified closure and self-verification", async () => {
    const ctxOwner = { tenantId, plantId, userId: techId, userName: "Alice Owner" };
    const ctxVerifier = { tenantId, plantId, userId: supId, userName: "Bob Independent QA" };

    const rca = await ciService.createInvestigation({
      title: `Sealer Drift RCA ${suffix}`,
      problemStatement: "Intermittent weak seals on Pack Line 1",
    }, ctxOwner);

    const hyp = await ciService.createHypothesis({
      rcaId: rca.id,
      statement: "Thermocouple calibration drift",
    }, ctxOwner);

    // R42: Confirming root cause with 0 evidence rows -> blocked (422)
    await expect(
      ciService.validateHypothesis(hyp.id, "Confirmed Root Cause", "Looks right", ctxOwner)
    ).rejects.toThrow(/RCA evidence gate/i);

    // Attach real RCA evidence -> confirming now succeeds!
    await ciService.createEvidence({
      rcaId: rca.id,
      type: "Lab Log",
      title: "IR Thermography Reading",
      details: "Measured 148C vs setpoint 165C on jaw #2",
    }, ctxOwner);

    const confirmed = await ciService.validateHypothesis(hyp.id, "Confirmed Root Cause", "Verified by IR reading", ctxOwner);
    expect(confirmed.validationStatus).toBe("Confirmed Root Cause");

    // R43: CAPA closure & self-verification gates
    const capa = await ciService.createCapaAction({
      rcaId: rca.id,
      description: "Replace thermocouple and add weekly calibration check",
      owner: "Alice Owner",
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    }, ctxOwner);

    // Direct close via updateCapaStatus or updateCapaAction -> blocked (422)
    await expect(ciService.updateCapaStatus(capa.id, "Closed", undefined, undefined, ctxOwner)).rejects.toThrow(/CAPA closure gate/i);
    await expect(ciService.updateCapaAction(capa.id, { status: "Verified & Closed" }, ctxOwner)).rejects.toThrow(/CAPA closure gate/i);

    // Self-verification by CAPA owner -> blocked (403)
    await expect(
      ciService.verifyCapaEffectiveness(capa.id, "Effective", ctxOwner, "I checked my own work")
    ).rejects.toThrow(/cannot self-verify/i);

    // Verification without evidence notes -> blocked (400)
    await expect(
      ciService.verifyCapaEffectiveness(capa.id, "Effective", ctxVerifier, "")
    ).rejects.toThrow(/evidence notes are required/i);

    // Independent verifier with evidence notes -> Verified & Closed!
    const verified = await ciService.verifyCapaEffectiveness(
      capa.id,
      "Effective",
      ctxVerifier,
      "3 consecutive shifts passed seal integrity pull-test at 165C"
    );
    expect(verified.status).toBe("Verified & Closed");
    expect(verified.verifiedBy).toBe("Bob Independent QA");
  });
});
