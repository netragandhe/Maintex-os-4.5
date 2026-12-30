-- MP-1 P0-02: Complete Company & Plant Tenant Isolation across Master Data & Admin Tables
-- Reversible: indexes & columns can be dropped without deleting existing records.
-- Existing legacy/global rows keep NULL tenant_id so no fabricated tenant ownership is assigned.

-- 1. Add tenant_id to 11 master-data tables (and ensure on admin/integration tables)
ALTER TABLE IF EXISTS public.operations ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.uoms ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.packaging ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.changeover_rules ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.sanitation_classes ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.allergen_rules ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.labour_standards ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.employee_skills ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.ccp_limits ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.storage_resources ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.storage_types ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

ALTER TABLE IF EXISTS public.data_health_missing ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.data_health_duplicates ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.data_health_invalid_references ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.data_health_broken_relationships ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.data_health_stale_records ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.data_health_remediations ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.barcode_formats ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.erp_connector_config ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.erp_sync_events ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.api_keys ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.data_migration_batches ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.iot_gateways ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.system_governance_reports ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.ci_losses ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.ci_capa_actions ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.ci_projects ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

-- 2. Replace global single-column unique constraints with tenant-scoped unique indexes so tenants cannot collide or overwrite each other
DO $$
DECLARE
  rec record;
BEGIN
  FOR rec IN
    SELECT tc.table_name, tc.constraint_name
    FROM information_schema.table_constraints tc
    WHERE tc.table_schema = 'public'
      AND tc.constraint_type = 'UNIQUE'
      AND tc.table_name IN (
        'operations', 'product_families', 'sanitation_classes', 'labour_standards',
        'employee_skills', 'ccp_limits', 'storage_resources', 'storage_types',
        'asset_types', 'criticality_levels'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', rec.table_name, rec.constraint_name);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_operations_tenant_code ON public.operations (tenant_id, operation_code) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_families_tenant_code ON public.product_families (tenant_id, code) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sanitation_classes_tenant_class_id ON public.sanitation_classes (tenant_id, class_id) WHERE tenant_id IS NOT NULL AND class_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_labour_standards_tenant_std_id ON public.labour_standards (tenant_id, standard_id) WHERE tenant_id IS NOT NULL AND standard_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_employee_skills_tenant_emp_id ON public.employee_skills (tenant_id, employee_id) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ccp_limits_tenant_ccp_num ON public.ccp_limits (tenant_id, ccp_number) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_storage_resources_tenant_code ON public.storage_resources (tenant_id, resource_code) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_storage_types_tenant_code ON public.storage_types (tenant_id, type_code) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_asset_types_tenant_name ON public.asset_types (tenant_id, name) WHERE tenant_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_criticality_levels_tenant_name ON public.criticality_levels (tenant_id, name) WHERE tenant_id IS NOT NULL;

-- 3. Performance indexes on tenant_id
CREATE INDEX IF NOT EXISTS idx_operations_tenant ON public.operations (tenant_id);
CREATE INDEX IF NOT EXISTS idx_uoms_tenant ON public.uoms (tenant_id);
CREATE INDEX IF NOT EXISTS idx_packaging_tenant ON public.packaging (tenant_id);
CREATE INDEX IF NOT EXISTS idx_changeover_rules_tenant ON public.changeover_rules (tenant_id);
CREATE INDEX IF NOT EXISTS idx_sanitation_classes_tenant ON public.sanitation_classes (tenant_id);
CREATE INDEX IF NOT EXISTS idx_allergen_rules_tenant ON public.allergen_rules (tenant_id);
CREATE INDEX IF NOT EXISTS idx_labour_standards_tenant ON public.labour_standards (tenant_id);
CREATE INDEX IF NOT EXISTS idx_employee_skills_tenant ON public.employee_skills (tenant_id);
CREATE INDEX IF NOT EXISTS idx_ccp_limits_tenant ON public.ccp_limits (tenant_id);
CREATE INDEX IF NOT EXISTS idx_storage_resources_tenant ON public.storage_resources (tenant_id);
CREATE INDEX IF NOT EXISTS idx_storage_types_tenant ON public.storage_types (tenant_id);
CREATE INDEX IF NOT EXISTS idx_product_families_tenant ON public.product_families (tenant_id);
CREATE INDEX IF NOT EXISTS idx_asset_types_tenant ON public.asset_types (tenant_id);
CREATE INDEX IF NOT EXISTS idx_criticality_levels_tenant ON public.criticality_levels (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_health_missing_tenant ON public.data_health_missing (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_health_duplicates_tenant ON public.data_health_duplicates (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_health_inv_ref_tenant ON public.data_health_invalid_references (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_health_broken_rel_tenant ON public.data_health_broken_relationships (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_health_stale_tenant ON public.data_health_stale_records (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_health_remediations_tenant ON public.data_health_remediations (tenant_id);
CREATE INDEX IF NOT EXISTS idx_barcode_formats_tenant ON public.barcode_formats (tenant_id);
CREATE INDEX IF NOT EXISTS idx_erp_connector_config_tenant ON public.erp_connector_config (tenant_id);
CREATE INDEX IF NOT EXISTS idx_erp_sync_events_tenant ON public.erp_sync_events (tenant_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_tenant ON public.api_keys (tenant_id);
CREATE INDEX IF NOT EXISTS idx_data_migration_batches_tenant ON public.data_migration_batches (tenant_id);
CREATE INDEX IF NOT EXISTS idx_iot_gateways_tenant ON public.iot_gateways (tenant_id);
CREATE INDEX IF NOT EXISTS idx_system_governance_reports_tenant ON public.system_governance_reports (tenant_id);
