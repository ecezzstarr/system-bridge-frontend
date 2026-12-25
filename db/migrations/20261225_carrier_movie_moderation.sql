-- Owner-applied additive migration in the reviewed WEAVE application schema.
-- Never run from public routes. Apply only after the restricted-role rehearsal.
CREATE TABLE IF NOT EXISTS carrier_movie_posts (
 id uuid PRIMARY KEY,
 media_key text NOT NULL UNIQUE,
 source_url text NOT NULL,
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
 creator text NOT NULL CHECK (char_length(creator) BETWEEN 1 AND 100),
 description text NOT NULL DEFAULT '' CHECK (char_length(description)<=600),
 category text NOT NULL CHECK (category IN ('comedy','movies','edits','social','other')),
 attribution_confirmed boolean NOT NULL CHECK (attribution_confirmed),
 submitted_by uuid NOT NULL,
 submitted_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','published','rejected','removed')),
 reviewed_by uuid,
 reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS carrier_movie_posts_state_time_idx ON carrier_movie_posts(state,reviewed_at DESC);
CREATE TABLE IF NOT EXISTS carrier_movie_comments (
 id uuid PRIMARY KEY,
 post_id uuid NOT NULL REFERENCES carrier_movie_posts(id),
 author_id uuid NOT NULL,
 guest boolean NOT NULL DEFAULT false,
 public_name text NOT NULL CHECK (char_length(public_name) BETWEEN 1 AND 64),
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','published','rejected','removed')),
 reviewed_by uuid,
 reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS carrier_movie_comments_public_idx ON carrier_movie_comments(post_id,state,created_at DESC);
CREATE INDEX IF NOT EXISTS carrier_movie_comments_author_idx ON carrier_movie_comments(author_id,created_at DESC);

-- Idempotent for a previously rehearsed candidate schema.
ALTER TABLE carrier_movie_comments ADD COLUMN IF NOT EXISTS guest boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS carrier_movie_comments_guest_time_idx ON carrier_movie_comments(created_at DESC) WHERE guest=true;
