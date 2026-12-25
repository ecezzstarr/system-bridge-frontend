-- Run as the approved schema owner on the verified runtime search path.
-- No customer rows or previous entitlements are modified.
CREATE TABLE IF NOT EXISTS client_hosted_websites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  file_number varchar(120) NOT NULL,
  public_slug varchar(64) NOT NULL UNIQUE CHECK (public_slug ~ '^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$'),
  draft_content jsonb NOT NULL CHECK (jsonb_typeof(draft_content)='object'),
  published_content jsonb CHECK (published_content IS NULL OR jsonb_typeof(published_content)='object'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
  members_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  UNIQUE (client_id,file_number),
  CHECK ((published_content IS NULL)=(published_at IS NULL))
);
-- On the Weave-owned restricted-role host, apply the following grant explicitly
-- against the exact relation in the resolved runtime schema after rehearsal:
-- GRANT SELECT,INSERT,UPDATE ON <runtime_schema>.client_hosted_websites TO weave_app;
-- No runtime CREATE, DELETE, ownership, wildcard grants, or external hosting secrets.

-- Tenant memberships are NOT Weave Client accounts or balances.
CREATE TABLE IF NOT EXISTS client_website_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id uuid NOT NULL REFERENCES client_hosted_websites(id),
  email varchar(254) NOT NULL,
  display_name varchar(100) NOT NULL,
  password_digest varchar(200) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(website_id,email)
);
CREATE TABLE IF NOT EXISTS client_website_member_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id uuid NOT NULL REFERENCES client_hosted_websites(id),
  member_id uuid NOT NULL REFERENCES client_website_members(id),
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS client_website_auth_limits (
  website_id uuid PRIMARY KEY REFERENCES client_hosted_websites(id),
  window_start timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 1 CHECK(attempts>0)
);
-- Install on the same resolved schema after actual restricted-role rehearsal.
-- GRANT SELECT,INSERT ON <runtime_schema>.client_website_members TO weave_app;
-- GRANT SELECT,INSERT,UPDATE ON <runtime_schema>.client_website_member_sessions TO weave_app;
-- GRANT SELECT,INSERT,UPDATE ON <runtime_schema>.client_website_auth_limits TO weave_app;
