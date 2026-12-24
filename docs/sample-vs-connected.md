# MaintenX OS – Sample Data vs Connected Functions

**Build reviewed:** `main` branch, 24 Dec 2026 (after bug-fix prompts 1–8)
**Method:** code review of every page reachable from the role menus. For each page we checked:
- which backend API it calls
- whether it still holds hard-coded records, numbers or fallback text
- whether the backend function behind it reads and writes the database or returns fixed values

This is a code-level classification. A full click-through retest in the browser is still to be done.

---

## 1. Summary

| | Count |
|---|---|
| Role menu entries reviewed (12 roles) | 202 (193 unique page files) |
| **Connected**: data is loaded from and saved to the database | **~170** |
| **Connected, but still shows a sample/fallback value somewhere**: see section 3 | **24** |
| **Shown with no backend data source**: Quality Trends, which displays an honest "No trend data / no endpoint" message | **1** |
| Extra pages that exist but are **not in any role menu** and are sample-only: see section 4 | 12 routed + 5 unrouted files |
| Backend functions that are **simulated** rather than real: see section 5 | 8 |

**Legend used below**

- **CONNECTED**: reads and writes real tenant data through the API. An empty tenant shows an empty state, not invented records.
- **PARTIAL**: the main data is connected, but the page still contains a sample record, a fixed number or a fallback label (listed per page).
- **SAMPLE**: the page shows hard-coded content only, and nothing is saved.
- **SIMULATED**: the backend endpoint exists, but it returns fixed or generated values instead of real calculations.

---

## 2. Connected functions by role

All pages below load their data from the backend for the logged-in tenant. Pages marked ⚠ are PARTIAL; details are in section 3.

**Operator (12):**
- Dashboard
- My Jobs
- Production Entry
- Downtime & Loss
- Quality Checks ⚠
- Material Request
- Report Issue
- Shift Handoff
- Notifications
- Profile
- Work Instructions
- Barcode Scan ⚠

**Line Lead (9):**
- Dashboard
- Hour-by-Hour
- Downtime & Loss
- Recovery
- Escalations
- Changeover ⚠
- Shift Handoff
- Notifications
- Profile

**Supervisor (16):**
- Dashboard
- Staffing
- Production Performance
- Approvals
- Quality Holds
- Exceptions
- Shift Handoff
- Notifications
- Profile
- Workforce
- Skills
- Training
- Department Schedule
- Hour-by-Hour
- Quality Events (CCP with PIN)
- Recovery

**Planner (26):**
- Dashboard
- Customer Orders
- Forecast Run ⚠
- MRP Net Requirements
- APS Scheduler
- Production Orders ⚠
- Material Reservation
- Planning Reports
- Notifications ⚠
- Profile
- Order Status
- Shipments
- Demand History ⚠
- Forecast Overrides
- Promotions ⚠
- AI Assistant ⚠ (simulated AI, section 5)
- Shortages
- Safety Stock
- Supply/Demand
- Service Risk ⚠
- Capacity
- Work Centers
- Changeovers ⚠
- Validation
- Versions
- Publish

**Warehouse (28):**
- Dashboard
- Receive Material
- Raw Materials
- Bins/Racks
- Pick Lists
- Shipment Orders
- Traceability
- Notifications
- Profile
- Receiving Scan ⚠
- Incoming Deliveries
- Suppliers/Purchasing
- Finished Goods
- Lots
- Packaging
- Inventory Status
- Inventory
- Staging ⚠
- Transfers
- Movements
- Cycle Counts
- Adjustments
- Pallets & Containers
- WMS Operations
- Warehouses / Locations
- Picking Execution
- Dispatch

**Quality (26):**
- Dashboard
- Pre-Op Checklist (PIN)
- CCP Checks (PIN)
- Deviations
- Release Queue
- Batch History
- RCA/CAPA
- Audit Trail
- Notifications
- Profile
- Allergen Checks
- Sanitation Checklist
- Line Readiness
- Cleaning Verification
- Product Checks
- Process Checks
- Specifications
- Quality Status ⚠
- Holds
- Investigations
- Non-Conformance
- Approved Releases
- Blocked Batches
- Quality Records
- Reports
- Trends: no backend source yet; it shows "No trend data available"

