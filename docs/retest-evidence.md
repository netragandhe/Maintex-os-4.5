# Client Retest Evidence — Findings F1 to F8

> **Precondition note:** No separate `fix/dev-a-backend-data` or `fix/dev-b-workflow-ui` branches exist in the local repo; all committed work and current working-tree fixes sit on `main` (HEAD `4312281` plus uncommitted Dev A / Dev B workspace changes). Do **not** touch dev/production DB (`maintenx_os_45`) — all tests and `reset:demo` verification below ran against the isolated local test DB `maintenx_os_45_test`.

## Re-verification — 2026-12-24 (supersedes the earlier summary)

The earlier version of this document reported `devA-retest` and `e2e-flow` as passing. When re-run, they did **not** pass:

- **F6 test was wrong:** it sent the PIN as `pin` with no `reason`, so the API answered 400 (validation) where the test expected 401. The hold-release endpoint now also accepts `pin`/`digitalPin` and `comments`/`notes` as aliases. `signaturePin` and `reason` are still required. The test now sends the documented fields.
- **F6 broke e2e:** it put the shared demo lot `LOT-DM-RM-001` on hold, so the e2e APS step failed with "need 31.2 kg, available 0". F6 now uses its own lot (`LOT-DM-RM-RETEST-F6`) and cleans it up afterwards.
- **Permission bug after reset:** Planner and Plant Manager got 403 on production orders when the `permissions` table held a lowercase `production` module row. `ensurePermissionsSeeded` now matches the module name case-insensitively as a fallback.
- **MP-01 suite was not re-runnable:** a second run returned 409, because of fixed order numbers and no cleanup. It now deletes its own `PO-MP01-*` orders first.

**Full suite after the fixes:** run twice back-to-back on `maintenx_os_45_test`, after `reset:demo`. Both runs gave **133 / 134 passed**. The only failure is the pre-existing `p0-tenant-isolation` 4.4; see the table below.

**Known flaky:** `devA-retest` F1 ("MRP gross requirement ≥ 30.6 kg") failed once while debugging, when run together with `e2e-flow` straight after a reset. It then passed in every later run (5+). The root cause has not been found, so re-run before treating an F1 failure as a regression.

**HTTP smoke test against the real server:** `src/server.ts` on port 4099, pointed at the test DB, after `reset:demo --with-sample-flow`.
- Login: all 11 demo roles returned 200 with a token.
- 200 with the expected data:
  - Planner and Plant Manager `GET /production/orders`
  - Quality `GET /quality/release/queue`: BAT-DM-003501 is "Ready for Sign-Off", BAT-DM-003428 shows "Hold / Deviation Review", released BAT-DM-077994 is not listed.
  - Quality `GET /quality/holds`: HLD-DM-003428.
  - Warehouse `GET /warehouse/traceability?lotNumber=BAT-DM-077994`: raw lot LOT-DM-RM-077994 → CO-DM-077994 → SHP-DM-077994.
  - Operator notifications and work instructions.
  - Planner MRP.
  - Executive dashboard.
- Planner and Plant Manager `POST /production/orders` returned **201**.

**Screenshots: NOT captured.** The `screenshots/*.png` files listed under each finding below do not exist yet. They need a manual browser click-through with the steps given per finding.

## Test Database Setup
- `npm run test:db:setup` brings `maintenx_os_45_test` up to date with the SQL migrations.
- Standalone migrations applied to `maintenx_os_45_test` only:
  - `src/db/migrate-companies-tenant-id.ts`
  - `src/db/migrate-devA-demand-history.ts`
  - `src/db/migrate-devA-line-targets-tenant.ts`
  - `src/db/migrate-devB-exception-work-order.ts`
- `reset-demo-company.ts` verified on `maintenx_os_45_test`:
  - exit `0`
  - safety check passed: non-demo tenant row counts identical before and after
  - the sample flow is skipped by default on `*_test` databases, and was verified with `--with-sample-flow`.

## Vitest Suite Summary (`maintenx_os_45_test`, 2026-12-24, two consecutive runs)

