-- Owner-managed, additive native Flame and File Folder planning schema.
-- Run only on a verified owner-restored isolated database before release.
-- This migration never seeds allowance units, financial records, or business data.
-- It does NOT provision the unrelated wallet, ledger, Legion, or training schemas.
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

-- app/api/personal-flame/route.ts
CREATE TABLE IF NOT EXISTS weave_personal_flame_turns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    instruction text NOT NULL, response text NOT NULL,
    mode text NOT NULL CHECK(mode IN ('native','model')), created_at timestamptz NOT NULL DEFAULT NOW()
  );

-- app/api/personal-flame/route.ts
ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS movement jsonb;

-- app/api/personal-flame/route.ts
ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS conversation_only boolean NOT NULL DEFAULT false;

-- app/api/personal-flame/route.ts
ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS private_work boolean NOT NULL DEFAULT false;

-- app/api/personal-flame/route.ts
ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS department_work_role text;

-- app/api/personal-flame/route.ts
CREATE TABLE IF NOT EXISTS weave_echo_department_requests(
    id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_role text NOT NULL,fingerprint text NOT NULL,finished boolean NOT NULL DEFAULT false
  );

-- app/api/personal-flame/route.ts
CREATE INDEX IF NOT EXISTS weave_personal_flame_turns_user_time ON weave_personal_flame_turns(user_id,created_at DESC);

-- app/api/personal-flame/route.ts
CREATE TABLE IF NOT EXISTS weave_personal_flame_usage (
    user_id uuid NOT NULL, usage_day date NOT NULL, requests integer NOT NULL DEFAULT 0,
    PRIMARY KEY(user_id,usage_day)
  );

-- lib/echo-work-operations.ts
CREATE TABLE IF NOT EXISTS weave_echo_work_operations(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operation text NOT NULL, instruction text NOT NULL, payload jsonb NOT NULL,
    units integer NOT NULL CHECK(units>=0),
    expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
    receipt jsonb
  );

-- lib/echo-work-operations.ts
ALTER TABLE weave_echo_work_operations
      ADD COLUMN IF NOT EXISTS personal_reflection text NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS reflection_version integer NOT NULL DEFAULT 0;

-- lib/echo-work-operations.ts
CREATE INDEX IF NOT EXISTS weave_echo_work_receipts_by_owner
      ON weave_echo_work_operations(user_id,operation,expires_at DESC) WHERE receipt IS NOT NULL;

-- lib/echo-work-operations.ts
CREATE INDEX IF NOT EXISTS weave_echo_work_pending_by_owner
      ON weave_echo_work_operations(user_id,expires_at) WHERE receipt IS NULL;

-- app/api/eight/dev/route.ts
CREATE TABLE IF NOT EXISTS eight_conversations (
      user_id uuid NOT NULL, role text NOT NULL, content text NOT NULL,
      code_blocks jsonb, created_at timestamptz NOT NULL DEFAULT NOW()
    );

-- app/api/eight/dev/route.ts
CREATE INDEX IF NOT EXISTS eight_conversations_owner_time
      ON eight_conversations(user_id,created_at DESC);

-- app/api/flame/river-board/route.ts
CREATE TABLE IF NOT EXISTS weave_river_board_turns (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   message text NOT NULL, response text NOT NULL, created_at timestamptz NOT NULL DEFAULT NOW()
  );

-- app/api/flame/river-board/route.ts
CREATE INDEX IF NOT EXISTS weave_river_board_turns_owner ON weave_river_board_turns(user_id,created_at DESC,id DESC);

-- lib/flame-usage.ts
CREATE TABLE IF NOT EXISTS weave_flame_usage_accounts(user_id uuid PRIMARY KEY REFERENCES users(id), units bigint NOT NULL DEFAULT 0 CHECK(units>=0), updated_at timestamptz NOT NULL DEFAULT now());

-- lib/flame-usage.ts
CREATE TABLE IF NOT EXISTS weave_flame_usage_movements(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),kind text NOT NULL,units integer NOT NULL,status text NOT NULL CHECK(status IN ('reserved','used','released')),created_at timestamptz NOT NULL DEFAULT now(),completed_at timestamptz);

-- lib/flame-usage.ts
CREATE TABLE IF NOT EXISTS weave_flame_usage_purchases(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),request_id uuid NOT NULL,units integer NOT NULL,usd_cents integer NOT NULL,usd_per_trx numeric NOT NULL,amount_trx numeric NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,request_id));

