-- MP-1 P0-01: Persist MRP material shortage expedite decisions in PostgreSQL (replaces in-memory store)
-- Reversible: DROP TABLE IF EXISTS public.mrp_expedite_requests;

CREATE TABLE IF NOT EXISTS public.mrp_expedite_requests (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  sku_key varchar(120) NOT NULL,
  sku_id uuid REFERENCES public.skus(id) ON DELETE SET NULL,
  sku_code varchar(100),
  material_name varchar(255),
  tracking_id varchar(100) NOT NULL,
  expedite_mode varchar(100) DEFAULT 'Express Freight',
  lead_time_reduction_hours integer DEFAULT 48,
  status varchar(64) DEFAULT 'EXPEDITE_CONFIRMED',
  vendor_name varchar(255),
  expected_arrival varchar(32),
  notes text,
  dispatched_at timestamptz DEFAULT now() NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (tenant_id, sku_key)
);

CREATE INDEX IF NOT EXISTS idx_mrp_expedite_requests_tenant ON public.mrp_expedite_requests (tenant_id);
