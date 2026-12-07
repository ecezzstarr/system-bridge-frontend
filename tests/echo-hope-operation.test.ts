import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { Client, type PoolClient } from 'pg'
import { echoHopeOperationIntent } from '../lib/echo-hope-operation'
import { createHopeDistributionDraft } from '../lib/weave-distribution'

const eligible = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const notBridger = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const legion = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const inactive = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const operation = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const other = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const title = 'Meet Weave'
const body = "Bridgers connect customers with the company.\nAgents help deliver."
const draft = { userId: eligible, operationId: operation, title, body }

test('accepts only an explicit draft operation and retains the text that will be reviewed', () => {
  assert.deepEqual(echoHopeOperationIntent('Save a Hope social draft titled “Meet Weave”: '+body), { title, body })
  assert.deepEqual(echoHopeOperationIntent('Create a social post draft titled Meet Weave: Example sentence.'), { title, body: 'Example sentence.' })
  for (const instruction of [
    'Send this draft to my prospects', 'Publish the post now', 'Save a private note titled Meet Weave: Example',
    'Save a Hope social draft titled : Example', 'Save a Hope social draft titled Meet Weave: ',
    'Save a Hope social draft titled Meet Weave: A\u0000B',
    'Save a Hope social draft titled '+ 'a'.repeat(181) +': Caption',
    'Save a Hope social draft titled Meet Weave: '+ 'a'.repeat(2001),
  ]) assert.equal(echoHopeOperationIntent(instruction), null, instruction)
})

test('writes a parameterized draft to the existing owner-scoped Studio within the supplied transaction only', async () => {
  let calls = 0
  const db = { query: async (query: string, args: unknown[]) => {
    calls++
    assert.match(query, /u\.id=\$1::uuid AND u\.role='bridger' AND u\.is_active=true/)
    assert.match(query, /l\.source_user_id=u\.id AND l\.active=true AND l\.employment_status='active'/)
    assert.match(query, /INSERT INTO weave_distribution_content/)
    assert.match(query, /SELECT \$2::uuid,id,'bridger',\$3,\$4,NULL,'none','\/','draft',NULL,NULL/)
    assert.match(query, /ON CONFLICT \(id\) DO NOTHING RETURNING id/)
    assert.doesNotMatch(query, /weave_distribution_deliveries|INSERT INTO weave_distribution_accounts|BEGIN|COMMIT/)
    assert.deepEqual(args, [eligible, operation, title, body])
    return { rows: calls === 1 ? [{ id: operation }] : [] }
  } } as unknown as Pick<PoolClient, 'query'>
  assert.deepEqual(await createHopeDistributionDraft(db, draft), { id: operation })
  assert.equal(await createHopeDistributionDraft(db, draft), null)
  assert.equal(calls, 2)
})

test('the real draft is visible and reusable in the existing owner-scoped Hope Studio', () => {
  const page = readFileSync('app/(app)/distribution-studio/page.tsx','utf8')
  const studio = readFileSync('components/bridger/hope-social-studio.tsx','utf8')
  const api = readFileSync('app/api/distribution-studio/route.ts','utf8')
  assert.ok(page.includes('<HopeSocialStudio history={state?.content||[]}/>'))
  assert.ok(api.includes('listDistributionContent(auth.user.id)'))
  assert.ok(studio.includes('open={linkedDraft||undefined}'))
  assert.ok(studio.includes("id={'hope-draft-'+item.id}"))
  assert.ok(studio.includes('{item.body}'))
  assert.ok(studio.includes("setCaption(item.body||'')"))
  assert.ok(studio.includes('Nothing was published.'))
})

test('PostgreSQL: proof of real draft, rollback and access isolation', {
  skip: !process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,
}, async () => {
  const connectionString = process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL!
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(connectionString).hostname), 'Use isolated PostgreSQL only')
  const db = new Client({ connectionString })
  await db.connect()
  try {
    await db.query('BEGIN')
    await db.query(`CREATE TEMP TABLE users (id uuid PRIMARY KEY, role text, is_active boolean) ON COMMIT DROP;
      CREATE TEMP TABLE enterprise_legions (source_user_id uuid, active boolean, employment_status text) ON COMMIT DROP;
      CREATE TEMP TABLE weave_distribution_content (
        id uuid PRIMARY KEY, user_id uuid REFERENCES users(id), role text, title text, body text,
        media_url text, media_type text, destination text, status text, scheduled_at timestamptz, published_at timestamptz
      ) ON COMMIT DROP;
      CREATE TEMP TABLE weave_distribution_deliveries (content_id uuid) ON COMMIT DROP;`)
    await db.query(`INSERT INTO users VALUES ($1,'bridger',true),($2,'agent',true),($3,'bridger',true),($4,'bridger',false)`,
      [eligible, notBridger, legion, inactive])
    await db.query(`INSERT INTO enterprise_legions VALUES($1,true,'active')`, [legion])
    for (const userId of [notBridger, legion, inactive, other]) {
      assert.equal(await createHopeDistributionDraft(db, { ...draft, userId }), null)
    }
    assert.equal((await db.query('SELECT id FROM weave_distribution_content')).rowCount, 0)
    await db.query('SAVEPOINT confirmed_work')
    assert.deepEqual(await createHopeDistributionDraft(db, draft), { id: operation })
    await db.query('ROLLBACK TO SAVEPOINT confirmed_work')
    assert.equal((await db.query('SELECT id FROM weave_distribution_content')).rowCount, 0, 'Aborted debit/receipt leaves no Studio draft')
    assert.deepEqual(await createHopeDistributionDraft(db, draft), { id: operation })
    assert.equal(await createHopeDistributionDraft(db, { ...draft, body: 'Not a duplicate update' }), null)
    const { rows } = await db.query('SELECT * FROM weave_distribution_content')
    assert.deepEqual(rows, [{ id: operation, user_id: eligible, role: 'bridger', title, body, media_url: null,
      media_type: 'none', destination: '/', status: 'draft', scheduled_at: null, published_at: null }])
    assert.equal((await db.query('SELECT content_id FROM weave_distribution_deliveries')).rowCount, 0)
  } finally {
    await db.query('ROLLBACK').catch(() => {})
    await db.end()
  }
})
