-- Run under the database owner before deploying the new runtime.
-- Keep the application role restricted to its existing data privileges.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.departmental_codes ADD COLUMN IF NOT EXISTS registration_request_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS idx_departmental_codes_registration_request
  ON public.departmental_codes(registration_request_id)
  WHERE registration_request_id IS NOT NULL;
ALTER TABLE IF EXISTS public.weave_paystack_integration
  ADD COLUMN IF NOT EXISTS webhook_signing_secret_ciphertext text;
COMMIT;
