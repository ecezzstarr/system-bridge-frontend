import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Client} from 'pg'
import {NextRequest} from 'next/server'
import {echoTimeIntent,echoTimeSnapshot,runEchoTime} from '../lib/echo-time-work'

async function main(){
  const sha='a'.repeat(40), id=randomUUID()
  assert.deepEqual(echoTimeIntent('Show release status'),{kind:'status'})
  assert.deepEqual(echoTimeIntent('What is the release status?'),{kind:'status'})
  assert.deepEqual(echoTimeIntent('Review the latest release'),{kind:'focus',target:'latest'})
  assert.deepEqual(echoTimeIntent('Select release job '+id),{kind:'focus',target:id})
  assert.deepEqual(echoTimeIntent('Review release '+sha.toUpperCase()),{kind:'focus',target:sha})
  assert.deepEqual(echoTimeIntent('Resume my release review'),{kind:'resume'})
  assert.deepEqual(echoTimeIntent('Save release next step: verify security in GitHub'),{kind:'step',note:'verify security in GitHub'})
  for(const command of ['Deploy latest', 'Review release abc123','Merge that PR','Roll back the release','open the release workshop']){
    assert.equal(echoTimeIntent(command),null)
  }
  console.log('PASS: A Time recognizes only inspection and private review follow-through, not deployment commands')
  const fixture=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!fixture)return
  const parsed=new URL(fixture)
  assert(['localhost','127.0.0.1'].includes(parsed.hostname),'Only isolated local database fixtures are supported')
  const db=new Client({connectionString:fixture})
  await db.connect()
  const schema='echo_time_test_'+randomUUID().replaceAll('-','')
  await db.query('CREATE SCHEMA '+schema)
  parsed.searchParams.set('options','-c search_path='+schema+',public')
  process.env.DATABASE_URL=parsed.toString()
  process.env.WEAVE_DEPLOYMENT_SERVER='echo-time-fixture'
  const a=randomUUID(),b=randomUUID(),notAppointed=randomUUID(),nonAdmin=randomUUID()
  process.env.WEAVE_WORKSHOP_ADMIN_IDS=[a,b].join(',')
  const {getPool,sql}=await import('../lib/db')
  const {ensureReleaseWorkshopSchema}=await import('../lib/weave-release-workshop')
  const tokens={a:randomUUID(),b:randomUUID(),private:randomUUID(),client:randomUUID()}
  const request=(token:string)=>new NextRequest('https://weave.example/api/personal-flame',{headers:{Authorization:'Bearer '+token}})
  const run=(userId:string,token:string,command:string,focus:string|null=null)=>{
    const intent=echoTimeIntent(command)
    assert.ok(intent)
    return runEchoTime(request(token),userId,intent,{requestId:randomUUID(),focus})
  }
  const otherJob=randomUUID(), wrongServer=randomUUID(), secondSha='b'.repeat(40)
  try{
    await sql`CREATE TABLE users(id uuid PRIMARY KEY,username text,name text,email text,role text,is_active boolean)`
    await sql`CREATE TABLE sessions(user_id uuid,token text,expires_at timestamptz)`
    for(const [userId,role,token] of [[a,'admin',tokens.a],[b,'admin',tokens.b],[notAppointed,'admin',tokens.private],[nonAdmin,'client',tokens.client]]){
      await sql`INSERT INTO users VALUES(${userId},'fixture','Fixture','fixture@example.invalid',${role},true)`
      await sql`INSERT INTO sessions VALUES(${userId},${token},now()+interval '1 day')`
    }
    await ensureReleaseWorkshopSchema()
    await sql`INSERT INTO weave_release_jobs(id,server_key,action,target_sha,status,requested_by,requested_at)
       VALUES(${id},'echo-time-fixture','deploy_latest',${sha},'healthy',${a},now()),
         (${otherJob},'echo-time-fixture','rollback',${secondSha},'rolled_back',${a},now()-interval '1 hour'),
         (${wrongServer},'not-the-workshop','deploy_latest',${sha},'healthy',${a},now())`
    assert.equal(await echoTimeSnapshot(notAppointed,request(tokens.private)),null)
    assert.equal(await echoTimeSnapshot(a,request(tokens.b)),null)
    assert.equal(await echoTimeSnapshot(nonAdmin,request(tokens.client)),null)
    assert.match((await run(a,tokens.b,'Show release status')).text,/limited/)
    assert.deepEqual(await echoTimeSnapshot(a,request(tokens.a)),{focus:null})
    assert.match((await run(a,tokens.a,'Show release status')).text,/healthy/)
    assert.doesNotMatch((await run(a,tokens.a,'Show release status')).text,new RegExp(wrongServer))
    assert.equal((await run(a,tokens.a,'Review the latest release')).focus,id)
    assert.equal((await run(a,tokens.a,'Review release '+sha)).performed,false)
    assert.match((await run(a,tokens.a,'Save release next step: check the exact SHA',otherJob)).text,/changed or is not selected/)
    const note='Save release next step: review build evidence before asking the Sovereign'
    assert.equal((await run(a,tokens.a,note,id)).performed,true)
    assert.equal((await run(a,tokens.a,note,id)).performed,false)
    assert.match((await run(a,tokens.a,'Resume my release review')).text,/review build evidence/)
    assert.deepEqual(await echoTimeSnapshot(b,request(tokens.b)),{focus:null})
    assert.equal((await run(b,tokens.b,'Review the latest release')).focus,id)
    assert.doesNotMatch((await run(b,tokens.b,'Resume my release review')).text,/review build evidence/)
    await run(a,tokens.a,'Review release '+secondSha)
    assert.equal((await run(a,tokens.a,note,id)).performed,false)
    await run(a,tokens.a,'Review the latest release')
    assert.match((await run(a,tokens.a,'Resume my release review')).text,/review build evidence/)
    const [job]=await sql`SELECT status,action FROM weave_release_jobs WHERE id=${id}`
    assert.deepEqual(job,{status:'healthy',action:'deploy_latest'})
    console.log('PASS: appointment revalidation, private ownership, exact focus, semantic replay, and unchanged release jobs')
  }finally{
    await getPool().end()
    await db.query('DROP SCHEMA '+schema+' CASCADE')
    await db.end()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
