# Batch 2 Backend API Contract for Frontend

This document records the backend API changes implemented in Batch 2 for frontend consumption. All changes preserve existing fields where possible and add new fields or replace `"N/A"` / `"No data"` sentinel strings with `null`.

---

## F05 — Executive Refresh & Safe Error Handling

- **Endpoint**: `POST /api/v1/executive/sync`
  - **Roles**: `executive`, `admin`, `plant_manager`
  - **Request body**: `{ "plantId"?: string | "ALL" }`
  - **Behaviour**: Succeeds for both a specific plant UUID and `"ALL"` (enterprise-wide); writes an `audit_logs` row with a non-null `entity_id`.
- **Global Error Handler (`errorHandler.ts`)**:
  - **500 responses** in **all** environments (`development`, `test`, `production`) now return:
    ```json
    {
      "success": false,
      "error": "An unexpected server error occurred. Reference: <referenceId>",
      "referenceId": "<uuid>"
    }
    ```
  - Raw database errors are logged server-side with `referenceId` and never sent to the client. Validation/business-rule `AppError` messages remain unchanged.

---

## F06 — SKU Categories, Active/Inactive Counts & Product Families

- **Endpoints**:
  - `GET /api/v1/master-data/skus`
    - **New/updated fields per SKU**:
      - `category: string` — Canonical display label (`"Finished Goods"`, `"Semi-Finished"`, `"Raw Materials"`, `"Packaging"`, `"Consumables"`, `"Uncategorised"`).
      - `categoryCode: string` — Canonical code (`"FINISHED_GOODS"`, `"SEMI_FINISHED"`, `"RAW_MATERIAL"`, `"PACKAGING"`, `"CONSUMABLE"`, `"UNCATEGORISED"`).
      - `familyLinkStatus: "LINKED" | "UNMATCHED_REF" | "NONE"` — Indicates whether the SKU's `familyId` matches a real family row, points to an unmatched reference, or has no family.
  - `GET /api/v1/master-data/product-families`
    - **Updated fields**:
      - `skusCount: number` — Real count of linked SKUs (previously always `0`).
      - `plantId: string | null` — `null` when tenant-wide (previously returned `"PLT-01"`).
  - `GET /api/v1/admin/dashboard-metrics`
    - **New fields**:
      - `activeSkusCount: number`
      - `inactiveSkusCount: number`
      - `skuCategoryCounts: Record<string, number>` (keys are canonical category codes such as `"RAW_MATERIAL"`, `"FINISHED_GOODS"`, `"SEMI_FINISHED"`, `"PACKAGING"`, `"CONSUMABLE"`, `"UNCATEGORISED"`; totals sum to `skusCount`).

---

## F07 — Planning Dashboard & Reports Count Metadata

- **Endpoint**: `GET /api/v1/planning/dashboard`
  - **New field**:
    ```json
    "countMeta": {
      "demand": { "stage": "OPEN_AND_TOTAL", "period": "14d", "totalCount": 2, "openCount": 2 },
      "forecasts": { "stage": "ALL", "period": "14d", "count": 0 },
      "mrpShortages": { "stage": "NET_SHORTAGE_POSITIVE", "period": "14d", "count": 0 },
      "productionOrders": { "stage": "ALL_AND_ACTIVE", "period": "ALL_TIME", "totalCount": 0, "activeCount": 0 },
      "shipments": { "stage": "PENDING_DISPATCH", "period": "ALL_TIME", "count": 0 }
    }
    ```
- **Endpoint**: `GET /api/v1/planning/reports`
  - Removes hardcoded `"PLT-01"` and `"3 Standards"` fallbacks; includes `stage`, `period`, and `count` per report card, matching the underlying rows.

---

## F23 — Missing Data Returns `null`

- **Endpoints**:
  - `GET /api/v1/executive/summary`
  - `GET /api/v1/executive/plants`
  - `GET /api/v1/executive/costing`
  - `GET /api/v1/executive/trends`
  - `GET /api/v1/dashboards/command-center`
  - `GET /api/v1/dashboards/plant-manager`
