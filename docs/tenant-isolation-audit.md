# Tenant Isolation Audit

Generated for Developer A (`fix/dev-a-backend-data`) covering:
- **Owned (Dev A):** `master-data`, `maintenance`, `production`, `planning`, `admin`, `ai`
- **Reported only (Dev B):** `dashboards`, `quality`, `warehouse`, `search`, `exceptions`

## Summary

- **Developer A targeted leaks FIXED:**
  - `masterData.service.ts`: `listLineTargets`, `createLineTarget`, `updateLineTarget`, `deleteLineTarget` (strict `tenant_id`, `404` on missing delete/update, removed `inMemoryLineTargets` cross-tenant fallback) and `createStaff` auto-code query. Migration added: `backend/src/db/migrate-devA-line-targets-tenant.ts`.
  - `maintenance.service.ts`: `generateReport` — added `WHERE tenant_id = $1::uuid` to all 6 export queries (`assets`, `pm_schedules`, `work_orders`, `spare_parts`, `calibrations`, default `assets`).
  - `production.service.ts`: `createOrder` & `updateOrder` line/plant lookups (now throw `ValidationError("Selected line does not exist")` instead of nulling), `validateParentRelationship`, `listOrders` child count & SQL fallbacks (`'Enterprise Co.'`, `'Main Plant'`, `'Flexible Line'` -> `null`), `getOrderById` BOM/routing lookups & fallbacks, `getChildOrders` strict `tenant_id` & fallbacks, BOM/SKU/inventory_lot/routing/user lookups by ID.
  - `frontend/src/pages/production/ProductionOrdersPage.jsx`: replaced `"Enterprise Co."` fallback with `"—"` (~lines 1264 & 3268).
- **Developer B hits reported (not modified):** 18 potential unfiltered queries listed below as **NEEDS DEV B**.

## Full Audit Table

