-- Owner-managed release ledger. The Windows runtime never needs CREATE in public.
-- Apply as the database migration owner before enabling the Windows ledger.

CREATE TABLE IF NOT EXISTS public.weave_release_jobs(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_key varchar(120) NOT NULL,
  action varchar(24) NOT NULL CHECK(action IN ('deploy_latest','rollback')),
  target_sha varchar(40),
  resolved_sha varchar(40),
  previous_sha varchar(40),
  status varchar(24) NOT NULL DEFAULT 'queued'
    CHECK(status IN ('queued','running','healthy','rolled_back','failed','cancelled')),
  requested_by uuid NOT NULL REFERENCES public.users(id),
  worker_key varchar(120),
  lease_token uuid,
  requested_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  verification text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS weave_release_active_server
  ON public.weave_release_jobs(server_key) WHERE status IN ('queued','running');

CREATE INDEX IF NOT EXISTS weave_release_jobs_history
  ON public.weave_release_jobs(server_key,requested_at DESC);

CREATE TABLE IF NOT EXISTS public.weave_release_workers(
  server_key varchar(120) PRIMARY KEY,
  worker_key varchar(120) NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'weave_app') THEN
    GRANT SELECT, INSERT, UPDATE ON public.weave_release_jobs TO weave_app;
  END IF;
END
$$;
