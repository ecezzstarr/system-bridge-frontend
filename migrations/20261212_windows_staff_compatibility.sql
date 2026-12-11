-- Database-owner migration. Preserve existing records and table ownership.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS gender varchar(12),
  ADD COLUMN IF NOT EXISTS referred_by_bridger_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS content text,
  ADD COLUMN IF NOT EXISTS from_user_id uuid,
  ADD COLUMN IF NOT EXISTS from_user_name text,
  ADD COLUMN IF NOT EXISTS link text,
  ADD COLUMN IF NOT EXISTS is_read boolean;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.notifications'::regclass AND attname='message' AND NOT attisdropped) THEN
    EXECUTE 'UPDATE public.notifications SET content=message WHERE content IS NULL AND message IS NOT NULL';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.notifications'::regclass AND attname='read' AND NOT attisdropped) THEN
    EXECUTE 'UPDATE public.notifications SET is_read=COALESCE(read,false) WHERE is_read IS NULL';
  END IF;
END $$;
UPDATE public.notifications SET is_read=false WHERE is_read IS NULL;
ALTER TABLE public.notifications ALTER COLUMN is_read SET DEFAULT false;

CREATE TABLE IF NOT EXISTS public.agent_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id),
  agent_type varchar(50) DEFAULT 'standard', status varchar(50) DEFAULT 'active',
  rating numeric(3,2) DEFAULT 5.0, total_earnings numeric(20,6) DEFAULT 0,
  matches_completed integer DEFAULT 0, commission_rate numeric(5,4) DEFAULT 0.05,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.bridger_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id),
  commission_rate numeric(5,4) DEFAULT 0.1, status varchar(50) DEFAULT 'active',
  referrals integer DEFAULT 0, total_earnings numeric(20,6) DEFAULT 0,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.bridger_profiles
  ADD COLUMN IF NOT EXISTS referral_earnings numeric(20,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bridger_referral_count integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS public.terms_acceptance_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id),
  role text NOT NULL, terms_version integer NOT NULL,
  full_name_confirmed text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);

-- Do not let the web runtime mint a privileged account even if a caller
-- bypasses the application-level role check. Owner-managed accounts are unchanged.
CREATE OR REPLACE FUNCTION public.guard_weave_runtime_signup_role()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF current_user = 'weave_app' AND COALESCE(NEW.role, '') NOT IN ('agent','bridger','client') THEN
    RAISE EXCEPTION 'This runtime cannot provision a privileged account' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER guard_weave_runtime_signup_role
  BEFORE INSERT ON public.users FOR EACH ROW EXECUTE FUNCTION public.guard_weave_runtime_signup_role();

-- No blanket grants: match the existing split-owner Windows runtime only.
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
   GRANT SELECT, INSERT(code,department,issued_by,expires_at,status,registration_request_id),
     UPDATE(status,used_by,used_at,updated_at) ON public.departmental_codes TO weave_app;
   GRANT INSERT ON public.departmental_audit_log TO weave_app;
   GRANT INSERT(id,email,username,name,gender,password_hash,role,departmental_code,referral_code,referred_by,referred_by_bridger_id,assigned_agent_id,created_at,updated_at),
     UPDATE(terms_accepted_at), REFERENCES(id) ON public.users TO weave_app;
   GRANT INSERT(id,user_id,balance_trx,balance_usdt,is_primary,is_eight_engine_controlled,created_at,updated_at)
     ON public.wallets TO weave_app;
   GRANT SELECT, INSERT(id,user_id,agent_type,status,rating,total_earnings,matches_completed,commission_rate,created_at,updated_at)
     ON public.agent_profiles TO weave_app;
   GRANT SELECT, INSERT(id,user_id,status,referrals,total_earnings,commission_rate,created_at,updated_at),
     UPDATE(bridger_referral_count,updated_at) ON public.bridger_profiles TO weave_app;
   GRANT INSERT(user_id,role,terms_version,full_name_confirmed) ON public.terms_acceptance_log TO weave_app;
   GRANT SELECT, INSERT(user_id,type,title,content,from_user_id,from_user_name,link), UPDATE(is_read)
     ON public.notifications TO weave_app;
   GRANT SELECT,INSERT,UPDATE ON public.weave_paystack_integration TO weave_app;
 END IF;
END $$;

COMMIT;
