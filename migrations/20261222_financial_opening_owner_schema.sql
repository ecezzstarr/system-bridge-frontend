-- PRIVATE DRAFT. Independently review the exact opening loan audit reconciliation before approved owner installation.
-- No wallet balance, ticket, consent or historical transaction is created or modified.
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='30s';
SET LOCAL search_path=public,pg_temp;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app')
    OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='weave_app' AND
      (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))
    OR has_schema_privilege('weave_app','public','CREATE') THEN
   RAISE EXCEPTION 'Expected restricted weave_app role';
 END IF;
END $$;
LOCK TABLE public.wallets,public.withdrawals,public.deposits,public.transactions,
 public.departmental_codes,public.departmental_audit_log IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE weave_opening_state ON COMMIT DROP AS
SELECT to_regclass('public.ledger_entries') IS NULL AS no_ledger,
       to_regclass('public.withdrawal_requests') IS NULL AS no_withdrawal;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM weave_opening_state WHERE no_ledger<>no_withdrawal) THEN
   RAISE EXCEPTION 'Partially installed financial schema requires independent owner review';
 END IF;
 IF EXISTS(SELECT 1 FROM weave_opening_state WHERE no_ledger) THEN
   IF EXISTS(SELECT 1 FROM public.withdrawals) OR EXISTS(SELECT 1 FROM public.deposits)
      OR EXISTS(SELECT 1 FROM public.transactions) THEN
     RAISE EXCEPTION 'Legacy transaction history requires owner mapping before provisioning';
   END IF;
 END IF;
END $$;
-- Reconcile only the original entry loan already evidenced by the used code,
-- its explicit successful issue audit, exact approved principal and use audit.
-- Missing tickets and loan records are deliberately not reconstructed.
CREATE TEMP TABLE weave_opening_matches ON COMMIT DROP AS
WITH nonzero AS (
 SELECT w.id AS wallet_id,w.user_id,w.balance_trx,w.balance_usdt,w.is_primary,u.role
 FROM public.wallets w JOIN public.users u ON u.id=w.user_id
 WHERE (COALESCE(w.balance_trx,0)<>0 OR COALESCE(w.balance_usdt,0)<>0)
 AND EXISTS(SELECT 1 FROM weave_opening_state WHERE no_ledger)
), matches AS (
 SELECT w.wallet_id,w.user_id,w.balance_trx,c.id AS used_code_id,c.registration_request_id AS original_ticket_ref,
  a.id AS issue_audit_id,z.id AS use_audit_id,a.metadata->>'loanRequestId' AS original_loan_ref,
  a.metadata->>'source' AS approval_source,a.timestamp AS issue_recorded_at,z.timestamp AS use_recorded_at
 FROM nonzero w
 JOIN public.departmental_codes c ON c.used_by=w.user_id AND c.status='USED' AND c.used_at IS NOT NULL
  AND lower(c.department)=w.role AND c.registration_request_id IS NOT NULL
 JOIN public.departmental_audit_log a ON a.code_id=c.id AND a.event='ISSUE_CODE' AND a.result='SUCCESS'
  AND a.metadata->>'source' IN ('administrations_entry_loan','regional_manager_entry_loan')
  AND a.metadata->>'loanRequestId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND a.metadata->>'approverId'=c.issued_by::text AND a.timestamp<=c.used_at
  AND CASE WHEN a.metadata->>'principalSystemSwitch' ~ '^[0-9]+([.][0-9]+)?$'
    THEN ROUND((a.metadata->>'principalSystemSwitch')::numeric,6)=-w.balance_trx ELSE false END
 JOIN public.departmental_audit_log z ON z.code_id=c.id AND z.target_user=w.user_id
  AND z.event='USE_CODE' AND z.result='SUCCESS' AND z.timestamp>=a.timestamp
 WHERE w.balance_trx<0 AND COALESCE(w.balance_usdt,0)=0 AND w.is_primary=true
 AND w.role IN ('agent','bridger')
 AND 1=(SELECT COUNT(*) FROM public.wallets ww WHERE ww.user_id=w.user_id AND ww.is_primary=true)
)
SELECT * FROM matches;
DO $$
DECLARE expected bigint; actual bigint;
BEGIN
 IF EXISTS(SELECT 1 FROM weave_opening_state WHERE no_ledger) THEN
   SELECT COUNT(*) INTO expected FROM public.wallets WHERE COALESCE(balance_trx,0)<>0 OR COALESCE(balance_usdt,0)<>0;
   SELECT COUNT(*) INTO actual FROM weave_opening_matches;
   IF expected<>actual OR EXISTS(SELECT wallet_id FROM weave_opening_matches GROUP BY wallet_id HAVING COUNT(*)<>1)
     OR EXISTS(SELECT issue_audit_id FROM weave_opening_matches GROUP BY issue_audit_id HAVING COUNT(*)<>1)
     OR EXISTS(SELECT use_audit_id FROM weave_opening_matches GROUP BY use_audit_id HAVING COUNT(*)<>1)
     OR EXISTS(SELECT original_loan_ref FROM weave_opening_matches GROUP BY original_loan_ref HAVING COUNT(*)<>1)
     OR EXISTS(SELECT used_code_id FROM weave_opening_matches GROUP BY used_code_id HAVING COUNT(*)<>1) THEN
     RAISE EXCEPTION 'Unmatched, positive, ambiguous or otherwise unreconciled wallet opening balance; no change allowed';
   END IF;
 END IF;
