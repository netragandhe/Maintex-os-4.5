# DEV 1 Report — `fix/dev1-bugs`

- **Branch:** `fix/dev1-bugs` (branched from `origin/main` @ `6a8c878`)
- **Commit / Push / Merge / Deploy:** Not performed (left uncommitted for developer review)
- **Database used for verification:** Local `maintenx_os_45_test` only (verified via `current_database()`); live/shared databases untouched.
- **Alert `EX-EMG-AB5F7338`:** Untouched.
- **Shared files (`App.jsx`, `navAccess.js`, `RoleContext.jsx`, `app.ts`):** Unmodified.
- **Line endings:** Verified 0 CRLF/LF changes across all 46 modified files.

---

## Summary by Task

### Task 1 — Product picker empty (F01, F02)
- **Root cause / gap:** API returns category label `"Finished Goods"` alongside `categoryCode: "FINISHED_GOODS"`, while `CustomerOrders.jsx`, `ForecastRun.jsx`, `ProductionOrdersPage.jsx`, and `PromotionsUplift.jsx` compared the upper-cased label string against `"FINISHED_GOODS"` (and `PromotionsUplift.jsx` fell back to all/raw SKUs).
- **Files changed:**
  - `frontend/src/pages/planner/demand/CustomerOrders.jsx` (uses `getSkuCategoryCode(s)` for active `FINISHED_GOODS` / `SEMI_FINISHED`; also fixed `handleDeleteOrder` catch to not remove row or show success on failure)
  - `frontend/src/pages/planner/forecast/ForecastRun.jsx` (uses `getSkuCategoryCode(s)`)
  - `frontend/src/pages/production/ProductionOrdersPage.jsx` (uses `getSkuCategoryCode(s)`)
  - `frontend/src/pages/planner/forecast/PromotionsUplift.jsx` (uses `getSkuCategoryCode(s)`; removed raw/all-SKU fallback)
- **Tests:** Covered by `frontend` build (`npm run build` passed). Backend F01–F04 regression suite `tests/release-blockers-f01-f04.test.ts` passed (5/5).
- **Browser result:** `NOT RUN` (no approved running frontend/staging browser session or test user credentials provided in this run).
- **Record IDs used:** None (code/build verification only).
- **Remaining limits:** Manual browser confirmation for saving 100 packs, reload persistence, and 4-week forecast average remains to be executed on an approved local/staging UI session.

### Task 2 — False "saved" results
- **Root cause / gap:** Context mutations caught backend errors and still updated local state, returned `{ success: true, simulated: true }`, or generated temporary IDs (`PO-${Date.now()}`), and calling pages toasted success without awaiting or catching failures.
- **Files changed:**
  - Contexts: `frontend/src/context/CMMSContext.jsx`, `InventoryContext.jsx`, `MasterAdminContext.jsx`, `MasterDataContext.jsx`, `PlanningContext.jsx`, `ProductionContext.jsx`, `AdminContext.jsx` (save-first, update state only after server confirmation, rethrow on failure, remove `{ success: true, simulated: true }` and temp IDs/defaults).
  - Calling pages: `frontend/src/pages/admin/masterdata/UOMPage.jsx`, `QualitySpecsPage.jsx`, `WorkCentersMasterPage.jsx`, `frontend/src/pages/admin/subscriptions/PlansPricing.jsx`, `frontend/src/pages/admin/users/CompanyAdmins.jsx`, `MasterUsers.jsx`, `frontend/src/pages/inventory/InventoryDashboard.jsx` (`handleTransfer` and `handleReceive`), `frontend/src/pages/warehouse/WarehouseInventoryPage.jsx`, `frontend/src/pages/warehouse/locations/BinsRacks.jsx`, `LocationTransfers.jsx`, `Staging.jsx` (removed duplicate `transferLotLocation` calls after their own transfer API), `frontend/src/pages/production/BatchesPage.jsx`, `frontend/src/pages/operator/OperatorDashboard.jsx` (removed redundant fire-and-forget `updateOrderStatus` calls after `dashboardService.updateJobStatus` / `startOperatorJob` succeed, leaving `fetchDashboardData()` as source of truth).
  - Already clean (checked, no edit needed): `PMScheduleList.jsx`, `PlanModal.jsx`.
- **Tests:** Verified via `npm run build` (`vite build`, 0 errors) and `npm run check:nav` (0 issues).
- **Browser result:** `NOT RUN` (no approved running browser/staging session or fault-injection harness provided).
- **Record IDs used:** None.
- **Remaining limits:** Interactive HTTP 500 fault-injection verification across each form needs a browser test pass.

