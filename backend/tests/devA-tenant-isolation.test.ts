import { describe, it, expect, vi, afterEach } from "vitest";
import { db, pool } from "../src/config/database.js";
import { masterDataService } from "../src/modules/master-data/masterData.service.js";
import { maintenanceService } from "../src/modules/maintenance/maintenance.service.js";
import { productionService } from "../src/modules/production/production.service.js";

const TENANT_A = "00000000-0000-4000-8000-0000000000aa";
const TENANT_B = "00000000-0000-4000-8000-0000000000bb";
const LINE_B_ID = "00000000-0000-4000-8000-0000000000b1";
const PLANT_A_ID = "00000000-0000-4000-8000-0000000000a2";
const SKU_A_ID = "00000000-0000-4000-8000-0000000000a3";
const REPORT_A_ID = "00000000-0000-4000-8000-0000000000a4";
const TARGET_B_ID = "TGT-TENANT-B";

describe("Developer A Tenant Isolation (line targets, maintenance reports, production lines)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("listLineTargets returns [] for non-UUID tenantId without querying DB", async () => {
    const execSpy = vi.spyOn(db, "execute");
    const result = await masterDataService.listLineTargets("not-a-uuid");
    expect(result).toEqual([]);
    expect(execSpy).not.toHaveBeenCalled();
  });

  it("Tenant A cannot list Tenant B's line target (query is filtered by Tenant A tenant_id)", async () => {
    let capturedSql = "";
    vi.spyOn(db, "execute").mockImplementation(async (query: any) => {
      const sqlChunks = query?.queryChunks || [];
      capturedSql = sqlChunks.map((c: any) => (Array.isArray(c?.value) ? c.value.join("") : String(c ?? ""))).join(" ");
      // DB returns only Tenant A rows (none match Tenant B)
      return { rows: [] } as any;
    });

    const rows = await masterDataService.listLineTargets(TENANT_A);
    expect(rows).toEqual([]);
    expect(capturedSql).toMatch(/tenant_id/i);
    expect(capturedSql).toContain(TENANT_A);
    expect(capturedSql).not.toContain(TARGET_B_ID);
  });

  it("Tenant A cannot delete Tenant B's line target (returns 404 NotFoundError)", async () => {
    let capturedSql = "";
    vi.spyOn(db, "execute").mockImplementation(async (query: any) => {
      const sqlChunks = query?.queryChunks || [];
      capturedSql = sqlChunks.map((c: any) => (Array.isArray(c?.value) ? c.value.join("") : String(c ?? ""))).join(" ");
      return { rows: [] } as any;
    });

    await expect(masterDataService.deleteLineTarget(TENANT_A, TARGET_B_ID)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(capturedSql).toMatch(/tenant_id/i);
    expect(capturedSql).toContain(TENANT_A);
  });

  it("maintenanceService.generateReport filters assets query strictly by Tenant A tenant_id", async () => {
    vi.spyOn(db, "select").mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: REPORT_A_ID,
              tenantId: TENANT_A,
              reportCode: "RPT-A-01",
              targetModule: "assets",
            },
          ],
        }),
      }),
    } as any);

    vi.spyOn(db, "update").mockReturnValue({
      set: () => ({
        where: async () => [],
      }),
    } as any);

    const querySpy = vi.spyOn(pool, "query").mockImplementation(async (text: any, params: any) => {
      expect(String(text)).toMatch(/WHERE\s+tenant_id\s*=\s*\$1/i);
      expect(params).toEqual([TENANT_A]);
      // Only Tenant A assets are returned; Tenant B's asset must not appear
      return {
        rows: [
          {
            id: "asset-a-1",
            asset_code: "AST-A-01",
            name: "Smokehouse A",
            model_number: "SMK-1",
            manufacturer: "Acme",
            critical_level: "IMPORTANT_P2",
            status: "OPERATIONAL",
            health_percent: 95,
            mtbf_hours: 120,
            mttr_hours: 1.2,
          },
        ],
      } as any;
    });

    const report = await maintenanceService.generateReport(TENANT_A, REPORT_A_ID, "CSV");
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(report.csv).toContain("AST-A-01");
    expect(report.csv).not.toContain("AST-B-");
    expect(report.rows).toHaveLength(1);
  });

  it("Tenant A cannot attach Tenant B's production line when creating a production order", async () => {
    const fakeClient = {
      query: vi.fn(async (sqlText: string, params: any[] = []) => {
        if (/FROM public\.plants/i.test(sqlText)) {
          expect(sqlText).toMatch(/tenant_id/i);
          expect(params).toContain(TENANT_A);
          return { rows: [{ id: PLANT_A_ID }] };
        }
        if (/FROM public\.skus/i.test(sqlText)) {
          expect(sqlText).toMatch(/tenant_id/i);
          return { rows: [{ id: SKU_A_ID, name: "Beef Trim", sku_code: "RM-01", uom: "kg" }] };
        }
        if (/FROM public\.production_lines/i.test(sqlText)) {
          expect(sqlText).toMatch(/tenant_id/i);
          expect(params).toContain(TENANT_A);
          expect(params).toContain(LINE_B_ID);
          // Tenant B's line does not exist under Tenant A
          return { rows: [] };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };

    vi.spyOn(pool, "connect").mockResolvedValue(fakeClient as any);

    await expect(
      productionService.createOrder(TENANT_A, PLANT_A_ID, {
        orderType: "PROCESSING",
        plantId: PLANT_A_ID,
        skuId: SKU_A_ID,
        lineId: LINE_B_ID,
        quantity: 100,
        uom: "kg",
      })
    ).rejects.toThrow("Selected line does not exist");

    expect(fakeClient.release).toHaveBeenCalled();
  });

  it("Tenant A cannot attach Tenant B's production line when updating a production order", async () => {
    const fakeClient = {
      query: vi.fn(async (sqlText: string, params: any[] = []) => {
        if (/FROM public\.production_orders/i.test(sqlText)) {
          return {
            rows: [
              {
                id: "00000000-0000-4000-8000-0000000000a9",
                tenant_id: TENANT_A,
                company_id: null,
                plant_id: PLANT_A_ID,
                sku_id: SKU_A_ID,
                order_type: "PROCESSING",
                status: "PLANNED",
                order_number: "PO-A-01",
              },
            ],
          };
        }
        if (/FROM public\.production_lines/i.test(sqlText)) {
          expect(sqlText).toMatch(/tenant_id/i);
          expect(params).toContain(TENANT_A);
          expect(params).toContain(LINE_B_ID);
          return { rows: [] };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };

    vi.spyOn(pool, "connect").mockResolvedValue(fakeClient as any);

    await expect(
      productionService.updateOrder(TENANT_A, "PO-A-01", { lineId: LINE_B_ID })
    ).rejects.toThrow("Selected line does not exist");

    expect(fakeClient.release).toHaveBeenCalled();
  });
});