END $$;
ALTER TABLE public.deposits ADD COLUMN IF NOT EXISTS method text,
 ADD COLUMN IF NOT EXISTS currency text, ADD COLUMN IF NOT EXISTS receipt_data text;
CREATE TABLE IF NOT EXISTS public.ledger_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,transaction_id uuid,escrow_id uuid,
 entry_type varchar(50) NOT NULL,amount numeric(20,6) NOT NULL,currency varchar(20) DEFAULT 'TRX',
 balance_before numeric(20,6),balance_after numeric(20,6),description text,
 created_at timestamptz NOT NULL DEFAULT now(),metadata jsonb
);
CREATE INDEX IF NOT EXISTS ledger_entries_user_created_idx ON public.ledger_entries(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS ledger_entries_user_deposit_idx ON public.ledger_entries(user_id,(metadata->>'deposit_id'));
-- Opening record documents existing debt; it does not debit, mint or settle funds.
CREATE UNIQUE INDEX IF NOT EXISTS ledger_entries_opening_entry_loan_source_idx
 ON public.ledger_entries((metadata->>'issue_audit_id')) WHERE metadata->>'source'='opening_entry_loan_reconciliation';
CREATE UNIQUE INDEX IF NOT EXISTS ledger_entries_registration_entry_loan_code_idx
 ON public.ledger_entries((metadata->>'used_code_id')) WHERE metadata->>'source'='registration_entry_loan';
INSERT INTO public.ledger_entries(user_id,entry_type,amount,currency,balance_before,balance_after,description,metadata)
SELECT user_id,'debit',-balance_trx,'TRX',NULL,balance_trx,
 'Opening reconciliation: previously recorded entry-loan debt (no new deduction)',
 jsonb_build_object('source','opening_entry_loan_reconciliation','issue_audit_id',issue_audit_id,
  'use_audit_id',use_audit_id,'used_code_id',used_code_id,'original_ticket_reference',original_ticket_ref,
  'original_loan_audit_reference',original_loan_ref,'approval_source',approval_source,
  'original_issue_recorded_at',issue_recorded_at,'original_use_recorded_at',use_recorded_at,'wallet_changed',false)
FROM weave_opening_matches;
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,
 amount_trx numeric(20,6) NOT NULL CHECK(amount_trx>0),wallet_address text NOT NULL,
 status text NOT NULL DEFAULT 'pending',tx_hash text,admin_note text,method text NOT NULL DEFAULT 'tron',
 payout_details text,amount_ngn numeric(20,2),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS withdrawal_requests_user_created_idx ON public.withdrawal_requests(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS withdrawal_requests_user_status_idx ON public.withdrawal_requests(user_id,status);
-- Exact deposit fields needed by current checkout, history, owned deposit
-- decisions. Existing d.* selects are still subject to further privilege review.
GRANT SELECT(id,user_id,amount_usd,amount_trx,status,flw_reference,flw_transaction_id,created_at,updated_at,verifier_id,verified_at,method,currency,receipt_data),
 INSERT(id,user_id,amount_usd,amount_trx,status,method,currency,receipt_data,created_at,updated_at),
 UPDATE(status,verified_at,verifier_id,updated_at)
 ON public.deposits TO weave_app;
GRANT SELECT,INSERT ON public.ledger_entries TO weave_app;
GRANT SELECT,INSERT ON public.withdrawal_requests TO weave_app;
GRANT UPDATE(status,admin_note,updated_at) ON public.withdrawal_requests TO weave_app;
-- Do not grant SELECT * on wallets: it would expose private_key.
-- Pair this privilege tightening with the reviewed source-wide explicit wallet projections.
REVOKE SELECT ON public.wallets FROM weave_app;
REVOKE SELECT(private_key) ON public.wallets FROM weave_app;
GRANT SELECT(id,user_id,tron_address,balance_trx,balance_usdt,is_primary,created_at,updated_at,is_eight_engine_controlled,play_balance),
 UPDATE(balance_trx,balance_usdt,updated_at) ON public.wallets TO weave_app;
DO $$ BEGIN
 IF has_column_privilege('weave_app','public.wallets','private_key','SELECT') THEN
   RAISE EXCEPTION 'Unexpected remaining wallet private-key read privilege';
 END IF;
END $$;
COMMIT;
