# Client Fixes — Batch 2 (Backend)

## 1. Status Table per ID

| ID | Status | Files Changed / Added | Test & Result |
| --- | --- | --- | --- |
| **F05** | Fixed | `backend/src/modules/executive/executive.service.ts`, `backend/src/plugins/errorHandler.ts` | `client-fixes-batch-2.test.ts` (`F05: executive syncDashboardData works for plant and ALL, writing non-null entity_id`) — Passed |
| **F06** | Fixed | `backend/src/shared/utils/categoryNormalizer.ts`, `backend/src/modules/master-data/masterData.service.ts`, `backend/src/modules/admin/admin.service.ts` | `client-fixes-batch-2.test.ts` (`F06: category normaliser, active/inactive counts, and product families count & null plantId`) — Passed |
| **F07** | Fixed | `backend/src/modules/planning/planning.service.ts` | `client-fixes-batch-2.test.ts` (`F07: planning dashboard summary includes countMeta with stage and period`) — Passed |
| **F23** | Fixed | `backend/src/modules/executive/executive.service.ts`, `backend/src/modules/dashboards/dashboards.service.ts` | `client-fixes-batch-2.test.ts` (`F23: missing metrics return null rather than N/A or No data...`) — Passed |
| **F16 / F24** | Fixed | `backend/src/modules/quality/quality.service.ts` | `client-fixes-batch-2.test.ts` (`F16/F24: quality hold rejects whitespace, cross-tenant lot, and returns appliesTo`) — Passed |
| **F11** | Already fixed (verified) | `backend/src/shared/utils/validationHelpers.ts`, `planning.schema.ts`, `masterData.schema.ts`, `maintenance.schema.ts`, `production.schema.ts` | `client-fixes-batch-2.test.ts` (`F11: customer order rejects decimal for whole-number UOM Packs`) — Passed |
| **F13** | Partial | `backend/src/modules/dashboards/dashboards.service.ts`, `backend/src/modules/planning/planning.controller.ts`, `backend/src/modules/maintenance/maintenance.service.ts` | `client-fixes-batch-2.test.ts` (`F13: shift handoff enforces A->B, B->C, C->A; updateSupervisorStaffing preserves times`) — Passed. *Gap*: `addSupervisorStaffing` still inserts into `public.shifts` because no `staffing_rosters` table exists without a schema migration. |
| **F19 / F20** | Fixed | `backend/src/modules/maintenance/maintenance.service.ts`, `maintenance.controller.ts`, `maintenance.routes.ts` | `client-fixes-batch-2.test.ts` (`F19/F20: failure codes filter by category, reject mismatch, enforce maintenance role, and only Critical stops asset`) — Passed. *Gap*: Technician `qualifications` returns `null` because no qualification table/column exists. |
| **N01** | Fixed | `backend/src/config/productConfig.ts`, `backend/src/plugins/swagger.ts`, `backend/src/modules/executive/executive.service.ts` | `client-fixes-batch-2.test.ts` (`N01 & N02-N04: PRODUCT_NAME is PlanForge...`) — Passed |
| **N02–N04** | Fixed | `backend/src/modules/admin/admin.service.ts`, `backend/src/scripts/check-legacy-roles-and-items.sql` | `client-fixes-batch-2.test.ts` (`N01 & N02-N04: ... roles include code & scope`) — Passed |
| **F08 / F10 / F15** | Fixed | `backend/src/scripts/seed-demo-company.ts` | Exercised by `devA-retest.test.ts`, `e2e-flow.test.ts`, `devB-tenant-leaks.test.ts` — All Passed |
| **F18** | Already fixed + regression test | `backend/tests/client-fixes-batch-2.test.ts` | `client-fixes-batch-2.test.ts` (`F18: spare parts CRUD regression`) — Passed |

---

## 2. Real Test & Verification Summary

- **`npm run build` (`backend/`)**: Passed (`tsc`, exit code 0, 0 errors).
- **`npm run check:tenant` (`backend/`)**: Total findings: `1` (pre-existing baseline: `src/modules/production/production.service.ts:1678 [raw.UPDATE] Raw UPDATE batches without tenant_id`; 0 new findings).
- **Pre-edit baseline (`npm run test` in `backend/`)**:
  - `19 passed | 1 failed (20)` test files; `138 passed | 1 failed (139)` tests.
  - Only baseline failure: `tests/devB-tenant-leaks.test.ts` (`Test timed out in 5000ms`).
- **Post-edit `npm run test` (`backend/`)**:
  - `19 passed | 2 failed (21)` test files; `147 passed | 2 failed (149)` tests (`tests/release-blockers-f01-f04.test.ts` passed).
  - Failure 1: `tests/devB-tenant-leaks.test.ts` timed out at default `5000ms`.
  - Failure 2: `tests/client-fixes-batch-2.test.ts` had 1 test name typo (`getCommandCenter` instead of `getPlantManagerCommandCenter`), fixed immediately after.
- **Targeted re-run (`npx vitest run tests/client-fixes-batch-2.test.ts tests/devB-tenant-leaks.test.ts --testTimeout=60000`)**:
  - **2 passed (2)** test files, **14 passed (14)** tests (`client-fixes-batch-2.test.ts` 10/10, `devB-tenant-leaks.test.ts` 4/4).

---

## 3. `git diff --stat` & New Files

Modified tracked files (13):
- `backend/src/modules/admin/admin.service.ts`
- `backend/src/modules/dashboards/dashboards.service.ts`
- `backend/src/modules/executive/executive.service.ts`
- `backend/src/modules/maintenance/maintenance.controller.ts`
- `backend/src/modules/maintenance/maintenance.routes.ts`
- `backend/src/modules/maintenance/maintenance.service.ts`
- `backend/src/modules/master-data/masterData.service.ts`
- `backend/src/modules/planning/planning.controller.ts`
- `backend/src/modules/planning/planning.service.ts`
- `backend/src/modules/quality/quality.service.ts`
- `backend/src/plugins/errorHandler.ts`
- `backend/src/plugins/swagger.ts`
- `backend/src/scripts/seed-demo-company.ts`

New files created:
- `backend/src/config/productConfig.ts`
- `backend/src/shared/utils/categoryNormalizer.ts`
- `backend/src/scripts/check-legacy-roles-and-items.sql`
- `backend/tests/client-fixes-batch-2.test.ts`
- `docs/batch-2-api-contract.md`
- `docs/client-fixes-batch-2-backend.md`

---

## 4. Decisions, Data & Setup Needed

1. **Supervisor Staffing Roster Table (F13)**: `addSupervisorStaffing` currently inserts into `public.shifts` because no dedicated `staffing_rosters` table exists. Approve an additive migration for `staffing_rosters` if you want roster creation separated from the plant shift calendar.
2. **Technician Qualifications (F19/F20)**: No technician qualification/certification table is linked to `users` in the schema; `GET /api/v1/maintenance/technicians` currently returns `qualifications: null`.
3. **Legacy DB Records (N02–N04)**: Run `backend/src/scripts/check-legacy-roles-and-items.sql` (read-only) against the target DB to inspect `"Maintanance"`, coffee SKUs, and the 3 System Administrator roles before deciding any DB cleanup.
4. **Client Plant `MAIN-01` (F08/F10/F15)**: Not seeded by `seed-demo-company.ts`. In the client's tenant, `MAIN-01` still needs configured shifts (`Admin > Shifts`), active lines/assets, approved recipes/BOMs, failure codes per category, and initial lots/bins.
