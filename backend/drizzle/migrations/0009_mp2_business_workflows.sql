-- MP-2: Business Workflows, Qualifications, Labour, Packaging, PM Executions, Telemetry & Traceability
-- Strictly additive & idempotent migration; preserves all MP-1 schema & constraints.

-- WP-A (R06, R07) + WP-B (R20): BOM snapshot, SOP revision binding & shift_id on production_orders
ALTER TABLE public.production_orders
  ADD COLUMN IF NOT EXISTS bom_snapshot jsonb,
  ADD COLUMN IF NOT EXISTS sop_document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sop_version varchar(50),
  ADD COLUMN IF NOT EXISTS shift_id uuid REFERENCES public.shifts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_production_orders_tenant_shift
  ON public.production_orders (tenant_id, shift_id);

-- WP-A (R07): SOP / Specification Lifecycle (DRAFT -> REVIEW -> PUBLISHED -> SUPERSEDED)
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS revision_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS superseded_by uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS published_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS change_reason text,
  ADD COLUMN IF NOT EXISTS content_snapshot text;

CREATE INDEX IF NOT EXISTS idx_documents_tenant_code_rev
  ON public.documents (tenant_id, doc_code, revision_number);

-- WP-B (R08): Employee Qualifications & Certifications
CREATE TABLE IF NOT EXISTS public.employee_qualifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  employee_id uuid NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  qualification_type varchar(150) NOT NULL,
  certificate_code varchar(100),
  issue_date date NOT NULL,
  expiry_date date NOT NULL,
  evidence_url text,
  status varchar(50) NOT NULL DEFAULT 'ACTIVE',
  renewal_reminder_days integer NOT NULL DEFAULT 30,
  notes text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emp_qual_tenant_emp
  ON public.employee_qualifications (tenant_id, employee_id, qualification_type);

-- WP-B (R18): Worker-Level Shift & Station Scheduling (double-booking & capacity constraints)
CREATE TABLE IF NOT EXISTS public.employee_shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  employee_id uuid NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  production_order_id uuid REFERENCES public.production_orders(id) ON DELETE SET NULL,
  line_id uuid REFERENCES public.production_lines(id) ON DELETE SET NULL,
  shift_id uuid REFERENCES public.shifts(id) ON DELETE SET NULL,
  station_name varchar(150),
  required_skill varchar(150),
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  status varchar(50) NOT NULL DEFAULT 'SCHEDULED',
  notes text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_emp_shift_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_emp_shift_assign_tenant_emp_time
  ON public.employee_shift_assignments (tenant_id, employee_id, start_time, end_time);

-- WP-B (R38): Employee Attendance & Break Deductions
CREATE TABLE IF NOT EXISTS public.employee_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  employee_id uuid NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  shift_id uuid REFERENCES public.shifts(id) ON DELETE SET NULL,
  work_date date NOT NULL,
  clock_in timestamptz NOT NULL,
  clock_out timestamptz,
  break_minutes integer NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  actual_hours numeric(8, 2) NOT NULL DEFAULT 0,
  hourly_rate numeric(10, 2) DEFAULT 0,
  status varchar(50) NOT NULL DEFAULT 'RECORDED',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emp_attendance_tenant_date
  ON public.employee_attendance (tenant_id, work_date, employee_id);

-- WP-C (R12): Purchase Requisition -> PO linkage (prevent duplicate conversion)
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS purchase_requisition_id uuid REFERENCES public.purchase_requisitions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS uq_purchase_orders_tenant_req
  ON public.purchase_orders (tenant_id, purchase_requisition_id)
  WHERE purchase_requisition_id IS NOT NULL;

-- WP-D (R27): Packaging Setup Verification & Packaging Execution Runs
CREATE TABLE IF NOT EXISTS public.packaging_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
  production_order_id uuid NOT NULL REFERENCES public.production_orders(id) ON DELETE CASCADE,
  line_id uuid REFERENCES public.production_lines(id) ON DELETE SET NULL,
  sku_id uuid NOT NULL REFERENCES public.skus(id) ON DELETE RESTRICT,
  packaging_config_id uuid,
  expected_pack_size varchar(100) NOT NULL,
  actual_pack_size varchar(100) NOT NULL,
  expected_label_code varchar(120) NOT NULL,
  actual_label_code varchar(120) NOT NULL,
  artwork_version varchar(64),
  setup_verified boolean NOT NULL DEFAULT false,
  setup_verified_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  setup_verified_at timestamptz,
  source_wip_lot_id uuid REFERENCES public.inventory_lots(id) ON DELETE SET NULL,
  packaging_material_lot_id uuid REFERENCES public.inventory_lots(id) ON DELETE SET NULL,
  packaging_material_consumed numeric(14, 4) DEFAULT 0,
  output_cases numeric(14, 4) DEFAULT 0,
  waste_cases numeric(14, 4) DEFAULT 0,
  finished_lot_id uuid REFERENCES public.inventory_lots(id) ON DELETE SET NULL,
  finished_lot_number varchar(120),
  status varchar(50) NOT NULL DEFAULT 'SETUP_VERIFIED',
  notes text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_packaging_runs_tenant_order
  ON public.packaging_runs (tenant_id, production_order_id);

-- WP-E (R36): PM Execution History & Single-Trigger Prevention
CREATE TABLE IF NOT EXISTS public.pm_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  pm_schedule_id uuid NOT NULL,
  asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  due_date date NOT NULL,
  status varchar(50) NOT NULL DEFAULT 'DUE',
  triggered_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  completed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  evidence_notes text,
  evidence_url text,
  checklist_results jsonb DEFAULT '[]'::jsonb,
  next_due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_pm_executions_schedule_due UNIQUE (tenant_id, pm_schedule_id, due_date)
);

CREATE INDEX IF NOT EXISTS idx_pm_executions_tenant_status
  ON public.pm_executions (tenant_id, status, due_date);

-- WP-F (R49/R50): Simulated Telemetry Event IDs, Sequence Numbers & Units
ALTER TABLE public.machine_telemetry
  ADD COLUMN IF NOT EXISTS event_id varchar(120),
  ADD COLUMN IF NOT EXISTS sequence_number bigint,
  ADD COLUMN IF NOT EXISTS unit varchar(40);

CREATE UNIQUE INDEX IF NOT EXISTS uq_machine_telemetry_tenant_event_id
  ON public.machine_telemetry (tenant_id, event_id)
  WHERE event_id IS NOT NULL;
