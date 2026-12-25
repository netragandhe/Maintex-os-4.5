-- Company scoping for three master-data tables that every company could see and change.
-- Existing rows cannot be traced to a company (the tables have no plant or user column), so they keep tenant_id NULL:
--   uoms: NULL rows are shared system units, readable by every company and changeable by none.
--   storage_types, ccp_limits: NULL rows are hidden from every company.

ALTER TABLE uoms ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_uoms_tenant ON uoms (tenant_id);
--> statement-breakpoint
ALTER TABLE storage_types ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_storage_types_tenant ON storage_types (tenant_id);
--> statement-breakpoint
ALTER TABLE ccp_limits ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE ccp_limits DROP CONSTRAINT IF EXISTS uq_ccp_limits_num;
--> statement-breakpoint
DROP INDEX IF EXISTS uq_ccp_limits_num;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ux_ccp_limits_tenant_num ON ccp_limits (tenant_id, ccp_number);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_ccp_limits_tenant ON ccp_limits (tenant_id);