**Maintenance (19):**
- Dashboard
- Assets ⚠
- Work Orders
- Breakdowns
- PM Schedules
- Spare Parts
- History
- Troubleshooting
- Notifications
- Profile
- Asset 360 ⚠
- Work-Order Overview
- Breakdown Overview
- Calendar
- PM Checklists
- Reliability
- Repeat Failures
- Verified Solutions

**CI Engineer (24):**
- Dashboard
- Downtime / Yield / Scrap / Quality / Production Loss
- Reliability
- RCA Investigations
- Evidence
- Hypothesis
- Occurrence
- Escape
- Corrective
- Preventive
- Verification
- Owners
- CI Projects
- Savings
- Benefits
- Standards
- Reports
- Notifications
- Profile
- Verified Solutions

**Plant Manager (8):**
- Command Center ⚠
- Production
- OEE
- Quality Holds
- Breakdowns
- Shift Handoff
- Notifications
- Profile

**Executive (12):**
- Dashboard ⚠
- Multi-Plant KPIs
- Manufacturing / Material / Machine / Labour / Scrap Cost
- Cost Variance
- CI Savings
- Business Trends
- Notifications
- Profile ⚠

**Company Admin (11):**
- Users
- Configuration
- Audit Logs
- Plants
- Lines ⚠
- Item Master
- Roles
- Product Families ⚠
- BOM/Recipes
- Machine Capability

Also connected:
- Departments
- Shifts
- Companies
- Work Centers
- Routings
- Operations
- UOM
- Packaging
- Quality Specs
- CCP Limits
- Sanitation/Allergens
- Labour Standards
- Skills
- Storage
- Changeover Matrix
- Data Health
- Integrations ERP/IoT/APIs

**Master Admin (11):** all connected.
- Dashboard
- Companies
- Company Admins
- Plans & Pricing
- Platform Users
- Analytics
- Audit Logs
- Support Tickets
- Settings
- Subscriptions
- Payments

---

## 3. Connected pages that still show sample or fallback content (PARTIAL)

