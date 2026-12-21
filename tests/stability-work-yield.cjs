const assert=require('node:assert/strict')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const alias=id=>createHash('sha256').update('stability-work-yield:'+id).digest('hex')
const ts=require('typescript')
const {NextResponse}=require('next/server')
const {Pool}=require('pg')
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))
  throw Error('Use the isolated loopback test database or embedded PostgreSQL.')
function load(file,mocks={}){
  const m={exports:{}}
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
  new Function('module','exports','require',code)(m,m.exports,id=>mocks[id]||require(id))
  return m.exports
}
const region='d1040000-0000-4000-8000-000000000001'
const other='d1050000-0000-4000-8000-000000000002'
const helper=load('lib/stability-work-yield.ts')
async function run(){
  const pg=embedded?new (require(embedded).PGlite)():new Pool({connectionString:url,max:1})
  const client=embedded?pg:await pg.connect()
  let queries=0
  const db={query:(...args)=>{queries++;return client.query(...args)}}
  try{
    await client.query('BEGIN')
    await client.query('CREATE TEMP TABLE users(id uuid PRIMARY KEY)')
    await client.query('INSERT INTO users VALUES($1),($2)',[region,other])
    await client.query('CREATE TEMP TABLE weave_reach_delivery_requests(id int PRIMARY KEY,request_kind text,status text,assigned_agent_id uuid,movement_started_at timestamptz,agent_compensation_ngn numeric,private_contact text)')
    await client.query('CREATE TEMP TABLE weave_reach_physical_job_records(request_id int PRIMARY KEY,regional_manager_id uuid,posted_at timestamptz,evidence_verified_at timestamptz,agent_paid_at timestamptz,pay_later_accepted_at timestamptz,pay_later_amount numeric,settled_at timestamptz,private_receipt text)')
    const add=async(id,{age=60,status='funding_confirmed',operation=region,kind='lawful_task',assigned=false,moved=false,verified=false,paid=false,deferred=false,settled=false}={})=>{
      await client.query(`INSERT INTO weave_reach_delivery_requests VALUES($1,$2,$3,$4::uuid,CASE WHEN $5 THEN NOW()-INTERVAL '8 minutes' END,1000,'PRIVATE-TEL')`,[id,kind,status,assigned?region:null,moved])
      await client.query(`INSERT INTO weave_reach_physical_job_records VALUES($1,$2,NOW()-$3::int*INTERVAL '1 minute',
        CASE WHEN $4 THEN NOW()-INTERVAL '5 minutes' END,CASE WHEN $5 THEN NOW()-INTERVAL '3 minutes' END,
        CASE WHEN $6 THEN NOW()-INTERVAL '1 day' END,CASE WHEN $6 THEN 700 END,CASE WHEN $7 THEN NOW()-INTERVAL '2 minutes' END,'PRIVATE-RECEIPT')`,
        [id,operation,age,verified,paid,deferred,settled])
    }
    await add(1,{age:130})
    await add(2,{age:90,status:'in_movement',assigned:true,moved:true})
    await add(3,{status:'completed',assigned:true,moved:true,verified:true,paid:true,deferred:true})
    await add(4,{status:'completed',assigned:true,verified:false,deferred:true,settled:true})
    await add(5,{age:15*24*60})
    await add(6,{age:17*24*60,status:'completed',assigned:true,verified:true,paid:true})
    await add(7,{operation:other})
    await add(8,{kind:'item'})
    await add(9,{age:-15})
    await add(10,{status:'cancelled'})
    await add(11,{age:14*24*60,status:'assigned',assigned:true})
    const route=load('app/api/admin/company-movement/route.ts',{
      '@/lib/auth-api':{getAuthUser:req=>req.user},
      '@/lib/db':{getPool:()=>db},
      '@/lib/stability-work-yield':helper,
      '@/lib/burning-river-company-time':{},
    })
    const call=(role,operation)=>route.GET({user:role?{role}:null,url:'https://test/api/admin/company-movement?view=stability-work-yield'+(operation===undefined?'':'&operation='+encodeURIComponent(operation))})
    for(const role of [null,'agent','bridger','client'])assert.equal((await call(role,alias(region))).status,403)
    assert.equal((await call('admin',"bad'")).status,400)
    assert.equal(queries,0)
    const choices=await (await call('admin')).json()
    assert.equal(choices.operations.length,2)
    assert(!JSON.stringify(choices).includes(region))
    assert.equal(Object.keys(choices.operations[0]).length,2)
    const res=await call('admin',alias(region))
    assert.equal(res.status,200)
    assert.match(res.headers.get('cache-control'),/no-store/)
    const payload=await res.json()
    assert.equal(payload.days,14)
    assert.deepEqual(payload.counts,{posted:6,assigned:4,started:2,verified:1,waiting_assignment:1,assigned_open:2,completion_unknown:1,closed_without_completion:1,
      older_open:1,oldest_open_hours:336,oldest_backlog_hours:360,verified_with_agent_fee:1,agent_fee_paid:1,accepted_repayments:2,client_repaid:1})
    assert(!JSON.stringify(payload).match(/PRIVATE|700|1000|d1040000/))
    const next=await (await call('admin',alias(other))).json()
    assert.equal(next.counts.posted,1)
    assert.equal(next.counts.verified,0)
    assert.equal((await call('admin',alias('d1090000-0000-4000-8000-000000000001'))).status,404)
    console.log('PASS: authorized Work Yield entry point, region isolation, exact cohort boundary, one count per job, older backlog, independent payment states and privacy')
  }finally{
    await client.query('ROLLBACK')
    if(!embedded)client.release()
    if(embedded)await pg.close();else await pg.end()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
