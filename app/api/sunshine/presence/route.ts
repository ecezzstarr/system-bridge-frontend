import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { sql } from '@/lib/db'
import { caseText, presenceId, presenceKinds, presenceRoles, type PresenceKind } from '@/lib/sunshine-presence'

export const dynamic = 'force-dynamic'
const json = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization, Cookie' } })
let ready: Promise<void> | undefined
function schema() {
  return ready ??= initialize().catch(error => { ready = undefined; throw error })
}
async function initialize() {
  await sql`CREATE TABLE IF NOT EXISTS weave_sunshine_presence_cases (
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    kind text NOT NULL CHECK(kind IN ('education','accommodation','livelihood','regional_work','other')),
    summary text NOT NULL CHECK(length(summary) BETWEEN 12 AND 1200),
    state text NOT NULL DEFAULT 'private' CHECK(state IN ('private','submitted','reviewing','answered','withdrawn')),
    shared_at timestamptz, review_note text, reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
    private_reflection text, revision integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(owner_id,id), UNIQUE(id)
  )`
  await sql`CREATE INDEX IF NOT EXISTS sunshine_presence_work_queue
    ON weave_sunshine_presence_cases(updated_at,id) WHERE state IN ('submitted','reviewing')`
}
function eligible(role: string) {
  return (presenceRoles as readonly string[]).includes(role)
}
export async function GET(request: NextRequest) {
  const user = await getAuthUser(request)
  if (!user) return json({error:'Sign in to open Sunshine support.'},401)
  if (!eligible(user.role)) return json({error:'This position cannot use Sunshine support.'},403)
  const reviewer = request.nextUrl.searchParams.get('view') === 'queue'
  if (reviewer && user.role !== 'admin') return json({error:'Administrations only.'},403)
  try {
    await schema()
    // Explicit projections keep reflection and the chat out of the review queue.
    const cases = reviewer
      ? await sql`SELECT id,kind,summary,
          CASE WHEN state='reviewing' AND reviewed_by IS DISTINCT FROM ${user.id}::uuid THEN 'submitted' ELSE state END AS state,
          review_note,revision,updated_at
          FROM weave_sunshine_presence_cases c WHERE shared_at IS NOT NULL AND state IN ('submitted','reviewing')
          AND owner_id<>${user.id}::uuid
          AND (reviewed_by=${user.id}::uuid OR NOT EXISTS(
            SELECT 1 FROM users u WHERE u.id=c.reviewed_by AND u.role='admin' AND u.is_active=true))
          ORDER BY shared_at,id LIMIT 50`
      : await sql`SELECT id,kind,summary,state,review_note,private_reflection,revision,updated_at
          FROM weave_sunshine_presence_cases WHERE owner_id=${user.id}::uuid ORDER BY updated_at DESC,id LIMIT 30`
    return json({cases})
  } catch { return json({error:'Sunshine cases are temporarily unavailable.'},503) }
}

export async function POST(request: NextRequest) {
  const user = await getAuthUser(request)
  if (!user) return json({error:'Sign in to open Sunshine support.'},401)
  if (!eligible(user.role)) return json({error:'This position cannot use Sunshine support.'},403)
  const body = await request.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !presenceId.test(body.id)) return json({error:'A valid case reference is required.'},422)
  const id = body.id as string
  const action = body.action
  if (!['create','share','withdraw','reflect','start_review','answer'].includes(action)) return json({error:'Choose a Sunshine case action.'},422)
  const reviewing = action === 'start_review' || action === 'answer'
  if (reviewing && user.role !== 'admin') return json({error:'Administrations only.'},403)
  const revision: number = body.revision
  if (action !== 'create' && (!Number.isInteger(revision) || revision < 0 || revision >= 2147483647))
    return json({error:'Reload the case before trying again.'},422)
  try {
    await schema()
    if (action === 'create') {
      const kind = body.kind as PresenceKind
      const summary = caseText(body.summary,12,1200)
      if (!presenceKinds.includes(kind) || !summary) return json({error:'Choose a category and write a summary of 12–1,200 characters.'},422)
      const rows = await sql`INSERT INTO weave_sunshine_presence_cases(owner_id,id,kind,summary)
        VALUES(${user.id}::uuid,${id}::uuid,${kind},${summary}) ON CONFLICT DO NOTHING RETURNING id`
      if (!rows.length) {
        const existing = await sql`SELECT id FROM weave_sunshine_presence_cases
          WHERE owner_id=${user.id}::uuid AND id=${id}::uuid AND kind=${kind} AND summary=${summary}`
        if (!existing.length) return json({error:'Case reference changed. Reload before trying again.'},409)
      }
      return json({id},rows.length ? 201 : 200)
    }
    if (action === 'share') {
      if (body.shareWithAdministrations !== true) return json({error:'Confirm that Administrations can see the selected summary and category.'},422)
      // Updating this row is the durable handoff; the queue reads this same source.
      const rows = await sql`UPDATE weave_sunshine_presence_cases SET state='submitted',shared_at=now(),
        revision=revision+1,updated_at=now() WHERE owner_id=${user.id}::uuid AND id=${id}::uuid
        AND revision=${revision} AND state='private' RETURNING id`
      if (rows.length) return json({id})
    } else if (action === 'withdraw') {
      const rows = await sql`UPDATE weave_sunshine_presence_cases SET state='withdrawn',shared_at=NULL,
        revision=revision+1,updated_at=now() WHERE owner_id=${user.id}::uuid AND id=${id}::uuid
        AND revision=${revision} AND state IN ('private','submitted','reviewing','answered') RETURNING id`
      if (rows.length) return json({id})
    } else if (action === 'reflect') {
      const reflection = caseText(body.reflection,0,1200)
      if (reflection === null) return json({error:'Use up to 1,200 characters for your private reflection.'},422)
      const rows = await sql`UPDATE weave_sunshine_presence_cases SET private_reflection=${reflection || null},
        revision=revision+1,updated_at=now() WHERE owner_id=${user.id}::uuid AND id=${id}::uuid
        AND revision=${revision} RETURNING id`
      if (rows.length) return json({id})
    } else if (reviewing) {
      const note = action === 'answer' ? caseText(body.note,12,1200) : null
      if (action === 'answer' && !note) return json({error:'Write a next step of 12–1,200 characters.'},422)
      const to = action === 'answer' ? 'answered' : 'reviewing'
      const rows = await sql`UPDATE weave_sunshine_presence_cases c SET state=${to},
        review_note=${note},reviewed_by=${user.id}::uuid,revision=revision+1,updated_at=now()
        WHERE id=${id}::uuid AND owner_id<>${user.id}::uuid AND shared_at IS NOT NULL AND revision=${revision}
        AND ((${action}='answer' AND state='reviewing' AND reviewed_by=${user.id}::uuid)
          OR (${action}='start_review' AND state IN ('submitted','reviewing') AND NOT EXISTS(
            SELECT 1 FROM users u WHERE u.id=c.reviewed_by AND u.role='admin' AND u.is_active=true))) RETURNING id`
      if (rows.length) return json({id})
    }
    return json({error:'That action was not applied. Reload to see the current case.'},409)
  } catch { return json({error:'Sunshine could not verify the change. Reload the case before retrying.'},503) }
}
