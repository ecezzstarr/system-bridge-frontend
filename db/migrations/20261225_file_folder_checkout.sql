-- OWNER ONLY: rehearse on restored copy; no application role DDL privileges.
-- Existing purchases and their status/payment reference are preserved.
-- Caller MUST SET LOCAL search_path to the verified existing ledger schema
-- (weave_runtime on the Dec 25 Windows installation; public for clean fixtures).
-- Do not run in a different schema or create a second ledger.
CREATE TABLE IF NOT EXISTS file_folder_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_number varchar(120),client_id uuid,buyer_name varchar(255),buyer_email varchar(255),buyer_phone varchar(80),
  amount_trx numeric(30,8) NOT NULL,file_folder_tier varchar(20),
  payment_method varchar(40) NOT NULL,payment_reference varchar(255) NOT NULL,
  status varchar(40) NOT NULL DEFAULT 'pending_admin_confirmation',
  created_at timestamptz NOT NULL DEFAULT now(),confirmed_at timestamptz,confirmed_by uuid
);
ALTER TABLE file_folder_purchases ALTER COLUMN file_number DROP NOT NULL;
ALTER TABLE file_folder_purchases
  ADD COLUMN IF NOT EXISTS client_id uuid,
  ADD COLUMN IF NOT EXISTS buyer_name varchar(255),
  ADD COLUMN IF NOT EXISTS buyer_email varchar(255),
  ADD COLUMN IF NOT EXISTS buyer_phone varchar(80),
  ADD COLUMN IF NOT EXISTS file_folder_tier varchar(20),
  ADD COLUMN IF NOT EXISTS confirmed_by uuid,
  ADD COLUMN IF NOT EXISTS bridge_code varchar(32),
  ADD COLUMN IF NOT EXISTS provider_key varchar(120),
  ADD COLUMN IF NOT EXISTS provider_name varchar(255),
  ADD COLUMN IF NOT EXISTS flame_name varchar(120),
  ADD COLUMN IF NOT EXISTS flame_external_id varchar(255),
  ADD COLUMN IF NOT EXISTS bridger_id uuid,
  ADD COLUMN IF NOT EXISTS movement_code varchar(40),
  ADD COLUMN IF NOT EXISTS amount_ngn numeric(18,2),
  ADD COLUMN IF NOT EXISTS payment_verified_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS idx_file_folder_purchases_payment_reference ON file_folder_purchases(payment_reference);
CREATE INDEX IF NOT EXISTS idx_file_folder_purchases_file_number ON file_folder_purchases(file_number);
CREATE TABLE IF NOT EXISTS public_file_folder_purchase_access (
  purchase_id uuid PRIMARY KEY, token_hash varchar(64) NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_public_file_folder_purchase_access_token ON public_file_folder_purchase_access(token_hash);
-- No grants or financial mutations are made here. Verify actual installed app role
-- has only the required DML privileges in a rehearsal prior to release.