- **Contract**:
  - Missing metrics now return `null` instead of `"N/A"`, `"No data"`, `"No Data"`, or `"$0.00"` when no underlying records exist. A measured zero still returns `0` / `"$0.00"`.
  - Projections include `eodProjectionMeta: { source: string, assumptions: string } | null` (executive summary) and `projectionMeta: null` (trends when no model is configured).

---

## F16 / F24 — Quality Holds

- **Endpoint**: `POST /api/v1/quality/holds`
  - **Roles**: `quality`, `qa_manager`, `supervisor`, `plant_manager`, `admin`
  - **Validation**: Whitespace-only `lotNumber` or `reason` returns `400`. Unknown or other-tenant lot/batch returns `404`.
  - **New response field**:
    ```json
    "appliesTo": {
      "type": "lot",
      "reference": "B2-LOT-A1"
    }
    ```
    (`type` is `"lot"` or `"batch"`).

---

## F13 — Shifts, Staffing & Shift Handoff

- **Endpoints**: `POST /api/v1/dashboards/operator/shift-handoff/submit` & `POST /api/v1/production/shift-handoffs`
  - **Roles**: `operator`, `line_lead`, `supervisor`, `plant_manager`, `admin`
  - **Validation**: Enforces `A -> B`, `B -> C`, `C -> A` (next day) using the shared `validateShiftHandoffTransition` helper, matching names against the shifts configured for the plant. Rejects same-shift (`B -> B`), skipped-shift (`A -> C`), and unconfigured custom shift names with `400`.
- **Endpoints**: `GET /api/v1/dashboards/supervisor/staffing`, `POST /api/v1/dashboards/supervisor/staffing` & `PATCH /api/v1/dashboards/supervisor/staffing/:id`
  - Returns `shiftTiming: string | null` (`null` if no `start_time`/`end_time` configured in `public.shifts`).
  - `POST` (`addSupervisorStaffing`) uses the provided `shiftTiming`/`startTime`+`endTime` or the matching configured plant shift's times; returns `400` if no configured shift times exist (no `"06:00 - 14:30"` default).
  - `PATCH` preserves existing `start_time`/`end_time` when `shiftTiming` is omitted, and returns `404` if the shift ID is not found for the tenant.
  - **Not done (deferred — requires schema migration)**: `addSupervisorStaffing` still writes to `public.shifts` because no separate `staffing_rosters` table exists.

---

## F19 / F20 — Maintenance Failure Codes, Technicians & Breakdowns

- **Endpoint**: `GET /api/v1/maintenance/failure-codes?category=Mechanical`
  - **New query param**: `category?: string` (case-insensitive filter).
- **Endpoint**: `GET /api/v1/maintenance/technicians` *(New)*
  - **Returns**: Active users with the `maintenance` role (`[{ id, name, email, plantId, qualifications: null }]`).
  - **Gap**: `qualifications` is `null` because no technician qualification table/column exists in the schema.
- **Endpoint**: `POST /api/v1/maintenance/breakdowns`
  - `failureCode` is optional; if provided, it must exist in `failure_codes` for the tenant and match `failureCategory` (`400` otherwise).
  - `technician` must be an active user with the `maintenance` role (`400` otherwise).
  - `assets.status` is set to `"DOWN"` **only** when `severity` is `"Critical"`. Lower severities leave the asset operational.
  - Unmapped asset `line` fields return `null` instead of `"—"`.

---

## N01 & N02-N04 — Branding & Roles

- **Product Name**: Configured via `APP_PRODUCT_NAME` (defaults to `"PlanForge"`), used in Swagger title and executive summary messages.
- **Endpoint**: `GET /api/v1/admin/roles`
  - **New field per role**: `scope: "system" | "company"` alongside `code: string` and `isSystem: boolean`.
