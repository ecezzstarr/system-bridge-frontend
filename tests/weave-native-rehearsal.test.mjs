import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,generateKeyPairSync,sign} from 'node:crypto'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'
import {REHEARSAL_PURPOSE,REHEARSAL_REPO,verifyNativeRehearsal,verifyNativeStagingArtifact} from '../lib/weave-native-rehearsal.mjs'

const script=fileURLToPath(new URL('../selfhost/weave-source-vault.py',import.meta.url))
const digest=buffer=>createHash('sha256').update(buffer).digest('hex')
const gitEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')))
Object.assign(gitEnv,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'Weave Rehearsal',
 GIT_AUTHOR_EMAIL:'rehearsal@example.invalid',GIT_COMMITTER_NAME:'Weave Rehearsal',GIT_COMMITTER_EMAIL:'rehearsal@example.invalid'})
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',env:gitEnv}).trim()
const seal=(key,kind,fields)=>{
 const payload=Buffer.from(JSON.stringify({purpose:REHEARSAL_PURPOSE,repo:REHEARSAL_REPO,kind,...fields}))
 return {payload:payload.toString('base64url'),signature:sign(null,payload,key).toString('base64url')}
}
const payloadHash=e=>digest(Buffer.from(e.payload,'base64url'))
const keys=()=>Object.fromEntries(['review','build','stage'].map(role=>[role,generateKeyPairSync('ed25519')]))
const publicKey=key=>key.export({type:'spki',format:'pem'}).toString()

