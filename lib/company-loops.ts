import { sql } from '@/lib/db'
import { ONE_NIGERIAN_LOOP, COMPANY_LOOP_THREE_STARTS_AT, COMPANY_LOOP_THREE_PURPOSE } from '@/lib/company-loop-two'

// Legacy generated database text, used only as an exact compatibility match.
export const LEGACY_GENERATED_TIME_LABEL = 'West Africa Time'
const legacyGeneratedPurpose = (purpose: string) => purpose.replace('UTC+01:00', LEGACY_GENERATED_TIME_LABEL)
const COMPANY_LOOP_TWO_PURPOSE = 'Company Loop 2 — Country Event: Country Formation, hosted by Rain and Dance, operates December 1, 2026–February 28, 2027 (UTC+01:00).'

export const COMPANY_LOOP_ROLES = ['client', 'agent', 'bridger', 'admin'] as const
export const COMPANY_LOOP_PLAYER_ROLE = 'client' as const
export const COMPANY_LOOP_SUPPORT_ROLES = ['agent', 'bridger', 'admin'] as const
export type CompanyLoopRole = typeof COMPANY_LOOP_ROLES[number]

export function getDb() { return sql }

export async function ensureCompanyLoopsSchema(sql = getDb()) {
  await sql`
    CREATE TABLE IF NOT EXISTS company_loops (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      loop_number integer NOT NULL CHECK (loop_number > 0),
      title varchar(255) NOT NULL,
      purpose text NOT NULL DEFAULT '',
      stage varchar(255) NOT NULL DEFAULT '',
      position text NOT NULL DEFAULT 'all',
      functions text NOT NULL DEFAULT '',
      economics text NOT NULL DEFAULT '',
      responsibilities text NOT NULL DEFAULT '',
      boundaries text NOT NULL DEFAULT '',
      agreement_version varchar(120),
      audience text[] NOT NULL DEFAULT ARRAY['client','agent','bridger','admin']::text[],
      status varchar(40) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
      created_by uuid,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW(),
      published_at timestamptz
    )
  `
  await sql`
    CREATE INDEX IF NOT EXISTS company_loops_status_idx ON company_loops(status)
  `
  await sql`
    CREATE INDEX IF NOT EXISTS company_loops_number_idx ON company_loops(loop_number)
  `

  // Official Company Loop 2 is independent of the preserved Burning River row.
  // Existing Administration-authored Loop 2 records are never overwritten.
  await sql`
    INSERT INTO company_loops (
      loop_number, title, purpose, stage, position, functions,
      responsibilities, boundaries, audience, status, published_at
    )
    SELECT
      2,
      'Country Formation',
      ${COMPANY_LOOP_TWO_PURPOSE},
      'Scheduled',
      'all',
      'Agents operate Stability; Bridgers carry Hope; Clients build and operate their File Folder worlds; Administration organizes and verifies movement.',
      'Each position follows its authorized operating systems, records real work and checks the status of approvals, orders and builds.',
      'The daily scroll explains the current place but does not confirm employment, payments, orders or completed systems.',
      ARRAY['client','agent','bridger','admin']::text[],
      'published',
      NOW()
    WHERE NOT EXISTS (SELECT 1 FROM company_loops WHERE loop_number = 2)
  `

  // Reconcile only the original generated description, never an edited Administration record.
  // Renaming the event preserves its scheduled dates, existing records and authored department scrolls.
  await sql`
    UPDATE company_loops
    SET title = 'Country Formation',
        purpose = CASE
          WHEN purpose IN (
            'Company Loop 2 — Flame Event: One Nigerian operates January 1–11, 2027, with WEAVE taking on a green–white–green national environment.',
            'Company Loop 2 — Flame Event: One Nigerian operates from January 1 through May 1, 2027, with WEAVE taking on a green–white–green national environment.',
            'Company Loop 2 — Country Event: One Nigeria operates January 1–11, 2027, with WEAVE taking on a green–white–green national environment.'
          ) THEN ${COMPANY_LOOP_TWO_PURPOSE}
          ELSE purpose
        END,
        updated_at = NOW()
    WHERE loop_number = 2 AND title IN ('One Nigerian','One Nigeria')
  `

  // Reconcile the previous generated Country Formation schedule only.
  await sql`
    UPDATE company_loops
    SET purpose = ${COMPANY_LOOP_TWO_PURPOSE}, updated_at = NOW()
    WHERE loop_number = 2 AND title = 'Country Formation'
      AND purpose IN (
        'Company Loop 2 — Country Event: Country Formation operates January 1–11, 2027, with WEAVE taking on a green–white–green national environment.',
        ${legacyGeneratedPurpose('Company Loop 2 — Country Event: Country Formation, hosted by Rain and Dance, operates December 1, 2026–January 11, 2027 (UTC+01:00), with WEAVE taking on a green–white–green national environment.')}
      )
  `

  // A previous release stored the same schedule under the old display label.
  // Upgrade only its exact published generated row; preserve authored text.
  await sql`
    UPDATE company_loops
    SET purpose = ${COMPANY_LOOP_TWO_PURPOSE}, updated_at = NOW()
    WHERE loop_number = 2 AND title = 'Country Formation'
      AND status = 'published' AND created_by IS NULL
      AND purpose = ${legacyGeneratedPurpose(COMPANY_LOOP_TWO_PURPOSE)}
  `

  // Company Loop 3 — Self Upliftment — retains its own individual event identity.
  await sql`
    INSERT INTO company_loops (
      loop_number, title, purpose, stage, position, boundaries,
      audience, status, published_at
    )
    SELECT
      3,
      'Self Upliftment',
      ${COMPANY_LOOP_THREE_PURPOSE},
      'Scheduled',
      'all',
      'This individual event has its own meaning and must not inherit the Country Formation scroll or green–white–green theme.',
      ARRAY['client','agent','bridger','admin']::text[],
      'published',
      NOW()
    WHERE NOT EXISTS (SELECT 1 FROM company_loops WHERE loop_number = 3)
  `
  // Rename only known generated titles; do not replace Administration-authored
  // individual-event purposes or agreements with boilerplate.
  await sql`
    UPDATE company_loops
    SET title = 'Self Upliftment',
        purpose = CASE
          WHEN purpose IN (
            ${legacyGeneratedPurpose('Company Loop 3 — Individual Event: From my God will lead me to my God is. Begins January 12, 2027 (UTC+01:00); the event ending and scroll remain to be authored.')},
            ${legacyGeneratedPurpose('Company Loop 3 — Individual Event: Company Loop 3. Begins January 12, 2027 (UTC+01:00); the event ending and scroll remain to be authored.')},
            ''
          ) THEN ${COMPANY_LOOP_THREE_PURPOSE}
          ELSE purpose
        END,
        boundaries = CASE
          WHEN boundaries = 'This individual event has its own meaning and must not inherit the One Nigerian scroll or green–white–green theme.'
          THEN 'This individual event has its own meaning and must not inherit the Country Formation scroll or green–white–green theme.'
          ELSE boundaries
        END,
        updated_at = NOW()
    WHERE loop_number = 3 AND title IN ('Company Loop 3','From my God will lead me to my God is')
      AND status = 'published'
  `

  // Reconcile only the previously generated Loop 3 purpose; preserve authored records.
  await sql`
    UPDATE company_loops
    SET purpose = ${COMPANY_LOOP_THREE_PURPOSE}, updated_at = NOW()
    WHERE loop_number = 3 AND title = 'Self Upliftment'
      AND status = 'published'
      AND purpose IN (
        ${legacyGeneratedPurpose('Company Loop 3 — Individual Event: Self Upliftment. Begins January 12, 2027 (UTC+01:00); the event ending and scroll remain to be authored.')},
        ${legacyGeneratedPurpose('Company Loop 3 — Individual Event: Self Upliftment. Begins March 1, 2027 (UTC+01:00); the event ending and scroll remain to be authored.')}
      )
  `

  // Same filtering for Loop 3's previously generated host and purpose.
  await sql`
    UPDATE company_loops
    SET purpose = ${COMPANY_LOOP_THREE_PURPOSE}, updated_at = NOW()
    WHERE loop_number = 3 AND title = 'Self Upliftment'
      AND status = 'published' AND created_by IS NULL
      AND purpose = ${legacyGeneratedPurpose(COMPANY_LOOP_THREE_PURPOSE)}
  `

  await sql`
    UPDATE company_loops
    SET stage = CASE WHEN NOW() >= ${COMPANY_LOOP_THREE_STARTS_AT}::timestamptz
      THEN 'Movement' ELSE 'Scheduled' END,
      updated_at = NOW()
    WHERE loop_number = 3 AND title = 'Self Upliftment' AND status = 'published'
      AND stage IS DISTINCT FROM CASE WHEN NOW() >= ${COMPANY_LOOP_THREE_STARTS_AT}::timestamptz
        THEN 'Movement' ELSE 'Scheduled' END
  `

  await sql`
    UPDATE company_loops
    SET stage = CASE
      WHEN NOW() > ${ONE_NIGERIAN_LOOP.endsAt}::timestamptz THEN 'Closing'
      WHEN NOW() >= ${ONE_NIGERIAN_LOOP.startsAt}::timestamptz THEN 'Movement'
      ELSE 'Scheduled'
    END, updated_at = NOW()
    WHERE loop_number = 2
      AND title = 'Country Formation'
      AND status = 'published'
      AND stage IS DISTINCT FROM CASE
        WHEN NOW() > ${ONE_NIGERIAN_LOOP.endsAt}::timestamptz THEN 'Closing'
        WHEN NOW() >= ${ONE_NIGERIAN_LOOP.startsAt}::timestamptz THEN 'Movement'
        ELSE 'Scheduled'
      END
  `
}

export function normalizeAudience(value: unknown): string[] {
  if (!Array.isArray(value)) return ['client', 'agent', 'bridger', 'admin']
  const allowed = value.filter((v): v is string =>
    typeof v === 'string' && COMPANY_LOOP_ROLES.includes(v as CompanyLoopRole)
  )
  return allowed.length ? Array.from(new Set(allowed)) : ['client', 'agent', 'bridger', 'admin']
}
