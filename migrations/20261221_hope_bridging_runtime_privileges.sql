-- Run after 20261220_hope_bridging_carrier.sql and 20261220_hope_bridging_pricing.sql.
-- The Windows deployment uses weave_owner for migrations and weave_app for requests.
-- This does not create a login, grant schema CREATE, or transfer ownership.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.hope_bridging_jobs TO weave_app;
    GRANT SELECT, INSERT ON TABLE public.hope_bridging_events TO weave_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hope_bridging_evidence TO weave_app;
  END IF;
END $$;
