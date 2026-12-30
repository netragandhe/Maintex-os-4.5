# Release Blockers F01–F04 & Build Safety

This document records the root causes, implemented fixes, verification evidence, and remaining limits for client release blockers **F01–F04** and **Build Safety**. *(Note: These are distinct from the older F1–F8 items in `docs/retest-evidence.md`.)*

---

## F01 — Customer Order Save
- **Root Cause**:
  1. `PlanningContext.jsx` (`addDemandOrder`) omitted `uom`, `planning.service.ts` (`createCustomerOrder`) did not write `customer_orders.uom`, and `mapOrderRow` read `sku?.uom` instead of `row.uom || sku?.uom`.
  2. Duplicate `orderNumber` values were accepted in the same tenant without concurrency locking or `409 Conflict`.
  3. `resolveSkuId` included raw UUIDs in error messages and did not filter `isActive` or sellable categories (`FINISHED_GOODS`, `SEMI_FINISHED`) on create.
  4. `resolvePlantId` silently fell back to the tenant's first plant when an invalid `plantId` was supplied, and `CustomerOrders.jsx` defaulted `plantId` to `plants[0]?.id` instead of the signed-in user's plant.
  5. `requestedDate` could shift across timezones when parsed/formatted without UTC noon normalization, and rapid double-clicks could submit twice.
- **Fix**:
  - Saved and returned `customer_orders.uom` (`PlanningContext.jsx`, `planning.service.ts`).
  - Added transaction-scoped `pg_advisory_xact_lock(hashtext(tenantId), hashtext(orderNum.toLowerCase()))` + case-insensitive trimmed duplicate check (including cancelled orders) throwing `409 ConflictError("Customer PO <number> already exists.")`.
  - Updated `resolveSkuId` (`activeOnly`, `sellableOnly`) to never expose UUIDs in errors and updated `CustomerOrders.jsx` picker to active finished/semi-finished SKUs (while `listCustomerOrders` still displays historical orders with inactive SKUs).
  - Updated `resolvePlantId` to reject invalid explicit `plantId` with `400`, defaulted `CustomerOrders.jsx` to `currentRole?.user?.plantId`, normalized `YYYY-MM-DD` dates via `T12:00:00Z`, and added `submittingRef` double-click guard.
- **Files**: `backend/src/modules/planning/planning.service.ts`, `frontend/src/context/PlanningContext.jsx`, `frontend/src/pages/planner/demand/CustomerOrders.jsx`.
- **Evidence**: `backend/tests/release-blockers-f01-f04.test.ts` (`F01` test passed: concurrent duplicate `409`, `uom = "Packs"` persisted in DB, unknown UUID error hides UUID, inactive/raw SKU & invalid plant rejected `400`, `"2027-01-15"` preserved).

## F02 — Statistical Forecast
- **Root Cause**:
  1. `runStatisticalForecast` included future `customer_orders` (e.g., 2027) and summed `demand_history` + `customer_orders` for the same week.
  2. Missing weeks were zero-filled by `bucketWeeklyDemand`, allowing sparse history to bypass the 4-week check.
  3. `ForecastRun.jsx` lacked a finished-product selector (`sortedSkus.slice(0, 3)`), defaulted `includePromotions` to `true` (`12%`), aborted the loop on first failure, and showed `"Error executing"` toasts instead of an on-page insufficient-history state.
  4. Reruns inserted duplicate `forecasts` rows instead of idempotently updating unapproved/non-overridden rows.
- **Fix**:
  - Restricted demand aggregation in `planning.service.ts` to strictly completed past ISO weeks in the plant timezone (`< currentWeekStartMs`), preferring `demand_history` over `customer_orders` per week (never adding both).
  - Added `lastWindowRecordedCount` check in `forecastEngine.ts` + `planning.service.ts` returning `"Insufficient history: need 4 weeks, found N"` (0 rows saved).
  - Made `forecasts` persistence idempotent per `(tenant_id, plant_id, sku_id, period, model_type)`: updates unapproved rows with no manual override, leaves `Approved` or manually overridden rows untouched, and reports `skippedPeriods`.
  - Updated `ForecastRun.jsx` with a Finished Product selector, promotion uplift OFF (`false`, `0%`) by default, separate baseline vs. promo uplift display, per-SKU error isolation/results, and on-page insufficient-history banner.
- **Files**: `backend/src/modules/planning/planning.service.ts`, `backend/src/shared/engines/forecastEngine.ts`, `frontend/src/pages/planner/forecast/ForecastRun.jsx`.
- **Evidence**: `backend/tests/release-blockers-f01-f04.test.ts` (`F02` test passed: `100, 120, 80, 100` -> `100` for next 2 weeks, future 2027 & overlapping order excluded, 0 history -> `400` with 0 rows saved, rerun preserves `Approved` row) and `backend/tests/devA-forecast-engine.test.ts`.

## F03 — P1 Alerts Consistency & Lifecycle
- **Root Cause**:
  1. `submitReportIssue` and `triggerEmergencyCall` did not pass the signed-in user's `plantId`; `getEscalations` ignored `plantId` while `GET /exceptions` filtered by it.
  2. `ExceptionContext.jsx` cleared `exceptions` to `[]` on API failure, used `"Active - In Repair"` vs backend `"In Review"`, and swallowed errors after optimistic updates.
  3. `dispatchEscalation(action: "resolve")` could fall through to creating a new escalation on error, and `Supervisor/Exceptions.jsx` called two resolve endpoints.
  4. Exceptions could be resolved while linked work orders were still `OPEN`, `LineLeadDashboard.jsx` compared `"RESOLVED"`, `CommandCenter.jsx` counted resolved P1s, `MaintenanceDashboard.jsx` double-counted linked WO + exception, `createException` dropped `stage`, and assign/resolve lacked role guards & audit logs.
