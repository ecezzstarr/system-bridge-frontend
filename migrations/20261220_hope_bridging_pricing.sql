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
