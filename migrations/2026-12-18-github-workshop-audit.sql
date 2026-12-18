-- Run as the database owner. The restricted Windows app never creates shared schema objects.
CREATE TABLE IF NOT EXISTS public.weave_code_workshop_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL REFERENCES public.users(id),
 event varchar(36) NOT NULL CHECK(event IN ('branch_created','file_saved','pull_request_opened')),
 branch varchar(160) NOT NULL, file_path varchar(220), commit_sha varchar(40),
 pull_request integer, message varchar(500), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS weave_code_workshop_events_recent
 ON public.weave_code_workshop_events(actor_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.weave_code_workshop_conversations (
 actor_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 0, turns jsonb NOT NULL DEFAULT '[]'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.weave_git_promotions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pr_number integer NOT NULL, head_sha varchar(40) NOT NULL, result_sha varchar(40),
 requested_by uuid NOT NULL REFERENCES public.users(id),
 status varchar(24) NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','merged','refused')),
 note varchar(500), created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS weave_git_promotions_recent ON public.weave_git_promotions(created_at DESC);
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='weave_app') THEN
  GRANT SELECT, INSERT ON public.weave_code_workshop_events TO weave_app;
  GRANT SELECT, INSERT, UPDATE ON public.weave_code_workshop_conversations, public.weave_git_promotions TO weave_app;
 END IF;
END $$;
