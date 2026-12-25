-- Release 25 Dec 2026. Additive and idempotent: safe to run on dev, test and live.
-- Nothing is dropped except: one global unique constraint on storage_resources.resource_code
-- (replaced by a per-company one) and invented column defaults (existing rows keep their values).

-- 1. P1 emergency call creates a linked work order (was migrate-devB-exception-work-order.ts).
ALTER TABLE public.pm_exceptions
  ADD COLUMN IF NOT EXISTS work_order_id uuid REFERENCES public.work_orders(id) ON DELETE SET NULL;
ALTER TABLE public.work_orders ALTER COLUMN asset_id DROP NOT NULL;

-- 2. Warehouse pallets (was migrate-warehouse-pallets.ts).
CREATE TABLE IF NOT EXISTS public.warehouse_pallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id UUID REFERENCES public.plants(id) ON DELETE SET NULL,
  pallet_code VARCHAR(100) NOT NULL,
  location VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'Staged',
  lot_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  sku VARCHAR(100),
  product_name VARCHAR(255),
  quantity VARCHAR(100),
  destination VARCHAR(255),
  qa_status VARCHAR(50),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_warehouse_pallets_tenant_code ON public.warehouse_pallets(tenant_id, pallet_code);
CREATE INDEX IF NOT EXISTS idx_warehouse_pallets_tenant_status ON public.warehouse_pallets(tenant_id, status);

-- 3. Batch execution tables that the services used to create on first use (same DDL as the services).
-- processing_batch_steps
CREATE TABLE IF NOT EXISTS public.processing_batch_steps (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
          company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
          plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
          processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
          routing_step_id UUID NOT NULL REFERENCES public.routing_steps(id) ON DELETE RESTRICT,
          step_name VARCHAR(255) NOT NULL,
          sequence INTEGER NOT NULL,
          status VARCHAR(50) DEFAULT 'PLANNED' NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          CONSTRAINT uq_processing_batch_step UNIQUE (processing_batch_id, routing_step_id)
        );
CREATE INDEX IF NOT EXISTS idx_proc_batch_steps_batch_seq ON public.processing_batch_steps(processing_batch_id, sequence);

-- recipe_executions
CREATE TABLE IF NOT EXISTS public.recipe_executions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
          company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
          plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
          processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
          recipe_id UUID NOT NULL REFERENCES public.boms(id) ON DELETE CASCADE,
          bom_id UUID REFERENCES public.boms(id) ON DELETE CASCADE,
          recipe_component_id UUID NOT NULL REFERENCES public.bom_items(id) ON DELETE RESTRICT,
          component_sku_id UUID REFERENCES public.skus(id) ON DELETE RESTRICT,
          component_name VARCHAR(255),
          sku_code VARCHAR(100),
          required_quantity NUMERIC(14, 4) NOT NULL,
          uom VARCHAR(50) DEFAULT 'KG' NOT NULL,
          sequence INTEGER DEFAULT 1 NOT NULL,
          stage VARCHAR(100) DEFAULT 'MIXING',
          status VARCHAR(50) DEFAULT 'IN_PROGRESS' NOT NULL,
          started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          completed_at TIMESTAMP WITH TIME ZONE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          CONSTRAINT uq_recipe_execution_batch_component UNIQUE (processing_batch_id, recipe_component_id)
        );
CREATE INDEX IF NOT EXISTS idx_recipe_executions_batch_seq ON public.recipe_executions(processing_batch_id, sequence);

-- batch_weighings
CREATE TABLE IF NOT EXISTS public.batch_weighings (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
          company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
          plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
          processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
          recipe_execution_id UUID REFERENCES public.recipe_executions(id) ON DELETE SET NULL,
          recipe_component_id UUID NOT NULL REFERENCES public.bom_items(id) ON DELETE RESTRICT,
          material VARCHAR(255) NOT NULL,
          sku_code VARCHAR(100),
          planned_quantity NUMERIC(14, 4) NOT NULL,
          actual_weighed_quantity NUMERIC(14, 4) NOT NULL,
          variance NUMERIC(14, 4) NOT NULL,
          uom VARCHAR(50) DEFAULT 'KG' NOT NULL,
          weighed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          weighed_by VARCHAR(100) NOT NULL,
          status VARCHAR(50) DEFAULT 'WEIGHED' NOT NULL,
          notes TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          CONSTRAINT uq_batch_weighing_batch_component UNIQUE (processing_batch_id, recipe_component_id)
        );
CREATE INDEX IF NOT EXISTS idx_batch_weighings_batch ON public.batch_weighings(processing_batch_id);

