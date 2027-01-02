const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const {NextResponse}=require('next/server')
function load(path,deps={}){
 const m={exports:{}}
 const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('module','exports','require',code)(m,m.exports,id=>{assert(Object.hasOwn(deps,id),'Unexpected dependency '+id);return deps[id]})
 return m.exports
}
const sha='a'.repeat(40),prior='b'.repeat(40),digest='sha256:'+'c'.repeat(64),actor='8f000000-0000-4000-8000-000000000001'
const dialogue=load('lib/eight-dialogue.ts')
const release=load('lib/eight-release-preparation.ts',{'server-only':{},'@/lib/weave-github-release':{githubReleaseSha:x=>typeof x==='string'&&/^[a-f0-9]{40}$/i.test(x)},'@/lib/weave-hosting-continuity':{}})
let user,appointed,reads,calls,values
function reset(){
 user={id:actor,role:'admin'};appointed=actor;calls=[]
 values={main:{sha,check:{sha,state:'passed'}},security:{sha,state:'passed'},package:{sha,status:'ready',artifactName:'weave-windows-candidate-'+sha,artifactId:20,runId:10,artifactDigest:digest},hosting:{live:{state:'ready',status:200,sha:prior,checks:{database:true,accounts:true,media:true,fileFolders:true}}}}
 const read=(name,...args)=>{calls.push([name,...args]);return structuredClone(values[name])}
 reads={main:async()=>read('main'),security:async(...args)=>read('security',...args),package:async(...args)=>read('package',...args),hosting:async()=>read('hosting')}
}
const forbidden=()=>{throw Error('Unexpected DB write/read or external execution')}
const route=load('app/api/eight/dev/route.ts',{
 'next/server':{NextResponse},'@/lib/auth-api':{getAuthUser:async()=>user},'@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>appointed?{authorized:true,session:{user:{id:appointed}}}:{authorized:false}},
 '@/lib/db':{sql:forbidden},'@/lib/eight':{recordToScroll:forbidden},'@/lib/eight-release-preparation':{...release,readEightReleaseHandoff:x=>release.readEightReleaseHandoff(x,reads)},
 '@/lib/eight-dialogue':dialogue,'@/lib/eight-workshop-directory':load('lib/eight-workshop-directory.ts'), '@/lib/flame-procedures':{},'@/lib/eight-study-policy':{},'@/lib/eight-study':{},'@/lib/weave-laptop-worker':{},'@/lib/eight-source-commit-evidence':{},'@/lib/flame-web-search':{},'@/lib/eight-web':{},'@/lib/personal-flame':{},'@/lib/flame-institutional-intelligence':{}
})
const post=(command,extra={})=>route.POST(new Request('https://fixture.invalid/api/eight/dev',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({command,...extra})}))
;(async()=>{
 reset();let response=await post('Eight, prepare release handoff '+sha)
 assert.equal(response.status,200);const out=await response.json();assert.equal(out.mode,'native')
 assert.deepEqual(out.releaseHandoff,{requestedSha:sha,publicSha:prior,publicState:'ready',runId:10,artifactId:20,artifactDigest:digest,observedAt:out.releaseHandoff.observedAt})
 assert.match(out.message,/not an approval/);assert.equal(out.navigate,undefined)
 assert.deepEqual(calls,[['main'],['hosting'],['security',sha,'main'],['package',sha],['main']])
 for(const command of ['prepare release handoff','prepare release handoff '+sha.slice(0,7),'prepare release handoff '+sha+' and deploy','prepare release handoff '+sha+' '+prior,'prepare release handoff '+sha+'\nrestart']){
  reset();assert.equal((await post(command)).status,400,command);assert.equal(calls.length,0)
 }
 for(const text of ['yes','proceed','approve release handoff '+sha,'refresh that','deploy now','check release package '+sha])assert.equal(dialogue.exactReleaseHandoffIntent(text),null)
 reset();user={id:actor,role:'client'};assert.equal((await post('prepare release handoff '+sha)).status,403);assert.equal(calls.length,0)
 reset();appointed=prior;assert.equal((await post('prepare release handoff '+sha)).status,403);assert.equal(calls.length,0)
 reset();appointed=null;assert.equal((await post('prepare release handoff '+sha)).status,403);assert.equal(calls.length,0)
 reset();assert.equal((await post('prepare release handoff '+sha,{approvedExternal:true})).status,503);assert.equal(calls.length,0)
 for(const fault of ['stale','production','security','digest','absent','id','name','changed']){
  reset()
  if(fault==='stale')values.main.sha=prior
  if(fault==='production')values.main.check.state='failed'
  if(fault==='security')values.security.sha=prior
  if(fault==='digest')values.package.artifactDigest=null
  if(fault==='absent')values.package=null
  if(fault==='id')values.package.runId=0
  if(fault==='name')values.package.artifactName='unrelated'
  if(fault==='changed'){const prev=reads.main;reads.main=async()=>{const result=await prev();if(calls.filter(c=>c[0]==='main').length>1)result.sha=prior;return result}}
  const result=await (await post('prepare release handoff '+sha)).json()
  assert.equal(result.releaseHandoff,undefined,fault);assert.match(result.message,/No release handoff prepared/)
 }
 reset();delete values.hosting.live.checks.fileFolders
 const incomplete=await (await post('prepare release handoff '+sha)).json()
 assert.equal(incomplete.releaseHandoff.publicState,'unverified');assert.equal(incomplete.releaseHandoff.publicSha,null)
 console.log('PASS exact-SHA handoff through actual Eight POST: role and appointment, no DB writes, stale/mixed/missing/ambiguous/digest refusal, independent four-gate public readiness, fixed read-only artifact evidence')
})().catch(e=>{console.error(e);process.exitCode=1})
