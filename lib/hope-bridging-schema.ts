import { getPool } from '@/lib/db'


/** Production schema is applied by the database owner at release time.
 * The web application checks its own narrow access without issuing DDL.
 */
async function checkInstalledSchema() {
  const {rows} = await getPool().query(`
    SELECT (
      to_regclass('public.hope_bridging_jobs') IS NOT NULL
      AND to_regclass('public.hope_bridging_events') IS NOT NULL
      AND to_regclass('public.hope_bridging_evidence') IS NOT NULL
      AND to_regclass('public.hope_bridging_outreach_idx') IS NOT NULL
      AND to_regclass('public.hope_bridging_credit_ledger_idx') IS NOT NULL
      AND (SELECT count(*) FROM pg_attribute
        WHERE attrelid=to_regclass('public.hope_bridging_jobs') AND NOT attisdropped
        AND attname::text=ANY(ARRAY[
          'mandate_confirmed_at','mandate_confirmed_by','mandate_confirmation_note',
          'credited_amount','credit_rate_ngn','credit_rate_source','credit_ledger_id',
          'source_kind','source_outreach_id'
        ]::text[]))=9
      AND (SELECT count(*) FROM pg_constraint WHERE conrelid=to_regclass('public.hope_bridging_jobs')
        AND convalidated AND conname::text=ANY(ARRAY['hope_bridging_jobs_price_range_check','hope_bridging_jobs_source_check']::text[]))=2
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_jobs'),'SELECT'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_jobs'),'INSERT'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_jobs'),'UPDATE'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_events'),'SELECT'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_events'),'INSERT'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_evidence'),'SELECT'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_evidence'),'INSERT'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_evidence'),'UPDATE'),false)
      AND COALESCE(has_table_privilege(to_regclass('public.hope_bridging_evidence'),'DELETE'),false)
    ) AS ready
  `)
  if (rows[0]?.ready!==true) throw new Error('Hope Bridging database setup is not ready. Apply the owner migrations and scoped runtime grants.')
}

let ready: Promise<void> | null = null
export function ensureHopeBridgingSchema() {
  if (ready) return ready
  if (process.env.NODE_ENV === 'production') {
    ready = checkInstalledSchema().catch(error => { ready = null; throw error })
    return ready
  }
  ready = getPool().query(`-- Fixed NGN jobs run before the existing sale/commission pipeline.
CREATE TABLE IF NOT EXISTS hope_bridging_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform varchar(60) NOT NULL,
  username varchar(160) NOT NULL,
  profile_url text NOT NULL,
  occupation varchar(180) NOT NULL,
  price_ngn integer NOT NULL CHECK (price_ngn IN (1000,5000,10000)),
  published_by uuid NOT NULL REFERENCES users(id),
  stage varchar(24) NOT NULL DEFAULT 'available'
    CHECK (stage IN ('available','bridging','review','mandate','attorney','forensic','confirmed','closed')),
  bridger_id uuid REFERENCES users(id),
  connection_note text,
  review_note text,
  connected_at timestamptz,
  verified_by uuid REFERENCES users(id),
  verified_at timestamptz,
  payment_reference varchar(180) UNIQUE,
  paid_by uuid REFERENCES users(id),
  paid_at timestamptz,
  mandate_id uuid REFERENCES users(id),
  mandate_note text,
  attorney_id uuid REFERENCES users(id),
  attorney_note text,
  buyer_contact varchar(255),
  forensic_id uuid REFERENCES users(id),
  file_number varchar(120) UNIQUE,
  purchase_reference varchar(255) UNIQUE,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (paid_at IS NULL OR (verified_at IS NOT NULL AND payment_reference IS NOT NULL AND paid_by IS NOT NULL)),
  CHECK (stage NOT IN ('mandate','attorney','forensic','confirmed') OR verified_at IS NOT NULL),
  CHECK (stage <> 'confirmed' OR (confirmed_at IS NOT NULL AND file_number IS NOT NULL AND purchase_reference IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS hope_bridging_profile_idx ON hope_bridging_jobs(lower(platform),lower(username));
CREATE INDEX IF NOT EXISTS hope_bridging_queue_idx ON hope_bridging_jobs(stage,updated_at DESC);
CREATE INDEX IF NOT EXISTS hope_bridging_worker_idx ON hope_bridging_jobs(bridger_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS hope_bridging_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES hope_bridging_jobs(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action varchar(32) NOT NULL,
  from_stage varchar(24),
  to_stage varchar(24) NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hope_bridging_events_job_idx ON hope_bridging_events(job_id,created_at);

-- Evidence is private database content, never published as a public media URL.
CREATE TABLE IF NOT EXISTS hope_bridging_evidence (
  job_id uuid PRIMARY KEY REFERENCES hope_bridging_jobs(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES users(id),
  content_type varchar(30) NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
  image_bytes bytea NOT NULL CHECK (octet_length(image_bytes) BETWEEN 16 AND 3145728),
  submitted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS mandate_confirmed_at timestamptz;
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS mandate_confirmed_by uuid REFERENCES users(id);
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS mandate_confirmation_note text;
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS credited_amount numeric(24,8);
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS credit_rate_ngn numeric(24,8);
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS credit_rate_source varchar(20);
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS credit_ledger_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS hope_bridging_credit_ledger_idx ON hope_bridging_jobs(credit_ledger_id) WHERE credit_ledger_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS hope_bridging_forensic_due_idx ON hope_bridging_jobs(mandate_confirmed_at) WHERE paid_at IS NULL;
-- Preserve all historical prices; permit new whole-naira rewards in the range.
ALTER TABLE hope_bridging_jobs DROP CONSTRAINT IF EXISTS hope_bridging_jobs_price_ngn_check;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='hope_bridging_jobs'::regclass AND conname='hope_bridging_jobs_price_range_check') THEN
    ALTER TABLE hope_bridging_jobs ADD CONSTRAINT hope_bridging_jobs_price_range_check CHECK (price_ngn BETWEEN 300 AND 10000);
  END IF;
END $$;
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS source_kind varchar(16) NOT NULL DEFAULT 'profile';
ALTER TABLE hope_bridging_jobs ADD COLUMN IF NOT EXISTS source_outreach_id uuid;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='hope_bridging_jobs'::regclass AND conname='hope_bridging_jobs_source_check') THEN
    ALTER TABLE hope_bridging_jobs ADD CONSTRAINT hope_bridging_jobs_source_check CHECK (
      (source_kind='profile' AND source_outreach_id IS NULL) OR
      (source_kind='number' AND source_outreach_id IS NOT NULL AND price_ngn=300 AND bridger_id IS NOT NULL AND stage<>'available')
    );
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS hope_bridging_outreach_idx ON hope_bridging_jobs(source_outreach_id) WHERE source_outreach_id IS NOT NULL;
`).then(() => {}).catch(error => { ready = null; throw error })
  return ready
}
