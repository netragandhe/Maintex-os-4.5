import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { pool } from "../src/config/database.js";
import { qualityService } from "../src/modules/quality/quality.service.js";
import { warehouseService } from "../src/modules/warehouse/warehouse.service.js";

const TENANT_ID = "00000000-0000-4000-8000-00000000d400";
const PLANT_ID = "00000000-0000-4000-8000-00000000d401";
const QA_USER_ID = "00000000-0000-4000-8000-00000000d402";
const SKU_ID = "00000000-0000-4000-8000-00000000d403";
const VALID_PIN = "4829";

const RUN_TAG = randomUUID().slice(0, 8).toUpperCase();
const HOLD_1_CODE = `HLD-DEVB-${RUN_TAG}`;
const LOT_1_NUMBER = `LOT-DEVB-H1-${RUN_TAG}`;
const LOT_2_NUMBER = `LOT-DEVB-R2-${RUN_TAG}`;

describe("DevB: QA Quality Hold Release & Warehouse Recall Release Controls", () => {
  let hold1Id: string;

  beforeAll(async () => {
    const pinHash = await bcrypt.hash(VALID_PIN, 10);

    await pool.query(
      `INSERT INTO public.tenants (id, name, slug, plan, status)
       VALUES ($1::uuid, 'DevB QA Control Test Tenant', 'devb-qa-test', 'ENTERPRISE', 'ACTIVE')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_ID]
    );

    await pool.query(
      `INSERT INTO public.plants (id, tenant_id, code, name, city, state, country, timezone)
       VALUES ($1::uuid, $2::uuid, 'PLT-QA-01', 'QA Test Plant', 'Chicago', 'IL', 'USA', 'America/Chicago')
       ON CONFLICT (id) DO NOTHING`,
      [PLANT_ID, TENANT_ID]
    );

    await pool.query(
      `INSERT INTO public.users (id, tenant_id, email, password_hash, digital_signature_pin_hash, first_name, last_name, status)
       VALUES ($1::uuid, $2::uuid, 'qa-devb@test.local', 'hash', $3, 'QA', 'Lead', 'ACTIVE')
       ON CONFLICT (id) DO UPDATE SET digital_signature_pin_hash = EXCLUDED.digital_signature_pin_hash`,
      [QA_USER_ID, TENANT_ID, pinHash]
    );

    await pool.query(
      `INSERT INTO public.skus (id, tenant_id, sku_code, name, category, uom, shelf_life_days)
       VALUES ($1::uuid, $2::uuid, 'SKU-DEVB-01', 'Test Beef Trim', 'RAW_MATERIAL', 'KG', 30)
       ON CONFLICT (id) DO NOTHING`,
      [SKU_ID, TENANT_ID]
    );

    await pool.query(
      `INSERT INTO public.inventory_lots (tenant_id, plant_id, sku_id, lot_number, lot_type, initial_quantity, current_quantity, reserved_quantity, uom, status)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4, 'RAW_MATERIAL', 100, 100, 0, 'KG', 'QUARANTINED'),
         ($1::uuid, $2::uuid, $3::uuid, $5, 'RAW_MATERIAL', 100, 100, 0, 'KG', 'QUARANTINED')`,
      [TENANT_ID, PLANT_ID, SKU_ID, LOT_1_NUMBER, LOT_2_NUMBER]
    );

    const holdRes = await pool.query(
      `INSERT INTO public.quality_holds (tenant_id, plant_id, hold_id, lot_number, batch, reason, severity, status, hold_by)
       VALUES ($1::uuid, $2::uuid, $3, $4, $4, 'Microbiology pending', 'HIGH', 'ACTIVE_HOLD', $5::uuid)
       RETURNING id`,
      [TENANT_ID, PLANT_ID, HOLD_1_CODE, LOT_1_NUMBER, QA_USER_ID]
    );
    hold1Id = holdRes.rows[0].id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM public.digital_signatures WHERE tenant_id = $1::uuid AND entity_id = ANY($2::text[])`, [
      TENANT_ID,
      [hold1Id, LOT_2_NUMBER].filter(Boolean),
    ]);
    await pool.query(`DELETE FROM public.notifications WHERE tenant_id = $1::uuid`, [TENANT_ID]);
    await pool.query(`DELETE FROM public.quality_holds WHERE tenant_id = $1::uuid AND hold_id = $2`, [TENANT_ID, HOLD_1_CODE]);
    await pool.query(`DELETE FROM public.inventory_lots WHERE tenant_id = $1::uuid AND lot_number = ANY($2::text[])`, [
      TENANT_ID,
      [LOT_1_NUMBER, LOT_2_NUMBER],
    ]);
    await pool.end();
  });

  it("qualityService.releaseQualityHold enforces PIN (400/401), role (403), and releases hold + writes signature + unlocks lot", async () => {
    await expect(
      qualityService.releaseQualityHold(
        TENANT_ID,
        PLANT_ID,
        { holdId: HOLD_1_CODE, reason: "Lab cleared" },
        QA_USER_ID,
        undefined,
        "quality"
      )
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      qualityService.releaseQualityHold(
        TENANT_ID,
        PLANT_ID,
        { holdId: HOLD_1_CODE, reason: "Lab cleared", signaturePin: "0000" },
        QA_USER_ID,
        undefined,
        "quality"
      )
    ).rejects.toMatchObject({ statusCode: 401 });

    await expect(
      qualityService.releaseQualityHold(
        TENANT_ID,
        PLANT_ID,
        { holdId: HOLD_1_CODE, reason: "Lab cleared", signaturePin: VALID_PIN },
        QA_USER_ID,
        undefined,
        "supervisor"
      )
    ).rejects.toMatchObject({ statusCode: 403 });

    const res = await qualityService.releaseQualityHold(
      TENANT_ID,
      PLANT_ID,
      { holdId: HOLD_1_CODE, reason: "Microbiology swab negative", signaturePin: VALID_PIN },
      QA_USER_ID,
      undefined,
      "quality"
    );
    expect(res.status).toBe("RELEASED");

    const sigRes = await pool.query(
      `SELECT entity_type, entity_id, meaning, comments, user_id
       FROM public.digital_signatures
       WHERE tenant_id = $1::uuid AND entity_id = $2`,
      [TENANT_ID, hold1Id]
    );
    expect(sigRes.rows).toHaveLength(1);
    expect(sigRes.rows[0].entity_type).toBe("QUALITY_HOLD");
    expect(sigRes.rows[0].meaning).toBe("HOLD_RELEASED");
    expect(sigRes.rows[0].comments).toBe("Microbiology swab negative");
    expect(sigRes.rows[0].user_id).toBe(QA_USER_ID);

    const lotRes = await pool.query(
      `SELECT status FROM public.inventory_lots WHERE tenant_id = $1::uuid AND lot_number = $2`,
      [TENANT_ID, LOT_1_NUMBER]
    );
    expect(lotRes.rows[0].status).toBe("RELEASED");
  });

  it("warehouseService.simulateRecall RELEASE enforces PIN (400/401), role (403), and releases lot + writes signature", async () => {
    await expect(
      warehouseService.simulateRecall(
        TENANT_ID,
        { lotNumber: LOT_2_NUMBER, action: "RELEASE", reason: "QA cleared" },
        QA_USER_ID,
        "quality"
      )
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      warehouseService.simulateRecall(
        TENANT_ID,
        { lotNumber: LOT_2_NUMBER, action: "RELEASE", reason: "QA cleared", signaturePin: "0000" },
        QA_USER_ID,
        "quality"
      )
    ).rejects.toMatchObject({ statusCode: 401 });

    await expect(
      warehouseService.simulateRecall(
        TENANT_ID,
        { lotNumber: LOT_2_NUMBER, action: "RELEASE", reason: "QA cleared", signaturePin: VALID_PIN },
        QA_USER_ID,
        "supervisor"
      )
    ).rejects.toMatchObject({ statusCode: 403 });

    const res = await warehouseService.simulateRecall(
      TENANT_ID,
      { lotNumber: LOT_2_NUMBER, action: "RELEASE", reason: "QA cold-chain verified", signaturePin: VALID_PIN },
      QA_USER_ID,
      "quality"
    );
    expect(res.success).toBe(true);

    const sigRes = await pool.query(
      `SELECT entity_type, entity_id, meaning, comments, user_id
       FROM public.digital_signatures
       WHERE tenant_id = $1::uuid AND entity_id = $2`,
      [TENANT_ID, LOT_2_NUMBER]
    );
    expect(sigRes.rows).toHaveLength(1);
    expect(sigRes.rows[0].entity_type).toBe("WAREHOUSE_RECALL_RELEASE");
    expect(sigRes.rows[0].meaning).toBe("QUARANTINE_HOLD_RELEASED");
    expect(sigRes.rows[0].comments).toBe("QA cold-chain verified");
    expect(sigRes.rows[0].user_id).toBe(QA_USER_ID);

    const lotRes = await pool.query(
      `SELECT status FROM public.inventory_lots WHERE tenant_id = $1::uuid AND lot_number = $2`,
      [TENANT_ID, LOT_2_NUMBER]
    );
    expect(lotRes.rows[0].status).toBe("RELEASED");
  });
});