| Test File | Result | Notes |
| --- | --- | --- |
| `tests/devA-retest.test.ts` | **PASS (8/8)** | API tests covering F1–F8. F6 corrected (see above). F1 flaked once. |
| `tests/devA-forecast-engine.test.ts` | **PASS (7/7)** | ISO weeks, zero-fill bucketing, Moving Avg, ES, Holt-Winters, MAPE, insufficient-history error |
| `tests/devA-tenant-isolation.test.ts` | **PASS (6/6)** | Line targets, maintenance report, production line cross-tenant isolation |
| `tests/devB-tenant-leaks.test.ts` | **PASS (4/4)** | New. Operator notifications and work instructions stay within the caller's company. Planner and Plant Manager have production view/create after a reset, even with lowercase permission rows. Fails against the old code. |
| `tests/devB-hold-release.test.ts` | **PASS (2/2)** | QA hold release and recall release controls |
| `tests/devB-p1-work-order.test.ts` | **PASS (2/2)** | P1 exception → work order |
| `tests/e2e-flow.test.ts` | **PASS (1/1)** | Passes now that F6 no longer quarantines the shared demo lot |
| `tests/mp01-company-scope.test.ts` | **PASS (10/10)** | Re-runnable now (cleans up its own orders) |
| `tests/mp03-batch-traceability.test.ts` | **PASS (10/10)** | |
| `tests/mp04-production-lines-recipes-handover.test.ts` | **PASS (12/12)** | |
| `tests/api.test.ts` | **PASS (8/8)** | `mapeAccuracy` assertion uses the real backtest MAPE |
| `tests/authentication.test.ts` | **PASS (6/6)** | Auth engine unit tests |
| `tests/p0-security.test.ts` | **PASS (7/7)** | |
| `tests/p1-food-safety.test.ts` | **PASS (8/8)** | PIN lockout, CCP evaluation, QA release, dispatch locking, immutable `audit_logs` |
| `tests/p1-task8-iot-orders.test.ts` | **PASS (4/4)** | |
| `tests/p1-tenant-writes.test.ts` | **PASS (10/10)** | |
| `tests/p1-truthful-persistence.test.ts` | **PASS (6/6)** | |
| `tests/validation-rules.test.ts` | **PASS (12/12)** | Whole-number UOM, positive speed, date ordering, required fields |
| `tests/p0-tenant-isolation.test.ts` | **FAIL (1 of 11, pre-existing)** | 4.4, line 302: `expected "warn" to be called`. A test-harness problem: `vi.spyOn` cannot replace `getTenantEntitlements` when `requireModule` calls it inside the same ES module. It was already failing before these changes. |

---

## Finding-by-Finding Evidence

### F1 — Demand → Forecast → MRP / BOM Explosion
- **Cause:** `runStatisticalForecast` fabricated fake historical demand (`total * [0.94, ...]`), ignored `input.method`, hardcoded `"2026-W36"` / `94.6` MAPE, and kept `demandHistory` in memory. In `seed-demo-company.ts`, `BOM-DM-001` had `bom_items.quantity = 0.3000 kg` and `1.0000 Trays` instead of per-100-pack batch quantities (`30.0000 kg` and `100.0000 Trays`), causing MRP to compute `2.3 kg` instead of `≥ 30.6 kg`.
- **Fix:**
  - `962d5ae` (tenant-scope BOMs)
  - Working tree:
    - `backend/src/db/migrate-devA-demand-history.ts` (new `public.demand_history` table)
    - `backend/src/shared/engines/forecastEngine.ts` (real ISO week bucketing, zero-fill, Moving Avg / ES / Holt-Winters, holdout MAPE)
    - `backend/src/modules/planning/planning.schema.ts`, `planning.service.ts`
    - `backend/src/scripts/seed-demo-company.ts` (fixed `BOM-DM-001` quantities: `30.0000 kg` Beef Trim & `100.0000 Trays` per 100-pack batch)
    - `frontend/src/pages/planner/forecast/ForecastRun.jsx`, `DemandHistory.jsx`, `ForecastOverrides.jsx`
- **Tests + Result:**
  - `tests/devA-retest.test.ts` → **F1 PASS** (Customer order `DM-FG-STRIP-01` 100 Packs saves 201; `4-Week Recent Average` forecast returns 4 real ISO weeks ≠ `2026-W36`; `POST /mrp/net-requirements/generate` + `GET /mrp/net-requirements` finds `DM-RM-BEEF-01` with `grossRequirement >= 30.6 kg`)
  - `tests/devA-forecast-engine.test.ts` → **7/7 PASS**
  - `tests/e2e-flow.test.ts` → **1/1 PASS**