| file:line | table | verdict | note |
| --- | --- | --- | --- |
| `backend/src/modules/master-data/masterData.service.ts:1042` | `public.lines` | **OK-joined** | Keyed by line.id already resolved via findTenantLineId(tenantId, id) |
| `backend/src/modules/master-data/masterData.service.ts:1063` | `public.lines` | **OK-joined** | Keyed by line.id already resolved via findTenantLineId(tenantId, id) |
| `backend/src/modules/master-data/masterData.service.ts:1065` | `public.lines` | **not a tenant table** | False positive: console.warn string literal |
| `backend/src/modules/master-data/masterData.service.ts:1303` | `public.operations` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:1304` | `public.operations` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:1384` | `public.operations` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:1426` | `public.operations` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:1864` | `public.product_families` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2043` | `public.uoms` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2111` | `public.uoms` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2137` | `public.uoms` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2162` | `public.packaging` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2268` | `public.packaging` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2301` | `public.packaging` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2343` | `public.line_targets` | **FIXED** | Added WHERE tenant_id = tenantId::uuid; returns [] for invalid UUID; removed inMemoryLineTargets fallback |
| `backend/src/modules/master-data/masterData.service.ts:2510` | `public.line_targets` | **FIXED** | Added WHERE tenant_id = resolvedTenantId::uuid RETURNING *; throws 404 if not found; validated plantId/lineId |
| `backend/src/modules/master-data/masterData.service.ts:2545` | `public.line_targets` | **FIXED** | Added WHERE tenant_id = resolvedTenantId::uuid RETURNING id; throws 404 if nothing deleted |
| `backend/src/modules/master-data/masterData.service.ts:2580` | `public.changeover_rules` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2730` | `public.changeover_rules` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2780` | `public.changeover_rules` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2822` | `public.sanitation_classes` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2945` | `public.sanitation_classes` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:2982` | `public.sanitation_classes` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:3415` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/master-data/masterData.service.ts:3768` | `public.asset_types` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:3790` | `public.asset_types` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:3851` | `public.criticality_levels` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4273` | `public.staff` | **FIXED** | Added WHERE tenant_id = resolvedTenantId::uuid when auto-generating employee_code |
| `backend/src/modules/master-data/masterData.service.ts:4508` | `public.labour_standards` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4591` | `public.labour_standards` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4614` | `public.labour_standards` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4648` | `public.employee_skills` | **not a tenant table** | Legacy master table (no tenant_id column in schema) |
| `backend/src/modules/master-data/masterData.service.ts:4790` | `public.employee_skills` | **not a tenant table** | Legacy master table (no tenant_id column in schema) |
| `backend/src/modules/master-data/masterData.service.ts:4821` | `public.employee_skills` | **not a tenant table** | Legacy master table (no tenant_id column in schema) |
| `backend/src/modules/master-data/masterData.service.ts:4850` | `public.ccp_limits` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4922` | `public.ccp_limits` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4941` | `public.ccp_limits` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/master-data/masterData.service.ts:4975` | `public.storage_resources` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/master-data/masterData.service.ts:5088` | `public.storage_resources` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/master-data/masterData.service.ts:5115` | `public.storage_resources` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/master-data/masterData.service.ts:5139` | `public.storage_types` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/master-data/masterData.service.ts:5197` | `public.storage_types` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/master-data/masterData.service.ts:5220` | `public.storage_types` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/maintenance/maintenance.service.ts:3326` | `public.assets` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/maintenance/maintenance.service.ts:3341` | `public.pm_schedules` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/maintenance/maintenance.service.ts:3353` | `public.work_orders` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/maintenance/maintenance.service.ts:3366` | `public.spare_parts` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/maintenance/maintenance.service.ts:3380` | `public.calibrations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/maintenance/maintenance.service.ts:3392` | `public.assets` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:269` | `public.production_orders` | **FIXED** | Added AND tenant_id = $2 to parent_production_order_id cycle check |
| `backend/src/modules/production/production.service.ts:300` | `public.production_orders` | **FIXED** | Added AND ch.tenant_id = $1 to childCount subquery; removed 'Enterprise Co.'/'Main Plant'/'Flexible Line' fallbacks |
| `backend/src/modules/production/production.service.ts:475` | `public.boms` | **FIXED** | Added AND b.tenant_id = $2 to BOM lookup in getOrderById |
| `backend/src/modules/production/production.service.ts:486` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:506` | `public.routings` | **FIXED** | Added AND r.tenant_id = $2 to routing lookup in getOrderById |
| `backend/src/modules/production/production.service.ts:517` | `public.routing_steps` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:589` | `public.plants` | **FIXED** | Removed cross-tenant fallback SELECT id FROM public.plants LIMIT 1 |
| `backend/src/modules/production/production.service.ts:652` | `public.production_lines` | **FIXED** | Added AND tenant_id = $2 to production_lines lookup in createOrder; throws ValidationError('Selected line does not exist') |
| `backend/src/modules/production/production.service.ts:1311` | `public.inventory_lots` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:1366` | `public.finished_goods` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:2102` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2135` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2147` | `public.routings` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2234` | `public.routings` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2338` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2355` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2383` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:2573` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2590` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:2618` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:2653` | `public.raw_material_allocations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:2835` | `public.raw_material_allocations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:2951` | `public.raw_material_allocations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:2981` | `public.raw_material_reservations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3200` | `public.raw_material_reservations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3310` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:3327` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:3347` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:3400` | `public.raw_material_allocations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3410` | `public.raw_material_reservations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3531` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:3548` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:3568` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:3670` | `public.raw_material_allocations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3677` | `public.raw_material_reservations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3693` | `public.raw_material_ingredient_selections` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:3954` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:3970` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:3986` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:4070` | `public.inventory_lots` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4115` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4129` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4271` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:4284` | `public.boms` | **FIXED** | Added AND tenant_id = $2 to BOM lookup |
| `backend/src/modules/production/production.service.ts:4292` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:4324` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4374` | `public.raw_material_allocations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4386` | `public.raw_material_reservations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4561` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4570` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4606` | `public.skus` | **FIXED** | Added AND tenant_id = $2 to SKU lookup |
| `backend/src/modules/production/production.service.ts:4617` | `public.inventory_lots` | **FIXED** | Added AND tenant_id = $2 to inventory_lots FOR UPDATE lookup |
| `backend/src/modules/production/production.service.ts:4696` | `public.inventory_transactions` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4893` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:4954` | `public.inventory_transactions` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:5076` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:5094` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:5164` | `public.raw_material_reservations` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:5406` | `public.routings` | **FIXED** | Added AND tenant_id = $2 to routing lookup |
| `backend/src/modules/production/production.service.ts:5417` | `public.routing_steps` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:5442` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:5609` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:5778` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:5816` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:5876` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:6115` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:6150` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:6193` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:6374` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:6430` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:6451` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:6492` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:6774` | `public.boms` | **OK-joined** | Scoped by parent SKU/order/batch verified for tenant_id or fixed above |
| `backend/src/modules/production/production.service.ts:6796` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:6821` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/production/production.service.ts:6859` | `public.batch_weighings` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:7067` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:7322` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:7363` | `public.batch_process_parameters` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:7541` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:7568` | `public.batch_processing_times` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:7769` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:7799` | `public.batch_processing_times` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:7983` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:8020` | `public.batch_processing_times` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:8217` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:8232` | `public.batch_weighings` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:8348` | `public.batch_yield_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:8538` | `public.raw_material_consumption` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:8554` | `public.batch_weighings` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:8586` | `public.batch_yield_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:8621` | `public.batch_scrap_loss_records` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:8781` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:8846` | `public.batch_scrap_loss_records` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:9042` | `public.batch_scrap_loss_records` | **OK-joined** | Parent record validated for tenant_id earlier in method |
| `backend/src/modules/production/production.service.ts:9296` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:9362` | `public.batch_equipment_usage_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:9585` | `public.batch_equipment_usage_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:9815` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:9873` | `public.batch_labour_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10110` | `public.batch_labour_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10345` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10367` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10387` | `public.batch_processing_times` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10403` | `public.batch_equipment_usage_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10420` | `public.batch_labour_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10438` | `public.batch_yield_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10651` | `public.processing_batch_steps` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10670` | `public.recipe_executions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10692` | `public.batch_processing_times` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10705` | `public.batch_equipment_usage_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10719` | `public.batch_labour_records` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10960` | `public.ccp_checks` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:10987` | `public.ccp_check_revisions` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:11018` | `public.quality_specs` | **OK-joined** | Child batch/CCP rows scoped by parent batch_id already validated for tenant_id |
| `backend/src/modules/production/production.service.ts:11259` | `public.users` | **FIXED** | Added AND tenant_id = $2 to users lookup |
| `backend/src/modules/planning/planning.service.ts:1014` | `public.uoms` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/planning/planning.service.ts:1179` | `public.bom_items` | **OK-joined** | Child rows scoped by parent bom_id / routing_id already tenant-verified |
| `backend/src/modules/admin/admin.service.ts:2042` | `public.data_health_missing` | **not a tenant table** | Data-health scan table (no tenant_id column in schema); review if tenant-scoped later |
| `backend/src/modules/admin/admin.service.ts:2048` | `public.data_health_duplicates` | **not a tenant table** | Data-health scan table (no tenant_id column in schema); review if tenant-scoped later |
| `backend/src/modules/admin/admin.service.ts:2054` | `public.data_health_invalid_references` | **not a tenant table** | Data-health scan table (no tenant_id column in schema); review if tenant-scoped later |
| `backend/src/modules/admin/admin.service.ts:2060` | `public.data_health_broken_relationships` | **not a tenant table** | Data-health scan table (no tenant_id column in schema); review if tenant-scoped later |
| `backend/src/modules/admin/admin.service.ts:2066` | `public.data_health_stale_records` | **not a tenant table** | Data-health scan table (no tenant_id column in schema); review if tenant-scoped later |
| `backend/src/modules/admin/admin.service.ts:2292` | `public.platform_settings` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/admin/admin.service.ts:2301` | `public.platform_settings` | **not a tenant table** | Shared/global catalog or platform table without tenant_id in current schema |
| `backend/src/modules/admin/admin.service.ts:2492` | `public.data_health_remediations` | **not a tenant table** | Data-health scan table (no tenant_id column in schema); review if tenant-scoped later |
| `backend/src/modules/admin/admin.service.ts:2941` | `public.iot_gateways` | **not a tenant table** | Admin integration config table (verify tenant_id column before scoping) |
| `backend/src/modules/admin/admin.service.ts:3055` | `public.erp_connector_config` | **not a tenant table** | Admin integration config table (verify tenant_id column before scoping) |
| `backend/src/modules/admin/admin.service.ts:3125` | `public.erp_sync_events` | **not a tenant table** | Admin integration config table (verify tenant_id column before scoping) |
| `backend/src/modules/admin/admin.service.ts:3162` | `public.barcode_formats` | **not a tenant table** | Admin integration config table (verify tenant_id column before scoping) |
| `backend/src/modules/admin/admin.service.ts:3253` | `public.api_keys` | **not a tenant table** | Admin integration config table (verify tenant_id column before scoping) |
| `backend/src/modules/master-data/masterData.service.ts:3416` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:344` | `public.companies` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:345` | `public.plants` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:346` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:422` | `public.companies` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:423` | `public.plants` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:424` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:425` | `public.boms` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:487` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:518` | `public.work_centers` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:2103` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:2136` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:2356` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:2384` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:2591` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:2619` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:3328` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:3348` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:3549` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:3569` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:3971` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:3987` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4071` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4293` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4325` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4326` | `public.inventory_lots` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4327` | `public.users` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4697` | `public.inventory_lots` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4955` | `public.inventory_lots` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4956` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4957` | `public.production_orders` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:4958` | `public.users` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:5095` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:5443` | `public.routing_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:5610` | `public.routing_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:5779` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:5817` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:6116` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:6194` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:6431` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:6493` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:6775` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:6822` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:7364` | `public.processing_batch_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:8021` | `public.processing_batch_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:9043` | `public.processing_batch_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:9586` | `public.assets` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:9587` | `public.processing_batch_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10111` | `public.staff` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10112` | `public.processing_batch_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10368` | `public.batch_weighings` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10404` | `public.assets` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10421` | `public.staff` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10671` | `public.batch_weighings` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10706` | `public.assets` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10720` | `public.staff` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/production/production.service.ts:10961` | `public.processing_batch_steps` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/planning/planning.service.ts:1180` | `public.skus` | OK-joined | Joined from tenant-filtered query |
| `backend/src/modules/dashboards/dashboards.service.ts:340` | `public.users` | **NEEDS DEV B** | const taken = await opRows(`SELECT 1 FROM public.users WHERE LOWER(email) = $1 AND id <> $ |
| `backend/src/modules/dashboards/dashboards.service.ts:3367` | `public.production_orders` | **NEEDS DEV B** | // 1. Query active/running production order from public.production_orders joined with publ |
| `backend/src/modules/dashboards/dashboards.service.ts:3427` | `public.batches` | **NEEDS DEV B** | SELECT batch_number FROM public.batches |
| `backend/src/modules/dashboards/dashboards.service.ts:3848` | `public.digital_signatures` | **NEEDS DEV B** | SELECT id FROM public.digital_signatures |
| `backend/src/modules/dashboards/dashboards.service.ts:3967` | `public.production_orders` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | FROM public.production_orders po |
| `backend/src/modules/dashboards/dashboards.service.ts:3980` | `public.production_orders` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | // 1. Fetch target order (or fallback to active order) from public.production_orders |
| `backend/src/modules/dashboards/dashboards.service.ts:4026` | `public.routings` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | // 2. Fetch routing / SOP instructions from public.routings & public.routing_steps |
| `backend/src/modules/dashboards/dashboards.service.ts:4029` | `public.routings` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | FROM public.routings r |
| `backend/src/modules/dashboards/dashboards.service.ts:4044` | `public.routing_steps` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | // Fetch dynamic SOP steps from public.routing_steps table |
| `backend/src/modules/dashboards/dashboards.service.ts:4053` | `public.routing_steps` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | FROM public.routing_steps |
| `backend/src/modules/dashboards/dashboards.service.ts:4091` | `public.digital_signatures` | **FIXED 2026-12-24 (getWorkInstructions: tenant-only, no cross-company fallback; test devB-tenant-leaks)** | FROM public.digital_signatures |
| `backend/src/modules/dashboards/dashboards.service.ts:4174` | `public.production_orders` | **NEEDS DEV B** | FROM public.production_orders po |
| `backend/src/modules/dashboards/dashboards.service.ts:5412` | `public.users` | **NEEDS DEV B** | const uRes: any = await db.execute(sql`SELECT id, first_name, last_name FROM public.users  |
| `backend/src/modules/dashboards/dashboards.service.ts:5490` | `public.notifications` | **FIXED 2026-12-24 (getOperatorNotifications: tenant + own/broadcast user only; test devB-tenant-leaks)** | FROM public.notifications |
| `backend/src/modules/dashboards/dashboards.service.ts:9053` | `public.processing_batch_steps` | **NEEDS DEV B** | `SELECT id FROM public.processing_batch_steps |
| `backend/src/modules/warehouse/warehouse.service.ts:5145` | `public.ccp_checks` | **NEEDS DEV B** | `SELECT (SELECT count(*) FROM public.ccp_checks WHERE batch_id = $1) |
| `backend/src/modules/warehouse/warehouse.service.ts:5146` | `public.qa_releases` | **NEEDS DEV B** | + (SELECT count(*) FROM public.qa_releases WHERE batch_id = $1) |
| `backend/src/modules/warehouse/warehouse.service.ts:5147` | `public.quality_holds` | **NEEDS DEV B** | + (SELECT count(*) FROM public.quality_holds WHERE batch_id = $1) AS n`, |
