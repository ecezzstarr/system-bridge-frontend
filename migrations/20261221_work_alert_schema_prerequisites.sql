-- Owner-managed, additive prerequisites for the Hope/Stability in-app alerts
-- on older Weave databases. Run and test on an isolated restore first.
-- This file does not install triggers, make appointments, attribute legacy
-- employees to a user, or give the app schema creation rights.
BEGIN;
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path TO public, pg_temp;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'weave_app') THEN
    RAISE EXCEPTION 'Expected the existing restricted weave_app role';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'weave_app'
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
  ) OR has_schema_privilege('weave_app','public','CREATE') THEN
    RAISE EXCEPTION 'weave_app must remain restricted before this migration';
  END IF;
END $$;

-- Match the fields already used by lib/legion-employment.ts. Do not infer a
-- source user for legacy records: non-identifiable history stays unlinked.
ALTER TABLE public.enterprise_legions
  ADD COLUMN IF NOT EXISTS source_user_id uuid,
  ADD COLUMN IF NOT EXISTS employment_status varchar(30) NOT NULL DEFAULT 'active';

-- Match the canonical regional-manager operations schema without seeding staff.
CREATE TABLE IF NOT EXISTS public.weave_regional_manager_agents (
  agent_user_id uuid PRIMARY KEY REFERENCES public.users(id),
  regional_manager_user_id uuid NOT NULL REFERENCES public.weave_regional_manager_appointments(user_id),
  assigned_by uuid REFERENCES public.users(id),
  status varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  assigned_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_regional_agents_manager
  ON public.weave_regional_manager_agents(regional_manager_user_id,status);

-- Only the missing columns used by invoker-rights alert routing. Existing
-- permissions (for the originating workflow) are not removed or assumed here.
GRANT INSERT (id) ON public.notifications TO weave_app;
GRANT SELECT (user_id,source_role,status,department) ON public.weave_guidance_staff_applications TO weave_app;
GRANT SELECT (user_id) ON public.bridger_agentic_purchases TO weave_app;
GRANT SELECT (source_user_id,active,employment_status) ON public.enterprise_legions TO weave_app;
GRANT SELECT (user_id,status,source_role) ON public.weave_regional_manager_appointments TO weave_app;
GRANT SELECT (agent_user_id,regional_manager_user_id,status) ON public.weave_regional_manager_agents TO weave_app;

COMMIT;