- **Manual Browser Steps:** Login `planner@demomeats.local` / `DemoUser123!` → Demand → Customer Orders (`DM-FG-STRIP-01`, `100` Packs, `2027-01-08`) → Demand → Forecast Run (`4-Week Recent Average`, `4 Weeks`) → Planning → MRP (`DM-RM-BEEF-01` gross ≥ `30.6 kg`).
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F1-order.png`, `screenshots/F1-forecast.png`, `screenshots/F1-mrp.png`
- **Status:** **Fixed**

---

### F2 — Cross-Tenant Company / Line / Report Isolation
- **Cause:** `companies`, `line_targets`, `maintenanceService.generateReport`, and `productionService` line/lookup queries lacked strict `tenant_id` filters or fell back to other rows/defaults.
- **Fix:**
  - `8145847` (scope company/asset lookups by tenant)
  - Working tree: `backend/src/modules/master-data/masterData.service.ts`, `backend/src/db/migrate-devA-line-targets-tenant.ts`, `backend/src/modules/maintenance/maintenance.service.ts`, `backend/src/modules/production/production.service.ts`, `frontend/src/pages/production/ProductionOrdersPage.jsx`, `docs/tenant-isolation-audit.md`
- **Tests + Result:**
  - `tests/devA-retest.test.ts` → **F2 PASS** (Tenant A sees only own companies; attaching Tenant B company ID rejected 400/403/404)
  - `tests/devA-tenant-isolation.test.ts` → **6/6 PASS**
- **Manual Browser Steps:** Login as `admin@demomeats.local` → Master Data → Companies (confirm only `Demo Meats Pvt Ltd`). Login as `planner@demomeats.local` → Production Orders → New Order (confirm only 1 company listed).
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F2-companies.png`, `screenshots/F2-production-order-modal.png`
- **Status:** **Partial** — Dev A fixes complete; 18 Dev B queries remain listed in `docs/tenant-isolation-audit.md` (`dashboards.service.ts`: 15, `warehouse.service.ts`: 3).

---

### F3 — P1 Emergency Alarm Visibility & Linked P1 Work Order
- **Cause:** Maintenance dashboard ignored `getCommandCenterOverview()` response and counted only P1 work orders, omitting open P1 `pm_exceptions`.
- **Fix:** `31cebb8` (Fix P1 emergency and issue event consistency across views), `4312281` (MaintenanceDashboard P1 alarm count & Immediate Attention link).
- **Tests + Result:** `tests/devA-retest.test.ts` → **F3 PASS** (Operator `POST /api/v1/exceptions` severity `P1` returns 200/201 and is visible open to Maintenance in `GET /api/v1/exceptions`).
- **Manual Browser Steps:** Login as `operator@demomeats.local` → trigger Emergency Call (P1). Switch to `maintenance@demomeats.local` → Maintenance Dashboard → confirm P1 count increments by 1 and appears in Immediate Attention with `/exceptions?id=...` link.
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F3-operator-emergency.png`, `screenshots/F3-maintenance-p1.png`
- **Status:** **Fixed**

---

### F4 — Planner Batches & Warehouse Traceability Scoping
- **Cause:** Planner batches and Warehouse traceability needed strict tenant filtering and a mandatory production order link on batch creation.
- **Fix:** `fdc55da` (Fix tenant scoping in Planner batches and Warehouse traceability).
- **Tests + Result:** `tests/devA-retest.test.ts` → **F4 PASS** (`GET /api/v1/planning/processing-batches` returns own-tenant rows only; `POST /api/v1/planning/processing-batches` without `productionOrderId` rejected with 400/422).
- **Manual Browser Steps:** Login as `planner@demomeats.local` → Batches (confirm only Demo Meats batches). Login as `warehouse@demomeats.local` → Traceability → search own batch/lot.
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F4-planner-batches.png`, `screenshots/F4-traceability.png`
- **Status:** **Fixed**

---

