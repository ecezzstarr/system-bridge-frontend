import { Client } from 'pg'
import { strict as assert } from 'node:assert'
import test from 'node:test'
import type { PoolClient } from 'pg'
import { applyEchoStability, echoStabilityIntent } from '../lib/echo-stability-work'

const agent='11111111-1111-4111-8111-111111111111'
const outlet='22222222-2222-4222-8222-222222222222'
const second='33333333-3333-4333-8333-333333333333'
const record={id:outlet,name:'Sunrise Store',step:null,delivery:null,open_placements:2}
const intent=(message:string)=>{
  const found=echoStabilityIntent(message)
  assert.ok(found,message)
  return found
}

function fixture(...results:unknown[][]){
  const calls:Array<{sql:string;params:unknown[]}>=[]
  const db={query:async (sql:string,params:unknown[]=[])=>{
    calls.push({sql,params})
    assert.ok(results.length,'Unexpected statement: '+sql)
    const rows=results.shift()!
    return {rows,rowCount:rows.length}
  }} as unknown as Pick<PoolClient,'query'>
  return {db,calls}
}

test('recognizes outlet work, not broad or money instructions',()=>{
  assert.deepEqual(intent('Show my outlets'),{kind:'list'})
  assert.deepEqual(intent('Inspect outlet Sunrise Store?'),{kind:'inspect',outlet:'Sunrise Store'})
  assert.deepEqual(intent('Work on outlet #22222222'),{kind:'focus',outlet:'#22222222'})
  assert.deepEqual(intent('Resume my Stability work'),{kind:'resume'})
  assert.deepEqual(intent('Save delivery prep: confirm pickup time'),{kind:'delivery',note:'confirm pickup time'})
  assert.deepEqual(intent('Save my next step: Confirm stock first'),{kind:'step',note:'Confirm stock first'})
  assert.equal(intent('Save my next step:').kind,'clarify')
  assert.equal(intent('Save my next step: '+('x'.repeat(401))).kind,'clarify')
  assert.equal(echoStabilityIntent('Mark delivery completed and collect ₦5000'),null)
  assert.equal(echoStabilityIntent('Save my next steppe'),null)
})

