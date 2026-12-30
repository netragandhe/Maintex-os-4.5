import bcrypt from "bcryptjs";
import { and, eq, isNull, or } from "drizzle-orm";
import { db, pool } from "../config/database.js";
import {
  tenants,
  plants,
  companies,
  users,
  roles,
  userRoles,
  subscriptions,
  tenantModules,
  workCenters,
  productionLines,
  skus,
  boms,
  bomItems,
  routings,
  routingSteps,
  suppliers,
  warehouses,
  locationBins,
  inventoryLots,
  qualitySpecs,
  preopChecks,
  assets,
  pmSchedules,
  spareParts,
  customerOrders,
  failureCodes,
  qualityHolds,
} from "../db/schema/index.js";
import { authService } from "../modules/auth/auth.service.js";
import { CORE_MODULES } from "../config/planModules.js";
import { adminService } from "../modules/admin/admin.service.js";

export const DEMO_TENANT_ID = "00000000-0000-4000-8000-00000000d300";
export const DEMO_TENANT_NAME = "Demo Meats Pvt Ltd";
export const DEMO_PLANT_ID = "00000000-0000-4000-8000-00000000d301";
const DEMO_COMPANY_ID = "00000000-0000-4000-8000-00000000d302";
const DEMO_WC_PROC_ID = "00000000-0000-4000-8000-00000000d305";
const DEMO_WC_PACK_ID = "00000000-0000-4000-8000-00000000d306";
const DEMO_LINE_PROC_ID = "00000000-0000-4000-8000-00000000d311";
const DEMO_LINE_PACK_ID = "00000000-0000-4000-8000-00000000d312";
const DEMO_SKU_RM_ID = "00000000-0000-4000-8000-00000000d321";
const DEMO_SKU_FG_ID = "00000000-0000-4000-8000-00000000d322";
const DEMO_SKU_PK_ID = "00000000-0000-4000-8000-00000000d323";
const DEMO_BOM_ID = "00000000-0000-4000-8000-00000000d331";
const DEMO_SUPPLIER_ID = "00000000-0000-4000-8000-00000000d341";
const DEMO_WH_ID = "00000000-0000-4000-8000-00000000d345";
const DEMO_BIN_RM_COOLER = "00000000-0000-4000-8000-00000000d346";
const DEMO_BIN_FG_FREEZER = "00000000-0000-4000-8000-00000000d347";
const DEMO_BIN_QUARANTINE = "00000000-0000-4000-8000-00000000d348";
const DEMO_BIN_STAGING = "00000000-0000-4000-8000-00000000d349";
const DEMO_RM_LOT_ID = "00000000-0000-4000-8000-00000000d351";
const DEMO_PK_LOT_ID = "00000000-0000-4000-8000-00000000d352";
const DEMO_CCP_COOK_SPEC_ID = "00000000-0000-4000-8000-00000000d361";
const DEMO_CCP_CHILL_SPEC_ID = "00000000-0000-4000-8000-00000000d362";
const DEMO_ASSET_1_ID = "00000000-0000-4000-8000-00000000d371";
const DEMO_ASSET_2_ID = "00000000-0000-4000-8000-00000000d372";
const DEMO_SPARE_1_ID = "00000000-0000-4000-8000-00000000d375";
const DEMO_SPARE_2_ID = "00000000-0000-4000-8000-00000000d376";
const DEMO_SPARE_3_ID = "00000000-0000-4000-8000-00000000d377";
const DEMO_SPARE_4_ID = "00000000-0000-4000-8000-00000000d378";
const DEMO_PM_PLAN_ID = "00000000-0000-4000-8000-00000000d381";
const DEMO_SHIFT_A_ID = "00000000-0000-4000-8000-00000000d391";
const DEMO_SHIFT_B_ID = "00000000-0000-4000-8000-00000000d392";
const DEMO_SHIFT_C_ID = "00000000-0000-4000-8000-00000000d393";
const DEMO_ROUTING_ID = "00000000-0000-4000-8000-00000000d3a1";

export const DEMO_PASSWORD = "DemoUser123!";
export const DEMO_PIN = "4829";

export const DEMO_SHIFTS = [
  { id: DEMO_SHIFT_A_ID, code: "SHIFT-A", name: "Shift A (Day)", startTime: "06:00", endTime: "14:00" },
  { id: DEMO_SHIFT_B_ID, code: "SHIFT-B", name: "Shift B (Evening)", startTime: "14:00", endTime: "22:00" },
  { id: DEMO_SHIFT_C_ID, code: "SHIFT-C", name: "Shift C (Night)", startTime: "22:00", endTime: "06:00" },
] as const;

