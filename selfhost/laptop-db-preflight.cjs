#!/usr/bin/env node
'use strict'

// Standalone PostgreSQL check: no Next.js boot, migrations, production jobs or DNS.
const { createHash } = require('node:crypto')

function target(raw) {
  const u = new URL(raw)
  const host = u.hostname.toLowerCase().replace(/\.$/, '')
  const port = Number(u.port || 5432)
  const database = decodeURIComponent(u.pathname.slice(1))
  const user = decodeURIComponent(u.username)
  const password = decodeURIComponent(u.password)
  if (!['postgres:', 'postgresql:'].includes(u.protocol) || !host || u.hash ||
      !database || database.length > 256 || /[/\u0000]/.test(database) ||
      !user || !password || port < 1 || port > 65535 ||
      (u.searchParams.has('sslmode') && !['require','verify-ca','verify-full'].includes(u.searchParams.get('sslmode'))))
    throw Error('invalid_target')
  const digest = createHash('sha256').update(['WEAVE:db-endpoint:v1', host, port, database].join('\0')).digest('hex')
  return {
    provider: host.endsWith('.neon.tech') ? 'neon' : 'postgresql',
    fingerprint: digest,
    connection: {
      host, port, database, user, password,
      ssl: { rejectUnauthorized: true },
      enableChannelBinding: true,
      application_name: 'weave-laptop-recovery-preflight',
      connectionTimeoutMillis: 8000,
      query_timeout: 8000,
    },
  }
}

async function preflight(env, createClient) {
  const raw = env.WEAVE_RECOVERY_DATABASE_URL
  const pin = env.WEAVE_EXPECTED_DATABASE_FINGERPRINT?.trim().toLowerCase()
  if (!raw) return { status: 'blocked', reason: 'recovery_database_url_missing' }
  let parsed
  try { parsed = target(raw) }
  catch { return { status: 'blocked', reason: 'invalid_recovery_database_url' } }
  const evidence = { provider: parsed.provider, fingerprint: parsed.fingerprint }
  if (!pin || !/^[a-f0-9]{64}$/.test(pin))
    return { status: 'blocked', reason: 'verified_fingerprint_required', ...evidence }
  if (pin !== parsed.fingerprint)
    return { status: 'blocked', reason: 'wrong_database_endpoint', ...evidence }

  let client, began = false
  let stage = 'database_connection_failed'
  try {
    client = createClient(parsed.connection)
    await client.connect()
    stage = 'database_read_failed'
    await client.query('BEGIN READ ONLY')
    began = true
    await client.query("SET LOCAL statement_timeout = '5s'")
    const { rows } = await client.query(
      'SELECT EXISTS (SELECT 1 FROM public.users) AS accounts'
    )
    if (rows[0]?.accounts !== true)
      return { status: 'blocked', reason: 'no_visible_weave_accounts', ...evidence }
    return { status: 'verified_read_only', accountsPresent: true, ...evidence }
  } catch {
    // Never print a provider error, database URL, usernames or database contents.
    return { status: 'blocked', reason: stage, ...evidence }
  } finally {
    if (began) await client.query('ROLLBACK').catch(() => {})
    if (client) await client.end().catch(() => {})
  }
}

if (require.main === module) {
  preflight(process.env, settings => new (require('pg').Client)(settings))
    .then(result => {
      process.stdout.write(JSON.stringify(result) + '\n')
      process.exitCode = result.status === 'verified_read_only' ? 0 : 1
    })
}

module.exports = { target, preflight }
