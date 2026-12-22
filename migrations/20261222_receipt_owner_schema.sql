-- Owner-managed, additive receipt schema.
-- Rehearse on a verified isolated restore before approved owner installation.
-- Never seeds financial records.
-- Does not provision wallet/ledger or withdrawals.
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

CREATE TABLE IF NOT EXISTS weave_receipts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      receipt_number VARCHAR(80) NOT NULL UNIQUE,
      user_id UUID NOT NULL REFERENCES users(id),
      kind VARCHAR(30) NOT NULL,
      source VARCHAR(80) NOT NULL,
      source_id TEXT,
      amount NUMERIC(30,8) NOT NULL,
      currency VARCHAR(20) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'recorded',
      description TEXT,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
CREATE INDEX IF NOT EXISTS idx_weave_receipts_user_created ON weave_receipts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_weave_receipts_source ON weave_receipts(source, source_id);
GRANT SELECT, INSERT ON public.weave_receipts TO weave_app;
COMMIT;