-- batch_process_parameters
CREATE TABLE IF NOT EXISTS public.batch_process_parameters (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
          company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
          plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
          processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
          processing_batch_step_id UUID NOT NULL REFERENCES public.processing_batch_steps(id) ON DELETE CASCADE,
          parameter_name VARCHAR(255) NOT NULL,
          parameter_id VARCHAR(100),
          target_value NUMERIC(14, 4),
          minimum_value NUMERIC(14, 4),
          maximum_value NUMERIC(14, 4),
          actual_value NUMERIC(14, 4) NOT NULL,
          uom VARCHAR(50) NOT NULL,
          recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          recorded_by VARCHAR(255) NOT NULL,
          status VARCHAR(50) DEFAULT 'WITHIN_RANGE' NOT NULL,
          notes TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          CONSTRAINT uq_batch_process_params_step_param UNIQUE (processing_batch_step_id, parameter_name)
        );
CREATE INDEX IF NOT EXISTS idx_batch_process_params_batch ON public.batch_process_parameters(processing_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_process_params_step ON public.batch_process_parameters(processing_batch_step_id);

-- batch_processing_times
CREATE TABLE IF NOT EXISTS public.batch_processing_times (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
          company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
          plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
          processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
          processing_batch_step_id UUID NOT NULL REFERENCES public.processing_batch_steps(id) ON DELETE CASCADE,
          started_at TIMESTAMP WITH TIME ZONE NOT NULL,
          ended_at TIMESTAMP WITH TIME ZONE,
          actual_duration NUMERIC(12, 2),
          duration_unit VARCHAR(50) DEFAULT 'MINUTES' NOT NULL,
          recorded_by VARCHAR(255) NOT NULL,
          status VARCHAR(50) DEFAULT 'IN_PROGRESS' NOT NULL,
          notes TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
        );
CREATE INDEX IF NOT EXISTS idx_batch_proc_times_batch ON public.batch_processing_times(processing_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_proc_times_step ON public.batch_processing_times(processing_batch_step_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_batch_step_time ON public.batch_processing_times(processing_batch_step_id);

-- batch_yield_records
CREATE TABLE IF NOT EXISTS public.batch_yield_records (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
          company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
          plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
          processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
          actual_input_quantity NUMERIC(14, 4) NOT NULL,
          actual_good_output_quantity NUMERIC(14, 4) NOT NULL,
          input_uom VARCHAR(50) NOT NULL,
          output_uom VARCHAR(50) NOT NULL,
          yield_percent NUMERIC(7, 4) NOT NULL,
          expected_yield_percent NUMERIC(7, 4),
          variance NUMERIC(7, 4),
          recorded_by VARCHAR(255) NOT NULL,
          status VARCHAR(50) DEFAULT 'RECORDED' NOT NULL,
          notes TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
        );
CREATE INDEX IF NOT EXISTS idx_batch_yield_records_batch ON public.batch_yield_records(processing_batch_id);

-- batch_scrap_loss_records
CREATE TABLE IF NOT EXISTS public.batch_scrap_loss_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL,
        company_id UUID,
        plant_id UUID NOT NULL,
        processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
        processing_batch_step_id UUID REFERENCES public.processing_batch_steps(id) ON DELETE SET NULL,
        loss_category VARCHAR(100) NOT NULL,
        quantity NUMERIC(14, 4) NOT NULL,
        uom VARCHAR(50) NOT NULL,
        reason VARCHAR(255) NOT NULL,
        notes TEXT,
        recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
        recorded_by VARCHAR(255) NOT NULL,
        status VARCHAR(50) DEFAULT 'RECORDED' NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
      );
CREATE INDEX IF NOT EXISTS idx_batch_scrap_loss_batch ON public.batch_scrap_loss_records(processing_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_scrap_loss_step ON public.batch_scrap_loss_records(processing_batch_step_id);
CREATE INDEX IF NOT EXISTS idx_batch_scrap_loss_tenant ON public.batch_scrap_loss_records(tenant_id, plant_id);

-- batch_equipment_usage_records
CREATE TABLE IF NOT EXISTS public.batch_equipment_usage_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
        plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
        processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
        processing_batch_step_id UUID REFERENCES public.processing_batch_steps(id) ON DELETE SET NULL,
        equipment_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE RESTRICT,
        started_at TIMESTAMP WITH TIME ZONE NOT NULL,
        ended_at TIMESTAMP WITH TIME ZONE,
        actual_duration NUMERIC(12, 2),
        duration_unit VARCHAR(50) DEFAULT 'MINUTES' NOT NULL,
        status VARCHAR(50) DEFAULT 'COMPLETED' NOT NULL,
        notes TEXT,
        recorded_by VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
      );
CREATE INDEX IF NOT EXISTS idx_batch_equipment_batch ON public.batch_equipment_usage_records(processing_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_equipment_step ON public.batch_equipment_usage_records(processing_batch_step_id);
CREATE INDEX IF NOT EXISTS idx_batch_equipment_equip ON public.batch_equipment_usage_records(equipment_id);
CREATE INDEX IF NOT EXISTS idx_batch_equipment_tenant ON public.batch_equipment_usage_records(tenant_id, plant_id);

-- batch_labour_records
CREATE TABLE IF NOT EXISTS public.batch_labour_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
        plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
        processing_batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
        processing_batch_step_id UUID REFERENCES public.processing_batch_steps(id) ON DELETE SET NULL,
        employee_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE RESTRICT,
        started_at TIMESTAMP WITH TIME ZONE NOT NULL,
        ended_at TIMESTAMP WITH TIME ZONE NOT NULL,
        actual_duration NUMERIC(12, 2) NOT NULL,
        duration_unit VARCHAR(50) DEFAULT 'MINUTES' NOT NULL,
        activity_role VARCHAR(100),
        status VARCHAR(50) DEFAULT 'COMPLETED' NOT NULL,
        notes TEXT,
        recorded_by VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
      );
CREATE INDEX IF NOT EXISTS idx_batch_labour_batch ON public.batch_labour_records(processing_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_labour_step ON public.batch_labour_records(processing_batch_step_id);
CREATE INDEX IF NOT EXISTS idx_batch_labour_employee ON public.batch_labour_records(employee_id);
CREATE INDEX IF NOT EXISTS idx_batch_labour_tenant ON public.batch_labour_records(tenant_id, plant_id);

-- raw_material_ingredient_selections
CREATE TABLE IF NOT EXISTS public.raw_material_ingredient_selections (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
        company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
        plant_id UUID NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
        processing_order_id UUID NOT NULL REFERENCES public.production_orders(id) ON DELETE CASCADE,
        bom_id UUID NOT NULL REFERENCES public.boms(id) ON DELETE CASCADE,
        bom_item_id UUID REFERENCES public.bom_items(id) ON DELETE CASCADE,
        sku_id UUID NOT NULL REFERENCES public.skus(id) ON DELETE RESTRICT,
        lot_id UUID REFERENCES public.inventory_lots(id) ON DELETE SET NULL,
        material_name VARCHAR(255),
        sku_code VARCHAR(100),
        required_quantity NUMERIC(14, 4) NOT NULL,
        available_quantity NUMERIC(14, 4) DEFAULT 0 NOT NULL,
        allocated_quantity NUMERIC(14, 4) DEFAULT 0 NOT NULL,
        reserved_quantity NUMERIC(14, 4) DEFAULT 0 NOT NULL,
        uom VARCHAR(50) DEFAULT 'KG' NOT NULL,
        status VARCHAR(50) DEFAULT 'SELECTED' NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
      );

-- 4. Company scoping for tables that had no tenant_id.
ALTER TABLE public.storage_resources
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
UPDATE public.storage_resources sr
   SET tenant_id = p.tenant_id
  FROM public.plants p
 WHERE sr.tenant_id IS NULL AND sr.plant_id = p.id::text;
ALTER TABLE public.storage_resources DROP CONSTRAINT IF EXISTS uq_storage_res_code;
DROP INDEX IF EXISTS public.uq_storage_res_code;
CREATE UNIQUE INDEX IF NOT EXISTS ux_storage_resources_tenant_code ON public.storage_resources(tenant_id, resource_code);
CREATE INDEX IF NOT EXISTS idx_storage_resources_tenant ON public.storage_resources(tenant_id);

ALTER TABLE public.changeover_rules
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
UPDATE public.changeover_rules cr
   SET tenant_id = s.tenant_id
  FROM public.skus s
 WHERE cr.tenant_id IS NULL AND (s.id::text = cr.from_sku_id OR s.id::text = cr.to_sku_id);
UPDATE public.changeover_rules cr
   SET tenant_id = x.tenant_id
  FROM (SELECT sku_code, (array_agg(DISTINCT tenant_id))[1] AS tenant_id
          FROM public.skus GROUP BY sku_code HAVING COUNT(DISTINCT tenant_id) = 1) x
 WHERE cr.tenant_id IS NULL AND (x.sku_code = cr.from_sku_code OR x.sku_code = cr.to_sku_code);
CREATE INDEX IF NOT EXISTS idx_changeover_rules_tenant ON public.changeover_rules(tenant_id);

ALTER TABLE public.employee_skills
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;
UPDATE public.employee_skills es
   SET tenant_id = p.tenant_id
  FROM public.plants p
 WHERE es.tenant_id IS NULL AND es.plant_id = p.id::text;
CREATE INDEX IF NOT EXISTS idx_employee_skills_tenant ON public.employee_skills(tenant_id);

-- 5. Business-rule CHECK constraints. NOT VALID: enforced for new and changed rows; old rows are not rejected.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_production_lines_rated_speed_positive') THEN
    ALTER TABLE public.production_lines ADD CONSTRAINT chk_production_lines_rated_speed_positive
      CHECK (rated_speed_bph IS NULL OR rated_speed_bph > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_customer_orders_quantity_positive') THEN
    ALTER TABLE public.customer_orders ADD CONSTRAINT chk_customer_orders_quantity_positive
      CHECK (quantity IS NULL OR quantity > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_production_orders_planned_window') THEN
    ALTER TABLE public.production_orders ADD CONSTRAINT chk_production_orders_planned_window
      CHECK (planned_start IS NULL OR planned_end IS NULL OR planned_end > planned_start) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_aps_schedules_window') THEN
    ALTER TABLE public.aps_schedules ADD CONSTRAINT chk_aps_schedules_window
      CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time) NOT VALID;
  END IF;
END $$;

-- 6. Remove invented column defaults (names, test results, metrics, a default PIN, fake plants).
--    Nullable columns only, so no insert can start failing; existing rows are unchanged.
DO $$
DECLARE
  pair text[];
  pairs text[][] := ARRAY[
    ['assets', 'critical_score'],
    ['assets', 'health_percent'],
    ['assets', 'health_score'],
    ['assets', 'mtbf_hours'],
    ['assets', 'mttr_hours'],
    ['batch_history', 'auditor'],
    ['batch_history', 'coa_url'],
    ['batch_quality_records', 'officer'],
    ['batch_quality_records', 'result'],
    ['batch_quality_reviews', 'ccp_status'],
    ['batch_quality_reviews', 'line'],
    ['batches', 'tank_number'],
    ['boms', 'created_by'],
    ['boms', 'yield_percent'],
    ['calibrations', 'accuracy_error'],
    ['capa_records', 'assigned_to_name'],
    ['capa_records', 'effectiveness_rate'],
    ['cleaning_verifications', 'atp_test_result'],
    ['cleaning_verifications', 'loop'],
    ['cleaning_verifications', 'microbial_residue'],
    ['cleaning_verifications', 'target_limit'],
    ['cleaning_verifications', 'verified_by'],
    ['data_health_remediations', 'status'],
    ['employee_skills', 'department_id'],
    ['employee_skills', 'plant_id'],
    ['employee_skills', 'plant_name'],
    ['erp_connector_config', 'auth_mode'],
    ['erp_connector_config', 'client_system'],
    ['erp_connector_config', 'connector_health'],
    ['erp_connector_config', 'error_queue'],
    ['erp_connector_config', 'gateway_endpoint'],
    ['erp_connector_config', 'status'],
    ['erp_connector_config', 'sync_status'],
    ['erp_connector_config', 'system_type'],
    ['finished_goods', 'shipment_status'],
    ['finished_goods', 'temp_check'],
    ['forecasts', 'mape_accuracy'],
    ['forecasts', 'owner'],
    ['iot_gateways', 'plant_id'],
    ['labour_allocations', 'plant_id'],
    ['labour_allocations', 'shift'],
    ['labour_allocations', 'status'],
    ['labour_standards', 'direct_cost_per_hour'],
    ['labour_standards', 'standard_crew'],
    ['labour_standards', 'std_labor_hours_per_1k_units'],
    ['line_readiness', 'last_inspection'],
    ['line_readiness', 'mechanical'],
    ['line_readiness', 'safety'],
    ['line_readiness', 'sanitation'],
    ['line_targets', 'plant_id'],
    ['line_targets', 'shift'],
    ['line_targets', 'target_oee_pct'],
    ['line_targets', 'target_speed_bpm'],
    ['lines', 'health_score'],
    ['lines', 'line_type'],
    ['lines', 'nominal_speed_bpm'],
    ['mrp_requirements', 'safety_stock'],
    ['ncrs', 'reported_by'],
    ['packaging', 'case_configuration'],
    ['packaging', 'gross_weight_kg'],
    ['packaging', 'pack_type'],
    ['packaging', 'packaging_uom'],
    ['packaging', 'pallet_configuration'],
    ['packaging', 'pallet_count'],
    ['packaging', 'tare_weight_kg'],
    ['packaging', 'units_per_pack'],
    ['plants', 'country'],
    ['plants', 'daily_capacity'],
    ['pm_machine_telemetry', 'current_order'],
    ['pm_machine_telemetry', 'operator'],
    ['pm_production_schedules', 'attainment_percent'],
    ['pm_schedule_versions', 'created_by'],
    ['pm_schedule_versions', 'orders_count'],
    ['pm_schedule_versions', 'total_planned_hours'],
    ['pm_schedule_versions', 'utilization_percent'],
    ['product_families', 'standard_margin'],
    ['production_lines', 'health_score'],
    ['production_lines', 'line_type'],
    ['production_lines', 'nominal_speed_bpm'],
    ['promotion_campaigns', 'channel'],
    ['purchase_orders', 'buyer'],
    ['purchase_orders', 'receiving_status'],
    ['purchasing_vendors', 'lead_time_days'],
    ['purchasing_vendors', 'rating'],
    ['qa_approved_releases', 'coa_url'],
    ['qa_audit_trail', 'ip_address'],
    ['qa_disposition_records', 'authorized_by'],
    ['qa_profiles', 'approved_releases'],
    ['qa_profiles', 'badge_title'],
    ['qa_profiles', 'batches_reviewed'],
    ['qa_profiles', 'compliance_rating'],
    ['qa_profiles', 'holds_issued'],
    ['qa_profiles', 'initials'],
    ['qa_profiles', 'name'],
    ['qa_profiles', 'role'],
    ['qa_profiles', 'signature_pin'],
    ['qa_profiles', 'sub_badge'],
    ['qa_release_queue', 'allergen_check'],
    ['qa_release_queue', 'brix_status'],
    ['qa_release_queue', 'ccp_status'],
    ['qa_release_queue', 'open_deviations'],
    ['qa_release_queue', 'preop_check'],
    ['qa_reports', 'generated_by'],
    ['quality_investigations', 'lead_investigator'],
    ['sanitation_cip_config', 'chemical_wash'],
    ['sanitation_cip_config', 'sanitizer'],
    ['shift_approvals', 'plant_id'],
    ['shift_approvals', 'requested_by'],
    ['shifts', 'line'],
    ['shifts', 'supervisor'],
    ['skus', 'max_stock_level'],
    ['skus', 'min_stock_level'],
    ['spare_parts', 'bin_location'],
    ['spare_parts', 'unit_cost'],
    ['storage_resources', 'capacity'],
    ['storage_resources', 'capacity_unit'],
    ['storage_resources', 'current_occupancy'],
    ['storage_resources', 'effective_from'],
    ['storage_resources', 'effective_to'],
    ['storage_resources', 'plant_id'],
    ['storage_resources', 'plant_name'],
    ['storage_resources', 'temperature_zone'],
    ['storage_resources', 'total_capacity'],
    ['suppliers', 'avg_lead_time_days'],
    ['suppliers', 'category'],
    ['suppliers', 'last_order'],
    ['suppliers', 'otif_score'],
    ['suppliers', 'quality_acceptance_rate'],
    ['suppliers', 'risk_rating'],
    ['system_governance_reports', 'edge_health'],
    ['system_governance_reports', 'generated_by'],
    ['system_governance_reports', 'licenses_total'],
    ['system_governance_reports', 'licenses_used'],
    ['system_governance_reports', 'status'],
    ['system_governance_reports', 'tier'],
    ['user_invitations', 'invited_by'],
    ['warehouse_locations', 'temp']
  ];
BEGIN
  FOREACH pair SLICE 1 IN ARRAY pairs LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = pair[1] AND column_name = pair[2]) THEN
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT', pair[1], pair[2]);
    END IF;
  END LOOP;
END $$;

-- 7. Demo company BOM: per-100-pack quantities (only rows that still hold the old per-pack values).
UPDATE public.bom_items bi
   SET quantity = 30.0000
  FROM public.boms b
 WHERE bi.bom_id = b.id AND b.tenant_id = '00000000-0000-4000-8000-00000000d300'
   AND b.bom_number = 'BOM-DM-001' AND bi.sku_code = 'DM-RM-BEEF-01' AND bi.quantity = 0.3;
UPDATE public.bom_items bi
   SET quantity = 100.0000
  FROM public.boms b
 WHERE bi.bom_id = b.id AND b.tenant_id = '00000000-0000-4000-8000-00000000d300'
   AND b.bom_number = 'BOM-DM-001' AND bi.sku_code = 'DM-PK-TRAY-01' AND bi.quantity = 1;
