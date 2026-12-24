# Demo Walkthrough: Demand-to-Shipment (`Demo Meats Pvt Ltd`)

- **Tenant:** `Demo Meats Pvt Ltd` (`00000000-0000-4000-8000-00000000d300`)
- **Plant:** `Demo Processing Plant 1` (`DM-PLT-01`, Chicago, IL, timezone `America/Chicago`)
- **Shifts:** `Shift A (Day)` 06:00–14:00, `Shift B (Evening)` 14:00–22:00, `Shift C (Night)` 22:00–06:00
- **Reset command:** `cd backend && npm run reset:demo` (safe — hardcoded guard refuses any non-demo tenant)
- **What a reset does:**
  - Deletes every Demo Meats record (including batches the reviewer created) and re-seeds the master data.
  - Then adds a small sample flow so screens are not empty:
    - **BAT-DM-077994** (PO-DM-077994): released by QA, FG lot FG-BAT-DM-077994. 60 of 100 packs were shipped on SHP-DM-077994 to Heartland Grocers (CO-DM-077994). Full traceability back to raw lot LOT-DM-RM-077994.
    - **BAT-DM-003428** (PO-DM-003428): cook CCP failed (68.4 C), open deviation DEV-DM-003428, active hold HLD-DM-003428, FG lot quarantined. QA release is blocked.
    - **BAT-DM-003501** (PO-DM-003501): CCPs in spec, no holds. Shown as "Ready for Sign-Off" in the QA release queue.
  - The seeded stock LOT-DM-RM-001 (500 kg) and LOT-DM-PK-001 are left untouched for the order → MRP → APS walkthrough.
  - Flags: `npm run reset:demo -- --no-sample-flow` (master data only) and `npm run reset:demo -- --with-sample-flow` (force on). On a `*_test` database the sample flow is off by default.

## Demo Logins (all use Password `DemoUser123!`, E-Signature PIN `4829`)

| Role | Email | Default Route |
| --- | --- | --- |
| Admin | `admin@demomeats.local` | `/admin/console` |
| Planner | `planner@demomeats.local` | `/planner/dashboard` |
| Warehouse | `warehouse@demomeats.local` | `/warehouse/dashboard` |
| Operator | `operator@demomeats.local` | `/operator/dashboard` |
| Line Lead | `linelead@demomeats.local` | `/linelead/dashboard` |
| Supervisor | `supervisor@demomeats.local` | `/supervisor/dashboard` |
| Quality / QA | `quality@demomeats.local` | `/quality/dashboard` |
| Maintenance | `maintenance@demomeats.local` | `/maintenance` |
| CI Engineer | `ci@demomeats.local` | `/ci/dashboard` |
| Plant Manager | `plantmanager@demomeats.local` | `/command-center` |
| Executive | `executive@demomeats.local` | `/executive/dashboard` |

