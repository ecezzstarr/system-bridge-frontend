const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const vm=require('node:vm')
const {NextRequest,NextResponse}=require('next/server')
const file='app/api/eight/job-publishing/route.ts'
function load(path,deps={}){
  const m={exports:{}}
  const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  vm.runInNewContext(code,{exports:m.exports,require:key=>key in deps?deps[key]:require(key),console,process:{env:{NEXTAUTH_SECRET:'synthetic-test-secret'}},Buffer,URL},{filename:path})
  return m.exports
}
const signature=load('lib/eight-job-review.ts')
const reach=load('lib/reach-physical-jobs.ts')
const workshopConsole=fs.readFileSync('components/eight-primary-console.tsx','utf8')
const ui=fs.readFileSync('components/eight-job-publisher.tsx','utf8')
assert.ok(workshopConsole.includes('<EightJobPublisher')&&ui.includes("confirm:true,review:review.review"))
const job={id:'80000000-0000-4000-8000-000000000001',public_reference:'WR-TEST',regional_manager_id:null,agent_compensation_ngn:'1500.00',travel_cost_ngn:'2000.00'}
const manager={id:'80000000-0000-4000-8000-000000000002',name:'Test RM'}
const calls=[]
const hopePolicy=load('lib/hope-bridging-policy.ts')
const hope=load('lib/hope-bridging.ts',{
  '@/lib/hope-bridging-policy':hopePolicy,
  ...Object.fromEntries(['db','deposit-notifications','trx-payment','hope-bridging-credit','weave-guidance-departments','regional-manager-commission','hope-bridging-schema'].map(name=>['@/lib/'+name,{}]))
})
const outreach=load('lib/stability-company-outreach.ts',{'@/lib/db':{},'@/lib/reach-physical-jobs':reach})
const api=load(file,{
  '@/lib/stability-company-outreach':{...outreach,readStabilityOutreach:async()=>({managers:[manager]}),mutateStabilityOutreach:async(actor,positions,body)=>{calls.push([actor.id,body]);return {id:'synthetic-visit',status:'draft'}}},
  '@/lib/eight-job-review':signature,
  '@/lib/reach-physical-jobs':reach,
  '@/lib/auth-api':{getAuthUser:req=>{
    const name=req.headers.get('x-who')
    return name?{id:name,role:name==='client'?'client':'admin'}:null
  }},
  '@/lib/workshop-auth':{requireWorkshopAuthorization:req=>{
    const id=req.headers.get('x-who')
    return id==='admin'||id==='secondAdmin'?{authorized:true,session:{user:{id}}}:id==='mismatch'?{authorized:true,session:{user:{id:'admin'}}}:{authorized:false}
  }},
  '@/lib/hope-bridging':{...hope,mutateBridging:(actor,body)=>{calls.push([actor.id,body]);return {id:'synthetic-hope-job'}}},
  '@/app/api/reach-delivery/requests/route':{
    GET:req=>{
      assert.equal(req.nextUrl.searchParams.get('view'),'admin_jobs')
      return NextResponse.json({success:true,jobs:[job],managers:[manager]})
    },
    POST:async req=>{calls.push([req.headers.get('x-who'),await req.json()]);return NextResponse.json({success:true,message:'Physical job published.'})}
  }
})
async function invoke(who,payload){
  const req=new NextRequest('https://weave.test/api/eight/job-publishing',{method:payload?'POST':'GET',headers:{...(who?{'x-who':who}:{}),'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})})
  const response=await api[payload?'POST':'GET'](req)
  return {status:response.status,data:await response.json()}
}
async function run(){
  const raw={action:'prepare',kind:'bridger',platform:' TikTok ',username:'@PublicShop',occupation:'Bag maker',profileUrl:'https://www.tiktok.com/@PublicShop',priceNgn:5000}
  for(const identity of ['', 'client', 'unappointed','mismatch']){
    assert.equal((await invoke(identity)).status,403)
    assert.equal((await invoke(identity,raw)).status,403)
  }
  const generated=await invoke('admin',raw)
  assert.equal(generated.status,200)
  const {review,details}=generated.data
  assert.equal(details.platform,'tiktok')
  assert.equal(details.username,'publicshop')
  assert.equal((await invoke('admin',{...raw,priceNgn:299})).status,400)
  assert.equal((await invoke('admin',{...raw,profileUrl:'http://example.com'})).status,400)
  assert.equal((await invoke('admin',{action:'publish',review})).status,400)
  assert.equal((await invoke('secondAdmin',{action:'publish',review,confirm:true})).status,409)
  assert.equal((await invoke('admin',{action:'publish',review:'b'+review.slice(1),confirm:true})).status,409)
  assert.equal(calls.length,0,'prepare and denied confirmations must never post')
  assert.equal((await invoke('admin',{action:'publish',review,confirm:true,priceNgn:10000})).status,200)
  assert.equal(calls[0][1].priceNgn,5000,'the reviewed amount cannot be changed in the confirmation request')
  assert.equal(calls[0][1].action,'publish')
  const agentRequest={action:'prepare',kind:'agent',requestId:job.id,managerId:manager.id,jobLabel:'Document pickup or delivery',serviceArea:'Warri'}
  assert.equal((await invoke('admin',{...agentRequest,serviceArea:'12 Private Street'})).status,400)
  const agent=await invoke('admin',agentRequest)
  assert.equal(agent.data.details.fee,'1500.00')
  assert.equal(agent.data.details.manager,'Test RM')
  job.agent_compensation_ngn='2000.00'
  assert.equal((await invoke('admin',{action:'publish',review:agent.data.review,confirm:true})).status,409)
  assert.equal(calls.length,1)
  job.agent_compensation_ngn='1500.00'
  assert.equal((await invoke('admin',{action:'publish',review:agent.data.review,confirm:true,serviceArea:'Different town'})).status,200)
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1][1])),{requestId:job.id,managerId:manager.id,jobLabel:'Document pickup or delivery',serviceArea:'Warri',action:'publish_job'})
  const visit={action:'prepare',kind:'outreach',companyName:'Fixture hotel',serviceArea:'Fixture district',publicAddress:'Fixture Public Address',assignment:'Introduce Weave to a willing business manager.',rewardNgn:6000,transportNgn:500,managerId:manager.id}
  const prepared=await invoke('admin',visit);assert.equal(prepared.status,200);assert.equal(calls.length,2)
  assert.equal((await invoke('secondAdmin',{action:'publish',review:prepared.data.review,confirm:true})).status,409)
  assert.equal((await invoke('admin',{action:'publish',review:prepared.data.review,confirm:true,rewardNgn:9999})).status,200)
  assert.equal(calls[2][1].rewardNgn,6000);assert.equal(calls[2][1].action,'create');assert.match(calls[2][1].draftKey,/^[0-9a-f]{64}$/)
  const expiring=signature.issueJobReview('admin',{},'secret',0)
  assert.equal(signature.recoverJobReview('admin',expiring,'secret',300001),null)
  console.log('PASS: Eight authorizations, exact signed review, changed-terms rejection, and both existing publishers')
}
run().catch(error=>{console.error(error);process.exitCode=1})
