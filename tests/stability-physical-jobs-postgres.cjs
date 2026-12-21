const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const {Pool}=require('pg')
const {NextRequest}=require('next/server')

const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))
  throw Error('Use the isolated loopback Weave test database or embedded Postgres')
const uuid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0')
const people={
  forensic:{id:uuid(1),role:'bridger'},
  mandate:{id:uuid(2),role:'bridger'},
  manager:{id:uuid(3),role:'agent'},
  otherManager:{id:uuid(4),role:'agent'},
  agent:{id:uuid(5),role:'agent'},
  otherAgent:{id:uuid(6),role:'agent'},
  secondAgent:{id:uuid(7),role:'agent'},
  admin:{id:uuid(9),role:'admin'},
  client:{id:uuid(8),role:'client'}
}
const path='app/api/reach-delivery/requests/route.ts'
const source=fs.readFileSync(path,'utf8')
const helper='lib/reach-physical-jobs.ts'
function load(src,dependencies={}){
  const m={exports:{}}
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  vm.runInNewContext(js,{exports:m.exports,require:key=>dependencies[key]??require(key),console},{filename:path})
  return m.exports
}
const rules=load(fs.readFileSync(helper,'utf8'))
assert.equal(rules.reachFunding('9000.00','6000.00','3000.00',true).deferredNgn,3000)
assert.equal(rules.reachFunding(9000,6000,3000,false),null)
assert.equal(rules.reachFunding(9000,6001,3000,true),null)
assert.equal(rules.reachKobo('1.001'),null)
assert.equal(rules.reachDueDate('2029-02-29','2028-12-01'),null)

