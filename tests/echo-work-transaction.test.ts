import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Client,type PoolClient} from 'pg'

async function main(){
  const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!url)return
  const parsed=new URL(url)
  assert(['localhost','127.0.0.1'].includes(parsed.hostname),'Use an isolated local PostgreSQL fixture')
  const control=new Client({connectionString:url})
  await control.connect()
  const schema='echo_tx_test_'+randomUUID().replaceAll('-','')
  await control.query('CREATE SCHEMA '+schema)
  parsed.searchParams.set('options','-c search_path='+schema+',public')
  process.env.DATABASE_URL=parsed.toString()
  const {sql,getPool}=await import('../lib/db')
  const {ensureFlameUsage}=await import('../lib/flame-usage')
  const {prepareEchoWork,confirmEchoWork,readEchoWorkReceipts,receiptReflection}=await import('../lib/echo-work-operations')
  const owner=randomUUID(),other=randomUUID()
  const spec={key:'stability_outlet_receipt',role:'agent',title:'Record outlet receipt',department:'Stability',href:'/agent/distribution',linkLabel:'Open record'} as const
  const fixture=async()=>prepareEchoWork(owner,spec,'Record outlet receipt',{example:true},'Fixture review')
  try{
    await sql`CREATE TABLE users(id uuid PRIMARY KEY)`
    await sql`INSERT INTO users VALUES(${owner}),(${other})`
    await sql`CREATE TABLE weave_personal_flame_turns(id bigint GENERATED ALWAYS AS IDENTITY,user_id uuid,
      instruction text,response text,mode text,movement jsonb,private_work boolean,department_work_role text)`
    await sql`CREATE TABLE workshop_fixture(id uuid PRIMARY KEY)`
    await ensureFlameUsage()
    await sql`INSERT INTO weave_flame_usage_accounts(user_id,units) VALUES(${owner},4),(${other},4)`
    let calls=0
    const apply=async(db:PoolClient,payload:unknown)=>{
      assert.deepEqual(payload,{example:true})
      calls++
      const id=randomUUID()
      await db.query('INSERT INTO workshop_fixture VALUES($1::uuid)',[id])
      return {performed:true,text:'Fixture received',sourceId:id,nextStep:'Check the real record'}
    }
    const proposal=await fixture()
    assert.equal(proposal.units,2)
    assert.equal((await confirmEchoWork(other,proposal.id,spec,apply)).kind,'missing')
    assert.equal(calls,0)
    const results=await Promise.all([confirmEchoWork(owner,proposal.id,spec,apply),confirmEchoWork(owner,proposal.id,spec,apply)])
    assert.equal(calls,1)
    assert(results.every(r=>r.kind==='confirmed'))
    assert.deepEqual(results.map(r=>r.kind==='confirmed'&&r.replay).sort(),[false,true])
    assert.equal((await readEchoWorkReceipts(owner,spec)).length,1)
    assert.equal((await readEchoWorkReceipts(other,spec)).length,0)
    const late=await fixture()
    const observation={text:'I read the receipt myself today.',version:0}
    assert.equal((await receiptReflection(owner,spec,late.id,observation)).status,404)
    assert.equal((await receiptReflection(other,spec,proposal.id,observation)).status,404)
    assert.equal((await receiptReflection(owner,{...spec,key:'another_workshop'},proposal.id)).status,404)
    assert.deepEqual((await receiptReflection(owner,spec,proposal.id,observation)).body,{text:observation.text,version:1})
    assert.equal((await receiptReflection(owner,spec,proposal.id,observation)).status,200)
    assert.equal((await receiptReflection(owner,spec,proposal.id,{text:'stale',version:0})).status,409)
    assert.deepEqual((await receiptReflection(owner,spec,proposal.id)).body,{text:observation.text,version:1})
    assert.deepEqual((await receiptReflection(owner,spec,proposal.id,{text:'',version:1})).body,{text:'',version:2})
    assert.equal((await readEchoWorkReceipts(owner,spec,proposal.id)).length,0)
    await sql`UPDATE weave_echo_work_operations SET expires_at=now()-interval '1 second' WHERE id=${late.id}`
    assert.equal((await confirmEchoWork(owner,late.id,spec,apply)).kind,'expired')
    const invalid=await fixture()
    await assert.rejects(confirmEchoWork(owner,invalid.id,spec,async db=>{
      await apply(db,{example:true});throw Error('Synthetic business failure')
    }),/Synthetic business failure/)
    const [rollback]=await sql`SELECT count(*)::int AS n FROM workshop_fixture`
    assert.equal(rollback.n,1)
    const [balance]=await sql`SELECT units FROM weave_flame_usage_accounts WHERE user_id=${owner}`
    assert.equal(Number(balance.units),2)
    const [counts]=await sql`SELECT count(*)::int AS n FROM weave_flame_usage_movements WHERE user_id=${owner} AND status='used'`
    assert.equal(counts.n,1)
    await sql`UPDATE weave_flame_usage_accounts SET units=0 WHERE user_id=${owner}`
    const empty=await fixture()
    assert.equal((await confirmEchoWork(owner,empty.id,spec,apply)).kind,'insufficient')
    assert.equal(calls,2)
    assert.equal((await readEchoWorkReceipts(owner,spec)).length,1)
    const exempt={...spec,key:'admin_fixture',role:'admin'} as const
    const approval=await prepareEchoWork(other,exempt,'Review fixture',{example:true},'Appointed review fixture')
    assert.equal(approval.units,0)
    const exemptResult=await confirmEchoWork(other,approval.id,exempt,apply)
    assert.equal(exemptResult.kind,'confirmed')
    if(exemptResult.kind==='confirmed')assert.equal(exemptResult.receipt.units,0)
    const [exemptBalance]=await sql`SELECT units FROM weave_flame_usage_accounts WHERE user_id=${other}`
    assert.equal(Number(exemptBalance.units),4)
    console.log('PASS: authoritative write and unit debit commit atomically; replay, expiry, balance and ownership verified')
  }finally{
    await getPool().end()
    await control.query('DROP SCHEMA '+schema+' CASCADE')
    await control.end()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
