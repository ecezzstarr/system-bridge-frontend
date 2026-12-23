-- Owner-managed additive operation. Rehearse in an isolated restore.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path TO public,pg_temp;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app') OR has_schema_privilege('weave_app','public','CREATE') OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app' AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'weave_app must remain restricted'; END IF;
END $$;
ALTER TABLE weave_laptop_jobs ADD COLUMN IF NOT EXISTS expected_release varchar(40);
ALTER TABLE weave_laptop_jobs ADD COLUMN IF NOT EXISTS origin_evidence jsonb;
ALTER TABLE weave_laptop_jobs DROP CONSTRAINT IF EXISTS weave_laptop_jobs_operation_check;
ALTER TABLE weave_laptop_jobs ADD CONSTRAINT weave_laptop_jobs_operation_check CHECK(operation IN ('inspect','inspect_origin','install_linux','install_docker'));
ALTER TABLE weave_laptop_jobs DROP CONSTRAINT IF EXISTS weave_laptop_origin_scope;
ALTER TABLE weave_laptop_jobs ADD CONSTRAINT weave_laptop_origin_scope CHECK(
 (operation='inspect_origin' AND expected_release IS NOT NULL AND expected_release ~ '^[0-9a-f]{40}$' AND ((status='succeeded' AND origin_evidence IS NOT NULL) OR (status<>'succeeded' AND origin_evidence IS NULL))) OR
 (operation<>'inspect_origin' AND expected_release IS NULL AND origin_evidence IS NULL));
GRANT SELECT(expected_release,origin_evidence),INSERT(expected_release),UPDATE(origin_evidence) ON weave_laptop_jobs TO weave_app;
COMMIT;
