-- MP-1 P0-04: Food-Safety & Production Gates
-- Adds dual-signature QA release approvals table and deviation tracking columns.

CREATE TABLE IF NOT EXISTS public.qa_release_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  approver_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  approver_name varchar(150),
  approver_role varchar(64),
  approval_order integer NOT NULL CHECK (approval_order IN (1, 2)),
  disposition varchar(50) NOT NULL,
  comments text,
  signature_id uuid,
  approved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_qa_release_approvals_batch_approver UNIQUE (batch_id, approver_id)
);

CREATE INDEX IF NOT EXISTS idx_qa_release_approvals_tenant_batch
  ON public.qa_release_approvals (tenant_id, batch_id);

ALTER TABLE public.qa_releases
  ADD COLUMN IF NOT EXISTS first_approved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS second_approved_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.deviations
  ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS owner varchar(150),
  ADD COLUMN IF NOT EXISTS disposition varchar(100),
  ADD COLUMN IF NOT EXISTS root_cause text;

CREATE INDEX IF NOT EXISTS idx_deviations_tenant_batch
  ON public.deviations (tenant_id, batch_id);

CREATE TABLE IF NOT EXISTS public.processing_batch_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  plant_id uuid NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
  processing_batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  routing_step_id uuid,
  step_name varchar(255) NOT NULL,
  sequence integer NOT NULL,
  status varchar(50) NOT NULL DEFAULT 'PLANNED',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proc_batch_steps_batch_seq
  ON public.processing_batch_steps (processing_batch_id, sequence);

CREATE TABLE IF NOT EXISTS public.warehouse_pallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  pallet_code varchar(100) NOT NULL,
  location varchar(255),
  status varchar(50) NOT NULL DEFAULT 'Staged',
  lot_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  sku varchar(100),
  product_name varchar(255),
  quantity varchar(100),
  destination varchar(255),
  qa_status varchar(50),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_warehouse_pallets_tenant_code
  ON public.warehouse_pallets (tenant_id, pallet_code);
