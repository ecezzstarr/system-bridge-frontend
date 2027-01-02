const assert=require('node:assert/strict')
const {randomBytes,randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')

const source=path=>readFileSync(require('node:path').join(__dirname,'..',path),'utf8')
const target='a'.repeat(40),previous='b'.repeat(40),next='c'.repeat(40)
const operator=randomUUID(),other=randomUUID(),agent=randomUUID()
const artifact={kind:'windows-operator-v1',runId:55,artifactId:77,artifactName:'weave-windows-candidate-'+target,artifactDigest:'sha256:'+'f'.repeat(64)}
const tag=query=>async(strings,...values)=>(await query(strings.map((s,i)=>s+(i<values.length?'$'+(i+1):'')).join(''),values)).rows
function load(path,imports,globals={}){
 const exports={}
 const out=ts.transpileModule(source(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 vm.runInNewContext(out,{exports,require:n=>{if(!(n in imports))throw Error('Unexpected import '+n);return imports[n]},...globals})
 return exports
}
async function runFixture(query){
 const suffix=randomBytes(5).toString('hex'),schema='rel_reconcile_'+suffix,role='rel_actor_'+suffix
 let madeRole=false,madeSchema=false,restricted=false
 const exec=async(s,args=[])=>query(s,args)
 try{
  await exec('CREATE ROLE '+role);madeRole=true
  await exec('CREATE SCHEMA '+schema);madeSchema=true
  await exec('SET search_path TO '+schema+',pg_catalog')
  await exec('CREATE TABLE users(id uuid PRIMARY KEY)')
  for(const id of [operator,other,agent])await exec('INSERT INTO users VALUES ($1)',[id])
  // Use the real release ledger migration with only fixture schema/role substitutions.
  const migration=source('migrations/2026-12-18-windows-release-ledger.sql').replace(/\bpublic\b/g,schema).replace(/\bweave_app\b/g,role)
  for(const statement of migration.split(/;\s*(?=CREATE|DO \$\$|$)/).filter(s=>s.trim()))await exec(statement)
  await exec('GRANT USAGE ON SCHEMA '+schema+' TO '+role)
  await exec('CREATE TABLE wallet_fixture(id uuid PRIMARY KEY, secret text)')
  const {rows:[job]}=await exec(`INSERT INTO weave_release_jobs(server_key,action,target_sha,previous_sha,requested_by,details)
    VALUES ('weave-windows-origin','deploy_latest',$1,$2,$3,$4::jsonb) RETURNING *`,[target,previous,operator,JSON.stringify(artifact)])
  const jobId=job.id
  await exec('SET ROLE '+role);restricted=true
  assert.equal((await exec('SELECT has_schema_privilege(current_user,current_schema(),\'CREATE\') AS ddl')).rows[0].ddl,false)
  await assert.rejects(exec('SELECT * FROM wallet_fixture'),/permission denied/)
  const env={WEAVE_RELEASE_SHA:target,WEAVE_WINDOWS_RELEASE_LEDGER:'1'}
  const sql=tag(exec)
  let network='ready',alterDuringProbe=false,publicChecks=0
  const publicFetch=async(url,options)=>{
   publicChecks++;assert.equal(url,'https://weavingsystem.online/api/health/ready');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
   if(alterDuringProbe){await exec("UPDATE weave_release_jobs SET details=jsonb_set(details,'{artifactId}','99'::jsonb) WHERE id=$1",[jobId]);alterDuringProbe=false}
   if(network==='fallback')return Response.redirect('https://weave-of-presence-public.pages.dev/',307)
   return Response.json({status:'ready',releaseSha:network==='wrong'?previous:target,checks:{database:true,accounts:true,media:network!=='bad-media',...(network==='missing-folder'?{}:{fileFolders:network!=='bad-folder'})}})
  }
  const base={ensureReleaseWorkshopSchema:async()=>{},fullReleaseSha:x=>typeof x==='string'&&/^[a-f0-9]{40}$/i.test(x),isWindowsReleaseHost:()=>true}
  const release=load('lib/weave-windows-release.ts',{'@/lib/db':{sql},'@/lib/weave-release-workshop':base,'@/lib/weave-github-release':{inspectWindowsReleasePackage:async sha=>({status:'ready',runId:55,artifactId:77,artifactName:'weave-windows-candidate-'+sha,artifactDigest:artifact.artifactDigest})}},{process:{env},fetch:publicFetch,AbortSignal})
  let auth=null,appointed=null
  const route=load('app/api/admin/release-workshop/route.ts',{'next/server':{NextResponse:Response},'@/lib/auth-api':{getAuthUser:async()=>auth},'@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>appointed?{authorized:true,session:{user:{id:appointed}}}:{authorized:false,response:Response.json({error:'Not appointed'},{status:401})}},'@/lib/weave-github-release':{},'@/lib/weave-release-workshop':base,'@/lib/weave-windows-release':release},{console:{error(){}}})
  const call=async(body)=>{const res=await route.POST(new Request('https://fixture.invalid/api/admin/release-workshop',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));return {status:res.status,body:await res.json()}}
  const request={action:'reconcile_windows_live',jobId,targetSha:target,confirmation:'RECONCILE LIVE'}
  const inspect=async()=> (await exec('SELECT * FROM weave_release_jobs WHERE id=$1',[jobId])).rows[0]
  assert.equal((await call(request)).status,401)
  auth={id:agent,role:'agent'};assert.equal((await call(request)).status,403)
  auth={id:operator,role:'admin'};assert.equal((await call(request)).status,401)
  appointed=other;assert.equal((await call(request)).status,403);assert.equal(publicChecks,0)
  appointed=operator
  assert.equal((await call({...request,targetSha:previous})).status,400)
  assert.equal((await call({...request,confirmation:'VERIFY'})).status,400)
  assert.equal((await call({action:'cancel_windows_approval',jobId,confirmation:'CANCEL'})).status,400)
  assert.equal((await call({action:'begin_windows_cutover',jobId,confirmation:'BEGIN CUTOVER'})).status,400)
  for(const bad of ['fallback','wrong','bad-media','bad-folder','missing-folder']){network=bad;assert.equal((await call(request)).status,400);assert.equal((await inspect()).status,'queued')}
  network='ready';alterDuringProbe=true
  assert.equal((await call(request)).status,400);assert.equal((await inspect()).status,'queued')
  await exec('UPDATE weave_release_jobs SET details=$1::jsonb WHERE id=$2',[JSON.stringify(artifact),jobId])
  const result=await call(request);assert.equal(result.status,200);assert.equal(result.body.job.status,'healthy')
  const final=await inspect()
  assert.equal(final.resolved_sha,target);assert.equal(final.previous_sha,previous);assert.equal(final.requested_by,operator)
  assert.equal(final.started_at,null);assert.ok(final.finished_at);assert.equal(final.details.reconciledLive,true)
  assert.equal(final.details.verifiedBy,operator);assert.equal(final.details.artifactDigest,artifact.artifactDigest)
  assert.match(final.verification,/backup\/staging were not verified/)
  assert.equal((await call(request)).status,400)
  const later=await call({action:'approve_windows_release',targetSha:next,confirmation:'RELEASE'})
  assert.equal(later.status,200);assert.equal(later.body.job.status,'queued')
  assert.equal((await exec('SELECT count(*)::int AS count FROM weave_release_jobs')).rows[0].count,2)
  console.log('PASS: real release ledger SQL; exact active match, actor authority, public health, tamper refusal, no false handoff, replay, next approval.')
 }finally{
  if(restricted)await exec('RESET ROLE')
  await exec('RESET search_path')
  if(madeSchema)await exec('DROP SCHEMA '+schema+' CASCADE')
  if(madeRole)await exec('DROP ROLE '+role)
 }
}
module.exports={runFixture}
if(require.main===module){
 const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
 if(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname))throw Error('Disposable loopback PostgreSQL required')
 const {Client}=require('pg');const db=new Client({connectionString:url})
 ;(async()=>{await db.connect();try{await runFixture((s,p)=>db.query(s,p))}finally{await db.end()}})().catch(e=>{console.error(e);process.exitCode=1})
}