test('lists and inspects real owner-scoped outlets without switching or changing records',async()=>{
  const list=fixture([{id:outlet,name:record.name}])
  const listed=await applyEchoStability(list.db,agent,intent('Show my outlets'),null)
  assert.match(listed.text,/Sunrise Store \(#22222222\)/)
  assert.match(list.calls[0].sql,/agent_id=\$1::uuid AND active=true/)
  assert.deepEqual(list.calls[0].params,[agent])

  const lookup=fixture([{id:outlet,name:record.name,exact:true}],[record])
  const read=await applyEchoStability(lookup.db,agent,intent('Inspect outlet Sunrise Store'),null)
  assert.match(read.text,/Unsettled placements in Distribution: 2/)
  assert.equal(read.focus,undefined)
  assert.equal(lookup.calls.length,2)
  assert.match(lookup.calls[1].sql,/p.agent_id=o.agent_id AND p.outlet_id=o.id/)
  assert.deepEqual(lookup.calls[1].params,[agent,outlet])
})

test('ambiguous or missing outlet cannot switch and unique reference can select',async()=>{
  const ambiguous=fixture([{id:outlet,name:record.name,exact:true},{id:second,name:record.name,exact:true}])
  const denied=await applyEchoStability(ambiguous.db,agent,intent('Work on outlet Sunrise Store'),null)
  assert.equal(denied.performed,false)
  assert.match(denied.text,/#22222222/)
  assert.match(denied.text,/#33333333/)
  assert.equal(ambiguous.calls.length,1)

  const unavailable=fixture([])
  assert.equal((await applyEchoStability(unavailable.db,agent,intent('Select outlet #22222222'),null)).performed,false)
  assert.equal(unavailable.calls.length,1)

  const unique=fixture([{id:outlet,name:record.name,exact:false}],[record],[],[{outlet_id:outlet}])
  const focused=await applyEchoStability(unique.db,agent,intent('Select outlet #22222222'),null)
  assert.equal(focused.focus,outlet)
  assert.deepEqual(unique.calls[0].params,[agent,'22222222',true])
  assert.match(unique.calls[3].sql,/INSERT INTO weave_echo_stability_work/)
  assert.deepEqual(unique.calls[3].params,[agent,outlet])
})

test('only exact current owned focus can save private plan; resume preserves the original',async()=>{
  const note='Confirm cartons and pickup time'
  const stale=fixture([record])
  assert.equal((await applyEchoStability(stale.db,agent,intent('Save delivery prep: '+note),second)).performed,false)
  assert.equal(stale.calls.length,1)
  assert.match(stale.calls[0].sql,/o.agent_id=w.agent_id/)
  assert.match(stale.calls[0].sql,/FOR UPDATE OF w,o/)

  const save=fixture([record],[{outlet_id:outlet}])
  const result=await applyEchoStability(save.db,agent,intent('Save delivery prep: '+note),outlet)
  assert.equal(result.focus,outlet)
  assert.match(result.text,/No stock movement, delivery or payment was recorded/)
  assert.match(save.calls[1].sql,/UPDATE weave_echo_stability_work w SET delivery_prep=\$3/)
  assert.match(save.calls[1].sql,/w.delivery_prep IS DISTINCT FROM \$3/)
  assert.deepEqual(save.calls[1].params,[agent,outlet,note])

  const unchanged=fixture([{...record,delivery:note}],[])
  const noOp=await applyEchoStability(unchanged.db,agent,intent('Save delivery prep: '+note),outlet)
  assert.equal(noOp.performed,false)
  assert.match(noOp.text,/already saved and is unchanged/)
  assert.match(unchanged.calls[1].sql,/RETURNING w.outlet_id/)

  const another=fixture([{...record,delivery:note}])
  const resumed=await applyEchoStability(another.db,agent,intent('Resume my Stability work'),null)
  assert.equal(resumed.focus,outlet)
  assert.ok(resumed.text.includes(note))
  assert.equal(another.calls.length,1,'Resume should not modify data')
})

test('PostgreSQL: owned focus and private notes survive turns, without changing Distribution records', {
  skip:!process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,
},async()=>{
  const connectionString=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL!
  const url=new URL(connectionString)
  assert.ok(['localhost','127.0.0.1'].includes(url.hostname),'Only isolated local database fixtures are supported')
  const db=new Client({connectionString})
  const otherAgent='44444444-4444-4444-8444-444444444444'
  const anotherOwned='55555555-5555-4555-8555-555555555555'
  await db.connect()
  try{
    await db.query('BEGIN')
    await db.query(`CREATE TEMP TABLE agent_distribution_outlets(id uuid PRIMARY KEY,agent_id uuid NOT NULL,
      name text NOT NULL,active boolean NOT NULL DEFAULT true) ON COMMIT DROP;
      CREATE TEMP TABLE agility_outlet_placements(outlet_id uuid,agent_id uuid,status text) ON COMMIT DROP;
      CREATE TEMP TABLE weave_echo_stability_work(agent_id uuid,outlet_id uuid,focused_at timestamptz DEFAULT clock_timestamp(),
        next_step text,delivery_prep text,updated_at timestamptz DEFAULT now(),PRIMARY KEY(agent_id,outlet_id)) ON COMMIT DROP;`)
    await db.query(`INSERT INTO agent_distribution_outlets(id,agent_id,name)
      VALUES($1,$2,'Sunrise Store'),($3,$4,'Private Other Store'),($5,$2,'Next Stop')`,[outlet,agent,second,otherAgent,anotherOwned])
    await db.query(`INSERT INTO agility_outlet_placements VALUES($1,$2,'with_outlet'),($1,$2,'settled'),($1,$3,'with_outlet')`,[outlet,agent,otherAgent])

    const run=(userId:string,message:string,focus:string|null=null)=>applyEchoStability(db,userId,intent(message),focus)
    const listed=await run(agent,'Show my outlets')
    assert.match(listed.text,/Sunrise Store/)
    assert.doesNotMatch(listed.text,/Private Other Store/)
    assert.equal((await run(agent,'Select outlet #33333333')).performed,false)

    const selected=await run(agent,'Work on outlet Sunrise')
    assert.equal(selected.focus,outlet)
    assert.match(selected.text,/Unsettled placements in Distribution: 1/)
    assert.equal((await run(agent,'Work on outlet Sunrise')).performed,false)
    assert.equal((await run(otherAgent,'Resume my Stability work')).focus,null)

    const command='Save delivery prep: confirm pickup and cartons'
    assert.equal((await run(agent,command,second)).performed,false)
    assert.equal((await run(agent,command,outlet)).performed,true)
    assert.equal((await run(agent,command,outlet)).performed,false)
    assert.match((await run(agent,'Resume my Stability work')).text,/confirm pickup and cartons/)

    await run(agent,'Work on outlet Next Stop')
    assert.equal((await run(agent,'Save my next step: do not touch prior outlet',outlet)).performed,false)
    assert.doesNotMatch((await run(agent,'Resume my Stability work')).text,/confirm pickup/)
    await run(agent,'Work on outlet Sunrise')
    assert.match((await run(agent,'Resume my Stability work')).text,/confirm pickup and cartons/)
    assert.equal((await db.query("SELECT count(*)::int AS total FROM agility_outlet_placements WHERE status='with_outlet'")).rows[0].total,2)
    assert.equal((await db.query('SELECT count(*)::int AS total FROM agent_distribution_outlets WHERE active')).rows[0].total,3)
  }finally{
    await db.query('ROLLBACK').catch(()=>{})
    await db.end()
  }
})
