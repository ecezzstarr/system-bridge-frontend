import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Client} from 'pg'
import {echoHopeIntent,hopeFollowupDay} from '../lib/echo-hope-intent'

async function main(){
  assert.deepEqual(echoHopeIntent('Work on Ada’s Shop'),{kind:'focus',name:"Ada's Shop"})
  assert.deepEqual(echoHopeIntent('I bought a charger there yesterday. Help me start a conversation.'),{kind:'draft',detail:'I bought a charger there yesterday'})
  assert.equal(echoHopeIntent('She’s interested, but only after Christmas')?.kind,'clarify')
  assert.deepEqual(echoHopeIntent('She is interested; follow up tomorrow.'),{kind:'followup',note:'She is interested',date:'tomorrow'})
  assert.equal(echoHopeIntent('Send it on WhatsApp'),null)
  assert.equal(hopeFollowupDay('2027-02-29','2027-02-01','2027-02-02'),null)
  assert.equal(hopeFollowupDay('2028-02-29','2028-02-01','2028-02-02'),'2028-02-29')
  assert.equal(hopeFollowupDay('tomorrow','2027-02-01','2027-02-02'),'2027-02-02')
  assert.equal(hopeFollowupDay('2027-01-31','2027-02-01','2027-02-02'),null)
  console.log('PASS: native Hope commands, ambiguous dates and Lagos date validation')
  const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!url)return
  const parsed=new URL(url)
  assert(['127.0.0.1','localhost'].includes(parsed.hostname),'Only isolated local PostgreSQL fixtures are supported')
  const db=new Client({connectionString:url})
  await db.connect()
  const schema='echo_hope_test_'+randomUUID().replaceAll('-','')
  await db.query('CREATE SCHEMA '+schema)
  parsed.searchParams.set('options','-c search_path='+schema+',public')
  process.env.DATABASE_URL=parsed.toString()
  const {getPool,sql}=await import('../lib/db')
  const {ensureMarketTables}=await import('../lib/market')
  const {echoHopeSnapshot,echoHopeTurn}=await import('../lib/echo-hope-work')
  const a=randomUUID(),b=randomUUID()
  const record=async(owner:string,name:string)=>{
    const [c]=await sql`INSERT INTO market_prospect_contacts(name,phone,status) VALUES(${name},'test-only','contacted') RETURNING id`
    const [o]=await sql`INSERT INTO market_prospect_outreach(contact_id,bridger_id) VALUES(${c.id},${owner}) RETURNING id`
    return o.id
  }
  const run=async(owner:string,message:string,focus:string|null=null,id=randomUUID())=>{
    const intent=echoHopeIntent(message)
    assert(intent)
    const result=await echoHopeTurn(owner,id,message,intent,focus)
    const [turn]=await sql`SELECT response,private_work FROM weave_personal_flame_turns WHERE user_id=${owner} AND id=${id}`
    assert.equal(turn?.private_work,true)
    return {...result,text:turn.response}
  }
  try{
    await sql`CREATE TABLE users(id uuid PRIMARY KEY)`
    await sql`CREATE TABLE bridge_ais(id uuid PRIMARY KEY)`
    await sql`CREATE TABLE weave_personal_flame_turns(id uuid PRIMARY KEY,user_id uuid,instruction text,response text,mode text,private_work boolean)`
    await sql`INSERT INTO users VALUES(${a}),(${b})`
    assert.equal(await ensureMarketTables(),true)
    const ada=await record(a,"Ada's Shop"),chidi=await record(a,'Chidi Market')
    await record(a,'Chidi Outlet')
    const hidden=await record(b,'Hidden Shop')
    assert.match((await run(a,'Work on Hidden Shop')).text,/could not find/)
    assert.match((await run(a,'Work on Chidi')).text,/More than one/)
    assert.match((await run(a,'Work on Ada’s Shop')).text,/Working on Ada/)
    assert.deepEqual(await echoHopeSnapshot(a),{due:0,focus:ada})
    assert.match((await run(a,'I bought a charger there yesterday. Help me start a conversation.',ada)).text,/charger/)
    const id=randomUUID()
    assert.match((await run(a,'She is interested; follow up today',ada,id)).text,/Follow-up saved for Ada/)
    assert.equal((await run(a,'She is interested; follow up today',ada,id)).performed,false)
    assert.equal((await run(a,'Close this follow-up',ada,id)).conflict,true)
    assert.deepEqual(await echoHopeSnapshot(a),{due:1,focus:ada})
    assert.match((await run(a,'Resume my Hope work')).text,/Saved draft/)
    assert.match((await run(a,'Show my due follow-ups')).text,/She is interested/)
    assert.deepEqual(await echoHopeSnapshot(b),{due:0,focus:null})
    assert.match((await run(b,'Follow up tomorrow',ada)).text,/no active Hope prospect/)
    await run(a,'Work on Chidi Market')
    assert.deepEqual(await echoHopeSnapshot(a),{due:1,focus:chidi})
    assert.match((await run(a,'Follow up tomorrow',ada)).text,/active Hope prospect changed/)
    assert.match((await run(a,'Follow up tomorrow',hidden)).text,/active Hope prospect changed/)
    await sql`UPDATE market_prospect_outreach SET status='invalid_number' WHERE id=${chidi}`
    assert.match((await run(a,'Resume my Hope work')).text,/no active Hope prospect/)
    await run(a,'Work on Ada’s Shop')
    assert.match((await run(a,'Close this follow-up',ada)).text,/complete/)
    assert.equal((await echoHopeSnapshot(a)).due,0)
    const [original]=await sql`SELECT status,sent_at FROM market_prospect_outreach WHERE id=${ada}`
    assert.deepEqual(original,{status:'pending',sent_at:null})
    console.log('PASS: PostgreSQL continuity, owned records only, stale focus, due work and idempotent replay')
  }finally{
    await getPool().end()
    await db.query('DROP SCHEMA '+schema+' CASCADE')
    await db.end()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