-- lib/flame-usage.ts
ALTER TABLE weave_flame_usage_purchases ADD COLUMN IF NOT EXISTS plan_id text;

-- app/api/client/generated-formations/route.ts
CREATE TABLE IF NOT EXISTS client_generated_formations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 client_id uuid NOT NULL REFERENCES users(id),
 file_number varchar(120) NOT NULL,
 specification jsonb NOT NULL,
 status varchar(24) NOT NULL DEFAULT 'conceptual',
 created_at timestamptz NOT NULL DEFAULT NOW(),
 updated_at timestamptz NOT NULL DEFAULT NOW()
 );
GRANT SELECT (id,user_id,instruction,response,mode,movement,conversation_only,private_work,department_work_role,created_at) ON TABLE public.weave_personal_flame_turns TO weave_app;
GRANT INSERT (id,user_id,instruction,response,mode,movement,conversation_only,private_work,department_work_role) ON TABLE public.weave_personal_flame_turns TO weave_app;
GRANT DELETE ON TABLE public.weave_personal_flame_turns TO weave_app;
GRANT SELECT (id,user_id,department_role,fingerprint,finished) ON TABLE public.weave_echo_department_requests TO weave_app;
GRANT INSERT (id,user_id,department_role,fingerprint) ON TABLE public.weave_echo_department_requests TO weave_app;
GRANT UPDATE (finished) ON TABLE public.weave_echo_department_requests TO weave_app;
GRANT SELECT (user_id,usage_day,requests) ON TABLE public.weave_personal_flame_usage TO weave_app;
GRANT INSERT (user_id,usage_day,requests) ON TABLE public.weave_personal_flame_usage TO weave_app;
GRANT UPDATE (requests) ON TABLE public.weave_personal_flame_usage TO weave_app;
GRANT SELECT (id,user_id,operation,instruction,payload,units,expires_at,receipt,personal_reflection,reflection_version) ON TABLE public.weave_echo_work_operations TO weave_app;
GRANT INSERT (user_id,operation,instruction,payload,units) ON TABLE public.weave_echo_work_operations TO weave_app;
GRANT UPDATE (receipt,personal_reflection,reflection_version) ON TABLE public.weave_echo_work_operations TO weave_app;
GRANT DELETE ON TABLE public.weave_echo_work_operations TO weave_app;
GRANT SELECT (user_id,units,updated_at) ON TABLE public.weave_flame_usage_accounts TO weave_app;
GRANT INSERT (user_id,units) ON TABLE public.weave_flame_usage_accounts TO weave_app;
GRANT UPDATE (units,updated_at) ON TABLE public.weave_flame_usage_accounts TO weave_app;
GRANT SELECT (id,user_id,kind,units,status,created_at,completed_at) ON TABLE public.weave_flame_usage_movements TO weave_app;
GRANT INSERT (id,user_id,kind,units,status) ON TABLE public.weave_flame_usage_movements TO weave_app;
GRANT UPDATE (status,completed_at) ON TABLE public.weave_flame_usage_movements TO weave_app;
GRANT SELECT (id,user_id,request_id,units,usd_cents,usd_per_trx,amount_trx,plan_id,created_at) ON TABLE public.weave_flame_usage_purchases TO weave_app;
GRANT INSERT (id,user_id,request_id,units,usd_cents,usd_per_trx,amount_trx,plan_id) ON TABLE public.weave_flame_usage_purchases TO weave_app;
GRANT SELECT (user_id,role,content,code_blocks,created_at) ON TABLE public.eight_conversations TO weave_app;
GRANT INSERT (user_id,role,content,code_blocks) ON TABLE public.eight_conversations TO weave_app;
GRANT SELECT (id,user_id,message,response,created_at) ON TABLE public.weave_river_board_turns TO weave_app;
GRANT INSERT (user_id,message,response) ON TABLE public.weave_river_board_turns TO weave_app;
GRANT SELECT (id,client_id,file_number,specification,status,created_at) ON TABLE public.client_generated_formations TO weave_app;
GRANT INSERT (client_id,file_number,specification) ON TABLE public.client_generated_formations TO weave_app;
-- Only the folder lookup used by the authenticated trial route.
GRANT SELECT (client_id,file_number,status) ON TABLE public.client_file_folders TO weave_app;
COMMIT;