## Pre-Seeded Master Data
- **Company:** `Demo Meats Pvt Ltd` (`DM-CO-01`)
- **Work Centers:** `WC-DM-PROC` (Thermal Processing & Smokehouse), `WC-DM-PACK` (Vacuum Packaging & Labelling)
- **Lines:** `DM-LINE-01` (Processing Line 1), `DM-LINE-02` (Packaging Line 1)
- **SKUs:** `DM-RM-BEEF-01` (`kg`), `DM-PK-TRAY-01` (`Trays`), `DM-FG-STRIP-01` (`Packs`)
- **BOM:** `BOM-DM-001` (`ACTIVE`, `Approved`, `isDefault: true`) — 0.30 kg Beef Trim + 1.00 Tray per Pack
- **Routing:** `RTG-DM-STRIP-01` (`Approved`, `Active`) — `OP-10` Grind & Marinate → `OP-20` Smoke & Cook (CCP) → `OP-30` Chill → `OP-40` Vacuum Pack & Label
- **Warehouse & Bins (`WH-DM-01`):** `RM-COOL-01`, `FG-FRZ-01`, `QA-HOLD-01`, `STG-DISP-01`
- **Stock Lots:** `LOT-DM-RM-001` (500 kg Beef Trim in `RM-COOL-01`, `RELEASED`), `LOT-DM-PK-001` (5000 Trays in `STG-DISP-01`, `RELEASED`)
- **CCP Specs:** `CCP-COOK-01` (72–85°C, target 76°C), `CCP-CHILL-01` (0–4°C, target 2°C)
- **Deviation Categories:** Temperature excursion, Foreign material, Allergen, Labelling, Sanitation
- **Assets & Spares:** `DM-AST-01` (Smokehouse Oven #1), `DM-AST-02` (Vacuum Sealer #1), 4 spare parts, 1 PM plan (`PM-DM-001`)
- **Customer Orders:** 12 weeks fulfilled history (`CO-DM-H01`..`H12`) + 2 open confirmed (`CO-DM-OPEN-01` 200 Packs, `CO-DM-OPEN-02` 150 Packs)

---

## Step-by-Step Walkthrough

### 1. Customer Order
- **Login:** `planner@demomeats.local`
- **Menu:** Customer Orders → Customer Orders (`/planner/demand/customer-orders`)
- **Input:** Verify `CO-DM-OPEN-01` (Midwest Fresh Foods, 200 Packs `DM-FG-STRIP-01`, `CONFIRMED`). Optionally create a new order for `Great Lakes Deli`, 100 Packs `DM-FG-STRIP-01`.
- **Expected:** Order appears in list with status `CONFIRMED` under `Demo Meats Pvt Ltd`.

### 2. Demand Forecast
- **Login:** `planner@demomeats.local`
- **Menu:** Forecast → Run Forecast (`/planner/forecast/run`)
- **Input:** Select SKU `DM-FG-STRIP-01` and run forecast.
- **Expected:** Historical 12 weeks (`CO-DM-H01`..`H12`) produce a non-zero baseline forecast.

### 3. MRP & Purchase Requisition
- **Login:** `planner@demomeats.local`
- **Menu:** Material Planning (MRP) → Net Requirements (`/planner/mrp/net-requirements`)
- **Input:** Run MRP for `DM-FG-STRIP-01` (or approve the generated requirement). Raise a Purchase Requisition for `DM-RM-BEEF-01` (e.g., 100 kg from `Midwest Ranchers Co.`).
- **Expected:** Requirement explodes `BOM-DM-001` into beef trim and tray needs; approved MRP status allows APS scheduling.

### 4. Warehouse Receiving into Bin
- **Login:** `warehouse@demomeats.local`
- **Menu:** Receiving → Receive Material (`/warehouse/receiving/receive`)
- **Input:** Receive `DM-RM-BEEF-01`, 100 kg, supplier `Midwest Ranchers Co.`, bin `RM-COOL-01`.
- **Expected:** New lot created in `RM-COOL-01` (starts `QUARANTINED` until QA release, per food-safety rule D3).

### 5. APS Schedule
- **Login:** `planner@demomeats.local`
- **Menu:** Production Schedule → Scheduler (`/planner/aps/scheduler`)
- **Input:** Schedule `DM-FG-STRIP-01`, qty `200`, line `DM-LINE-01` (Processing Line 1), approve and publish.
- **Expected:** Schedule validates against `BOM-DM-001` and released stock (`LOT-DM-RM-001`, `LOT-DM-PK-001`).

### 6. Production Order (Processing + Packaging Child)
- **Login:** `planner@demomeats.local`
- **Menu:** Production Orders (`/planner/production-orders`)
- **Input:** Create Processing Order for `DM-FG-STRIP-01` (company dropdown lists exactly 1 company: `Demo Meats Pvt Ltd`), 200 Packs, `DM-LINE-01`, `BOM-DM-001`, `RTG-DM-STRIP-01`. Create linked Packaging Child Order on `DM-LINE-02`.
- **Expected:** Parent processing order and child packaging order created cleanly under `Demo Processing Plant 1`.

### 7. Line Lead & Operator Execution (Weigh, Run, CCP with PIN)
- **Login:** `linelead@demomeats.local` → `/linelead/production-orders`
  - **Action:** Transition order `Released` → `Running` (persists to DB + writes audit log).
- **Login:** `operator@demomeats.local` → `/operator/my-jobs` & `/operator/production-entry`
  - **Action:** Consume/weigh `LOT-DM-RM-001` (60 kg beef trim) and `LOT-DM-PK-001` (200 trays). Record cook step `OP-20` CCP temperature `76°C` with PIN `4829`. Record chill step `OP-30` temperature `2°C` with PIN `4829`. Complete batch.
- **Expected:** CCP readings evaluate `PASS`; digital signature recorded; batch status transitions to `COMPLETED`.

### 8. Quality Pre-Op, CCP Review, Hold/Deviation Path & QA Release with PIN
- **Login:** `quality@demomeats.local`
- **Pre-Op:** Pre-Op & Sanitation → Pre-Op Checklist (`/quality/sanitation/preop`) → mark all 6 pre-seeded items Pass → sign off with PIN `4829`.
- **Hold/Deviation path:** Deviations & Holds → Holds (`/quality/events/holds`) → place a test hold on a lot (choose category `Temperature excursion`), then release it with justification and PIN `4829` (verify releasing without a PIN is rejected `401`).
- **QA Release:** QA Release → Release Queue (`/quality/release/queue`) → open the completed batch → approve `RELEASED` with PIN `4829`.
- **Expected:** Batch status becomes `RELEASED`, digital signature and audit log written.

### 9. Warehouse FG Put-Away, Pick, Pack & Ship
- **Login:** `warehouse@demomeats.local`
- **Action:** Confirm FG lot in `FG-FRZ-01` freezer bin → create Pick List (`/warehouse/picking/lists`) for `CO-DM-OPEN-01` (200 Packs) → execute pick → create/dispatch Shipment Order (`/warehouse/shipping/dispatch`).
- **Expected:** Shipment dispatched; FG lot quantity deducted cleanly.

### 10. Traceability (Backward & Forward)
- **Login:** `warehouse@demomeats.local`
- **Menu:** Traceability (`/warehouse/traceability`)
- **Input:** Search the FG lot (backward to `LOT-DM-RM-001` / `Midwest Ranchers Co.`) and search `LOT-DM-RM-001` (forward to FG lot and `Midwest Fresh Foods` shipment).
- **Expected:** Full farm-to-customer lineage visible.

### 11. Executive Dashboard
- **Login:** `executive@demomeats.local`
- **Menu:** Dashboard (`/executive/dashboard`)
- **Expected:** Live attainment/holds/alerts render for `Demo Meats Pvt Ltd` (no hardcoded `"OEE Optimization Opportunity"` fake alert; shows `"No alerts"` when clear).