| # | Role | Page | What is still sample | File |
|---|---|---|---|---|
| 1 | Planner | APS → Changeovers | If the tenant has no changeover rules, two sample soda/tonic changeover rules (CHG-001/002) are shown | `frontend/src/pages/planner/aps/Changeovers.jsx` |
| 2 | Planner | MRP → Service Risk | If the API returns no risks, sample customer risks with $14,500 penalties are shown | `frontend/src/pages/planner/mrp/ServiceRisk.jsx` |
| 3 | Planner | Notifications | If there are no notifications, sample alerts ("Aseptic orange caps…") are shown | `frontend/src/pages/planner/Notifications.jsx` |
| 4 | Planner | Forecast Run | Accuracy shown as fixed "97.8% MAPE / R² 0.984" after a run, not calculated | `frontend/src/pages/planner/forecast/ForecastRun.jsx` |
| 5 | Planner | Demand History | Add form pre-filled with sample soda record; OTIF falls back to "98.5%" | `frontend/src/pages/planner/forecast/DemandHistory.jsx` |
| 6 | Planner | Promotions | Falls back to sample SKU "SKU-5001 Citrus Soda" when no SKUs exist | `frontend/src/pages/planner/forecast/PromotionsUplift.jsx` |
| 7 | Planner | Production Orders | Fallback unit "Bottles", plant "Main Bottling Plant", tank option "Tank-02 Aseptic" | `frontend/src/pages/planner/ProductionOrders.jsx` |
| 8 | Planner | AI Assistant | Banner "Demo feature – not connected to live data" added; canned soda/tonic text removed; shows backend reply as-is (**Fixed** UI; backend AI is **Dev A**) | `frontend/src/pages/planner/AIPlanningAssistant.jsx` |
| 9 | Line Lead | Changeover | Fixed 4-step changeover list and current SKU "SKU-5001 Citrus Soda" | `frontend/src/pages/linelead/Changeover.jsx` |
| 10 | Operator | Quality Checks | Brix field with fixed limits 71.1–76.0 (beverage spec), not from Quality Specs | `frontend/src/pages/operator/QualityChecks.jsx` |
| 11 | Operator | Barcode Scan | "Simulate scan" button with sample lot LOT-ORG-442 | `frontend/src/pages/operator/BarcodeScan.jsx` |
| 12 | Warehouse | Receiving → Scan | Fixed "99.5%" decode confidence; beverage wording | `frontend/src/pages/warehouse/receiving/BarcodeScan.jsx` |
| 13 | Warehouse | Staging | PO number falls back to "PO-2026-0881" | `frontend/src/pages/warehouse/locations/Staging.jsx` |
| 14 | Maintenance | Asset 360 | Work order falls back to "WO-2026-001"; line options "Aseptic Bottling / Canning" | `frontend/src/pages/maintenance/Asset360.jsx` |
| 15 | Maintenance | Assets | Default asset type "Packaging & Bottling", line "Line 1 (Aseptic Bottling)" | `frontend/src/pages/maintenance/AssetList.jsx` |
| 16 | Plant Manager | Command Center | Current order falls back to "PO-2026-8801" | `frontend/src/pages/dashboards/CommandCenter.jsx` |
| 17 | Executive | Dashboard | Downloaded board report uses fixed values (88.4%, $64.6K, $273.4K, Smokehouse #3) when data is missing; plant cards fall back to $142.5K / 0.4% / 142 hrs | `frontend/src/pages/executive/ExecutiveDashboard.jsx` |
| 18 | Executive | Profile | Certification list is hard-coded | `frontend/src/pages/executive/Profile.jsx` |
| 19 | Quality | Quality Status | Sample parameter "Brix Sugar Level" | `frontend/src/pages/quality/QualityStatusPage.jsx` |
| 20 | Supervisor | Holds | **Fixed** — replaced Brix options/placeholder with meat-processing dispositions (`Rework`, `Re-cook`, `Re-test microbiology`, `Downgrade`, `Destroy`) | `frontend/src/pages/supervisor/Holds.jsx` |
| 21 | Admin | Product Families | Standard margin defaults to "55.0%" | `frontend/src/pages/admin/masterdata/ProductFamiliesPage.jsx` |
| 22 | Admin | Lines | **Fixed** — replaced "Bottling" / "BPH" / "Aseptic" defaults with "Packaging" / "UPH" (OEE still falls back to "85.0% Standard" when unset) | `frontend/src/pages/admin/organization/LinesPage.jsx` |
| 23 | Planner | Safety Stock | **Fixed** — replaced "Aseptic Line / Beverage Pack" with "Critical Cold-Chain / Standard Processing Line" | `frontend/src/pages/planner/mrp/SafetyStock.jsx` |
| 24 | Maintenance | PM Checklists | Beverage wording in default checklist text | `frontend/src/pages/maintenance/PMChecklistList.jsx` |

In addition, about 230 beverage-industry words (bottle, soda, Brix, aseptic, canning) remain across about 60 screens as labels, dropdown options or placeholders. They do not create data, but they do not fit a meat-processing customer.

---

## 4. Pages outside the role menus that are sample-only

These pages can be opened by URL or from a dashboard card, but they are not in the sidebar of any role. They show hard-coded content and save nothing.

| Route | Status | File |
|---|---|---|
| `/planning/constraints` | **Removed** (unrouted sample-only file deleted) | `pages/planning/ConstraintsPage.jsx` |
| `/planning/capacity` | **Removed** (unrouted sample-only file deleted) | `pages/planning/CapacityPage.jsx` |
| `/planning/recovery` | **Removed** (unrouted sample-only file deleted) | `pages/planning/RecoveryPage.jsx` |
| `/performance/hb-management` | **Removed** (unrouted sample-only file deleted) | `pages/performance/HBManagementPage.jsx` |
| `/performance/kpi-analytics`, `/kpi-analytics` | **Removed** (unrouted sample-only files deleted) | `pages/performance/KPIAnalyticsPage.jsx`, `pages/dashboards/KPIAnalytics.jsx` |
| `/performance/production-performance` | **Removed** (unrouted sample-only file deleted) | `pages/performance/ProductionPerformancePage.jsx` |
| `/linelead/line-schedule` | **Removed** (unrouted sample-only file deleted) | `pages/linelead/LineSchedule.jsx` |
| `/machine-iot` (Maintenance card) | **Still simulated** (live feed depends on IoT simulator, switched off) | `pages/iot/MachineIoTPage.jsx` |
| `/ai-analytics` | **Still simulated** (marked with "Demo feature – not connected to live data" banner) | `pages/dashboards/AIAnalytics.jsx` |
| `/integrations/barcode` | **Removed** (unrouted sample-only file deleted) | `pages/admin/integrations/BarcodeIntegrationPage.jsx` |

Also **Removed** (unrouted sample-only files deleted): `warehouse/FinishedGoodsPage.jsx`, `warehouse/MaterialShortagePage.jsx`, `planning/SchedulePage.jsx`, `admin/migration/MigrationPage.jsx`, `quality/HoldsPage.jsx`, `data/mockQuality.js`. (`executive/AI_Agents.jsx` and `executive/Recommendations.jsx` were not present on disk.)

---

## 5. Backend functions that are simulated

| Function | Current behaviour / Owner | Location |
|---|---|---|
| AI provider (all AI chat) | **Still simulated (Dev A)**: `AI_PROVIDER=mock`; answers come from a simulator until a real AI provider is configured | `backend/src/modules/ai/providers/` |
| AI insights list / approve / reject | **Still simulated (Dev A)**: 3 fixed insights held in memory; approval is not stored in the DB | `backend/src/modules/ai/ai.service.ts` |
| Planner AI chat reply | **Dev A**: keyword-based canned replies (owned by Developer A) | `backend/src/modules/planning/planning.service.ts` (~line 3020) |
| Planner AI "impact simulation" | **Dev A**: fixed simulated numbers (owned by Developer A) | `planning.service.ts` `simulateAiImpact` |
| `/traceability/recall/simulate` | **Still simulated**: fixed impact summary; not used by any routed page (the real recall is `warehouse/simulateRecall`) | `backend/src/modules/traceability/traceability.service.ts` |
| IoT machine data | **Still simulated**: simulator adapter generates random telemetry when enabled (`IOT_SIMULATOR_ENABLED=false`) | `backend/src/modules/iot/` |
| Payments (Razorpay) | **Still simulated**: runs in simulator mode when live Razorpay keys are not configured | `backend/src/modules/billing/razorpay.adapter.ts` |
| Default values on create | **Dev A**: fallback defaults in `masterData.service.ts` and `planning.service.ts` (owned by Developer A) | `masterData.service.ts`, `planning.service.ts` |

---

## 6. Recommended clean-up to reach "no sample data"

1. Remove the sample initial lists in Changeovers, Service Risk and Planner Notifications. Show an empty state instead (section 3, items 1–3).
2. Replace fixed fallbacks (PO-/WO- numbers, %, $) with "—", and calculate Forecast accuracy from data (items 4–7, 13–17, 21–22).
3. Drive Operator Quality Checks and Line Lead Changeover steps from Quality Specs and the Changeover Matrix master data (items 9–10).
4. Remove the backend "SKU-5001 / Citrus Soda" defaults and return a validation error instead (section 5, last row).
5. Hide or remove the sample-only pages in section 4, or connect them to real endpoints.
6. Mark the AI features as "Demo / not connected" until a real AI provider and stored insights are agreed. The same applies to IoT and payments until real credentials are supplied.
7. Replace beverage wording with neutral or meat-processing terms across the UI.