### Task 3 — Lot transfer sends invented values
- **Root cause / gap:** `InventoryContext.transferLotLocation` fell back to a dummy lot UUID (`00000000-0000-0000-0000-000000000001`) and quantity `100`.
- **Files changed:**
  - `frontend/src/context/InventoryContext.jsx` (requires resolved saved `targetLot.id`, finite `qty > 0`, and non-empty `cleanTarget`; throws validation error and sends nothing otherwise; updates local state only after server confirms).
  - `frontend/src/pages/inventory/InventoryDashboard.jsx` (`handleTransfer` awaits `transferLotLocation`, shows backend/validation error, keeps modal open).
- **Tests:** Frontend build passed.
- **Browser result:** `NOT RUN` (same reason as Task 1).
- **Record IDs used:** None.
- **Remaining limits:** Browser verification with missing ID / zero qty remains pending.

### Task 4 — QA release says APPROVED after first signature (R31)
- **Root cause / gap:** `ReleaseReview.jsx` ignored the backend response (`PENDING_SECOND_APPROVAL`) after signer 1, showing `APPROVED` prematurely and lacking signature history.
- **Files changed:**
  - `frontend/src/services/qualityService.js` (added `getReleaseApprovals(batchId)` -> `GET /quality/release/approvals/${batchId}`).
  - `frontend/src/pages/quality/release/ReleaseReview.jsx` (reads exact backend payload `batchStatus`, `approvalCount`, `approvals[].{approver_name, approver_role, approval_order, approved_at}`; shows `"First signature recorded, second approver required"` while `PENDING_SECOND_APPROVAL`, hides `APPROVED`/CoA until 2nd distinct signer completes release, renders Signature History, clears PIN/comments on close/cancel/success, adds `aria-label="Close signature dialog"`).
  - `backend/tests/mp1-p0-04-food-safety-gates.test.ts` (extended `R31` test to assert `getBatchReleaseApprovals` response shape, signer names, roles, order, and timestamps after 1st signer and 2nd signer).
- **Tests:** `tests/mp1-p0-04-food-safety-gates.test.ts` — **6/6 passed**.
- **Browser result:** `NOT RUN` (same reason as Task 1).
- **Record IDs used:** Dynamic `suffix`-scoped tenant/plant/batch/user UUIDs created and cleaned up by `mp1-p0-04-food-safety-gates.test.ts`.
- **Remaining limits:** Dual-user UI walkthrough in browser remains pending.

### Task 5 — Supervisor staffing mutates `public.shifts` (F13)
- **Root cause / gap:** `dashboards.service.ts` (`addSupervisorStaffing`, `updateSupervisorStaffing`, `assignSupervisorStaffingPersonnel`, `closeSupervisorStaffingShift`, `deleteSupervisorStaffing`, `authorizeSupervisorShift`) inserted, updated, and deleted rows directly in `public.shifts`, corrupting Admin shift definitions.
- **Reader audit:**
  - `workforce.service.ts` (`getShiftStaffingForecast`) reads `public.shifts` + `employee_shift_assignments` (does not read `planned_headcount`/`actual_headcount` from `shifts`).
  - `planning.service.ts` (`getShiftCapacityConfig`, `resolveTenantShiftId`) reads shift definitions from `public.shifts`.
  - `masterData.service.ts` manages Admin shift definitions CRUD in `public.shifts`.
  - Only `dashboards.service.ts` wrote roster fields into `public.shifts`.
