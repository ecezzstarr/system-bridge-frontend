'use strict'
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { readFileSync, statSync, realpathSync } = require('node:fs')
const path = require('node:path')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)
function verify({ repo, manifest, manifestSha, snapshot }) {
  if (!digest(manifestSha)) throw new Error('approved manifest SHA-256 required')
  const approved = readFileSync(manifest)
  if (sha(approved) !== manifestSha) throw new Error('manifest integrity mismatch')
  const spec = JSON.parse(approved)
  if (spec.version !== 1 || !/^[0-9a-f]{40}$/.test(spec.commit) ||
      !digest(spec.snapshotSha256) || !Array.isArray(spec.migrations) || !spec.migrations.length)
    throw new Error('invalid manifest')
  if (!/^weave_rehearsal_[a-f0-9]{8,32}$/.test(spec.database) ||
      !Number.isInteger(spec.port) || spec.port < 54000 || spec.port > 54999)
    throw new Error('invalid disposable database or rehearsal port')
  if (statSync(snapshot).size > 64 * 1024 * 1024) throw new Error('snapshot too large')
  if (sha(readFileSync(snapshot)) !== spec.snapshotSha256) throw new Error('snapshot integrity mismatch')
  const root = realpathSync(repo)
  const git = (args, encoding) => execFileSync('git', ['-C',root,...args], {
    encoding, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore','pipe','ignore'],
  })
  if (realpathSync(git(['rev-parse','--show-toplevel'],'utf8').trim()) !== root ||
      git(['rev-parse','--verify',spec.commit+'^{commit}'],'utf8').trim() !== spec.commit)
    throw new Error('wrong checkout or approved commit unavailable')
  const seen = new Set()
  for (const item of spec.migrations) {
    if (!item || typeof item.path !== 'string' || !/^(db\/)?migrations\/[0-9]{8}_[a-z0-9_]+\.sql$/.test(item.path) ||
        seen.has(item.path) || !digest(item.sha256)) throw new Error('invalid or duplicate migration')
    seen.add(item.path)
    if (sha(git(['cat-file','blob',spec.commit+':'+item.path])) !== item.sha256)
      throw new Error('pinned migration integrity mismatch')
  }
  return { verified:true, database:spec.database, port:spec.port, commit:spec.commit,
           migrationCount:seen.size, scope:'asset-integrity-only' }
}
if (require.main === module) {
  try {
    if (process.argv.length !== 6) throw new Error('expected repo, manifest, approved manifest SHA-256, snapshot')
    const [repo,manifest,manifestSha,snapshot] = process.argv.slice(2)
    console.log(JSON.stringify(verify({repo,manifest,manifestSha,snapshot})))
  } catch {
    console.error(JSON.stringify({verified:false,scope:'asset-integrity-only',error:'invalid or unavailable approved rehearsal assets'}))
    process.exitCode = 1
  }
}
module.exports = { verify }
