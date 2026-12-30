-- READ-ONLY diagnostic query (N02-N04)
-- Lists legacy "Maintanance" typo roles, coffee products, and System Administrator roles
-- with their IDs and tenant_ids. Do NOT modify or delete records with this script.

-- 1. Roles with "Maintanance" typo (or maintenance-like names)
SELECT id, tenant_id, code, name, is_system, created_at
FROM public.roles
WHERE LOWER(name) LIKE '%maintan%'
   OR LOWER(code) LIKE '%maintan%'
ORDER BY tenant_id NULLS FIRST, name;

-- 2. Coffee products in SKUs / master data
SELECT id, tenant_id, plant_id, sku_code, name, category, is_active, created_at
FROM public.skus
WHERE LOWER(name) LIKE '%coffee%'
   OR LOWER(name) LIKE '%arabica%'
   OR LOWER(name) LIKE '%espresso%'
   OR LOWER(sku_code) LIKE '%cof%'
ORDER BY tenant_id, sku_code;

-- 3. System Administrator roles (global and per-tenant)
SELECT id, tenant_id, code, name, is_system, created_at
FROM public.roles
WHERE LOWER(name) LIKE '%system admin%'
   OR LOWER(code) IN ('system_admin', 'sys_admin', 'super_admin', 'master_admin', 'admin')
ORDER BY is_system DESC, tenant_id NULLS FIRST, name;
