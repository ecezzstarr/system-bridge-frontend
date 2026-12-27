const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')

function load(path, deps){
  const m={exports:{}}
  const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
  new Function('module','exports','require',compiled)(m,m.exports,n=>Object.hasOwn(deps,n)?deps[n]:require(n))
  return m.exports
}
const continuityPolicy=load('lib/eight-continuity-policy.ts',{})
const policy=load('lib/eight-study-policy.ts',{'@/lib/eight-continuity-policy':continuityPolicy})
const continuity=load('lib/eight-continuity.ts',{'server-only':{},'@/lib/eight-continuity-policy':continuityPolicy})
const operatorPolicy=load('lib/workshop-operator-policy.ts',{})
const operator='10000000-0000-4000-8000-000000000001'
const other='10000000-0000-4000-8000-000000000002'
const mainSha='5'.repeat(40)
async function run(){
  const oldAllowlist=process.env.WEAVE_WORKSHOP_ADMIN_IDS
  const original=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  const pglite=process.env.WEAVE_EIGHT_STUDY_PGLITE_MODULE
  let owner,db,uri
  if(pglite){
    const {PGlite}=require(pglite)
    const memory=new PGlite()
    db={query:(q,v)=>memory.query(q,v),connect:async()=>({query:(q,v)=>memory.query(q,v),release(){}}),end:()=>memory.close()}
  }else{
    if(!original||new URL(original).pathname!=='/weave_switch_test')throw Error('Disposable /weave_switch_test PostgreSQL required')
    const {Pool}=require('pg')
    owner=new Pool({connectionString:original,max:1})
    uri=new URL(original);uri.pathname='/weave_eight_study_test'
    await owner.query('CREATE DATABASE weave_eight_study_test').catch(e=>{if(e.code!=='42P04')throw e})
    db=new Pool({connectionString:uri.toString(),max:4})
  }
  const sql=async(strings,...values)=>(await db.query(strings.reduce((acc,s,i)=>acc+(i?'$'+i:'')+s,''),values)).rows
  const deps={'@/lib/workshop-operator-policy':operatorPolicy,'server-only':{},'@/lib/db':{sql,getPool:()=>db},'@/lib/eight-study-policy':policy,'@/lib/eight-continuity-policy':continuityPolicy,'@/lib/eight-continuity':continuity,
    '@/lib/weave-github-release':{
      githubMainCandidate:async()=>({sha:mainSha,check:{state:'passed'}}),
      releaseSecurityCheck:async(sha,branch)=>{assert.equal(sha,mainSha);assert.equal(branch,'main');return {state:'passed'}},
    },
    '@/lib/flame-institutional-intelligence':{discoverResearch:async topic=>{
      assert(policy.EIGHT_STUDY_TRACKS.some(t=>t.topic===topic),'Only the fixed public topic may leave Weave')
      return {sources:[
        {doi:'10.1234/real-study',title:'Example reference',published:[2025]},
        {doi:'https://example.invalid/',title:'Untrusted link',published:null},
      ]}
    }},
  }
  const realFetch=global.fetch
  let sourceReads=0
  global.fetch=async(url,opts)=>{
    sourceReads++
    const track=policy.EIGHT_STUDY_TRACKS.find(x=>url.endsWith('/'+x.path))
    assert(track)
    assert.equal(url,'https://raw.githubusercontent.com/ecezzstarr/system-bridge-frontend/'+mainSha+'/'+track.path)
    assert.equal(opts.redirect,'error')
    assert.equal(opts.headers,undefined)
    return new Response(track.markers.join('\n'))
  }
  try{
    await db.query('DROP TABLE IF EXISTS eight_background_study,weave_flame_launch_cases,client_customer_door_settlements,file_folder_purchases,hope_bridging_jobs,hope_bridging_evidence,weave_reach_delivery_requests,weave_reach_physical_job_records,users,notifications')
    const study=load('lib/eight-study.ts',deps)
    assert.deepEqual(await study.readEightStudy(),{latest:null,recent:[],runningSince:null})
    assert.equal(sourceReads,0)
    assert.equal(policy.eightStudyIntent('What did you learn?'),true)
    assert.equal(policy.eightStudyIntent('what did you learn and publish this'),false)

    assert.equal(operatorPolicy.workshopOperatorIds(undefined),null)
    assert.deepEqual(operatorPolicy.workshopOperatorIds('bad id'),[])
    await db.query('CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean)')
    await db.query('CREATE TABLE notifications(user_id uuid,type text,title text,content text,from_user_name text,link text)')
    await db.query("INSERT INTO users VALUES($1,'admin',true),($2,'admin',true),('10000000-0000-4000-8000-000000000003','agent',true),('10000000-0000-4000-8000-000000000004','admin',false)",[operator,other])
    process.env.WEAVE_WORKSHOP_ADMIN_IDS=operator+','+operator+',10000000-0000-4000-8000-000000000003,10000000-0000-4000-8000-000000000004'
    await db.query('CREATE TABLE weave_flame_launch_cases(state text,submitted_at timestamptz)')
    await db.query("INSERT INTO weave_flame_launch_cases VALUES('submitted',now()-interval '3 days'),('reviewing',now()),('approved',now())")
    await db.query('CREATE TABLE client_customer_door_settlements(created_at timestamptz)')
    await db.query("INSERT INTO client_customer_door_settlements VALUES(now()),(now()-interval '9 days')")
    await db.query("CREATE TABLE file_folder_purchases(status text,created_at timestamptz,payment_reference text)")
    await db.query("INSERT INTO file_folder_purchases VALUES('pending_admin_confirmation',now()-interval '30 hours','PRIVATE_HASH_OLD'),('pending_admin_confirmation',now(),'PRIVATE_HASH_NEW'),('pending_payment',now()-interval '5 days','UNPAID'),('confirmed',now()-interval '4 days','COMPLETED')")
    await db.query("CREATE TABLE hope_bridging_jobs(id integer,bridger_id uuid,stage text,connected_at timestamptz,verified_at timestamptz,mandate_confirmed_at timestamptz,mandate_confirmed_by uuid,paid_at timestamptz)")
    await db.query("CREATE TABLE hope_bridging_evidence(job_id integer,submitted_by uuid)")
    await db.query(`INSERT INTO hope_bridging_jobs VALUES
      (1,$1,'mandate',now()-interval '48 hours',now()-interval '40 hours',now()-interval '40 hours',$2,NULL),
      (2,$1,'mandate',now()-interval '48 hours',now()-interval '40 hours',now()-interval '40 hours',$2,now()),
      (3,$1,'review',now()-interval '25 hours',NULL,NULL,NULL,NULL),
      (4,$1,'review',now()-interval '48 hours',NULL,NULL,NULL,NULL),
      (5,$1,'mandate',now()-interval '48 hours',now()-interval '40 hours',now()-interval '40 hours',NULL,NULL)`,[operator,other])
    await db.query("INSERT INTO hope_bridging_evidence VALUES (1,$1),(2,$1),(3,$1),(4,$2),(5,$1)",[operator,other])
    await db.query("CREATE TABLE weave_reach_delivery_requests(id integer,status text,agent_compensation_ngn numeric)")
    await db.query("CREATE TABLE weave_reach_physical_job_records(request_id integer,evidence_submitted_at timestamptz,evidence_verified_at timestamptz,agent_paid_at timestamptz)")
    await db.query("INSERT INTO weave_reach_delivery_requests VALUES (1,'completed',6000),(2,'completed',1000),(3,'in_movement',2000),(4,'cancelled',1000),(5,'completed',0)")
    await db.query(`INSERT INTO weave_reach_physical_job_records VALUES
      (1,now()-interval '48 hours',now()-interval '26 hours',NULL),
      (2,now()-interval '48 hours',now()-interval '26 hours',now()),
      (3,now()-interval '10 hours',NULL,NULL),
      (4,now()-interval '10 hours',NULL,NULL),
      (5,now()-interval '48 hours',now()-interval '26 hours',NULL)`)
    await db.query("CREATE TABLE weave_stability_outreach_jobs(status text,created_at timestamptz,submitted_at timestamptz,verified_at timestamptz,paid_at timestamptz)")
    await db.query("INSERT INTO weave_stability_outreach_jobs VALUES ('draft',now()-interval '26 hours',NULL,NULL,NULL),('review',now(),now()-interval '2 hours',NULL,NULL),('verified',now(),now(),now()-interval '25 hours',NULL),('paid',now(),now(),now(),now())")
    const paidBefore=(await db.query('SELECT * FROM hope_bridging_jobs ORDER BY id')).rows
    const physicalBefore=(await db.query('SELECT * FROM weave_reach_physical_job_records ORDER BY request_id')).rows
    const expectedInput=await db.query('SELECT * FROM weave_flame_launch_cases ORDER BY state')
    const slot=policy.eightStudySlot()
    assert.deepEqual(await study.runEightStudy(),{status:'recorded',slot,notified:1})
    assert.equal((await study.runEightStudy()).status,'already-claimed')
    assert.equal(sourceReads,1)
    const notices=(await db.query('SELECT * FROM notifications')).rows
    assert.deepEqual(notices.map(n=>[n.user_id,n.from_user_name,n.link]),[[operator,'Eight','/admin/dashboard?eight-study='+slot]])
    assert(!notices[0].content.includes(mainSha),'Inbox notice contains no private evidence')
    assert.match(notices[0].content,/waiting operational handoff/)
    assert.doesNotMatch(notices[0].content,/payment|PRIVATE_HASH|folder-proof|6000/i)
    const report=(await study.readEightStudy()).latest.report
    assert.equal(report.source.markersMatched,true)
    assert.equal(report.source.sha,mainSha)
    assert.equal(report.research.sources.length,1)
    assert.equal(report.research.sources[0].doi,'10.1234/real-study')
    assert.deepEqual([report.company.launchWaiting,report.company.launchOlder48h,report.company.settled7d],[2,1,1])
    assert.deepEqual(report.company.continuity.map(x=>[x.id,x.waiting,x.older24h]),[
      ['folder-proof',2,1],['hope-credit',1,1],['stability-pay',1,1],
      ['hope-review',1,1],['stability-proof',1,0],['outreach-fund',1,1],['outreach-review',1,0],['outreach-pay',1,1],['launch-review',2,1]])
    assert.match(report.company.next,/File Folder payment proofs: 2 waiting/)
    assert.doesNotMatch(JSON.stringify(report),/PRIVATE_HASH|UNPAID|COMPLETED/)
    assert.deepEqual((await db.query('SELECT * FROM hope_bridging_jobs ORDER BY id')).rows,paidBefore)
    assert.deepEqual((await db.query('SELECT * FROM weave_reach_physical_job_records ORDER BY request_id')).rows,physicalBefore)
    assert.equal((await study.readEightStudyReply()).includes('2 launch reviews waiting'),true)
    assert.equal(sourceReads,1,'Reading the brief never starts a study')
    assert.deepEqual((await db.query('SELECT * FROM weave_flame_launch_cases ORDER BY state')).rows,expectedInput.rows)
    assert.equal(policy.compareEightStudies(report,report)[0],'No material change in the measured evidence for this track.')
    assert.match(policy.compareEightStudies(report,{...report,company:{...report.company,launchOlder48h:0}})[0],/1 → 0/)
    // Retry a crashed slot with a stale lease, not a current or completed lease.
    await db.query("UPDATE eight_background_study SET finished_at=NULL,started_at=now()-interval '12 minutes' WHERE slot=$1",[slot])
    await db.query('DROP TABLE client_customer_door_settlements')
    await db.query('ALTER TABLE hope_bridging_evidence RENAME COLUMN submitted_by TO inaccessible_fixture')
    await db.query("UPDATE file_folder_purchases SET status='confirmed' WHERE status='pending_admin_confirmation'")
    assert.deepEqual(await study.runEightStudy(),{status:'recorded',slot,notified:0})
    const revised=(await study.readEightStudy()).latest.report
    assert.equal(revised.company.settled7d,null)
    assert.deepEqual(revised.company.continuity.map(x=>[x.id,x.waiting]),[
      ['folder-proof',0],['hope-credit',null],['stability-pay',1],['hope-review',null],['stability-proof',1],['outreach-fund',1],['outreach-review',1],['outreach-pay',1],['launch-review',2]])
    assert.match(revised.company.next,/Verified physical jobs awaiting Agent payment/)
    assert.match(revised.company.next,/2 other queues are unverified/)
    assert.ok(policy.compareEightStudies(report,revised).some(x=>x.includes('current evidence unavailable')))
    assert.equal(sourceReads,2)

    assert.equal((await db.query('SELECT * FROM notifications')).rows.length,1)
    // No allowlist with multiple active admins must not fan out the report.
    delete process.env.WEAVE_WORKSHOP_ADMIN_IDS
    await db.query('DELETE FROM eight_background_study')
    assert.deepEqual(await study.runEightStudy(),{status:'recorded',slot,notified:0})
    await db.query("UPDATE users SET is_active=false WHERE id=$1",[other])
    await db.query('DELETE FROM eight_background_study')
    await db.query('DELETE FROM notifications')
    assert.deepEqual(await study.runEightStudy(),{status:'recorded',slot,notified:1})
    assert.equal((await db.query('SELECT user_id FROM notifications')).rows[0].user_id,operator)
    const route=load('app/api/cron/eight-study/route.ts',{
      'next/server':{NextResponse:Response},
      '@/lib/eight-study':study,
      '@/lib/weave-scheduler-auth':{hasWeaveSchedulerAuthority:async(_r,options)=>{
        assert.equal(options.allowSharedSecret,false)
        assert.equal(options.workflowPath,'.github/workflows/weave-eight-study.yml')
        return false
      }},
    })
    assert.equal((await route.GET(new Request('https://example.invalid'))).status,401)
    const inbox=load('app/api/eight/study/route.ts',{'next/server':{NextResponse:Response},
      '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:false})},'@/lib/eight-study':study,'@/lib/eight-continuity-policy':continuityPolicy})
    assert.equal((await inbox.GET(new Request('https://example.invalid'))).status,403)
    const allowed=load('app/api/eight/study/route.ts',{'next/server':{NextResponse:Response},
      '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:true})},'@/lib/eight-study':study,'@/lib/eight-continuity-policy':continuityPolicy})
    const snapshot=await allowed.GET({nextUrl:new URL('https://example.invalid?view=operations')})
    assert.equal(snapshot.headers.get('cache-control'),'private, no-store')
    const signal=await snapshot.json()
    assert.equal(signal.brief.slot,slot)
    assert.equal(signal.brief.production,'passed')
    assert.equal(signal.brief.companyHandoff,'stability-pay')
    assert.match(signal.brief.companyNext,/Verified physical jobs/)
    assert.equal(signal.recent,undefined)
    assert.equal(signal.brief.report,undefined)
    assert.equal(sourceReads,4)
    // The console’s assisted draft is a per-turn, opt-in, no-tool model call.
    let approval=true, modelCalls=0
    let sourceReceiptAvailable=false,sourceCommitChecks=0,releasePackageChecks=0
    const draftRoute=load('app/api/eight/dev/route.ts',{
      'next/server':{NextResponse:Response},
      '@google-cloud/vertexai':{VertexAI:class{
        getGenerativeModel(options,requestOptions){
          assert.equal(options.tools,undefined)
          assert.equal(requestOptions.timeout,22000)
          return {generateContent:async request=>{
            modelCalls++
            assert.deepEqual(request.contents,[{role:'user',parts:[{text:'Write a public welcome brief'}]}])
            return {response:{candidates:[{content:{parts:[{text:'A completed welcome draft.'}]}}]}}
          }}
        }
      }},
      '@/lib/auth-api':{getAuthUser:async()=>({role:'admin',id:operator})},
      '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>approval
        ?{authorized:true,session:{user:{id:operator}}}:{authorized:false}},
      '@/lib/db':{sql:async()=>[]},
      '@/lib/eight':{recordToScroll:async()=>{}},
      '@/lib/weave-laptop-worker':{eightReadOriginEvidence:async actor=>{assert.equal(actor,operator);return 'Synthetic receipt only'},eightReadSourceRehearsal:async actor=>{assert.equal(actor,operator);return 'Synthetic source receipt only'},eightPassedSourceReceipt:async actor=>{assert.equal(actor,operator);return sourceReceiptAvailable?{passed:true}:null}},
      '@/lib/eight-release-preparation':{readEightReleasePreparation:async sha=>{assert.equal(sha,'b'.repeat(40));releasePackageChecks++;return 'Synthetic package evidence'}},
      '@/lib/eight-source-commit-evidence':{readEightCommitEvidence:async(receipt,sha)=>{assert.equal(receipt.passed,true);assert.equal(sha,'b'.repeat(40));sourceCommitChecks++;return 'Synthetic exact candidate evidence'}},'@/lib/eight-constants':{},'@/lib/eight-web':{},'@/lib/personal-flame':{},
      '@/lib/eight-workshop-directory':load('lib/eight-workshop-directory.ts',{}),
      '@/lib/flame-web-search':{flameWebQuery:()=>null},
      '@/lib/flame-procedures':load('lib/flame-procedures.ts',{}),
      '@/lib/eight-study':study,'@/lib/eight-study-policy':policy,
      '@/lib/flame-institutional-intelligence':{publicResearchTopic:()=>null},
    })
    const prompt=(approvedExternal)=>({json:async()=>({mode:'assisted-draft',command:'Write a public welcome brief',
      approvedExternal,conversationHistory:[{role:'user',content:'Private earlier workshop detail'}]})})
    const releaseQuestion={json:async()=>({command:'Main checks passed but there is no Windows package. What remains?'})}
    assert.equal((await draftRoute.POST(prompt(false))).status,400)
    approval=false
    assert.equal((await draftRoute.POST(releaseQuestion)).status,403)
    assert.equal((await draftRoute.POST(prompt(true))).status,403)
    assert.equal(modelCalls,0)
    approval=true
    const procedure=await (await draftRoute.POST(releaseQuestion)).json()
    assert.equal(procedure.mode,'native')
    assert.match(procedure.message,/Expected SHA/)
    assert.equal(procedure.navigate,undefined)
    assert.equal(modelCalls,0)
    const origin=await (await draftRoute.POST({json:async()=>({command:'Check computer status'})})).json()
    assert.equal(origin.message,'Synthetic receipt only');assert.equal(modelCalls,0)
    const source=await (await draftRoute.POST({json:async()=>({command:'Check source rehearsal status'})})).json()
    assert.equal(source.message,'Synthetic source receipt only');assert.equal(modelCalls,0)
    const sourceCommit={json:async()=>({command:'Check source commit '+'b'.repeat(40)})}
    assert.match((await (await draftRoute.POST(sourceCommit)).json()).message,/No passed source rehearsal/)
    assert.equal(sourceCommitChecks,0)
    sourceReceiptAvailable=true;approval=false
    assert.equal((await draftRoute.POST(sourceCommit)).status,403);assert.equal(sourceCommitChecks,0)
    approval=true
    assert.equal((await (await draftRoute.POST(sourceCommit)).json()).message,'Synthetic exact candidate evidence')
    assert.equal(sourceCommitChecks,1);assert.equal(modelCalls,0)
    const releasePackage={json:async()=>({command:'Check release package '+'b'.repeat(40)})}
    approval=false;assert.equal((await draftRoute.POST(releasePackage)).status,403);assert.equal(releasePackageChecks,0)
    approval=true;assert.equal((await (await draftRoute.POST(releasePackage)).json()).message,'Synthetic package evidence')
    assert.equal(releasePackageChecks,1);assert.equal(modelCalls,0)
    const draft=await (await draftRoute.POST(prompt(true))).json()
    assert.equal(draft.mode,'assisted-draft')
    assert.equal(draft.message,'A completed welcome draft.')
    assert.equal(modelCalls,1)
    console.log('Eight background study: genuine PostgreSQL evidence, slot idempotency, stale recovery, source boundaries and separate operator access passed')
  }finally{
    if(oldAllowlist===undefined)delete process.env.WEAVE_WORKSHOP_ADMIN_IDS
    else process.env.WEAVE_WORKSHOP_ADMIN_IDS=oldAllowlist
    global.fetch=realFetch
    await db.end()
    if(owner){await owner.query('DROP DATABASE IF EXISTS weave_eight_study_test');await owner.end()}
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