export const DEMO_USERS = [
  { roleCode: "admin", email: "admin@demomeats.local", firstName: "Demo", lastName: "Admin" },
  { roleCode: "planner", email: "planner@demomeats.local", firstName: "Demo", lastName: "Planner" },
  { roleCode: "warehouse", email: "warehouse@demomeats.local", firstName: "Demo", lastName: "Warehouse" },
  { roleCode: "operator", email: "operator@demomeats.local", firstName: "Demo", lastName: "Operator" },
  { roleCode: "line_lead", email: "linelead@demomeats.local", firstName: "Demo", lastName: "LineLead" },
  { roleCode: "supervisor", email: "supervisor@demomeats.local", firstName: "Demo", lastName: "Supervisor" },
  { roleCode: "quality", email: "quality@demomeats.local", firstName: "Demo", lastName: "Quality" },
  { roleCode: "maintenance", email: "maintenance@demomeats.local", firstName: "Demo", lastName: "Maintenance" },
  { roleCode: "ci_engineer", email: "ci@demomeats.local", firstName: "Demo", lastName: "CIEngineer" },
  { roleCode: "plant_manager", email: "plantmanager@demomeats.local", firstName: "Demo", lastName: "PlantManager" },
  { roleCode: "executive", email: "executive@demomeats.local", firstName: "Demo", lastName: "Executive" },
] as const;

const DEMO_DEVIATION_CATEGORIES = [
  { id: "dm-cat-1", code: "TEMP_EXCURSION", name: "Temperature excursion", description: "Cook or chill temperature outside CCP critical limits" },
  { id: "dm-cat-2", code: "FOREIGN_MATERIAL", name: "Foreign material", description: "Suspected metal, plastic, or physical contaminant" },
  { id: "dm-cat-3", code: "ALLERGEN", name: "Allergen", description: "Cross-contact or undeclared allergen risk" },
  { id: "dm-cat-4", code: "LABELLING", name: "Labelling", description: "Incorrect lot code, date, or nutrition label" },
  { id: "dm-cat-5", code: "SANITATION", name: "Sanitation", description: "Failed pre-op inspection or ATP swab excursion" },
];

export async function seedDemoShifts(queryable: { query: (text: string, params?: any[]) => Promise<any> } = pool) {
  let inserted = 0;
  let skipped = 0;
  for (const s of DEMO_SHIFTS) {
    const res = await queryable.query(
      `INSERT INTO public.shifts (id, tenant_id, plant_id, code, name, start_time, end_time, is_active, line, shift_status)
       SELECT $1::uuid, $2::uuid, $3::uuid, $4::text, $5::text, $6::text, $7::text, true, 'Processing Line 1', 'Scheduled'
        WHERE NOT EXISTS (
          SELECT 1 FROM public.shifts existing
           WHERE existing.tenant_id = $2::uuid
             AND existing.plant_id = $3::uuid
             AND (UPPER(existing.code) = UPPER($4::text) OR existing.id = $1::uuid)
        )
       RETURNING id`,
      [s.id, DEMO_TENANT_ID, DEMO_PLANT_ID, s.code, s.name, s.startTime, s.endTime]
    );
    if ((res?.rowCount ?? 0) > 0) inserted += 1;
    else skipped += 1;
  }
  return { inserted, skipped };
}

