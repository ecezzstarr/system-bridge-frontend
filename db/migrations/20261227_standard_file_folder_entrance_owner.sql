-- Owner-managed targeted compatibility repair for the existing Windows database.
-- Apply only after verifying exact database/schema, protected recovery and clone rehearsal.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $guard$
BEGIN
  IF to_regclass('public.client_vault_withdrawals') IS NULL
     OR to_regclass('public.client_folder_upgrades') IS NULL
     OR to_regclass('public.file_folder_global_releases') IS NULL
     OR to_regnamespace('weave_runtime') IS NULL
     OR to_regrole('weave_app') IS NULL THEN
    RAISE EXCEPTION 'Expected Weave owner-managed relations or runtime identity absent';
  END IF;
  IF to_regclass('weave_runtime.client_vault_withdrawals') IS NOT NULL
     OR to_regclass('weave_runtime.client_folder_upgrades') IS NOT NULL
     OR to_regclass('weave_runtime.file_folder_global_releases') IS NOT NULL
     OR to_regclass('weave_runtime.client_international_payment_profiles') IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected shadow workspace relation; reconcile explicitly before repair';
  END IF;
END $guard$;
-- Existing historical dates remain untouched. For old rows use requested_at
-- in the application; only newly inserted rows receive the new default.
ALTER TABLE public.client_vault_withdrawals
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS sent_by uuid,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS settlement_reference varchar(255),
  ADD COLUMN IF NOT EXISTS settlement_note text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE public.client_vault_withdrawals ALTER COLUMN created_at SET DEFAULT now();
GRANT SELECT (id,client_id,amount,currency,destination,status,requested_at,created_at)
  ON public.client_vault_withdrawals TO weave_app;
GRANT SELECT (id,client_id,file_number,tier,status,loan_principal_usdt,loan_agreed_at,loan_funded_at,repayment_verified_usdt,construction_note)
  ON public.client_folder_upgrades TO weave_app;
GRANT SELECT (id,version,config,published_at,state)
  ON public.file_folder_global_releases TO weave_app;
CREATE TABLE IF NOT EXISTS public.client_international_payment_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid UNIQUE NOT NULL,
  provider varchar(40) NOT NULL DEFAULT 'wise',
  enabled boolean NOT NULL DEFAULT false,
  account_name varchar(255),
  receiving_identifier varchar(255),
  payment_link text,
  supported_currencies varchar(255) NOT NULL DEFAULT 'USD,EUR,GBP',
  service_fee_percent numeric(5,2) NOT NULL DEFAULT 15,
  instructions text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
GRANT SELECT (id,client_id,provider,enabled,account_name,receiving_identifier,payment_link,supported_currencies,service_fee_percent,instructions,created_at,updated_at),
  INSERT (client_id), UPDATE (updated_at)
  ON public.client_international_payment_profiles TO weave_app;
COMMIT;