- **Files changed / added:**
  - `backend/drizzle/migrations/0010_dev1_staffing_rosters_and_notification_reads.sql` (adds `public.staffing_rosters` with tenant, plant, `shift_id` FK, `shift_code`, `shift_name`, `shift_timing`, `roster_date`, `line`, `supervisor`, `operators`, `planned_headcount`, `actual_headcount`, `shift_status`, `is_active`, `created_by`, timestamps + indexes). Additive and re-runnable.
  - `backend/src/db/schema/common.ts` (added Drizzle `staffingRosters` table definition).
  - `backend/src/modules/dashboards/dashboards.service.ts` (reads/writes supervisor rosters strictly in `public.staffing_rosters`; validates `shiftId` belongs to caller's `tenant_id`; uses `to_char(roster_date, 'YYYY-MM-DD')` to prevent local-timezone date shifting caught by our test; leaves `public.shifts` strictly read-only; cross-tenant updates/assign/close/delete throw `404 NotFoundError`).
  - `backend/src/modules/dashboards/dashboards.controller.ts` (passes `request.user.userId` to `addSupervisorStaffing`).
  - `frontend/src/pages/supervisor/Staffing.jsx` (sends `shiftId`/`shiftCode` when a configured shift timing is chosen; adds `isSaving` submit disable state on Create/Edit).
  - `backend/src/scripts/find-likely-roster-shifts.sql` (strictly `SELECT`-only audit query — **note:** ignored by `backend/.gitignore:28:*.sql`, so the full query is also reproduced below for review).
  - `backend/tests/dev1-staffing-and-notifications.test.ts` (new Task 5 test verifying CRUD, tenant isolation, foreign `shiftId` -> `404`, and `public.shifts` completely unchanged).
  - `backend/tests/followup-fixes.test.ts` (added `staffing_rosters` cleanup in `afterAll`; assertions unchanged).
  - `backend/tests/client-fixes-batch-2.test.ts` (updated F13 test to create a roster via `addSupervisorStaffing` linked to `SHIFT_A`, update the roster, verify `shiftTiming` preserved and `public.shifts` row untouched; also ensured `ON CONFLICT` resets `name = EXCLUDED.name` so leftover mutation from pre-fix test run is reset).
- **Read-only audit SQL (`backend/src/scripts/find-likely-roster-shifts.sql`):**
  ```sql
  SELECT
    s.id, s.tenant_id, t.name AS tenant_name, s.plant_id, p.name AS plant_name,
    s.code, s.name, s.start_time, s.end_time, s.is_active,
    s.line, s.supervisor, s.planned_headcount, s.actual_headcount,
    s.shift_status, s.operators, s.created_at
  FROM public.shifts s
  LEFT JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.plants p ON p.id = s.plant_id
  WHERE s.code ~ '^SHIFT_[0-9]{4}$'
     OR (s.operators IS NOT NULL AND array_length(s.operators, 1) > 0)
     OR (s.line IS NOT NULL AND BTRIM(s.line) <> '')
     OR (s.supervisor IS NOT NULL AND BTRIM(s.supervisor) <> '')
     OR (s.shift_status IS NOT NULL AND s.shift_status NOT IN ('Active', 'Scheduled'))
  ORDER BY s.tenant_id, s.created_at DESC NULLS LAST, s.code;
  ```
  Verified read-only on `maintenx_os_45_test`: `6` rows returned. No rows deleted.
- **Tests:** `tests/dev1-staffing-and-notifications.test.ts` (3/3 passed), `tests/followup-fixes.test.ts` (3/3 passed), `tests/client-fixes-batch-2.test.ts` (10/10 passed).
- **Browser result:** `NOT RUN` (same reason as Task 1).
- **Record IDs used:** Dynamic UUIDs in test files (cleaned up in `afterAll`).
- **Remaining limits:** Migration `0010` must be run after `0009` on any environment before deploying; legacy roster rows in `public.shifts` are intentionally left intact pending manual review with the SQL above. Also `backend/.gitignore` ignores `backend/src/scripts/*.sql` (unchanged to avoid editing unrelated config).

### Task 6 — Shared notification read status (F17)
- **Root cause / gap:** `notifications.is_read` and `qa_notifications.is_read` were shared flags across all users, and `markAllOperatorNotificationsRead` / `clearAllOperatorNotifications` updated/deleted the entire tenant's rows.
- **Files changed / added:**
  - `backend/drizzle/migrations/0010_dev1_staffing_rosters_and_notification_reads.sql` (adds `public.notification_reads` and `public.qa_notification_reads` with PK `(notification_id, user_id)` / `(qa_notification_id, user_id)`, `read_at`, `dismissed_at`, and idempotent backfill of existing `is_read = true` rows so already-read rows remain read).
  - `backend/src/db/schema/common.ts` (`notificationReads`), `backend/src/db/schema/quality.ts` (`qaNotificationReads`).
  - `backend/src/modules/notifications/notificationReads.ts` (new shared helper for per-user upsert of `read_at`/`dismissed_at` on both `notification_reads` and `qa_notification_reads`; requires valid `userId`).
  - `backend/src/modules/notifications/notifications.routes.ts` (all 5 routes use `LEFT JOIN notification_reads`, filter `dismissed_at IS NULL`, never mutate `notifications.is_read` or delete shared rows; unauthorized role/tenant returns `404`).
  - `backend/src/modules/dashboards/dashboards.service.ts` + `dashboards.controller.ts` (Line Lead, Operator, and Supervisor notification endpoints all pass `userId` & `role`, enforce `roleAliasesForNotifications` + `user_id` + `tenant_id`, read/dismiss strictly via `notification_reads`, return `404` on foreign/unaddressed IDs).
  - `backend/src/modules/executive/executive.service.ts` (all 5 notification methods use `notification_reads` and enforce `target_role IN ('EXECUTIVE', 'ALL')` + `user_id` + `tenant_id`).
  - `backend/src/modules/quality/quality.service.ts` + `quality.controller.ts` (`listNotifications`, `markNotificationRead`, `clearNotifications` use `qa_notification_reads` per user, never mutate `qa_notifications.is_read` or delete rows).
  - `backend/tests/notification-target-roles.test.ts` (updated the read-all/clear-all test to verify the new per-user contract: `notification_reads` records `ALL` and `CI` for `ci_engineer` only, `public.notifications.is_read` stays `false`, row count unchanged, `ci_engineer` sees `[]` while `supervisor` still sees `To ALL`, `To PRODUCTION`, `To SUPERVISOR` unread).
  - `backend/tests/dev1-staffing-and-notifications.test.ts` (covers User A vs User B isolation, wrong-role `404`, wrong-tenant `404` across `/api/v1/notifications`, Operator, Supervisor, Line Lead, Executive, and Quality, plus idempotent migration `0010` backfill).
- **Tests:** `tests/dev1-staffing-and-notifications.test.ts` (3/3 passed), `tests/notification-target-roles.test.ts` (3/3 passed), `tests/client-fixes-batch-3.test.ts` (9/9 passed).
- **Browser result:** `NOT RUN` (same reason as Task 1).
- **Record IDs used:** Dynamic UUIDs + `qa_notifications` rows created and cleaned up by tests.
- **Remaining limits:** Note that `notifications.routes.ts` sync dedup still runs against all `public.notifications` rows for the tenant (correct — prevents dismissed alerts from re-inserting).

### Task 7 — Logout 401 burst
- **Root cause / gap:** Contexts refetched protected endpoints on mount and on `maintenx:tenant_changed` even when no auth token existed, and `PlanningContext.jsx` lacked `removeEventListener` cleanup.
- **Files changed:**
  - `frontend/src/context/CMMSContext.jsx`, `InventoryContext.jsx`, `PlanningContext.jsx` (plus added missing `removeEventListener("maintenx:tenant_changed", ...)`), `ProductionContext.jsx`, `QualityContext.jsx`, `CIContext.jsx`, `AdminContext.jsx`, `MasterDataContext.jsx` (guard `fetchLiveMasterData` on `apiClient.getToken()`).
  - Kept `maintenx:tenant_changed` event dispatch intact so logout/company switch still clears old company state.
- **Tests:** `npm run build` passed.
- **Browser result:** `NOT RUN` (network tab inspection on login/logout/refresh requires a live browser session).
- **Record IDs used:** None.
- **Remaining limits:** Verify zero unauthenticated 401 requests in Chrome DevTools Network tab during logout and login-page reload.

### Task 8 — Branding (N01)
- **Root cause / gap:** Visible `"Manufacturing Cloud"` text appeared in `frontend/index.html`, `frontend/src/config/branding.js`, `LandingPage.jsx`, and `ExecutiveDashboard.jsx` board report export.
- **Files changed:**
  - `frontend/src/config/branding.js` (default fallback tagline updated from `"Manufacturing Cloud"` to `"Manufacturing Operations"`).
  - `frontend/index.html` (`<title>PlanForge | Manufacturing Operations</title>`).
  - `frontend/src/main.jsx` (sets `document.title` from `CLIENT_BRANDING.companyName` and `CLIENT_BRANDING.tagline`).
  - `frontend/src/pages/landing/LandingPage.jsx` (hero pill reads from `CLIENT_BRANDING`).
  - `frontend/src/pages/executive/ExecutiveDashboard.jsx` (executive board report header reads from `CLIENT_BRANDING`).
  - Preserved internal plan keys (`"MaintenX OS Complete"`) and storage/event keys (`maintenx:*`, `maintenx_auth_token`, `maintenx_tenant_*`).
- **Tests:** `npm run build` passed.
- **Browser result:** `NOT RUN` (same reason as Task 1).
- **Remaining limits:** **The final client tagline requires written client confirmation** (`VITE_CLIENT_TAGLINE` overrides the default at build time; local gitignored `frontend/.env` currently sets `VITE_CLIENT_TAGLINE=Manufacturing Cloud` and was not modified).

---

## Verification Output (Actual Commands Run)

1. **`backend`: `npx tsc --noEmit`** — Exit `0` (re-run after final `dashboards.service.ts` timezone edit).
2. **`backend`: `npm run check:tenant`** — Exit `0`, `0 tenant-isolation write problems found.`
3. **`frontend`: `npm run check:nav`** — Exit `0`, `All navigation checks passed (0 issues).`
4. **`frontend`: `VITE_API_URL=https://staging.example.invalid/api/v1 npm run build`** — Exit `0`, `✓ built in 664ms` (non-localhost placeholder URL supplied via env only; `frontend/.env` untouched).
5. **Migration `0010` idempotency on `maintenx_os_45_test`** — Executed twice against `maintenx_os_45_test`; exit `0`, tables confirmed: `['notification_reads', 'qa_notification_reads', 'staffing_rosters']`.
6. **Read-only SQL `find-likely-roster-shifts.sql` on `maintenx_os_45_test`** — Exit `0`, returned `6` candidate rows without mutating `public.shifts`.
7. **`backend`: `npx vitest run --testTimeout=30000 --hookTimeout=30000` (full suite)**
   - **Initial full run:** `Test Files  4 failed | 35 passed (39)`, `Tests  5 failed | 209 passed (214)`
   - The 5 failures were:
     1. `tests/dev1-staffing-and-notifications.test.ts` (timezone shift `'2027-01-14'` vs `'2027-01-15'`) → **Fixed** via `to_char(roster_date, 'YYYY-MM-DD')` in `dashboards.service.ts`.
     2. `tests/client-fixes-batch-2.test.ts` (legacy test called `updateSupervisorStaffing` on a `public.shifts` row ID) → **Updated** test to create/update a `staffing_rosters` row and reset `name` on conflict; asserts `public.shifts` untouched.
     3. `tests/calc-fixes.test.ts` — `R40/S09`: `error: relation "batch_labour_records" does not exist` (**pre-existing local test DB gap**: `0005_release_dec25.sql` not applied to local `maintenx_os_45_test`; outside DEV 1).
     4. `tests/mp1-p0-02-tenant-isolation.test.ts`: `error: there is no unique or exclusion constraint matching the ON CONFLICT specification` on `ccp_limits` (**pre-existing local test DB gap**: local DB has partial unique index `uq_ccp_limits_tenant_ccp_num ... WHERE (tenant_id IS NOT NULL)` from `0006_mp1_p0_02_tenant_isolation.sql` while non-partial `ux_ccp_limits_tenant_num` from `0006_master_data_tenant_scope.sql` is missing; outside DEV 1).
     5. `tests/calc-fixes.test.ts` — `R11/F08`: `AssertionError: expected [ 20.3, 1008.3 ] to deeply equal [ 20, 8 ]` (**pre-existing / outside DEV 1**: `planning.service.ts` and MRP were not modified on this branch).
   - **Re-run after fixes (targeted):**
     - `tests/dev1-staffing-and-notifications.test.ts`: **3/3 passed**
     - `tests/mp1-p0-04-food-safety-gates.test.ts`: **6/6 passed**
     - `tests/notification-target-roles.test.ts`: **3/3 passed**
     - `tests/followup-fixes.test.ts`: **3/3 passed**
     - `tests/client-fixes-batch-2.test.ts`: **10/10 passed** (after resetting leftover `name` from prior test runs)
   - **Browser checks:** `NOT RUN` (no running UI/staging server credentials supplied for this run).

## Remaining Items / Follow-up Notes
- Confirm final branding tagline with client (`VITE_CLIENT_TAGLINE`).
- Run `backend/drizzle/migrations/0010_dev1_staffing_rosters_and_notification_reads.sql` (after `0009`) on staging/dev DBs before deploying.
- Re-sync local `maintenx_os_45_test` with already-committed migrations `0005_release_dec25.sql` and `0006_master_data_tenant_scope.sql` if needed to resolve the 2 pre-existing schema-gap test failures outside DEV 1, and investigate the pre-existing `calc-fixes.test.ts` R11/F08 assertion `[20.3, 1008.3]`.
- Execute manual browser checks for Tasks 1–4, 7, and 8 on an approved local/staging environment.
