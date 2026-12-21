const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const {Pool}=require('pg')

function load(path,deps){
  const out={}
  const src=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:1,target:9}}).outputText
  new Function('exports','require',src)(out,name=>{
    if(!(name in deps))throw Error('Unmocked: '+name)
    return deps[name]
  })
  return out
}

async function run(){
  let db, parent
  const local=process.env.WEAVE_LEGION_PGLITE_MODULE
  if(local){ const {PGlite}=require(local); db=new PGlite() }
  else {
    const url=new URL(process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL||'')
    assert.equal(url.pathname,'/weave_switch_test','Disposable PostgreSQL required')
    parent=new Pool({connectionString:url.toString(),max:1})
    try{await parent.query('CREATE DATABASE weave_legion_referral_test')}
    catch(e){if(e.code!=='42P04')throw e}
    url.pathname='/weave_legion_referral_test'
    db=new Pool({connectionString:url.toString(),max:4})
  }
  const sql=async(parts,...vals)=>(await db.query(parts.reduce((s,v,i)=>s+(i?'$'+i:'')+v,''),vals)).rows
  const exec=async text=>local?db.exec(text):db.query(text)
  const {getLegionReferralCandidate}=load('lib/legion-referral.ts',{})
  const id=n=>'71000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const client=id(1),other=id(2),known=id(3),wrong=id(4),enterprise=id(5)
  try{
    await exec('DROP TABLE IF EXISTS file_folder_purchases, enterprise_applications, client_built_systems, users, bridger_agentic_purchases, enterprise_legions, legion_lifestyle_applications')
    assert.equal(await getLegionReferralCandidate(sql,client,'F-1',enterprise),null,'Legacy instance remains usable')
    await exec(`
      CREATE TABLE file_folder_purchases(id uuid DEFAULT gen_random_uuid(), client_id uuid, file_number text, bridger_id uuid, status text, confirmed_at timestamptz, created_at timestamptz DEFAULT now());
      CREATE TABLE users(id uuid, name text, username text, email text, role text, is_active boolean);
      CREATE TABLE enterprise_applications(id uuid, client_id uuid, file_number text, status text, enterprise_name text);
      CREATE TABLE client_built_systems(client_id uuid, file_number text, system_type text, status text);
      CREATE TABLE bridger_agentic_purchases(user_id uuid);
      CREATE TABLE enterprise_legions(source_user_id uuid,client_id uuid,active boolean, employment_status text);
      CREATE TABLE legion_lifestyle_applications(id uuid DEFAULT gen_random_uuid(), applicant_user_id uuid, applicant_role text, client_id uuid, enterprise_application_id uuid, file_number text, direction text, status text, note text, function_title text, profit_participation text);
    `)
    await sql`INSERT INTO users VALUES (${known}::uuid,'Ada','ada','private@example.test','bridger',true),(${wrong}::uuid,'Other','other','other@example.test','bridger',true)`
    await sql`INSERT INTO bridger_agentic_purchases VALUES (${known}::uuid),(${wrong}::uuid)`
    await sql`INSERT INTO enterprise_applications VALUES (${enterprise}::uuid,${client}::uuid,'F-1','approved','Example Bags')`
    await sql`INSERT INTO client_built_systems VALUES (${client}::uuid,'F-1','legion_quarters','active')`
    await sql`INSERT INTO file_folder_purchases(client_id,file_number,bridger_id,status,confirmed_at)
      VALUES (${client}::uuid,'F-1',${known}::uuid,'confirmed',NOW()-INTERVAL '1 hour'),
             (${client}::uuid,'F-1',${wrong}::uuid,'pending_admin_confirmation',NOW()),
             (${client}::uuid,'F-2',${wrong}::uuid,'confirmed',NOW()),
             (${other}::uuid,'F-1',${wrong}::uuid,'confirmed',NOW())`
    assert.deepEqual(await getLegionReferralCandidate(sql,client,'F-1',enterprise),{id:known,name:'Ada',pending_with_client:false})
    let notices=0, audit=0, standing=true
    const noop=async()=>{}
    const deps={
      'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},
      '@/lib/db':{sql,getPool:()=>local?{connect:async()=>({query:db.query.bind(db),release(){}})}:db}, '@/lib/client-vault':{resolveClientToken:async token=>token==='fixture-client'?client:null},
      '@/lib/enterprise-dream':{ensureEnterpriseDreamSchema:noop},'@/lib/legion-employment':{ensureLegionEmploymentSchema:noop},
      '@/lib/legion-referral':{getLegionReferralCandidate},
      '@/lib/client-growth-world':{getInstalledCapabilityTotals:async()=>({legionCapacityBonus:0})},
      '@/lib/client-monthly-subscription':{getClientMonthlyStanding:async()=>({active:standing})},
      '@/lib/agentic-bridger-purchase':{ensureAgenticBridgerPurchaseTable:noop},
      '@/lib/system-events':{recordSystemEvent:async e=>{assert.equal(e.payload.fromVerifiedReferral,true);audit++}},
      '@/lib/deposit-notifications':{notifyUser:async (who,n)=>{assert.equal(who,known);assert.equal(n.link,'/weave/lifestyles/legion');notices++}},
    }
    const {POST}=load('app/api/client/enterprise/legion-market/route.ts',deps)
    const send=(values={},auth=true)=>POST(new Request('https://weave.example/api/client/enterprise/legion-market',{
      method:'POST',headers:auth?{Authorization:'Bearer fixture-client'}:{},body:JSON.stringify({
        action:'invite_referral',userId:known,functionTitle:'Outreach',profitParticipation:'Agreed fixed amount per completed assignment',...values}),
    }))
    assert.equal((await send({},false)).status,401)
    assert.equal((await send({userId:wrong})).status,409)
    assert.equal((await send({profitParticipation:''})).status,400)
    standing=false
    assert.equal((await send()).status,403)
    standing=true
    await sql`INSERT INTO enterprise_legions SELECT gen_random_uuid(),${client}::uuid,true,'active' FROM generate_series(1,3)`
    assert.equal((await send()).status,409)
    await sql`DELETE FROM enterprise_legions`
    await sql`INSERT INTO enterprise_legions VALUES (${known}::uuid,${other}::uuid,true,'active')`
    assert.equal((await send()).status,409)
    await sql`DELETE FROM enterprise_legions`
    await sql`DELETE FROM bridger_agentic_purchases WHERE user_id=${known}::uuid`
    assert.equal((await send()).status,409)
    await sql`INSERT INTO bridger_agentic_purchases VALUES (${known}::uuid)`
    assert.equal(notices,0)
    assert.equal(audit,0)
    if(local)assert.equal((await send()).status,201)
    else {
      const results=await Promise.all([send(),send()])
      assert.deepEqual(results.map(r=>r.status).sort(),[200,201],'Racing invitations are once-only')
    }
    assert.equal((await (await send()).json()).alreadyPending,true)
    assert.equal(audit,1)
    assert.equal(notices,1)
    const [offer]=await sql`SELECT * FROM legion_lifestyle_applications`
    assert.equal(offer.direction,'client_invite')
    assert.equal(offer.status,'pending')
    assert.equal(offer.applicant_user_id,known)
    assert.equal(offer.profit_participation,'Agreed fixed amount per completed assignment')
    assert.equal((await sql`SELECT * FROM enterprise_legions`).length,0,'Invitation does not activate employment')
    console.log('PASS: verified own-folder referral, no private response fields, eligibility, written invitation, notification and no automatic employment')
  }finally{
    if(local)await db.close()
    else {await db.end(); await parent.end()}
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