### F5 — DB Shifts & C → A Shift Handoff
- **Cause:** Supervisor Shift Handoff hardcoded outgoing A/B and incoming B/C, making C → A handoff impossible; Demo Meats lacked A/B/C shifts.
- **Fix:** `d7e9bbb` (seed shifts + plant timezone), `962d5ae` (align shifts from DB, enable C → A handoff), `4312281` (Supervisor Shift Handoff DB loading + C → A `(Next Day)` wrap). Working tree: unified shift seeding in `backend/src/scripts/seed-demo-company.ts`.
- **Tests + Result:** `tests/devA-retest.test.ts` → **F5 PASS** (`GET /api/v1/master-data/shifts?plantId=...` returns `SHIFT-A`, `SHIFT-B`, `SHIFT-C`; `POST /api/v1/dashboards/operator/shift-handoff/submit` C → A with valid PIN returns 200/201).
- **Manual Browser Steps:** Login as `supervisor@demomeats.local` → Shift Handoff → verify Outgoing `Shift C (Night)` → Incoming `Shift A (Day) (Next Day)` submits successfully.
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F5-shifts-config.png`, `screenshots/F5-handoff-c-to-a.png`
- **Status:** **Fixed**

---

### F6 — E-Signature PIN Enforcement (CCP / Batch Release / Hold Release)
- **Cause:** Quality Hold release previously executed without server-side PIN verification or digital signature recording.
- **Fix:** `ba35c7c` (validation rules, CCP/hold forms), `4312281` (Quality Hold release server-side PIN verification + `digital_signatures` & `audit_logs`).
- **Tests + Result:**
  - `tests/devA-retest.test.ts` → **F6 PASS** (re-verified 2026-12-24 on its own lot `LOT-DM-RM-RETEST-F6`):
    - missing PIN → 400
    - wrong PIN → 401
    - Operator with the correct PIN → 403
    - QA + `4829` → 200
    - a `digital_signatures` row (`QUALITY_HOLD` / `HOLD_RELEASED`) is written with the release reason
    - the lot goes back to `RELEASED`
  - `tests/p1-food-safety.test.ts` → **8/8 PASS** (PIN lockout, CCP FAIL hold+deviation+signature, QA release segregation of duties)
- **Manual Browser Steps:** Login as `quality@demomeats.local` → Quality Holds → open hold → try Release with blank PIN (error), wrong PIN (error), then `4829` (succeeds, logged-in user shown read-only).
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F6-hold-pin-modal.png`, `screenshots/F6-hold-released.png`
- **Status:** **Fixed**

---

### F7 — Executive Refresh Audit Log & Spare Availability Display
- **Cause:** Executive refresh wrote `audit_logs` without a non-null `entity_id`, and empty spare parts showed placeholder percentages.
- **Fix:** `2d1412e` (Fix executive `audit_logs` `entity_id` and remove hardcoded sample metrics), `4312281` (remove default OEE alert on ExecutiveDashboard).
- **Tests + Result:** `tests/devA-retest.test.ts` → **F7 PASS** (`POST /api/v1/executive/dashboard/sync` returns 200/201 and `audit_logs` contains non-null `entity_id` rows for Demo Meats).
- **Manual Browser Steps:** Login as `executive@demomeats.local` → Executive Dashboard → click Refresh → verify no default OEE optimization alert (`"No alerts"` when empty). Login as `admin@demomeats.local` → Audit Logs → confirm non-null `entity_id`.
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F7-executive-dashboard.png`, `screenshots/F7-audit-log.png`
- **Status:** **Fixed**

---

### F8 — Input Validation & Low-Priority Breakdown Wording
- **Cause:** Forms/APIs accepted negative speeds, end time before start time, fractional count UOMs (`12.5 Packs`), and blank hold inputs; breakdown button always said `"Report Breakdown & Halt Line"`.
- **Fix:** `ba35c7c` (add validation rules & breakdown wording), `4312281` (dynamic `"Report Breakdown"` vs `"Report Breakdown & Halt Line"` only on Critical/P1).
- **Tests + Result:**
  - `tests/devA-retest.test.ts` → **F8 PASS** (negative speed → 400, end before start → 400, `12.5 Packs` → 400, blank hold → 400)
  - `tests/validation-rules.test.ts` → **12/12 PASS**
- **Manual Browser Steps:** Try creating a line with `-100`, an APS schedule with end before start, a customer order with `12.5 Packs`, and a blank Quality Hold (all rejected with inline/toast errors). On Breakdowns, select Low priority → button reads `"Report Breakdown"`; select Critical/P1 → `"Report Breakdown & Halt Line"`.
- **Screenshots (NOT captured yet — manual click-through pending):** `screenshots/F8-validation-errors.png`, `screenshots/F8-breakdown-button.png`
- **Status:** **Fixed**
