-- Owner-managed, additive department entry tickets and future loan requests (private draft).
-- Run only on a verified owner-restored isolated database before release.
-- Does not reconstruct missing former loan or ticket records.
-- Does not touch wallet balances or create payment records.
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


CREATE TABLE IF NOT EXISTS departmental_entry_tickets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ticket_number VARCHAR(48) UNIQUE NOT NULL,
      access_token_hash VARCHAR(128) UNIQUE NOT NULL,
      department VARCHAR(20) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'PRESENTED',
      price_flame_coin NUMERIC(30,8) NOT NULL,
      trx_ngn_rate NUMERIC(30,8) NOT NULL,
      amount_ngn NUMERIC(30,2) NOT NULL,
      opay_account_number VARCHAR(32) NOT NULL,
      payer_name VARCHAR(255),
      payer_email VARCHAR(255),
      payer_phone VARCHAR(80),
      payment_reference VARCHAR(255) UNIQUE,
      payment_submitted_at TIMESTAMPTZ,
      verified_by UUID,
      verified_at TIMESTAMPTZ,
      rejected_reason TEXT,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
ALTER TABLE departmental_entry_tickets
    ADD COLUMN IF NOT EXISTS price_usd NUMERIC(30,2),
    ADD COLUMN IF NOT EXISTS usd_ngn_rate NUMERIC(30,8),
    ADD COLUMN IF NOT EXISTS reconciliation_original_reference VARCHAR(255),
    ADD COLUMN IF NOT EXISTS reconciliation_credit_ngn NUMERIC(30,2),
    ADD COLUMN IF NOT EXISTS reconciliation_original_quote JSONB,
    ADD COLUMN IF NOT EXISTS reconciliation_authorized_by UUID,
    ADD COLUMN IF NOT EXISTS reconciliation_authorized_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reconciliation_checkout_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_entry_reconciliation_original_reference
    ON departmental_entry_tickets(reconciliation_original_reference)
    WHERE reconciliation_original_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_department_entry_tickets_status ON departmental_entry_tickets(status);
CREATE INDEX IF NOT EXISTS idx_department_entry_tickets_department ON departmental_entry_tickets(department);
CREATE INDEX IF NOT EXISTS idx_department_entry_tickets_created_at ON departmental_entry_tickets(created_at DESC);
CREATE TABLE IF NOT EXISTS department_entry_loan_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ticket_id UUID NOT NULL UNIQUE REFERENCES departmental_entry_tickets(id),
      department VARCHAR(20) NOT NULL CHECK (department IN ('AGENT', 'BRIDGER')),
      applicant_name VARCHAR(120) NOT NULL,
      applicant_email VARCHAR(254) NOT NULL,
      applicant_phone VARCHAR(80),
      statement VARCHAR(600),
      status VARCHAR(24) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'reviewing', 'contacted', 'declined', 'approved', 'registered')),
      applicant_balance_consent BOOLEAN NOT NULL DEFAULT false,
      approved_principal NUMERIC(18,6),
      approved_by UUID REFERENCES users(id),
      approved_at TIMESTAMPTZ,
      registered_user_id UUID UNIQUE REFERENCES users(id),
      registered_at TIMESTAMPTZ,
      admin_note VARCHAR(1200),
      reviewed_by UUID,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
ALTER TABLE department_entry_loan_requests ADD COLUMN IF NOT EXISTS code_renewals INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_entry_loan_requests_review
    ON department_entry_loan_requests(status, created_at DESC);
-- Existing server-side ticket routes require owned token checks and receipt
-- fields; no new access to unrelated records or user credentials.
GRANT SELECT,INSERT,UPDATE ON departmental_entry_tickets TO weave_app;
GRANT SELECT,INSERT(ticket_id,department,applicant_name,applicant_email,applicant_phone,statement,applicant_balance_consent),
 UPDATE(status,approved_principal,approved_by,approved_at,registered_user_id,registered_at,admin_note,reviewed_by,reviewed_at,updated_at,code_renewals)
 ON department_entry_loan_requests TO weave_app;
COMMIT;
