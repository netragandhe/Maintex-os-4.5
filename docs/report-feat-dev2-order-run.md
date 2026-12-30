# DEV 2 Report — `feat/dev2-order-run`

> **Environment / Verification Notice:** `run_command` in this environment returned `Command failed to run: Access is denied..` and the browser subagent failed with `DevToolsActivePort` ENOENT. Therefore `git pull`, branch creation (`feat/dev2-order-run`), `npx tsc --noEmit`, `npm run check:tenant`, `npx vitest run`, `npm run check:nav`, `npm run build`, and live browser walk-throughs are **NOT RUN** here. Every item below reflects static code implementation and inspection only.

## 1. Per-Item Summary

| ID | Root Cause / Gap | Files Changed / Added | Tests | Browser Result | Record IDs Used | Remaining Limits |
|---|---|---|---|---|---|---|
| **R12** | Requisitions defaulted to `PENDING_APPROVAL`, lacked `/approve` & `/reject` endpoints, `convertRequisitionToPurchaseOrder` did not require `APPROVED` status or real supplier/price (`"Approved Supplier"` / `0` fallback), and `createPurchaseRequisition` could bypass approval. No UI existed for PR approval/PO conversion. | `backend/src/db/migrations/0011_requisition_approval.sql`, `backend/src/db/schema/planning.ts`, `backend/src/modules/planning/planning.service.ts`, `backend/src/modules/planning/planning.controller.ts`, `backend/src/modules/planning/planning.routes.ts`, `backend/src/modules/warehouse/warehouseWorkflows.service.ts`, `backend/tests/dev2-r12-requisition-approval.test.ts`, `frontend/src/services/planningService.js`, `frontend/src/services/warehouseService.js`, `frontend/src/pages/purchasing/RequisitionsPanel.jsx`, `frontend/src/pages/purchasing/PurchasingSupplierHub.jsx` | Added `dev2-r12-requisition-approval.test.ts` (**NOT RUN** — `run_command` Access Denied) | **NOT RUN** (`DevToolsActivePort` ENOENT) | Synthetic only (`PR-S100-*`, `PR-REJ-*`) | Run migration `0011_requisition_approval.sql` on local/test DB before running tests. |
| **R14** | Backend `POST /warehouse/receiving/supplier-return` existed with QA role + PIN gate, but `Lots.jsx` had no UI action for failed/quarantined lots. | `frontend/src/services/warehouseService.js`, `frontend/src/pages/warehouse/inventory/Lots.jsx` | Existing `mp2-wp-c` (**NOT RUN**) | **NOT RUN** | None (UI wired to live `/warehouse/lots`) | Live QA PIN test pending local browser run. |
| **R15** | Backend `POST /warehouse/barcode/transfer` existed with `scanId` idempotency, but no UI called it. | `frontend/src/services/warehouseService.js`, `frontend/src/pages/warehouse/ops/BarcodeTransferPanel.jsx`, `frontend/src/pages/warehouse/ops/Transfers.jsx` | Existing `mp2-wp-c` (**NOT RUN**) | **NOT RUN** | None (generates `SCAN-*` idempotency key per scan) | Live retry / balance display pending browser verification. |
| **R22** | Backend `POST /warehouse/processing/return-raw-material` and `GET /warehouse/processing/reconcile/:lotNumber` existed, but no UI called them. | `frontend/src/services/warehouseService.js`, `frontend/src/pages/warehouse/RawMaterialReturnPanel.jsx`, `frontend/src/pages/warehouse/WarehouseDashboard.jsx` | Existing `mp2-wp-c` (**NOT RUN**) | **NOT RUN** | None (uses live raw lots & batches) | Live return & reconciliation display pending browser verification. |
| **R26** | Backend `POST /warehouse/lots/split` and `POST /warehouse/lots/combine` existed, but `Traceability.jsx` had no split/combine modals or validation that split parts equal parent quantity. | `frontend/src/services/warehouseService.js`, `frontend/src/pages/warehouse/Traceability.jsx` | Existing `mp2-wp-d` (**NOT RUN**) | **NOT RUN** | None | Live split/combine genealogy trace pending browser verification. |
| **R27** | Backend `POST /production/packaging/verify-setup`, `/packaging/execute`, and `GET /packaging/runs` existed, but `ProductionOrdersPage.jsx` had no packaging setup/execution modal. | `frontend/src/services/productionService.js`, `frontend/src/pages/production/PackagingRunModal.jsx`, `frontend/src/pages/production/ProductionOrdersPage.jsx` | Existing `mp2-wp-d` (**NOT RUN**) | **NOT RUN** | None | Pull DEV 1 Phase A before final merge of `ProductionOrdersPage.jsx`. |
| **R29** | Backend `GET /production/batches/:batchId/mass-balance` existed, but `BatchesPage.jsx` did not display mass balance reconciliation or `"No data"` for missing values. | `frontend/src/services/productionService.js`, `frontend/src/pages/production/BatchesPage.jsx` | Existing `mp2-wp-d` (**NOT RUN**) | **NOT RUN** | None | Live batch mass-balance verification pending browser run. |
| **100-Case Test & S09** | `mp2-100-case-simulation.test.ts` used `240` kg raw, `0` waste, unapproved PR bypass, and a fake `"BLOCKED"` invoice string assertion. Updated to `210` kg raw (`26.25` kg in, `25` kg out, `1.25` kg waste × 8 batches = `200` kg net / `800` packs + `10` kg waste), `10x250g` pack size, approved PR by different user, idempotent reservation (`80` cartons, `210` kg), line overlap conflict check, `100` physical / `80` eligible / `100` eligible after dual QA release, and removed fake S09 invoice assertion. | `backend/tests/mp2-100-case-simulation.test.ts` | Updated `mp2-100-case-simulation.test.ts` (**NOT RUN** — `run_command` Access Denied) | N/A (backend test) | Synthetic (`SIM100-*`) | **S09 (Customer-Order Invoicing) is NOT BUILT** and remains out of scope pending client approval. |

## 2. Shared Files Touched
- None (`frontend/src/App.jsx`, `frontend/src/context/navAccess.js`, `frontend/src/context/RoleContext.jsx`, and `backend/src/app.ts` were NOT modified).

## 3. Verification Commands to Run Locally

```powershell
# 1. Create branch from latest main & apply additive migration 0011 on local/test DB
git pull origin main
git checkout -b feat/dev2-order-run

# 2. Backend verification (run one vitest process at a time)
Set-Location "d:\Kiaan Project\maintex - os 4.5\backend"
npx tsc --noEmit
npm run check:tenant
npx vitest run --testTimeout=30000 --hookTimeout=30000

# 3. Frontend verification
Set-Location "d:\Kiaan Project\maintex - os 4.5\frontend"
npm run check:nav
npm run build
```
