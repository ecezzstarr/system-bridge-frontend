-- Owner-managed, additive laptop training transport schema.
-- Rehearse on a verified isolated restore before approved owner installation.
-- No training dispatch, device credential, installation or pilot activation is seeded.
-- Does not provision wallet, ledger or other business schema.
-- Keep the application restricted; a catalog pass is not a functional release gate.
BEGIN;
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path TO public, pg_temp;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
    RAISE EXCEPTION 'Expected existing restricted weave_app role';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app'
     AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
     OR has_schema_privilege('weave_app','public','CREATE') THEN
    RAISE EXCEPTION 'weave_app must remain restricted before this migration';
  END IF;
END $$;


CREATE TABLE IF NOT EXISTS weave_laptop_pairings(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code_hash varchar(64) NOT NULL UNIQUE,
   label varchar(80) NOT NULL,created_by uuid NOT NULL REFERENCES users(id),
   created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
   used_at timestamptz);
  CREATE TABLE IF NOT EXISTS weave_laptop_devices(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),label varchar(80) NOT NULL,
   token_hash varchar(64) NOT NULL UNIQUE,created_by uuid NOT NULL REFERENCES users(id),
   created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
   revoked_at timestamptz,last_seen_at timestamptz,snapshot jsonb NOT NULL DEFAULT '{}'::jsonb);
  CREATE TABLE IF NOT EXISTS weave_laptop_jobs(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),device_id uuid NOT NULL REFERENCES weave_laptop_devices(id),
   operation varchar(24) NOT NULL CHECK(operation IN ('inspect','install_linux','install_docker')),
   status varchar(24) NOT NULL CHECK(status IN ('queued','running','succeeded','failed','cancelled','indeterminate')),
   requested_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),
   expires_at timestamptz NOT NULL,claimed_at timestamptz,finished_at timestamptz,
   lease_hash varchar(64),lease_until timestamptz,result_code varchar(40));
  CREATE UNIQUE INDEX IF NOT EXISTS weave_laptop_one_open_job ON weave_laptop_jobs(device_id)
   WHERE status IN ('queued','running');
  CREATE TABLE IF NOT EXISTS weave_laptop_events(
   id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,device_id uuid REFERENCES weave_laptop_devices(id),
   job_id uuid REFERENCES weave_laptop_jobs(id),actor_id uuid REFERENCES users(id),
   event varchar(40) NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS weave_laptop_training_node(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton=true),
 device_id uuid REFERENCES weave_laptop_devices(id),appointed_by uuid NOT NULL REFERENCES users(id),
 appointed_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS weave_laptop_training_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),device_id uuid NOT NULL REFERENCES weave_laptop_devices(id),
 actor_id uuid NOT NULL REFERENCES users(id),payload jsonb,status text NOT NULL DEFAULT 'queued',
 created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 lease_hash text,result jsonb,claimed_at timestamptz,finished_at timestamptz);
 CREATE UNIQUE INDEX IF NOT EXISTS weave_training_one_open ON weave_laptop_training_jobs(device_id) WHERE status IN ('queued','running');
 CREATE TABLE IF NOT EXISTS weave_laptop_training_status(device_id uuid PRIMARY KEY REFERENCES weave_laptop_devices(id),
 received_at timestamptz NOT NULL DEFAULT now(),snapshot jsonb NOT NULL);
GRANT SELECT,INSERT(code_hash,label,created_by,expires_at),UPDATE(expires_at,used_at) ON weave_laptop_pairings TO weave_app;
GRANT SELECT,INSERT(label,token_hash,created_by,expires_at),UPDATE(revoked_at,last_seen_at,snapshot) ON weave_laptop_devices TO weave_app;
GRANT SELECT,INSERT(device_id,operation,status,requested_by,expires_at),UPDATE(status,claimed_at,finished_at,lease_hash,lease_until,result_code) ON weave_laptop_jobs TO weave_app;
GRANT SELECT,INSERT(event,actor_id,device_id,job_id) ON weave_laptop_events TO weave_app;
GRANT SELECT,INSERT(singleton,device_id,appointed_by),UPDATE(device_id,appointed_by,appointed_at) ON weave_laptop_training_node TO weave_app;
GRANT SELECT,INSERT(device_id,actor_id,payload),UPDATE(payload,status,expires_at,lease_hash,result,claimed_at,finished_at) ON weave_laptop_training_jobs TO weave_app;
GRANT SELECT,INSERT(device_id,snapshot),UPDATE(received_at,snapshot) ON weave_laptop_training_status TO weave_app;
COMMIT;
