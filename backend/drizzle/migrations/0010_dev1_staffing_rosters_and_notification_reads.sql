-- DEV 1 Migration 0010: Staffing rosters table (F13) & per-user notification read/dismissed tables (F17)
-- Strictly additive and re-runnable. Does not alter or delete rows from public.shifts or public.notifications.

-- 1. public.staffing_rosters (F13)
CREATE TABLE IF NOT EXISTS public.staffing_rosters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plant_id uuid REFERENCES public.plants(id) ON DELETE SET NULL,
  shift_id uuid REFERENCES public.shifts(id) ON DELETE SET NULL,
  shift_code varchar(60),
  shift_name varchar(120) NOT NULL,
  shift_timing varchar(60),
  roster_date date NOT NULL DEFAULT CURRENT_DATE,
  line varchar(255),
  supervisor varchar(255),
  operators text[] NOT NULL DEFAULT '{}'::text[],
  planned_headcount integer NOT NULL DEFAULT 1,
  actual_headcount integer NOT NULL DEFAULT 0,
  shift_status varchar(50) NOT NULL DEFAULT 'Scheduled',
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staffing_rosters_tenant_plant_date
  ON public.staffing_rosters (tenant_id, plant_id, roster_date);

CREATE INDEX IF NOT EXISTS idx_staffing_rosters_shift_id
  ON public.staffing_rosters (shift_id);

-- 2. public.notification_reads (F17 - per-user read & dismissed state for public.notifications)
CREATE TABLE IF NOT EXISTS public.notification_reads (
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  read_at timestamptz,
  dismissed_at timestamptz,
  PRIMARY KEY (notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_reads_tenant_user
  ON public.notification_reads (tenant_id, user_id);

-- Backfill existing read notifications targeted at a specific user
INSERT INTO public.notification_reads (notification_id, user_id, tenant_id, read_at)
SELECT n.id, n.user_id, n.tenant_id, COALESCE(n.created_at, NOW())
FROM public.notifications n
INNER JOIN public.users u ON u.id = n.user_id AND u.tenant_id = n.tenant_id
WHERE n.is_read = true
  AND n.user_id IS NOT NULL
ON CONFLICT (notification_id, user_id) DO NOTHING;

-- Backfill existing read broadcast/role notifications for existing users of that tenant
INSERT INTO public.notification_reads (notification_id, user_id, tenant_id, read_at)
SELECT n.id, u.id, n.tenant_id, COALESCE(n.created_at, NOW())
FROM public.notifications n
INNER JOIN public.users u ON u.tenant_id = n.tenant_id
WHERE n.is_read = true
  AND n.user_id IS NULL
ON CONFLICT (notification_id, user_id) DO NOTHING;

-- 3. public.qa_notification_reads (F17 - per-user read & dismissed state for public.qa_notifications)
CREATE TABLE IF NOT EXISTS public.qa_notification_reads (
  qa_notification_id integer NOT NULL REFERENCES public.qa_notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  read_at timestamptz,
  dismissed_at timestamptz,
  PRIMARY KEY (qa_notification_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_qa_notification_reads_tenant_user
  ON public.qa_notification_reads (tenant_id, user_id);

-- Backfill existing read QA notifications for existing users of that tenant
INSERT INTO public.qa_notification_reads (qa_notification_id, user_id, tenant_id, read_at)
SELECT qn.id, u.id, qn.tenant_id, COALESCE(qn.updated_at, qn.created_at, NOW())
FROM public.qa_notifications qn
INNER JOIN public.users u ON u.tenant_id = qn.tenant_id
WHERE qn.is_read = true
  AND qn.tenant_id IS NOT NULL
ON CONFLICT (qa_notification_id, user_id) DO NOTHING;
