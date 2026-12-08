const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')

function load(path, deps){
  const m={exports:{}}
  const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
  new Function('module','exports','require',compiled)(m,m.exports,n=>Object.hasOwn(deps,n)?deps[n]:require(n))
  return m.exports
}
const policy=load('lib/eight-study-policy.ts',{})
const mainSha='5'.repeat(40)
async function run(){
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
  const deps={'server-only':{},'@/lib/db':{sql,getPool:()=>db},'@/lib/eight-study-policy':policy,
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
    await db.query('DROP TABLE IF EXISTS eight_background_study,weave_flame_launch_cases,client_customer_door_settlements')
    const study=load('lib/eight-study.ts',deps)
    assert.deepEqual(await study.readEightStudy(),{latest:null,recent:[],runningSince:null})
    assert.equal(sourceReads,0)
    assert.equal(policy.eightStudyIntent('What did you learn?'),true)
    assert.equal(policy.eightStudyIntent('what did you learn and publish this'),false)

    await db.query('CREATE TABLE weave_flame_launch_cases(state text,submitted_at timestamptz)')
    await db.query("INSERT INTO weave_flame_launch_cases VALUES('submitted',now()-interval '3 days'),('reviewing',now()),('approved',now())")
    await db.query('CREATE TABLE client_customer_door_settlements(created_at timestamptz)')
    await db.query("INSERT INTO client_customer_door_settlements VALUES(now()),(now()-interval '9 days')")
    const expectedInput=await db.query('SELECT * FROM weave_flame_launch_cases ORDER BY state')
    const slot=policy.eightStudySlot()
    assert.equal((await study.runEightStudy()).status,'recorded')
    assert.equal((await study.runEightStudy()).status,'already-claimed')
    assert.equal(sourceReads,1)
    const report=(await study.readEightStudy()).latest.report
    assert.equal(report.source.markersMatched,true)
    assert.equal(report.source.sha,mainSha)
    assert.equal(report.research.sources.length,1)
    assert.equal(report.research.sources[0].doi,'10.1234/real-study')
    assert.deepEqual([report.company.launchWaiting,report.company.launchOlder48h,report.company.settled7d],[2,1,1])
    assert.equal((await study.readEightStudyReply()).includes('2 launch reviews waiting'),true)
    assert.equal(sourceReads,1,'Reading the brief never starts a study')
    assert.deepEqual((await db.query('SELECT * FROM weave_flame_launch_cases ORDER BY state')).rows,expectedInput.rows)
    assert.equal(policy.compareEightStudies(report,report)[0],'No material change in the measured evidence for this track.')
    assert.match(policy.compareEightStudies(report,{...report,company:{...report.company,launchOlder48h:0}})[0],/1 → 0/)
    // Retry a crashed slot with a stale lease, not a current or completed lease.
    await db.query("UPDATE eight_background_study SET finished_at=NULL,started_at=now()-interval '12 minutes' WHERE slot=$1",[slot])
    await db.query('DROP TABLE client_customer_door_settlements')
    assert.equal((await study.runEightStudy()).status,'recorded')
    assert.equal((await study.readEightStudy()).latest.report.company.settled7d,null)
    assert.equal(sourceReads,2)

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
      '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized:false})},'@/lib/eight-study':study})
    assert.equal((await inbox.GET(new Request('https://example.invalid'))).status,403)
    assert.equal(sourceReads,2)
    console.log('Eight background study: genuine PostgreSQL evidence, slot idempotency, stale recovery, source boundaries and separate operator access passed')
  }finally{
    global.fetch=realFetch
    await db.end()
    if(owner){await owner.query('DROP DATABASE IF EXISTS weave_eight_study_test');await owner.end()}
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
