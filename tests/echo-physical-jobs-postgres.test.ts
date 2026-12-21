import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Pool} from 'pg'
import {readEchoPhysicalJobs} from '../lib/echo-physical-jobs'

test('Echo reads only current lawful work and released jobs in the active Agent’s appointed region',async()=>{
  const embedded=process.env.WEAVE_TEST_PGLITE_MODULE
  const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))
    throw Error('Use the isolated loopback Weave test database or embedded Postgres')

  const pool=embedded?null:new Pool({connectionString:url,max:1})
  const client=pool?await pool.connect():null
  const pg=embedded?new (await import(embedded)).PGlite():null
  const db=(client??pg) as Pick<Pool,'query'>
  const ddl=(sql:string)=>pg?pg.exec(sql):client!.query(sql)
  const schema='echo_jobs_'+randomUUID().replace(/-/g,'')
  try{
    await ddl(`
      BEGIN;
      CREATE SCHEMA ${schema};
      SET LOCAL search_path TO ${schema};
      CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean NOT NULL DEFAULT true);
      CREATE TABLE weave_regional_manager_agents(regional_manager_user_id uuid,agent_user_id uuid,status text);
      CREATE TABLE weave_regional_manager_appointments(user_id uuid PRIMARY KEY,status text);
      CREATE TABLE enterprise_legions(source_user_id uuid,active boolean,employment_status text);
      ${readFileSync('migrations/20261220_stability_physical_jobs.sql','utf8')}
    `)
    const [agent,peer,manager,otherManager,clientId,inactive]=Array.from({length:6},()=>randomUUID())
    await db.query("INSERT INTO users VALUES($1,'agent',true),($2,'agent',true),($3,'agent',true),($4,'agent',true),($5,'client',true),($6,'agent',false)",[agent,peer,manager,otherManager,clientId,inactive])
    await db.query("INSERT INTO weave_regional_manager_appointments VALUES($1,'active'),($2,'active')",[manager,otherManager])
    await db.query("INSERT INTO weave_regional_manager_agents VALUES($1,$2,'active'),($1,$2,'active'),($3,$2,'removed'),($3,$4,'active')",[manager,agent,otherManager,peer])

    let index=0
    async function job(kind:string,status:string,assignee:string|null=null,region:string|null=null,posted=true,received:number|null=0){
      const id=randomUUID()
      const ref=String(++index)
      await db.query(`INSERT INTO weave_reach_delivery_requests(id,public_reference,tracking_code_hash,
        request_kind,status,assigned_agent_id,sender_name,sender_phone,recipient_name,origin_address,destination_address,request_details)
        VALUES($1,$2,$6,$3,$4,$5,'Synthetic','000','Synthetic','Synthetic','Synthetic','Synthetic')`,[id,ref,kind,status,assignee,ref])
      if(region)await db.query('INSERT INTO weave_reach_physical_job_records(request_id,regional_manager_id,posted_at,received_at_release) VALUES($1,$2,$3,$4)',[id,region,posted?new Date():null,received])
    }

    await job('lawful_task','assigned',agent)
    await job('lawful_task','in_movement',agent)
    await job('lawful_task','completed',agent)
    await job('item','assigned',agent)
    await job('message','in_movement',agent)
    await job('lawful_task','assigned',peer)
    await job('lawful_task','funding_confirmed',null,manager)
    await job('lawful_task','funding_confirmed',null,otherManager)
    await job('lawful_task','funding_confirmed',null,manager,false)
    await job('lawful_task','funding_confirmed',null,manager,true,null)
    await job('lawful_task','requester_accepted',null,manager)
    await job('lawful_task','funding_confirmed',peer,manager)
    await job('item','funding_confirmed',null,manager)

    const totals={assigned:1,moving:1,claimable:1}
    assert.deepEqual(await readEchoPhysicalJobs(db,agent),totals)
    assert.deepEqual(await readEchoPhysicalJobs(db,peer),{assigned:1,moving:0,claimable:1})
    assert.equal(await readEchoPhysicalJobs(db,clientId),null)
    assert.equal(await readEchoPhysicalJobs(db,inactive),null)
    assert.equal(await readEchoPhysicalJobs(db,randomUUID()),null)

    await db.query("UPDATE weave_regional_manager_appointments SET status='inactive' WHERE user_id=$1",[manager])
    assert.deepEqual(await readEchoPhysicalJobs(db,agent),{...totals,claimable:0})
    await db.query("UPDATE weave_regional_manager_appointments SET status='active' WHERE user_id=$1",[manager])
    await db.query('UPDATE users SET is_active=false WHERE id=$1',[manager])
    assert.deepEqual(await readEchoPhysicalJobs(db,agent),{...totals,claimable:0})

    await db.query("INSERT INTO enterprise_legions VALUES($1,false,'active'),($1,true,'ended')",[agent])
    assert.deepEqual(await readEchoPhysicalJobs(db,agent),{...totals,claimable:0})
    await db.query("INSERT INTO enterprise_legions VALUES($1,true,'active')",[agent])
    assert.equal(await readEchoPhysicalJobs(db,agent),null)
  }finally{
    try{await ddl('ROLLBACK')}finally{
      await pg?.close()
      client?.release()
      await pool?.end()
    }
  }
})
