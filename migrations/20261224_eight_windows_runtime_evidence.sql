-- Owner-only correction for the owned Windows runtime's existing shadow relation.
-- Public-schema installs use the two 20261223 migrations; do not replay them here.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path TO pg_catalog,pg_temp;
DO $$ BEGIN
 IF current_user<>'weave_owner' OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_owner' AND rolsuper)
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app' AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
 OR has_schema_privilege('weave_app','public','CREATE') THEN RAISE EXCEPTION 'Expected restricted Windows roles required'; END IF;
 IF to_regclass('weave_runtime.weave_laptop_jobs') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_roles r ON c.relowner=r.oid WHERE c.oid=to_regclass('weave_runtime.weave_laptop_jobs') AND c.relkind='r' AND r.rolname='weave_app')
 THEN RAISE EXCEPTION 'The existing Windows runtime journal must belong to weave_app'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.weave_laptop_jobs') AND conname='weave_laptop_source_scope' AND convalidated)
 THEN RAISE EXCEPTION 'Install and verify the prior public evidence migrations first'; END IF;
 IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('weave_runtime.weave_laptop_jobs') AND attnum>0 AND NOT attisdropped AND attname IN ('expected_release','origin_evidence','source_revision','source_plan_sha','source_receipt'))
 THEN RAISE EXCEPTION 'Runtime schema already changed; inspect rather than replay'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('weave_runtime.weave_laptop_jobs') AND conname='weave_laptop_jobs_operation_check' AND convalidated)
 THEN RAISE EXCEPTION 'Expected validated old operation constraint is missing'; END IF;
END $$;
ALTER TABLE weave_runtime.weave_laptop_jobs ADD COLUMN expected_release varchar(40), ADD COLUMN origin_evidence jsonb,
 ADD COLUMN source_revision varchar(40), ADD COLUMN source_plan_sha varchar(64), ADD COLUMN source_receipt jsonb;
ALTER TABLE weave_runtime.weave_laptop_jobs DROP CONSTRAINT weave_laptop_jobs_operation_check;
ALTER TABLE weave_runtime.weave_laptop_jobs ADD CONSTRAINT weave_laptop_jobs_operation_check CHECK(operation IN ('inspect','inspect_origin','rehearse_source','install_linux','install_docker'));
ALTER TABLE weave_runtime.weave_laptop_jobs ADD CONSTRAINT weave_laptop_origin_scope CHECK(
 (operation='inspect_origin' AND expected_release IS NOT NULL AND expected_release ~ '^[0-9a-f]{40}$' AND ((status='succeeded' AND origin_evidence IS NOT NULL) OR (status<>'succeeded' AND origin_evidence IS NULL))) OR
 (operation<>'inspect_origin' AND expected_release IS NULL AND origin_evidence IS NULL));
ALTER TABLE weave_runtime.weave_laptop_jobs ADD CONSTRAINT weave_laptop_source_scope CHECK(
 (operation='rehearse_source' AND source_revision IS NOT NULL AND source_revision ~ '^[0-9a-f]{40}$' AND source_plan_sha IS NOT NULL AND source_plan_sha ~ '^[0-9a-f]{64}$' AND ((status='succeeded' AND source_receipt IS NOT NULL) OR (status<>'succeeded' AND source_receipt IS NULL))) OR
 (operation<>'rehearse_source' AND source_revision IS NULL AND source_plan_sha IS NULL AND source_receipt IS NULL));
-- The real runtime table is already owned by weave_app: do not grant any additional rights.
COMMIT;