async function run(){
  let db,owner
  try{
    if(embedded){
      const {PGlite}=require(embedded)
      const server=new PGlite()
      db={query:async(sql,args)=>{const v=await server.query(sql,args);return {...v,rowCount:v.affectedRows??v.rows.length}},
        ddl:sql=>server.exec(sql),end:()=>server.close()}
    }else{
      const testUrl=new URL(url);testUrl.pathname='/weave_reach_jobs_test'
      owner=new Pool({connectionString:url,max:1})
      try{await owner.query('CREATE DATABASE weave_reach_jobs_test')}catch(e){if(e.code!=='42P04')throw e}
      db=new Pool({connectionString:testUrl.toString(),max:5})
      db.ddl=sql=>db.query(sql)
    }
    await db.ddl(`
      DROP TABLE IF EXISTS weave_reach_physical_job_records,weave_reach_delivery_requests,weave_regional_manager_agents,weave_regional_manager_appointments,enterprise_legions,users CASCADE;
      CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,name text,username text,is_active boolean NOT NULL DEFAULT true);
      CREATE TABLE weave_regional_manager_agents(regional_manager_user_id uuid,agent_user_id uuid,status text);
      CREATE TABLE weave_regional_manager_appointments(user_id uuid PRIMARY KEY,status text);
      CREATE TABLE enterprise_legions(source_user_id uuid,active boolean,employment_status text);
    `)
    for(const u of Object.values(people))await db.query('INSERT INTO users(id,role,name) VALUES($1,$2,$3)',[u.id,u.role,u.id])
    await db.query("INSERT INTO weave_regional_manager_appointments VALUES($1,'active'),($2,'active')",[people.manager.id,people.otherManager.id])
    await db.query("INSERT INTO weave_regional_manager_agents VALUES($1,$2,'active'),($1,$3,'active')",[people.manager.id,people.agent.id,people.secondAgent.id])
    const api=load(source,{
      '@/lib/auth-api':{getAuthUser:r=>people[r.headers.get('x-test-person')]??null},
      '@/lib/db':{getPool:()=>({...db,query:(sql,args)=>args?db.query(sql,args):db.ddl(sql).then(r=>Array.isArray(r)?r.at(-1):r)})},
      '@/lib/weave-guidance-departments':{getGuidanceStaffDepartments:u=>Object.entries(people).filter(([k,v])=>v.id===u.id&&['mandate','forensic'].includes(k)).map(([k])=>k)},
      '@/lib/reach-physical-jobs':rules
    })
    const endpoint='http://localhost/api/reach-delivery/requests'
    async function invoke(person,data=null,view='forensic'){
      const req=new NextRequest(endpoint+'?view='+view,{method:data?'POST':'GET',headers:{'x-test-person':person,'content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})})
      const res=await api[data?'POST':'GET'](req)
      return {...await res.json(),http:res.status}
    }
    const submitted=await invoke('',{action:'submit',kind:'lawful_task',senderName:'Sample Sender',senderPhone:'07000000000',
      recipientName:'Sample School',originAddress:'Synthetic pickup',destinationAddress:'Synthetic bank',
      requestDetails:'Pay school departmental dues and return the original deposit slip.',consentConfirmed:true})
    assert.equal(submitted.status,'submitted')
    const legacy=(await db.query('SELECT id FROM weave_reach_delivery_requests')).rows[0]
    const go=(person,action,extra={})=>invoke(person,{action,requestId:legacy.id,...extra})
    const track=(action='status',extra={})=>invoke('',{action,trackingCode:submitted.trackingCode,...extra})
    assert.equal((await invoke('client',null,'unsupported')).http,400)
    assert.equal((await invoke('client',null,'agent')).http,403)
    const publication={jobLabel:'Bank deposit and receipt',serviceArea:'Warri'}
    assert.equal((await invoke('',null,'admin_jobs')).http,401)
    for(const role of ['client','agent','manager','mandate','forensic']){
      assert.equal((await invoke(role,null,'admin_jobs')).http,403)
    }
    assert.equal((await invoke('admin',null,'admin_jobs')).jobs.length,0)
    assert.equal((await go('admin','publish_job',publication)).http,409)
    assert.equal((await go('admin','quote',{})).http,403)
    assert.equal((await go('forensic','quote',{itemCostNgn:4500,travelCostNgn:2000,agentCompensationNgn:1500,otherCostNgn:0,companyProfitNgn:1000})).quotedTotalNgn,9000)
    assert.equal((await go('mandate','issue_ticket')).success,true)
    assert.equal((await track('accept')).success,true)
    assert.equal((await go('mandate','confirm_funding',{receivedAmount:6000,fundingReference:'PAY-6000'})).http,400)
    assert.equal((await go('mandate','refer_obstacle',{managerId:people.manager.id})).success,true)
    const regional=await invoke('manager',null,'regional')
    assert.equal(regional.requests.length,1)
    assert.equal(regional.requests[0].sender_name,undefined)
    assert.equal((await invoke('otherManager',null,'regional')).requests.length,0)
    const terms={amount:3000,dueDate:'2090-01-01',terms:'Pay the agreed remaining amount to Weave later; no late fee.'}
    assert.equal((await go('otherManager','offer_pay_later',terms)).http,403)
    assert.equal((await go('manager','offer_pay_later',terms)).success,true)
    assert.equal((await track('accept_pay_later',{...terms,amount:2999})).success,false)
    assert.equal((await track('accept_pay_later',terms)).success,true)
    assert.equal((await go('mandate','confirm_funding',{receivedAmount:6000,fundingReference:'PAY-6000'})).http,400)
    assert.equal((await go('mandate','confirm_funding',{receivedAmount:6000,fundingReference:'PAY-6000',coverageReference:'APPROVED-COVER-3000'})).success,true)
    const queue=await invoke('admin',null,'admin_jobs')
    assert.equal(queue.http,200)
    assert.equal(queue.jobs.length,1)
    assert.deepEqual(Object.keys(queue.jobs[0]).sort(),['agent_compensation_ngn','id','public_reference','regional_manager_id','travel_cost_ngn'])
    assert.equal(queue.jobs[0].regional_manager_id,people.manager.id)
    assert.deepEqual(queue.managers.map(m=>Object.keys(m).sort()),[['id','name'],['id','name']])
    assert.equal((await go('client','publish_job',publication)).http,403)
    assert.equal((await go('forensic','publish_job',publication)).http,403)
    assert.equal((await go('admin','assign_agent',{agentId:people.agent.id})).http,403)
    assert.equal((await go('admin','publish_job',{...publication,serviceArea:'14 Private Lane'})).http,400)
    assert.equal((await go('admin','publish_job',{...publication,managerId:people.otherManager.id})).success,true)
    assert.equal((await go('mandate','publish_job',publication)).success,false)
    assert.equal((await invoke('admin',null,'admin_jobs')).jobs.length,0)
    const mandatePosted=await invoke('mandate',null,'mandate')
    const posted=mandatePosted.requests.find(row=>row.id===legacy.id)
    const handoff=rules.reachMandatePostedHandoff('mandate',posted)
    assert.match(handoff.next,/eligible Stability Agent in that operation/)
    assert.match(handoff.note,/does not confirm that an Agent is available/)
    assert.doesNotMatch(JSON.stringify(handoff),/Sample Sender|Synthetic pickup|APPROVED-COVER|81000000/)
    assert.equal(rules.reachMandatePostedHandoff('forensic',posted),null)
    for(const state of [{posted_at:null},{regional_manager_id:null},{received_at_release:null},{status:'assigned'},{request_kind:'item'}])
      assert.equal(rules.reachMandatePostedHandoff('mandate',{...posted,...state}),null)
    assert.equal((await invoke('client',null,'mandate')).http,403)
    assert.match(fs.readFileSync('app/(app)/weave/reach-delivery/page.tsx','utf8'),/reachMandatePostedHandoff\(view,row\)/)
    const market=(await invoke('agent',null,'agent')).market
    assert.equal(market.length,1)
    assert.equal(market[0].job_label,'Bank deposit and receipt')
    assert.equal(market[0].request_details,undefined)
    assert.equal(market[0].sender_name,undefined)
    assert.equal((await invoke('otherAgent',null,'agent')).market.length,0)
    assert.equal((await go('otherAgent','claim_job')).success,false)
    const claims=await Promise.all(['agent','secondAgent'].map(p=>go(p,'claim_job')))
    assert.equal(claims.filter(v=>v.success).length,1)
    const picked=claims[0].success?'agent':'secondAgent'
    assert.equal((await invoke(picked,null,'agent')).requests[0].pay_later_amount,undefined)
    assert.equal((await go(picked,'start_movement')).success,true)
    assert.equal((await go(picked,'complete',{evidenceKind:'original_receipt',evidenceReference:'ORIGINAL-QA-1'})).success,true)
    assert.equal((await track()).request.evidencePending,true)
    assert.equal((await go('forensic','return_evidence',{evidenceReference:'ORIGINAL-QA-1',evidenceNote:'Provide the original reference instead.'})).success,true)
    assert.equal((await go(picked,'complete',{evidenceKind:'original_receipt',evidenceReference:'ORIGINAL-QA-2'})).success,true)
    assert.equal((await go('forensic','verify_completion',{evidenceReference:'ORIGINAL-QA-1'})).success,false)
    assert.equal((await go('forensic','verify_completion',{evidenceReference:'ORIGINAL-QA-2'})).success,true)
    const checked=(await track()).request
    assert.equal(checked.status,'completed')
    assert.equal(checked.evidenceVerified,true)
    assert.equal(checked.paymentReceived,6000)
    assert.equal(Number(checked.outstanding),3000)
    assert.equal(checked.evidenceReference,undefined)
    assert.equal((await go('admin','settle_agent_fee',{receivedAmount:1500,agentPaymentReference:'AGENT-QA-1'})).http,403)
    assert.equal((await go('forensic','settle_agent_fee',{receivedAmount:1400,agentPaymentReference:'AGENT-QA-1'})).success,false)
    assert.equal((await go('forensic','settle_agent_fee',{receivedAmount:1500,agentPaymentReference:'AGENT-QA-1'})).success,true)
    assert.equal(Number((await track()).request.outstanding),3000)
    assert.equal(Boolean((await invoke(picked,null,'agent')).requests[0].agent_paid_at),true)
    assert.equal((await go('forensic','settle_deferred',{receivedAmount:1500,settlementReference:'LATER-QA-1'})).success,false)
    assert.equal((await go('forensic','settle_deferred',{receivedAmount:3000,settlementReference:'LATER-QA-1'})).success,true)
    assert.equal((await go('forensic','settle_deferred',{receivedAmount:3000,settlementReference:'LATER-QA-1'})).success,false)
    const final=(await track()).request
    assert.equal(final.outstanding,0);assert.equal(final.paymentReceived,9000);assert.equal(final.settlementVerified,true)
    await db.ddl(fs.readFileSync('migrations/20261220_stability_physical_jobs.sql','utf8'))
    const publishingPage=fs.readFileSync('app/(app)/admin/job-publishing/page.tsx','utf8')
    const adminCatalog=fs.readFileSync('lib/admin-workplace-catalog.ts','utf8')
    const department=fs.readFileSync('lib/department-buildings.ts','utf8')
    const bridging=fs.readFileSync('components/bridger/bridging-workspace.tsx','utf8')
    assert.ok(adminCatalog.includes('/admin/job-publishing')&&department.includes('/admin/job-publishing'))
    assert.ok(publishingPage.includes('/admin/bridging#publish-bridger-job')&&bridging.includes('id="publish-bridger-job"'))
    console.log('PASS: physical job release, Regional Manager scope, Client consent, private claiming, original evidence, and independent settlement')
  }finally{if(db)await db.end();if(owner)await owner.end()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
