-- READ-ONLY diagnostic query for F12 (Running Orders)
-- Finds sample/beverage orders (e.g. ORD-2026-9920, orange juice) and any unexpected running orders across tenants/plants.
-- Do NOT run updates or deletes from this script.

SELECT
  po.id,
  po.tenant_id,
  t.name AS tenant_name,
  po.plant_id,
  p.code AS plant_code,
  po.order_number,
  po.order_type,
  po.status,
  po.target_quantity,
  po.produced_quantity,
  s.sku_code,
  s.name AS sku_name,
  po.created_at,
  po.updated_at
FROM public.production_orders po
LEFT JOIN public.tenants t ON t.id = po.tenant_id
LEFT JOIN public.plants p ON p.id = po.plant_id
LEFT JOIN public.skus s ON s.id = po.sku_id
WHERE
  po.order_number = 'ORD-2026-9920'
  OR s.name ILIKE '%orange%'
  OR s.name ILIKE '%juice%'
  OR s.name ILIKE '%soda%'
  OR UPPER(po.status) IN ('RUNNING', 'IN_PROGRESS')
ORDER BY po.updated_at DESC NULLS LAST;