export async function seedDemoCompany() {
  // 1. Tenant + Deviation Categories (stored in tenants.settings.deviation_categories)
  await db
    .insert(tenants)
    .values({
      id: DEMO_TENANT_ID,
      name: DEMO_TENANT_NAME,
      slug: "demo-meats-pvt-ltd",
      status: "ACTIVE",
      settings: { deviation_categories: DEMO_DEVIATION_CATEGORIES },
    })
    .onConflictDoNothing();

  // Ensure deviation categories exist on re-run without overwriting other settings
  await pool.query(
    `UPDATE public.tenants
        SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('deviation_categories', $2::jsonb),
            updated_at = NOW()
      WHERE id = $1::uuid
        AND (settings IS NULL OR settings->'deviation_categories' IS NULL OR jsonb_array_length(settings->'deviation_categories') = 0)`,
    [DEMO_TENANT_ID, JSON.stringify(DEMO_DEVIATION_CATEGORIES)]
  );

  // 2. Active Enterprise Subscription & All Modules Enabled
  const existingSub = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, DEMO_TENANT_ID))
    .limit(1);
  if (existingSub.length === 0) {
    let planRes = await pool.query(`SELECT id, name FROM public.plans WHERE LOWER(name) LIKE '%enterprise%' OR LOWER(id) LIKE '%enterprise%' LIMIT 1`);
    if (planRes.rows.length === 0) {
      planRes = await pool.query(`SELECT id, name FROM public.plans LIMIT 1`);
    }
    let planId = planRes.rows[0]?.id;
    let planName = planRes.rows[0]?.name || "Enterprise";
    if (!planId) {
      const insPlan = await pool.query(
        `INSERT INTO public.plans (id, name, modules) VALUES ('enterprise', 'Enterprise', $1::jsonb)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name RETURNING id, name`,
        [JSON.stringify(CORE_MODULES)]
      );
      planId = insPlan.rows[0].id;
      planName = insPlan.rows[0].name;
    }
    await db.insert(subscriptions).values({
      tenantId: DEMO_TENANT_ID,
      planId,
      planName,
      billingCycle: "ANNUAL",
      amount: "0.00",
      status: "ACTIVE",
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 365 * 86400000),
    });
  }
  for (const mod of CORE_MODULES) {
    await db
      .insert(tenantModules)
      .values({ tenantId: DEMO_TENANT_ID, moduleKey: mod, isEnabled: true })
      .onConflictDoNothing();
  }

  // 3. Company + Plant + Work Centers + 2 Lines + 3 Shifts (A/B/C)
  await db
    .insert(companies)
    .values({
      id: DEMO_COMPANY_ID,
      tenantId: DEMO_TENANT_ID,
      code: "DM-CO-01",
      name: DEMO_TENANT_NAME,
      industry: "Meat & Food Processing",
      status: "Active",
    })
    .onConflictDoNothing();

  await db
    .insert(plants)
    .values({
      id: DEMO_PLANT_ID,
      tenantId: DEMO_TENANT_ID,
      code: "DM-PLT-01",
      name: "Demo Processing Plant 1",
      city: "Chicago",
      state: "IL",
      country: "USA",
      timezone: "America/Chicago",
    })
    .onConflictDoNothing();

  await pool.query(
    `UPDATE public.plants SET timezone = 'America/Chicago' WHERE id = $1::uuid AND tenant_id = $2::uuid`,
    [DEMO_PLANT_ID, DEMO_TENANT_ID]
  );

  await db
    .insert(workCenters)
    .values([
      {
        id: DEMO_WC_PROC_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        code: "WC-DM-PROC",
        name: "Thermal Processing & Smokehouse",
        category: "PROCESSING",
        capacityPerHour: "500.00",
        hourlyRate: "450.00",
        isActive: true,
      },
      {
        id: DEMO_WC_PACK_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        code: "WC-DM-PACK",
        name: "Vacuum Packaging & Labelling",
        category: "PACKAGING",
        capacityPerHour: "1200.00",
        hourlyRate: "320.00",
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(productionLines)
    .values([
      {
        id: DEMO_LINE_PROC_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        workCenterId: DEMO_WC_PROC_ID,
        code: "DM-LINE-01",
        name: "Processing Line 1",
        lineType: "PROCESSING",
        status: "RUNNING",
        nominalSpeedBpm: 8,
      },
      {
        id: DEMO_LINE_PACK_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        workCenterId: DEMO_WC_PACK_ID,
        code: "DM-LINE-02",
        name: "Packaging Line 1",
        lineType: "PACKAGING",
        status: "RUNNING",
        nominalSpeedBpm: 20,
      },
    ])
    .onConflictDoNothing();

  await seedDemoShifts(pool);

  // 4. Users for every role + PIN set via authService.setDigitalSignaturePin
  const pwHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const seededUsers: Record<string, { id: string; email: string }> = {};

  for (const u of DEMO_USERS) {
    let [roleRow] = await db
      .select()
      .from(roles)
      .where(and(eq(roles.code, u.roleCode), or(isNull(roles.tenantId), eq(roles.tenantId, DEMO_TENANT_ID))))
      .limit(1);
    if (!roleRow) {
      [roleRow] = await db
        .insert(roles)
        .values({ tenantId: DEMO_TENANT_ID, code: u.roleCode, name: u.roleCode.replace(/_/g, " "), isSystem: false })
        .returning();
    }

    let [userRow] = await db.select().from(users).where(eq(users.email, u.email)).limit(1);
    if (!userRow) {
      [userRow] = await db
        .insert(users)
        .values({
          tenantId: DEMO_TENANT_ID,
          plantId: DEMO_PLANT_ID,
          email: u.email,
          passwordHash: pwHash,
          firstName: u.firstName,
          lastName: u.lastName,
          roleId: roleRow.id,
          status: "ACTIVE",
        })
        .returning();
    } else if (userRow.roleId !== roleRow.id) {
      await db.update(users).set({ roleId: roleRow.id }).where(and(eq(users.id, userRow.id), eq(users.tenantId, DEMO_TENANT_ID)));
      await db.delete(userRoles).where(eq(userRoles.userId, userRow.id));
    }

    await db
      .insert(userRoles)
      .values({ userId: userRow.id, roleId: roleRow.id, plantId: DEMO_PLANT_ID })
      .onConflictDoNothing();

    await authService.setDigitalSignaturePin(userRow.id, DEMO_TENANT_ID, DEMO_PASSWORD, DEMO_PIN);
    seededUsers[u.roleCode] = { id: userRow.id, email: userRow.email };
  }

  // 5. SKUs (RM + FG + Packaging) + Approved ACTIVE BOM
  await db
    .insert(skus)
    .values([
      {
        id: DEMO_SKU_RM_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuCode: "DM-RM-BEEF-01",
        name: "Beef Trim 80/20",
        category: "RAW_MATERIAL",
        uom: "kg",
        shelfLifeDays: 14,
        pickingPolicy: "FEFO",
      },
      {
        id: DEMO_SKU_FG_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuCode: "DM-FG-STRIP-01",
        name: "Demo Smoked Beef Strips 250g",
        category: "FINISHED_GOODS",
        uom: "Packs",
        shelfLifeDays: 90,
        pickingPolicy: "FEFO",
      },
      {
        id: DEMO_SKU_PK_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuCode: "DM-PK-TRAY-01",
        name: "Vacuum Tray & Film 250g",
        category: "PACKAGING",
        uom: "Trays",
        shelfLifeDays: 730,
        pickingPolicy: "FIFO",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(boms)
    .values({
      id: DEMO_BOM_ID,
      tenantId: DEMO_TENANT_ID,
      skuId: DEMO_SKU_FG_ID,
      bomNumber: "BOM-DM-001",
      name: "Smoked Beef Strips BOM v1.0",
      version: "1.0",
      status: "ACTIVE",
      approvalStatus: "Approved",
      isDefault: true,
      batchSize: "100.00",
      batchUom: "Packs",
      yieldPercent: "98.00",
      createdBy: "Demo Admin",
    })
    .onConflictDoNothing();

  const existingBomItems = await db
    .select({ id: bomItems.id, componentSkuId: bomItems.componentSkuId })
    .from(bomItems)
    .where(eq(bomItems.bomId, DEMO_BOM_ID));
  const hasRmItem = existingBomItems.some((i) => i.componentSkuId === DEMO_SKU_RM_ID);
  const hasPkItem = existingBomItems.some((i) => i.componentSkuId === DEMO_SKU_PK_ID);
  if (!hasRmItem) {
    await db.insert(bomItems).values({
      bomId: DEMO_BOM_ID,
      componentSkuId: DEMO_SKU_RM_ID,
      componentName: "Beef Trim 80/20",
      skuCode: "DM-RM-BEEF-01",
      quantity: "30.0000", // 30 kg per 100-pack batch (= 0.3 kg/pack)
      uom: "kg",
      scrapPercentage: "2.00",
      sequence: 1,
      stage: "PROCESSING",
    });
  }
  if (!hasPkItem) {
    await db.insert(bomItems).values({
      bomId: DEMO_BOM_ID,
      componentSkuId: DEMO_SKU_PK_ID,
      componentName: "Vacuum Tray & Film 250g",
      skuCode: "DM-PK-TRAY-01",
      quantity: "100.0000", // 100 trays per 100-pack batch (= 1 tray/pack)
      uom: "Trays",
      scrapPercentage: "1.00",
      sequence: 2,
      stage: "PACKAGING",
    });
  }

  // 6. Routing + 4 Routing Steps (Grind/Marinate -> Smoke/Cook CCP -> Chill -> Pack)
  await db
    .insert(routings)
    .values({
      id: DEMO_ROUTING_ID,
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      routingCode: "RTG-DM-STRIP-01",
      skuId: DEMO_SKU_FG_ID,
      lineId: DEMO_LINE_PROC_ID,
      revision: "R1",
      approvalStatus: "Approved",
      status: "Active",
      stdRunRateBph: 500,
      setupDurationMin: 30,
      expectedYieldPct: "98.00",
      notes: "Standard smoked beef strip thermal processing and vacuum packaging routing.",
    })
    .onConflictDoNothing();

  const existingSteps = await db
    .select({ id: routingSteps.id })
    .from(routingSteps)
    .where(eq(routingSteps.routingId, DEMO_ROUTING_ID))
    .limit(1);
  if (existingSteps.length === 0) {
    await db.insert(routingSteps).values([
      {
        routingId: DEMO_ROUTING_ID,
        sequence: 10,
        operationCode: "OP-10",
        operationName: "Grind & Marinate",
        workCenterId: DEMO_WC_PROC_ID,
        stdDurationMin: "30.00",
        setupDurationMin: "10.00",
        crewSize: 2,
        isQualityGate: false,
        instructions: "Coarse grind beef trim 80/20 and blend seasoning marinade at <= 4°C.",
      },
      {
        routingId: DEMO_ROUTING_ID,
        sequence: 20,
        operationCode: "OP-20",
        operationName: "Smoke & Cook (CCP)",
        workCenterId: DEMO_WC_PROC_ID,
        stdDurationMin: "90.00",
        setupDurationMin: "15.00",
        crewSize: 1,
        isQualityGate: true,
        instructions: "Smoke/cook until core temperature reaches 72°C - 85°C (target 76°C). Sign off CCP with PIN.",
      },
      {
        routingId: DEMO_ROUTING_ID,
        sequence: 30,
        operationCode: "OP-30",
        operationName: "Chill",
        workCenterId: DEMO_WC_PROC_ID,
        stdDurationMin: "45.00",
        setupDurationMin: "5.00",
        crewSize: 1,
        isQualityGate: true,
        instructions: "Rapid chill cooked strips to core temperature 0°C - 4°C (target 2°C).",
      },
      {
        routingId: DEMO_ROUTING_ID,
        sequence: 40,
        operationCode: "OP-40",
        operationName: "Vacuum Pack & Label",
        workCenterId: DEMO_WC_PACK_ID,
        stdDurationMin: "40.00",
        setupDurationMin: "10.00",
        crewSize: 2,
        isQualityGate: false,
        instructions: "Vacuum seal 250g portions into DM-PK-TRAY-01, inspect seal integrity, apply lot label.",
      },
    ]);
  }

  // 7. Supplier + Warehouse + Bins + Stock Lots (placed in bins)
  await db
    .insert(suppliers)
    .values({
      id: DEMO_SUPPLIER_ID,
      tenantId: DEMO_TENANT_ID,
      supplierCode: "SUP-DM-01",
      name: "Midwest Ranchers Co.",
      category: "Raw Meat",
      materialsSupplied: "Beef Trim 80/20",
      status: "APPROVED",
    })
    .onConflictDoNothing();

  await db
    .insert(warehouses)
    .values({
      id: DEMO_WH_ID,
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      code: "WH-DM-01",
      name: "Demo Cold & Dry Warehouse",
      type: "RAW_AND_FINISHED",
      isActive: true,
    })
    .onConflictDoNothing();

  await db
    .insert(locationBins)
    .values([
      { id: DEMO_BIN_RM_COOLER, warehouseId: DEMO_WH_ID, binCode: "RM-COOL-01", aisle: "A", rack: "01", shelf: "01", bin: "01", zone: "COLD_CHAIN", maxCapacity: "10000.0000", isOccupied: true },
      { id: DEMO_BIN_FG_FREEZER, warehouseId: DEMO_WH_ID, binCode: "FG-FRZ-01", aisle: "B", rack: "01", shelf: "01", bin: "01", zone: "FROZEN", maxCapacity: "10000.0000", isOccupied: false },
      { id: DEMO_BIN_QUARANTINE, warehouseId: DEMO_WH_ID, binCode: "QA-HOLD-01", aisle: "Q", rack: "01", shelf: "01", bin: "01", zone: "QUARANTINE", maxCapacity: "5000.0000", isOccupied: false },
      { id: DEMO_BIN_STAGING, warehouseId: DEMO_WH_ID, binCode: "STG-DISP-01", aisle: "S", rack: "01", shelf: "01", bin: "01", zone: "STAGING", maxCapacity: "10000.0000", isOccupied: true },
    ])
    .onConflictDoNothing();

  await db
    .insert(inventoryLots)
    .values([
      {
        id: DEMO_RM_LOT_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuId: DEMO_SKU_RM_ID,
        lotNumber: "LOT-DM-RM-001",
        lotType: "RAW_MATERIAL",
        supplierName: "Midwest Ranchers Co.",
        initialQuantity: "500.0000",
        currentQuantity: "500.0000",
        uom: "kg",
        locationBinId: DEMO_BIN_RM_COOLER,
        companyId: DEMO_COMPANY_ID,
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 14 * 86400000),
      },
      {
        id: DEMO_PK_LOT_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuId: DEMO_SKU_PK_ID,
        lotNumber: "LOT-DM-PK-001",
        lotType: "PACKAGING",
        supplierName: "Midwest Packaging Supply",
        initialQuantity: "5000.0000",
        currentQuantity: "5000.0000",
        uom: "Trays",
        locationBinId: DEMO_BIN_STAGING,
        companyId: DEMO_COMPANY_ID,
        status: "RELEASED",
        expiryDate: new Date(Date.now() + 365 * 86400000),
      },
    ])
    .onConflictDoNothing();

  // 8. Quality Specs (CCP cook + chill) & Pre-Op Checklist items
  await db
    .insert(qualitySpecs)
    .values([
      {
        id: DEMO_CCP_COOK_SPEC_ID,
        tenantId: DEMO_TENANT_ID,
        specId: "CCP-COOK-01",
        skuId: DEMO_SKU_FG_ID,
        parameter: "Thermal Cook Core Temp",
        parameterName: "Thermal Cook Core Temp",
        min: "72",
        max: "85",
        minTolerance: "72",
        maxTolerance: "85",
        targetValue: "76",
        uom: "C",
        criticality: "CCP",
        isCCP: true,
        approvalStatus: "Approved",
        status: "Active",
      },
      {
        id: DEMO_CCP_CHILL_SPEC_ID,
        tenantId: DEMO_TENANT_ID,
        specId: "CCP-CHILL-01",
        skuId: DEMO_SKU_FG_ID,
        parameter: "Post-Cook Chill Core Temp",
        parameterName: "Post-Cook Chill Core Temp",
        min: "0",
        max: "4",
        minTolerance: "0",
        maxTolerance: "4",
        targetValue: "2",
        uom: "C",
        criticality: "CCP",
        isCCP: true,
        approvalStatus: "Approved",
        status: "Active",
      },
    ])
    .onConflictDoNothing();

  const existingPreOp = await db
    .select({ id: preopChecks.id })
    .from(preopChecks)
    .where(eq(preopChecks.tenantId, DEMO_TENANT_ID))
    .limit(1);
  if (existingPreOp.length === 0) {
    await db.insert(preopChecks).values([
      { id: "00000000-0000-4000-8000-00000000d363", tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, lineId: DEMO_LINE_PROC_ID, lineName: "Processing Line 1", category: "Sanitation & ATP Swab", name: "Grinder contact surface ATP swab", spec: "< 10 RLU", criticality: "Critical GMP", method: "Luminescence Swab" },
      { id: "00000000-0000-4000-8000-00000000d364", tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, lineId: DEMO_LINE_PROC_ID, lineName: "Processing Line 1", category: "Equipment Integrity", name: "Smokehouse probe calibration check", spec: "±0.5°C verified", criticality: "Critical CCP", method: "Reference Thermometer" },
      { id: "00000000-0000-4000-8000-00000000d365", tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, lineId: DEMO_LINE_PROC_ID, lineName: "Processing Line 1", category: "Temperature Control", name: "Prep room ambient temp", spec: "<= 4°C", criticality: "Major GMP", method: "Wall Sensor" },
      { id: "00000000-0000-4000-8000-00000000d366", tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, lineId: DEMO_LINE_PACK_ID, lineName: "Packaging Line 1", category: "Allergen & Clearance", name: "Previous run label/film clearance", spec: "Zero residual materials", criticality: "Critical GMP", method: "Visual Inspection" },
      { id: "00000000-0000-4000-8000-00000000d367", tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, lineId: DEMO_LINE_PACK_ID, lineName: "Packaging Line 1", category: "Packaging Integrity", name: "Vacuum sealer gasket & jaw check", spec: "Clean, intact, no tears", criticality: "Major GMP", method: "Visual & Seal Test" },
      { id: "00000000-0000-4000-8000-00000000d368", tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, lineId: DEMO_LINE_PACK_ID, lineName: "Packaging Line 1", category: "Foreign Material", name: "Metal detector test wand check", spec: "Fe/Non-Fe/SS rejected", criticality: "Critical CCP", method: "Test Wand Challenge" },
    ]);
  }

  // 9. Assets + 4 Spare Parts + PM Plan
  await db
    .insert(assets)
    .values([
      {
        id: DEMO_ASSET_1_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        lineId: DEMO_LINE_PROC_ID,
        assetId: "DM-AST-01",
        assetCode: "DM-AST-01",
        name: "Smokehouse Oven #1",
        type: "Thermal Processing",
        status: "RUNNING",
      },
      {
        id: DEMO_ASSET_2_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        lineId: DEMO_LINE_PACK_ID,
        assetId: "DM-AST-02",
        assetCode: "DM-AST-02",
        name: "Vacuum Sealer #1",
        type: "Packaging",
        status: "RUNNING",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(spareParts)
    .values([
      { id: DEMO_SPARE_1_ID, tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, partNumber: "DM-SP-RTD-01", name: "Smokehouse RTD Core Probe PT100", category: "ELECTRICAL", currentStock: 6, minStockLevel: 2, unitCost: "145.00", binLocation: "M-BIN-DM-01", supplierName: "Midwest Industrial Controls", linkedAssets: "DM-AST-01" },
      { id: DEMO_SPARE_2_ID, tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, partNumber: "DM-SP-GSK-01", name: "Smokehouse Door Silicone Gasket", category: "MECHANICAL", currentStock: 4, minStockLevel: 2, unitCost: "85.00", binLocation: "M-BIN-DM-02", supplierName: "Chicago Seal Co.", linkedAssets: "DM-AST-01" },
      { id: DEMO_SPARE_3_ID, tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, partNumber: "DM-SP-VAC-01", name: "Vacuum Pump Oil Filter Kit", category: "MECHANICAL", currentStock: 8, minStockLevel: 3, unitCost: "62.00", binLocation: "M-BIN-DM-03", supplierName: "Midwest Packaging Supply", linkedAssets: "DM-AST-02" },
      { id: DEMO_SPARE_4_ID, tenantId: DEMO_TENANT_ID, plantId: DEMO_PLANT_ID, partNumber: "DM-SP-BAR-01", name: "Sealer Heat Bar Wire Element", category: "ELECTRICAL", currentStock: 2, minStockLevel: 3, unitCost: "110.00", binLocation: "M-BIN-DM-04", supplierName: "Midwest Packaging Supply", linkedAssets: "DM-AST-02" },
    ])
    .onConflictDoNothing();

  await db
    .insert(pmSchedules)
    .values({
      id: DEMO_PM_PLAN_ID,
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      assetId: DEMO_ASSET_1_ID,
      scheduleCode: "PM-DM-001",
      title: "Weekly Smokehouse Thermal Calibration",
      frequency: "WEEKLY",
      intervalDays: 7,
      nextDueDate: new Date(Date.now() + 7 * 86400000),
      status: "SCHEDULED",
    })
    .onConflictDoNothing();

  // 10. Line Targets (2 lines x 3 shifts, only if tenant_id column exists on line_targets)
  const ltColRes = await pool.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'line_targets' AND column_name = 'tenant_id' LIMIT 1`
  );
  if (ltColRes.rows.length > 0) {
    const lineTargetRows = [
      { id: "00000000-0000-4000-8000-00000000d3b1", targetId: "TGT-DM-L1-A", lineId: DEMO_LINE_PROC_ID, lineName: "Processing Line 1", shift: "Shift A (Day)", qty: 400 },
      { id: "00000000-0000-4000-8000-00000000d3b2", targetId: "TGT-DM-L1-B", lineId: DEMO_LINE_PROC_ID, lineName: "Processing Line 1", shift: "Shift B (Evening)", qty: 400 },
      { id: "00000000-0000-4000-8000-00000000d3b3", targetId: "TGT-DM-L1-C", lineId: DEMO_LINE_PROC_ID, lineName: "Processing Line 1", shift: "Shift C (Night)", qty: 300 },
      { id: "00000000-0000-4000-8000-00000000d3b4", targetId: "TGT-DM-L2-A", lineId: DEMO_LINE_PACK_ID, lineName: "Packaging Line 1", shift: "Shift A (Day)", qty: 1000 },
      { id: "00000000-0000-4000-8000-00000000d3b5", targetId: "TGT-DM-L2-B", lineId: DEMO_LINE_PACK_ID, lineName: "Packaging Line 1", shift: "Shift B (Evening)", qty: 1000 },
      { id: "00000000-0000-4000-8000-00000000d3b6", targetId: "TGT-DM-L2-C", lineId: DEMO_LINE_PACK_ID, lineName: "Packaging Line 1", shift: "Shift C (Night)", qty: 800 },
    ];
    for (const lt of lineTargetRows) {
      await pool.query(
        `INSERT INTO public.line_targets (id, tenant_id, target_id, plant_id, line_id, line_name, sku_id, sku_code, sku_name, shift, target_quantity, planned_oee, status, effective_date, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, 'DM-FG-STRIP-01', 'Demo Smoked Beef Strips 250g', $8, $9, 85, 'Active', CURRENT_DATE, NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
        [lt.id, DEMO_TENANT_ID, lt.targetId, DEMO_PLANT_ID, lt.lineId, lt.lineName, DEMO_SKU_FG_ID, lt.shift, lt.qty]
      );
    }
  }

  // 11. 12 weeks of fulfilled customer_orders (3 customers, varying qty) + 2 open confirmed orders
  const customers = ["Midwest Fresh Foods", "Heartland Grocers", "Great Lakes Deli"];
  const quantities = [140, 180, 160, 210, 190, 230, 175, 220, 240, 200, 215, 250];
  const nowMs = Date.now();
  const orderRows = [];

  for (let i = 0; i < 12; i++) {
    const weeksAgo = 12 - i;
    const reqDate = new Date(nowMs - weeksAgo * 7 * 86400000);
    const hexSuffix = (0xc1 + i).toString(16).padStart(2, "0");
    orderRows.push({
      id: `00000000-0000-4000-8000-00000000d3${hexSuffix}`,
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      orderNumber: `CO-DM-H${String(i + 1).padStart(2, "0")}`,
      customerName: customers[i % customers.length],
      skuId: DEMO_SKU_FG_ID,
      quantity: `${quantities[i]}.00`,
      uom: "Packs",
      priority: "NORMAL",
      requestedDate: reqDate,
      scheduledDate: reqDate,
      status: "FULFILLED",
      deliveryAddress: "Chicago Distribution Center, IL",
    });
  }

  // 2 open confirmed orders for walkthrough / planning
  orderRows.push(
    {
      id: "00000000-0000-4000-8000-00000000d3cd",
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      orderNumber: "CO-DM-OPEN-01",
      customerName: "Midwest Fresh Foods",
      skuId: DEMO_SKU_FG_ID,
      quantity: "200.00",
      uom: "Packs",
      priority: "URGENT",
      requestedDate: new Date(nowMs + 3 * 86400000),
      scheduledDate: null,
      status: "CONFIRMED",
      deliveryAddress: "1200 W Fulton Market, Chicago, IL",
    },
    {
      id: "00000000-0000-4000-8000-00000000d3ce",
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      orderNumber: "CO-DM-OPEN-02",
      customerName: "Heartland Grocers",
      skuId: DEMO_SKU_FG_ID,
      quantity: "150.00",
      uom: "Packs",
      priority: "NORMAL",
      requestedDate: new Date(nowMs + 7 * 86400000),
      scheduledDate: null,
      status: "CONFIRMED",
      deliveryAddress: "850 N Lake Shore Dr, Chicago, IL",
    }
  );

  await db.insert(customerOrders).values(orderRows).onConflictDoNothing();

  // Failure codes per category (F08/F10/F15 — idempotent demo data for DEMO_TENANT_ID only)
  const demoFailureCodes = [
    { id: "00000000-0000-4000-8000-00000000d3b1", code: "MEC-01", symptom: "Conveyor belt drive slippage", category: "Mechanical", standardResolution: "Inspect tensioner and replace drive belt" },
    { id: "00000000-0000-4000-8000-00000000d3b2", code: "ELC-01", symptom: "Motor overload trip", category: "Electrical", standardResolution: "Verify amp draw and reset thermal relay" },
    { id: "00000000-0000-4000-8000-00000000d3b3", code: "THM-01", symptom: "Smokehouse temperature drift", category: "Thermal", standardResolution: "Calibrate RTD probe and damper actuator" },
    { id: "00000000-0000-4000-8000-00000000d3b4", code: "SAF-01", symptom: "Safety interlock guard fault", category: "Safety", standardResolution: "Inspect magnetic interlock switch before restart" },
    { id: "00000000-0000-4000-8000-00000000d3b5", code: "INS-01", symptom: "Checkweigher load cell drift", category: "Instrumentation", standardResolution: "Zero and span verify with certified test weight" },
  ];
  for (const fc of demoFailureCodes) {
    await db
      .insert(failureCodes)
      .values({ ...fc, tenantId: DEMO_TENANT_ID, successCount: 1 })
      .onConflictDoNothing();
  }

  // Held & expired demo lots (0 available stock so existing stock-balance tests remain exact)
  const DEMO_HOLD_LOT_ID = "00000000-0000-4000-8000-00000000d353";
  const DEMO_EXP_LOT_ID = "00000000-0000-4000-8000-00000000d354";
  await db
    .insert(inventoryLots)
    .values([
      {
        id: DEMO_HOLD_LOT_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuId: DEMO_SKU_RM_ID,
        lotNumber: "DEMO-LOT-HOLD-01",
        lotType: "RAW_MATERIAL",
        supplierName: "Midwest Ranchers Co.",
        initialQuantity: "0.0000",
        currentQuantity: "0.0000",
        uom: "kg",
        locationBinId: DEMO_BIN_QUARANTINE,
        companyId: DEMO_COMPANY_ID,
        expiryDate: new Date(nowMs + 30 * 86400000),
        status: "HOLD",
      },
      {
        id: DEMO_EXP_LOT_ID,
        tenantId: DEMO_TENANT_ID,
        plantId: DEMO_PLANT_ID,
        skuId: DEMO_SKU_RM_ID,
        lotNumber: "DEMO-LOT-EXP-01",
        lotType: "RAW_MATERIAL",
        supplierName: "Midwest Ranchers Co.",
        initialQuantity: "0.0000",
        currentQuantity: "0.0000",
        uom: "kg",
        locationBinId: DEMO_BIN_QUARANTINE,
        companyId: DEMO_COMPANY_ID,
        expiryDate: new Date(nowMs - 10 * 86400000),
        status: "EXPIRED",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(qualityHolds)
    .values({
      id: "00000000-0000-4000-8000-00000000d365",
      tenantId: DEMO_TENANT_ID,
      plantId: DEMO_PLANT_ID,
      holdId: "DEMO-BLK-01",
      lotNumber: "DEMO-LOT-HOLD-01",
      batch: "DEMO-LOT-HOLD-01",
      reason: "Demo QA hold sample — seal integrity check",
      severity: "HIGH",
      status: "ACTIVE_HOLD",
      date: new Date().toISOString().slice(0, 10),
    })
    .onConflictDoNothing();

  // Demo Purchase Order for 30 cartons with receipts of 10 then 20 (idempotent)
  const poLines = [
    {
      skuId: DEMO_SKU_PK_ID,
      skuCode: "DM-PK-BOX-01",
      name: "Demo Vacuum Pouches",
      orderedQty: 30,
      receivedQty: 30,
      uom: "Cartons",
      receipts: [
        { receiptNumber: "DEMO-RCV-01", qty: 10, uom: "Cartons" },
        { receiptNumber: "DEMO-RCV-02", qty: 20, uom: "Cartons" },
      ],
    },
  ];
  await pool.query(
    `INSERT INTO public.purchase_orders (
      id, tenant_id, po_number, supplier_id, supplier_name, supplier_code,
      order_date, delivery_due_date, tax_amount, total_amount_usd, currency, items_count,
      status, receiving_status, buyer, priority, lines
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb)
    ON CONFLICT (id) DO NOTHING`,
    [
      "00000000-0000-4000-8000-00000000d3f1",
      DEMO_TENANT_ID,
      "DEMO-PO-001",
      DEMO_SUPPLIER_ID,
      "Midwest Protein Supply",
      "SUP-DEMO-01",
      new Date().toISOString().slice(0, 10),
      new Date(nowMs + 7 * 86400000).toISOString().slice(0, 10),
      0,
      900,
      "USD",
      1,
      "Completed",
      "Fully Received",
      "Demo Planner",
      "Standard",
      JSON.stringify(poLines),
    ]
  );

  // Default role permissions (only for roles that have none yet).
  await adminService.ensurePermissionsSeeded();

  return {
    tenantId: DEMO_TENANT_ID,
    tenantName: DEMO_TENANT_NAME,
    plantId: DEMO_PLANT_ID,
    companyId: DEMO_COMPANY_ID,
    warehouseId: DEMO_WH_ID,
    bins: {
      rmCooler: DEMO_BIN_RM_COOLER,
      fgFreezer: DEMO_BIN_FG_FREEZER,
      quarantine: DEMO_BIN_QUARANTINE,
      staging: DEMO_BIN_STAGING,
    },
    lines: { processing: DEMO_LINE_PROC_ID, packaging: DEMO_LINE_PACK_ID },
    workCenters: { processing: DEMO_WC_PROC_ID, packaging: DEMO_WC_PACK_ID },
    skus: { raw: DEMO_SKU_RM_ID, finished: DEMO_SKU_FG_ID, packaging: DEMO_SKU_PK_ID },
    bomId: DEMO_BOM_ID,
    routingId: DEMO_ROUTING_ID,
    supplierId: DEMO_SUPPLIER_ID,
    rawLotId: DEMO_RM_LOT_ID,
    packagingLotId: DEMO_PK_LOT_ID,
    ccpSpecs: { cook: DEMO_CCP_COOK_SPEC_ID, chill: DEMO_CCP_CHILL_SPEC_ID },
    assets: { oven: DEMO_ASSET_1_ID, sealer: DEMO_ASSET_2_ID },
    pmPlanId: DEMO_PM_PLAN_ID,
    users: seededUsers,
  };
}

if (process.argv[1]?.endsWith("seed-demo-company.ts")) {
  seedDemoCompany()
    .then((res) => {
      console.log(`✅ Seeded ${DEMO_TENANT_NAME}:`, {
        tenantId: res.tenantId,
        plantId: res.plantId,
        companyId: res.companyId,
        usersCount: Object.keys(res.users).length,
      });
      return pool.end();
    })
    .catch((err) => {
      console.error("❌ Demo seed failed:", err);
      process.exit(1);
    });
}
