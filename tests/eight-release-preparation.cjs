const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const m={exports:{}}
const deps={
 'server-only':{},
 '@/lib/weave-github-release':{githubReleaseSha:x=>typeof x==='string'&&/^[a-f0-9]{40}$/i.test(x)},
 '@/lib/weave-hosting-continuity':{},
}
new Function('module','exports','require',ts.transpileModule(fs.readFileSync('lib/eight-release-preparation.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>{assert(Object.hasOwn(deps,id));return deps[id]})
const {readEightReleasePreparation}=m.exports
const main='a'.repeat(40),old='b'.repeat(40),digest='sha256:'+'c'.repeat(64)
function fixture(){
 const calls=[], values={
  main:{sha:main,check:{sha:main,state:'passed'}},
  security:{sha:main,state:'passed'},
  package:{sha:main,status:'ready',artifactName:'weave-windows-candidate-'+main,runId:10,artifactId:20,artifactDigest:digest},
  hosting:{live:{state:'ready',status:200,sha:old,checks:{database:true,accounts:true,media:true,fileFolders:true}}}
 }
 const read=(name,...args)=>{calls.push([name,...args]);if(values[name]===null)throw Error('Synthetic unavailable');return Promise.resolve(values[name])}
 return {calls,values,reads:{main:()=>read('main'),security:(sha,branch)=>read('security',sha,branch),package:sha=>read('package',sha),hosting:()=>read('hosting')}}
}
;(async()=>{
 let f=fixture(),out=await readEightReleasePreparation(undefined,f.reads)
 assert(out.includes('Canonical main: '+main));assert(out.includes('ready · '+old));assert.match(out,/current main is not verified live/)
 assert(out.includes('artifact 20 · '+digest));assert.match(out,/not local archive verification/)
 assert.deepEqual(f.calls,[['main'],['hosting'],['security',main,'main'],['package',main]])
 f=fixture(); f.values.hosting.live.sha=main
 assert.match(await readEightReleasePreparation(main,f.reads),/Public readiness reports the current main SHA/)
 f=fixture();f.values.hosting.live={state:'unavailable',status:530,sha:null,checks:{}}
 out=await readEightReleasePreparation(main,f.reads);assert.match(out,/Public full application: unavailable/);assert.match(out,/exact GitHub artifact available/);assert.doesNotMatch(out,/verified live/)
 f=fixture();f.values.hosting.live.checks.media=false;assert.match(await readEightReleasePreparation(undefined,f.reads),/Public full application: unverified/)
 f=fixture();delete f.values.hosting.live.checks.fileFolders;assert.match(await readEightReleasePreparation(undefined,f.reads),/Public full application: unverified/)
 f=fixture();f.values.hosting.live.checks.fileFolders=false;assert.match(await readEightReleasePreparation(undefined,f.reads),/Public full application: unverified/)
 f=fixture();f.values.hosting.live={...f.values.hosting.live,status:503,state:'blocked',checks:{...f.values.hosting.live.checks,fileFolders:false}}
 assert.match(await readEightReleasePreparation(undefined,f.reads),/Public full application: blocked/)

 f=fixture();out=await readEightReleasePreparation(old,f.reads);assert.match(out,/differs from current main/);assert.deepEqual(f.calls,[['main'],['hosting']])
 f=fixture();assert.match(await readEightReleasePreparation('https://wrong.invalid',f.reads),/full 40-character/);assert.equal(f.calls.length,0)
 for(const fault of ['main-check','security-check','wrong-security-sha']){
  f=fixture()
  if(fault==='main-check')f.values.main.check.state='failed'
  if(fault==='security-check')f.values.security.state='pending'
  if(fault==='wrong-security-sha')f.values.security.sha=old
  out=await readEightReleasePreparation(undefined,f.reads);assert.match(out,/Both exact checks must pass/);assert(!f.calls.some(c=>c[0]==='package'))
 }
 f=fixture();f.values.main=null;assert.match(await readEightReleasePreparation(undefined,f.reads),/No package readiness conclusion/)
 for(const fault of ['sha','digest','id','name']){
  f=fixture()
  if(fault==='sha')f.values.package.sha=old
  if(fault==='digest')f.values.package.artifactDigest=null
  if(fault==='id')f.values.package.artifactId=0
  if(fault==='name')f.values.package.artifactName='other'
  assert.doesNotMatch(await readEightReleasePreparation(undefined,f.reads),/exact GitHub artifact available/)
 }
 f=fixture();f.values.package={sha:main,status:'building'};assert.match(await readEightReleasePreparation(undefined,f.reads),/Windows package: building/)
 f=fixture();f.values.package=null;assert.match(await readEightReleasePreparation(undefined,f.reads),/Windows package: unverified/)
 console.log('Eight release preparation: exact main and checks, independent public readiness, digest identity, mismatch/outage refusal and no mutation passed')
})().catch(e=>{console.error(e);process.exitCode=1})
