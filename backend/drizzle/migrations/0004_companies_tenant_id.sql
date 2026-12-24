-- MP-01 (Bug 2): Versioned, reversible, non-destructive migration ensuring
-- public.companies carries tenant_id scoped to public.tenants(id).
-- Existing legacy rows are preserved untouched (tenant_id remains NULL until
-- explicitly assigned by authorized administration; never deleted or reassigned).
--
-- Reversible rollback SQL (if ever needed in isolated test/staging):
--   DROP INDEX IF EXISTS public.idx_companies_tenant_id;
--   ALTER TABLE public.companies DROP COLUMN IF EXISTS tenant_id;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_companies_tenant_id
  ON public.companies (tenant_id);
