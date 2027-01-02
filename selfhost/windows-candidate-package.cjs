'use strict'

// Run on a clean Windows build runner, never on a production host.
const { cpSync, existsSync, mkdirSync, realpathSync, writeFileSync } = require('node:fs')
const { basename, dirname, isAbsolute, join, relative, sep } = require('node:path')
const assert = require('node:assert/strict')
const privateNames = new Set(['.env','.env.local','.env.production','.env.production.local','.npmrc'])

function copyPortableTree(source,destination,allowedRoots) {
  const scopes=allowedRoots.map(p=>realpathSync(p))
  cpSync(source,destination,{
    recursive:true,
    // Traced Node dependencies can be junctions on Windows. Ship their
    // contents rather than archiving pointers to the build runner's drive.
    dereference:true,
    filter(path) {
      if (basename(path).toLowerCase().startsWith('.env') || privateNames.has(basename(path).toLowerCase())) return false
      const real=realpathSync(path)
      if (!scopes.some(root=>{
        const rel=relative(root,real)
        return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)
      })) throw Error('A standalone file resolves outside approved build directories.')
      return true
    },
  })
}

function packageWindows() {
  const revision=process.env.WEAVE_RELEASE_SHA
  assert.equal(process.platform, 'win32')
  assert.equal(process.arch, 'x64')
  assert.match(revision ?? '', /^[a-f0-9]{40}$/)
  const app='.next/standalone'
  assert.ok(existsSync(join(app,'server.js')), 'The Next.js standalone build is missing.')
  const out='weave-windows-candidate'
  assert.ok(!existsSync(out), 'A clean package target is required.')
  const scopes=[app,'.next/static','public','node_modules']
  mkdirSync(out)
  copyPortableTree(app,out,scopes)
  copyPortableTree('.next/static',join(out,'.next','static'),scopes)
  copyPortableTree('public',join(out,'public'),scopes)
  cpSync(process.execPath,join(out,'node.exe'))
  cpSync('selfhost/windows-candidate.cjs',join(out,'launch-candidate.cjs'))
  cpSync('selfhost/weave-recovery-status.cjs',join(out,'recovery-status.cjs'))
  cpSync('selfhost/windows-network-continuity.ps1',join(out,'windows-network-continuity.ps1'))
  // Explicit packaged copies; never depend on framework trace behavior.
  mkdirSync(join(out,'selfhost'),{recursive:true})
  cpSync('selfhost/windows-release-supervisor.ps1',join(out,'selfhost','windows-release-supervisor.ps1'))
  cpSync('selfhost/windows-release-power.ps1',join(out,'selfhost','windows-release-power.ps1'))
  cpSync('docs/eight-network-continuity.md',join(out,'eight-network-continuity.md'))
  cpSync('selfhost/verify-windows-backup-vault.ps1',join(out,'verify-windows-backup-vault.ps1'))
  cpSync('docs/windows-backup-vault-guard.md',join(out,'windows-backup-vault-guard.md'))
  const nodeLicense=join(dirname(process.execPath),'LICENSE')
  assert.ok(existsSync(nodeLicense),'Portable Node license file is required.')
  cpSync(nodeLicense,join(out,'NODE-LICENSE.txt'))
  writeFileSync(join(out,'release-sha.txt'), revision+'\n')
}

if (require.main===module) packageWindows()
module.exports={copyPortableTree}