test('Offline draft → review → verified build → staging → verified rollback',async t=>{
 const scratch=await mkdtemp(join(tmpdir(),'weave-rehearsal-'))
 t.after(()=>rm(scratch,{recursive:true,force:true}))
 const origin=join(scratch,'source'), vault=join(scratch,'vault.git'), draft=join(scratch,'work')
 git(scratch,'init','--initial-branch=main',origin)
 await writeFile(join(origin,'health.json'),JSON.stringify({status:'ok',version:'previous'}))
 git(origin,'add','health.json');git(origin,'commit','-qm','Known-good fixture')
 const base=git(origin,'rev-parse','HEAD')
 execFileSync('python3',[script,'seed','--source',origin,'--vault',vault,'--expected-main',base])
 execFileSync('python3',[script,'prepare','--checkout',draft,'--vault',vault,'--expected-main',base])
 await rm(origin,{recursive:true}) // Work continues with the source host absent.
 git(draft,'switch','-qc','eight-reviewed-fixture')
 await writeFile(join(draft,'health.json'),JSON.stringify({status:'ok',version:'updated'}))
 git(draft,'commit','-qam','Apply the fixture draft for review')
 assert.match(git(draft,'diff',base,'HEAD','--','health.json'),/updated/)
 const commit=git(draft,'rev-parse','HEAD'),tree=git(draft,'rev-parse','HEAD^{tree}')
 git(draft,'merge-base','--is-ancestor',base,commit)
 assert.equal(git(vault,'rev-parse','main'),base,'draft does not update source authority')
 const at=Math.floor(Date.now()/1000), key=keys()
 const reviewed=seal(key.review.privateKey,'review',{base,commit,tree,at})
 // The fixture recipe is fixed outside the candidate and never executes candidate code.
 const recipe='fixture-v1: require ok/updated then archive the exact Git health.json'
 const recipeSha256=digest(recipe)
 const record=JSON.parse(git(draft,'show',commit+':health.json'))
 assert.deepEqual(record,{status:'ok',version:'updated'})
 const bytes=execFileSync('git',['archive','--format=tar',commit,'health.json'],{cwd:draft,env:gitEnv})
 const artifact=join(scratch,'candidate.tar')
 await writeFile(artifact,bytes,{mode:0o400})
 const artifactSha256=digest(bytes)
 const built=seal(key.build.privateKey,'build',{commit,tree,artifactSha256,recipeSha256,
   reviewSha256:payloadHash(reviewed),checks:['tests','artifact'],at})
 const trust={expectedCommit:commit,expectedRecipe:recipeSha256,...Object.fromEntries(
   Object.entries(key).map(([role,pair])=>[role,publicKey(pair.publicKey)]))}
 const envelope=JSON.stringify({review:reviewed,build:built})
 assert.equal((await verifyNativeStagingArtifact(envelope,trust,artifact)).artifactSha256,artifactSha256)
 const wrong=join(scratch,'wrong.tar')
 await writeFile(wrong,'different artifact')
 await assert.rejects(verifyNativeStagingArtifact(envelope,trust,wrong),/Artifact bytes/)
 const stagedRecord=JSON.parse(execFileSync('tar',['-xOf',artifact,'health.json'],{encoding:'utf8'}))
 const previous={status:'ok',version:'previous',commit:base}
 const candidate={...stagedRecord,commit}
 let active=previous
 // Simulated staging router: the fixture does not bind a socket or move real traffic.
 const health=path=>JSON.parse(JSON.stringify(path==='/candidate/health'?candidate:active))
 assert.deepEqual(health('/health'),previous,'active release stays reachable before checks')
 assert.deepEqual(health('/candidate/health'),candidate,'private candidate is healthy before promotion')
 const stage=result=>seal(key.stage.privateKey,'stage',{commit,artifactSha256,buildSha256:payloadHash(built),result,at})
 const full=result=>JSON.stringify({review:reviewed,build:built,stage:stage(result)})
 active=candidate
 assert.deepEqual(health('/health'),candidate)
 const evidence=verifyNativeRehearsal(full('healthy'),trust)
 assert.equal(evidence.rehearsal,'healthy')
 assert.equal(evidence.productionApproved,false)
 const publisher=fileURLToPath(new URL('../selfhost/weave-native-evidence.mjs',import.meta.url))
 const trustFile=join(scratch,'trust.json'),inputFile=join(scratch,'signed.json'),published=join(scratch,'published.json')
 await writeFile(trustFile,JSON.stringify(trust))
 await writeFile(inputFile,full('healthy'))
 execFileSync(process.execPath,[publisher,trustFile,inputFile,artifact,published],{stdio:'pipe'})
 assert.equal(await readFile(published,'utf8'),full('healthy'))
 assert.throws(()=>execFileSync(process.execPath,[publisher,trustFile,inputFile,wrong,published],{stdio:'pipe'}),/Artifact bytes/)
 assert.equal(await readFile(published,'utf8'),full('healthy'),'unverified artifact cannot replace published evidence')
 active={status:'unavailable',version:'updated',commit}
 if((health('/health')).status!=='ok')active=previous
 assert.deepEqual(health('/health'),previous,'failed candidate returns to known-good stage')
 assert.equal(verifyNativeRehearsal(full('rolled_back'),trust).rehearsal,'rolled_back')
 assert.throws(()=>verifyNativeRehearsal(full('healthy'),{...trust,expectedCommit:base}),/Wrong or stale/)
 assert.throws(()=>verifyNativeRehearsal(full('healthy'),{...trust,expectedRecipe:digest('another recipe')}),/bind/)
 assert.throws(()=>verifyNativeRehearsal(full('healthy'),{...trust,stage:trust.review}),/separate roles/)
 assert.throws(()=>verifyNativeRehearsal(full('healthy'),trust,at+90000),/stale/)
 const otherBuild=seal(key.build.privateKey,'build',{commit,tree,artifactSha256:digest('other'),recipeSha256,
   reviewSha256:payloadHash(reviewed),checks:['tests','artifact'],at})
 assert.throws(()=>verifyNativeRehearsal(JSON.stringify({review:reviewed,build:otherBuild,stage:stage('healthy')}),trust),/Stage does not bind/)
 const unsigned=JSON.parse(full('healthy'))
 unsigned.stage.signature='A'.repeat(86)
 assert.throws(()=>verifyNativeRehearsal(JSON.stringify(unsigned),trust),/Invalid/)
 assert.equal((await readFile(artifact)).length,bytes.length,'fixture artifact remains unchanged')
})

test('App surfaces expose only appointed read-only staging evidence',async ()=>{
 const api=await readFile(new URL('../app/api/admin/native-rehearsal/route.ts',import.meta.url),'utf8')
 const eight=await readFile(new URL('../app/api/eight/dev/route.ts',import.meta.url),'utf8')
 const workshop=await readFile(new URL('../app/(app)/admin/release-workshop/page.tsx',import.meta.url),'utf8')
 assert.match(api,/await requireWorkshopAuthorization\(request\)/)
 assert(!api.includes('export async function POST'))
 assert.match(eight,/const status=await readNativeRehearsalStatus\(\)/)
 assert.match(workshop,/<NativeRehearsalPanel token=\{token\}\/>/)
 assert.match(workshop,/GitHub main commit shown above/)
})