- **Fix**:
  - Propagated `request.user.plantId` into `submitReportIssue` / `triggerEmergencyCall` and applied one shared tenant + optional plant scope rule across `exceptions.service.ts`, `getEscalations`, and dashboards.
  - Standardized statuses to `Active`, `In Review`, `Resolved` with case-insensitive UI checks (`LineLeadDashboard.jsx`, `CommandCenter.jsx`, `ExceptionControlTower.jsx`).
  - Enforced lifecycle: resolving an alert with a linked `work_orders` row not in `COMPLETED`/`CLOSED`/`CANCELLED` throws `409 ConflictError("Complete work order <number> first.")`; completing/closing a WO in `maintenance.service.ts` moves linked `Active` alerts to `In Review`.
  - Restricted resolve (`admin`, `plant_manager`, `supervisor`, `maintenance` + admin variants) and assign (same + `line_lead`) with `403`, added `audit_logs` on create/assign/resolve, fixed `404` & no-fallthrough in `dispatchEscalation`, unified `Supervisor/Exceptions.jsx` to one endpoint, deduplicated linked WO + exception counts in `MaintenanceDashboard.jsx`, added `loadError` + Retry + optimistic rollback in `ExceptionContext.jsx`, and passed `stage` in `exceptions.controller.ts`.
- **Files**: `backend/src/modules/dashboards/dashboards.controller.ts`, `backend/src/modules/dashboards/dashboards.service.ts`, `backend/src/modules/exceptions/exceptions.controller.ts`, `backend/src/modules/exceptions/exceptions.service.ts`, `backend/src/modules/maintenance/maintenance.service.ts`, `frontend/src/context/ExceptionContext.jsx`, `frontend/src/pages/supervisor/Exceptions.jsx`, `frontend/src/pages/linelead/LineLeadDashboard.jsx`, `frontend/src/pages/dashboards/ExceptionControlTower.jsx`, `frontend/src/pages/dashboards/CommandCenter.jsx`, `frontend/src/pages/dashboards/MaintenanceDashboard.jsx`.
- **Evidence**: `backend/tests/release-blockers-f01-f04.test.ts` (`F03` test passed) and `backend/tests/devB-p1-work-order.test.ts`.

## F04 — Company & Plant Defaults
- **Root Cause**:
  1. `ProductionOrdersPage.jsx` defaulted to `plants[0]`, `skus[0]` (including raw materials), and `targetQuantity: 10000`, and let BOM/SKU auto-fill override `plantId`.
  2. `masterData.service.ts` (`listSkus`) returned `"PLT-01"` when `plant_id` was `null`, and `production.service.ts` (`createOrder`) ignored `"PLT-01"` and did not validate SKU/line plant compatibility.
  3. `MasterDataContext.jsx` lacked a session-epoch guard against late API responses on user/tenant switch.
- **Fix**:
  - `ProductionOrdersPage.jsx`: defaulted `plantId` to user's `plantId` (or single plant only), stopped BOM/SKU from overriding `plantId`, filtered SKUs to active producible products, set initial `targetQuantity` to `""`, and reset form on session change.
  - `MasterDataContext.jsx`: added `sessionEpochRef` to discard stale responses and cleared state when unauthenticated.
  - `masterData.service.ts`: `listSkus` returns `plantId: s.plant_id || null`.
  - `production.service.ts`: `createOrder` rejects `"PLT-01"` unless it's a real plant code in the tenant, rejects SKUs/lines belonging to another plant (allowing `null` SKU `plant_id` as tenant-wide), and passes `resolvedPlantId` to `validateRecipeBomLinkage`.
- **Files**: `frontend/src/pages/production/ProductionOrdersPage.jsx`, `frontend/src/context/MasterDataContext.jsx`, `backend/src/modules/master-data/masterData.service.ts`, `backend/src/modules/production/production.service.ts`.
- **Evidence**: `backend/tests/release-blockers-f01-f04.test.ts` (`F04` test passed).

## Build Safety
- **Fix**: `GET /health` in `backend/src/app.ts` returns `commit` and `buildTime` from env vars (`"unknown"` if unset). `frontend/vite.config.js` injects `__BUILD_COMMIT__` (rendered in `Sidebar.jsx`) and fails `vite build` in `production` mode when `VITE_API_URL` is missing or points to `localhost`/`127.0.0.1`/`0.0.0.0`.
- **Evidence**: `release-blockers-f01-f04.test.ts` `/health` test passed; `VITE_API_URL=http://localhost:4000/api/v1 npm run build` failed as expected; `VITE_API_URL=https://example.invalid/api/v1 npm run build` passed.

## Remaining Limits
- **Browser UI verification**: Executed automated backend integration tests, `tsc`, `oxlint`, `check:nav`, and `vite build` locally; live interactive browser click-through with screenshots was not run in this session.
- **Pre-existing repo items untouched**: `check:tenant` has 1 pre-existing finding (`production.service.ts:1678`), `oxlint` has 1 pre-existing error on an untracked `frontend/remote_header.jsx`, and `tests/devB-tenant-leaks.test.ts` timed out at 5000ms in both baseline and post-change runs.
- **Client deployment**: Local verification does not verify the client's Railway/hosted environment until redeployed with `BUILD_COMMIT`, `BUILD_TIME`, and production `VITE_API_URL`.
