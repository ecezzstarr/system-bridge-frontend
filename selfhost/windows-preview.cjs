'use strict'

// A smoke-test launcher for a freshly extracted standalone package.
// It is deliberately not a production launcher.
const { readFileSync, existsSync } = require('node:fs')
const { join } = require('node:path')

function previewEnvironment(parent, revision, port = '3100') {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Release SHA is missing or invalid.')
  if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
    throw new Error('Choose a local port from 1024 to 65535.')
  const win = Object.fromEntries(
    Object.entries(parent).filter(([name]) => /^(systemroot|windir|temp|tmp)$/i.test(name)),
  )
  return {
    ...win,
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    HOSTNAME: '127.0.0.1',
    PORT: port,
    DATABASE_URL: 'postgresql://weave_preview:local_preview_only@127.0.0.1:1/weave_preview',
    WEAVE_LOCAL_PREVIEW: '1',
    WEAVE_RELEASE_SHA: revision,
    WEAVE_MEDIA_ROOT: join(__dirname, 'preview-media-not-mounted'),
  }
}

if (require.main === module) {
  const { spawn } = require('node:child_process')
  const root = __dirname
  // Next can load these even if they are absent from the parent environment.
  if (['.env', '.env.local', '.env.production', '.env.production.local'].some(name => existsSync(join(root,name))))
    throw new Error('Use a clean preview package without .env files.')
  const env = previewEnvironment(process.env, readFileSync(join(root,'release-sha.txt'),'utf8').trim(), process.argv[2])
  const child = spawn(process.execPath, [join(root,'server.js')], { cwd:root, env, stdio:'inherit' })
  child.on('error', () => { console.error('Weave preview could not start.'); process.exitCode=1 })
  child.on('exit', code => { process.exitCode=code ?? 1 })
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>child.kill())
}

module.exports = { previewEnvironment }
