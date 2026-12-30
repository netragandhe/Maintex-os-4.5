import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { EventEmitter } from "node:events";
import { db, pool } from "../src/config/database.js";
import { tenants, plants, assets, pmSchedules } from "../src/db/schema/index.js";
import { masterDataService } from "../src/modules/master-data/masterData.service.js";
import { adminService } from "../src/modules/admin/admin.service.js";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";
import { machineDataService } from "../src/modules/iot/services/machineData.service.js";

const TENANT_A = "00000000-0000-4000-8000-00000000e201";
const TENANT_B = "00000000-0000-4000-8000-00000000e202";
const PLANT_A = "00000000-0000-4000-8000-00000000e211";
const PLANT_B = "00000000-0000-4000-8000-00000000e212";
const ASSET_A = "00000000-0000-4000-8000-00000000e221";

describe("MP-1 P0-02: Complete Company & Plant Tenant Isolation (Master Data, Admin, Maintenance, IoT SSE)", () => {
  const tag = Date.now().toString().slice(-5);

  beforeAll(async () => {
    await db
      .insert(tenants)
      .values([
        { id: TENANT_A, name: "MP1 Isolation Alpha Co", slug: "mp1-iso-alpha-e201", status: "ACTIVE" },
        { id: TENANT_B, name: "MP1 Isolation Beta Co", slug: "mp1-iso-beta-e202", status: "ACTIVE" },
      ])
      .onConflictDoNothing();

    await db
      .insert(plants)
      .values([
        { id: PLANT_A, tenantId: TENANT_A, code: "ISO-PLT-A", name: "Alpha Plant", city: "Chicago" },
        { id: PLANT_B, tenantId: TENANT_B, code: "ISO-PLT-B", name: "Beta Plant", city: "Dallas" },
      ])
      .onConflictDoNothing();

    await db
      .insert(assets)
      .values({
        id: ASSET_A,
        tenantId: TENANT_A,
        plantId: PLANT_A,
        assetCode: `AST-ALPHA-${tag}`,
        name: "Alpha Smokehouse",
        status: "OPERATIONAL",
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    for (const table of [
      "operations", "product_families", "uoms", "packaging", "changeover_rules", "sanitation_classes",
      "labour_standards", "employee_skills", "ccp_limits", "storage_resources", "storage_types",
      "asset_types", "criticality_levels", "data_health_missing", "data_health_remediations",
      "data_migration_batches", "iot_gateways", "barcode_formats", "api_keys",
      "maintenance_reports", "pm_schedules", "machine_telemetry", "assets", "plants",
    ]) {
      await pool.query(`DELETE FROM public.${table} WHERE tenant_id IN ($1::uuid, $2::uuid)`, [TENANT_A, TENANT_B]).catch(() => {});
    }
    await pool.query(`DELETE FROM public.tenants WHERE id IN ($1::uuid, $2::uuid) AND id NOT IN (SELECT tenant_id FROM public.audit_logs)`, [TENANT_A, TENANT_B]).catch(() => {});
  });

  it("isolates all migrated master-data tables across Tenant A and Tenant B (read, update, delete, code collision)", async () => {
    const opA = await masterDataService.createOperation(TENANT_A, { code: `OP-${tag}`, name: "Alpha Grinding" });
    const opB = await masterDataService.createOperation(TENANT_B, { code: `OP-${tag}`, name: "Beta Slicing" });
    expect((await masterDataService.listOperations(TENANT_A)).some((r: any) => r.name === "Beta Slicing")).toBe(false);
    expect((await masterDataService.listOperations(TENANT_B)).some((r: any) => r.name === "Alpha Grinding")).toBe(false);
    await expect(masterDataService.updateOperation(TENANT_B, opA.id, { name: "Hacked" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(masterDataService.deleteOperation(TENANT_B, opA.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(opB.name).toBe("Beta Slicing");

    const skillA = await masterDataService.createEmployeeSkill(TENANT_A, { employeeId: `EMP-${tag}`, name: "Alpha Tech" });
    expect((await masterDataService.listEmployeeSkills(TENANT_B)).some((r: any) => r.id === skillA.id)).toBe(false);
    await expect(masterDataService.deleteEmployeeSkill(TENANT_B, skillA.id)).rejects.toMatchObject({ statusCode: 404 });

    // The same family code in two companies stays two separate records
    const famA = await masterDataService.createProductFamily(TENANT_A, { code: `FAM-${tag}`, name: "Alpha Family" });
    const famB = await masterDataService.createProductFamily(TENANT_B, { code: `FAM-${tag}`, name: "Beta Family" });
    expect(famB.id).not.toBe(famA.id);
    expect((await masterDataService.listProductFamilies(TENANT_A)).find((r: any) => r.id === famA.id)?.name).toBe("Alpha Family");

    const ccpA = await masterDataService.createCCPLimit(TENANT_A, { ccpNumber: `CCP-${tag}`, processStep: "Alpha Cook", criticalLimit: "Core temp >= 71 C" });
    expect((await masterDataService.listCCPLimits(TENANT_B)).some((r: any) => r.id === ccpA.id)).toBe(false);
    await expect(masterDataService.updateCCPLimit(TENANT_B, ccpA.id, { hazard: "Tampered" })).rejects.toMatchObject({ statusCode: 404 });

    const packA = await masterDataService.createPackConfig(TENANT_A, { packCode: `PC-${tag}`, name: "Alpha Tray" });
    expect((await masterDataService.listPackConfigs(TENANT_B)).some((r: any) => r.id === packA.id)).toBe(false);
    await expect(masterDataService.deletePackConfig(TENANT_B, packA.id)).rejects.toMatchObject({ statusCode: 404 });

    const coA = await masterDataService.createChangeoverRule(TENANT_A, { id: `CO-${tag}`, fromSkuCode: "A", toSkuCode: "B" });
    expect((await masterDataService.listChangeoverRules(TENANT_B)).some((r: any) => r.id === coA.id)).toBe(false);
    await expect(masterDataService.deleteChangeoverRule(TENANT_B, coA.id)).rejects.toMatchObject({ statusCode: 404 });

    const sanA = await masterDataService.createSanitationClass(TENANT_A, { classId: `SAN-${tag}`, name: "Alpha CIP" });
    expect((await masterDataService.listSanitationClasses(TENANT_B)).some((r: any) => r.id === sanA.id)).toBe(false);
    await expect(masterDataService.deleteSanitationClass(TENANT_B, sanA.id)).rejects.toMatchObject({ statusCode: 404 });

    const lbrA = await masterDataService.createLabourStandard(TENANT_A, { standardId: `LBR-${tag}`, lineName: "Alpha Line" });
    expect((await masterDataService.listLabourStandards(TENANT_B)).some((r: any) => r.id === lbrA.id)).toBe(false);
    await expect(masterDataService.deleteLabourStandard(TENANT_B, lbrA.id)).rejects.toMatchObject({ statusCode: 404 });

    const strA = await masterDataService.createStorageResource(TENANT_A, { resourceCode: `STR-${tag}`, name: "Alpha Rack", resourceType: "RACK" });
    expect((await masterDataService.listStorageResources(TENANT_B)).some((r: any) => r.id === strA.id)).toBe(false);
    await expect(masterDataService.deleteStorageResource(TENANT_B, strA.id)).rejects.toMatchObject({ statusCode: 404 });

    const uomA = await masterDataService.createUom(TENANT_A, { code: `UOM-${tag}`, name: "Alpha Unit" });
    expect((await masterDataService.listUoms(TENANT_B)).some((r: any) => r.code === `UOM-${tag}`)).toBe(false);
    await expect(masterDataService.deleteUom(TENANT_B, uomA.id)).rejects.toMatchObject({ statusCode: 404 });

    const stA = await masterDataService.createStorageType(TENANT_A, { typeCode: `ST-${tag}`, name: "Alpha Blast" });
    expect((await masterDataService.listStorageTypes(TENANT_B)).some((r: any) => r.typeCode === `ST-${tag}`)).toBe(false);
    await expect(masterDataService.deleteStorageType(TENANT_B, stA.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("isolates admin data-health, audit_logs, migration batches, IoT gateways, barcodes, and API keys", async () => {
    await adminService.createDataHealthRecord(TENANT_A, "missing", { id: `MD-${tag}`, recordKey: "ALPHA-SKU" });
    const dhB = await adminService.scanDataHealth(TENANT_B);
    expect(dhB.missingData.some((r: any) => r.id === `MD-${tag}`)).toBe(false);

    await adminService.createAuditLog(TENANT_A, { action: "ALPHA_SECRET_ACTION", entityType: "Test", entityId: `ENT-${tag}` });
    const logsB = await adminService.getAuditLogs(TENANT_B);
    expect(logsB.some((l: any) => l.entityId === `ENT-${tag}`)).toBe(false);

    await adminService.createIoTGateway(TENANT_A, { id: `GW-${tag}`, name: "Alpha PLC", protocol: "OPC-UA" });
    expect((await adminService.getIoTGateways(TENANT_B)).some((g: any) => g.id === `GW-${tag}`)).toBe(false);
    await expect(adminService.deleteIoTGateway(TENANT_B, `GW-${tag}`)).rejects.toMatchObject({ statusCode: 404 });

    await adminService.createBarcodeFormat(TENANT_A, { id: `BC-${tag}`, standard: "GS1-Alpha" });
    expect((await adminService.getBarcodeFormats(TENANT_B)).some((b: any) => b.id === `BC-${tag}`)).toBe(false);

    await adminService.createApiKey(TENANT_A, { id: `KEY-${tag}`, name: "Alpha Secret Key" });
    expect((await adminService.getApiKeys(TENANT_B)).some((k: any) => k.id === `KEY-${tag}`)).toBe(false);
    await expect(adminService.revokeApiKey(TENANT_B, `KEY-${tag}`)).rejects.toMatchObject({ statusCode: 404 });

    await adminService.createMigrationBatch(TENANT_A, { id: `MIG-${tag}`, target: "Alpha SKUs" });
    expect((await adminService.getMigrationBatches(TENANT_B)).some((m: any) => m.id === `MIG-${tag}`)).toBe(false);
  });

  it("isolates maintenance PM schedules, checklist drafts, and report counts/summaries", async () => {
    const pmA = await maintenanceService.createPMSchedule(TENANT_A, PLANT_A, {
      title: `Alpha PM ${tag}`,
      assetId: ASSET_A,
      frequency: "Weekly",
    });

    await expect(
      maintenanceService.savePMChecklistDraft(TENANT_B, PLANT_B, { scheduleId: pmA.scheduleCode })
    ).rejects.toMatchObject({ statusCode: 404 });

    const rptA = await maintenanceService.createReport(TENANT_A, { name: `Alpha Rpt ${tag}`, targetModule: "assets", category: "AUDIT" });
    const listB = await maintenanceService.listReports(TENANT_B);
    expect(listB.some((r: any) => r.id === rptA.id)).toBe(false);

    const summaryB = await maintenanceService.getReportsSummary(TENANT_B);
    expect(summaryB.totalTemplates).toBe(0);
    expect(summaryB.dataIntegrity.value).toBe("—");
  });

  it("isolates real-time IoT SSE snapshots and live event broadcasts by tenant and plant", async () => {
    const makeFakeReply = () => {
      const ee = new EventEmitter();
      const chunks: string[] = [];
      (ee as any).write = (msg: string) => {
        chunks.push(msg);
        return true;
      };
      return { reply: { raw: ee } as any, chunks, close: () => ee.emit("close") };
    };

    const subA = makeFakeReply();
    const subB = makeFakeReply();

    machineDataService.addSseSubscriber(subA.reply, TENANT_A, PLANT_A);
    machineDataService.addSseSubscriber(subB.reply, TENANT_B, PLANT_B);

    await machineDataService.ingest(
      { assetCode: `AST-ALPHA-${tag}`, temperature: 65.5, vibration: 1.2, status: "RUNNING" },
      TENANT_A,
      PLANT_A
    );

    const subAUpdates = subA.chunks.filter((c) => c.includes("TELEMETRY_UPDATE"));
    const subBUpdates = subB.chunks.filter((c) => c.includes("TELEMETRY_UPDATE"));

    expect(subAUpdates.length).toBeGreaterThanOrEqual(1);
    expect(subAUpdates.some((c) => c.includes(`AST-ALPHA-${tag}`))).toBe(true);
    expect(subBUpdates.some((c) => c.includes(`AST-ALPHA-${tag}`))).toBe(false);

    subA.close();
    subB.close();
  });
});
