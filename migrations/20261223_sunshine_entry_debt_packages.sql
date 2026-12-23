-- Owner-installed additive schema. No package, debt adjustment or grant is created by installation.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='30s';
CREATE TABLE IF NOT EXISTS weave_sunshine_entry_debt_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  original_ledger_id uuid NOT NULL UNIQUE REFERENCES ledger_entries(id),
  reason text NOT NULL CHECK(length(reason) BETWEEN 12 AND 1200),
  evidence_reference text NOT NULL CHECK(length(evidence_reference) BETWEEN 6 AND 240),
  state text NOT NULL DEFAULT 'requested' CHECK(state IN ('requested','issued','declined','claimed','closed')),
  requested_amount numeric(20,6) NOT NULL CHECK(requested_amount>=0),
  approved_amount numeric(20,6) CHECK(approved_amount>=0),
  reviewer_id uuid REFERENCES users(id),
  reviewer_note text,
  issued_at timestamptz,
  claimed_amount numeric(20,6) CHECK(claimed_amount>=0),
  settlement_ledger_id uuid UNIQUE REFERENCES ledger_entries(id),
  attainment_reference uuid,
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(state NOT IN ('issued','claimed','closed') OR
        (reviewer_id IS NOT NULL AND approved_amount IS NOT NULL AND issued_at IS NOT NULL)),
  CHECK(state <> 'claimed' OR (claimed_amount IS NOT NULL AND claimed_amount<=approved_amount
    AND (claimed_amount=0 OR settlement_ledger_id IS NOT NULL) AND attainment_reference IS NOT NULL AND claimed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS sunshine_entry_debt_queue_idx
 ON weave_sunshine_entry_debt_packages(state,created_at,id);
GRANT SELECT,INSERT(user_id,original_ledger_id,reason,evidence_reference,requested_amount),UPDATE(state,approved_amount,reviewer_id,reviewer_note,issued_at,claimed_amount,settlement_ledger_id,attainment_reference,claimed_at,updated_at)
 ON weave_sunshine_entry_debt_packages TO weave_app;
CREATE TABLE IF NOT EXISTS bridger_agentic_purchases (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 paid_flame_coin numeric(20,6) NOT NULL,
 paid_at timestamptz NOT NULL DEFAULT now(),
 receipt_reference uuid NOT NULL DEFAULT gen_random_uuid()
);
ALTER TABLE bridger_agentic_purchases ADD COLUMN IF NOT EXISTS acquisition_source text NOT NULL DEFAULT 'paid';
ALTER TABLE bridger_agentic_purchases ADD COLUMN IF NOT EXISTS sunshine_package_id uuid UNIQUE REFERENCES weave_sunshine_entry_debt_packages(id);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('bridger_agentic_purchases') AND conname='sunshine_attainment_provenance') THEN
   ALTER TABLE bridger_agentic_purchases ADD CONSTRAINT sunshine_attainment_provenance CHECK (
     (sunshine_package_id IS NULL AND acquisition_source <> 'sunshine_returning_staff') OR
     (sunshine_package_id IS NOT NULL AND acquisition_source = 'sunshine_returning_staff' AND paid_flame_coin=0));
 END IF;
END $$;
-- No receipt or cash payment is created for a sponsored permanent entitlement.
GRANT SELECT(user_id,paid_flame_coin,paid_at,receipt_reference,acquisition_source,sunshine_package_id),
 INSERT(user_id,paid_flame_coin,acquisition_source,sunshine_package_id) ON bridger_agentic_purchases TO weave_app;
COMMIT;
