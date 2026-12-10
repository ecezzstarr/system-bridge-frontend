'use strict'

// Run on the clean Windows build runner, never on the production host.
const { cpSync, existsSync, mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const assert = require('node:assert/strict')
const revision=process.env.WEAVE_RELEASE_SHA
assert.equal(process.platform, 'win32')
assert.equal(process.arch, 'x64')
assert.match(revision ?? '', /^[a-f0-9]{40}$/)
const app='.next/standalone'
assert.ok(existsSync(join(app,'server.js')), 'The Next.js standalone build is missing.')
const out='weave-windows-preview'
assert.ok(!existsSync(out), 'A clean package target is required.')
mkdirSync(out)
cpSync(app,out,{recursive:true})
cpSync('.next/static',join(out,'.next','static'),{recursive:true})
cpSync('public',join(out,'public'),{recursive:true})
cpSync(process.execPath,join(out,'node.exe'))
cpSync('selfhost/windows-preview.cjs',join(out,'launch-preview.cjs'))
// Include the executable distribution licenses with the portable Node runtime.
const nodeLicense=join(require('node:path').dirname(process.execPath),'LICENSE')
assert.ok(existsSync(nodeLicense),'Portable Node license file is required.')
cpSync(nodeLicense,join(out,'NODE-LICENSE.txt'))
writeFileSync(join(out,'release-sha.txt'), revision+'\n')
