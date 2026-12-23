-- Owner-only additive source receipt transport. Rehearse on isolated restore.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path TO public,pg_temp;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app') OR has_schema_privilege('weave_app','public','CREATE') OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app' AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'weave_app must remain restricted'; END IF;
END $$;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('weave_laptop_jobs') AND conname='weave_laptop_origin_scope' AND convalidated) THEN RAISE EXCEPTION 'Install rehearsed origin evidence migration first'; END IF;
END $$;
ALTER TABLE weave_laptop_jobs ADD COLUMN IF NOT EXISTS source_revision varchar(40);
ALTER TABLE weave_laptop_jobs ADD COLUMN IF NOT EXISTS source_plan_sha varchar(64);
ALTER TABLE weave_laptop_jobs ADD COLUMN IF NOT EXISTS source_receipt jsonb;
ALTER TABLE weave_laptop_jobs DROP CONSTRAINT IF EXISTS weave_laptop_jobs_operation_check;
ALTER TABLE weave_laptop_jobs ADD CONSTRAINT weave_laptop_jobs_operation_check CHECK(operation IN ('inspect','inspect_origin','rehearse_source','install_linux','install_docker'));
ALTER TABLE weave_laptop_jobs DROP CONSTRAINT IF EXISTS weave_laptop_source_scope;
ALTER TABLE weave_laptop_jobs ADD CONSTRAINT weave_laptop_source_scope CHECK(
 (operation='rehearse_source' AND source_revision IS NOT NULL AND source_revision ~ '^[0-9a-f]{40}$' AND source_plan_sha IS NOT NULL AND source_plan_sha ~ '^[0-9a-f]{64}$' AND ((status='succeeded' AND source_receipt IS NOT NULL) OR (status<>'succeeded' AND source_receipt IS NULL))) OR
 (operation<>'rehearse_source' AND source_revision IS NULL AND source_plan_sha IS NULL AND source_receipt IS NULL));
GRANT SELECT(source_revision,source_plan_sha,source_receipt),INSERT(source_revision,source_plan_sha),UPDATE(source_receipt) ON weave_laptop_jobs TO weave_app;
COMMIT;
