import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Client} from 'pg'
import {NextRequest} from 'next/server'
import {echoAdminOperationIntent,prepareEchoAdminOperation,reviewEchoAdminOperation,executeEchoAdminOperation} from '../lib/echo-admin-operation'

async function main(){
  const number='ENTRY-A-000000000001'
  assert.deepEqual(echoAdminOperationIntent('Mark entry loan '+number.toLowerCase()+' under review'),{
    kind:'review_entry_loan',reference:number,
  })
  const requestId=randomUUID()
  assert.deepEqual(echoAdminOperationIntent('Start review on the entry loan request '+requestId),{
    kind:'review_entry_loan',reference:requestId,
  })
  for(const message of ['Approve entry loan '+number,'Decline entry loan '+number,'Mark paid '+number,'Contact the applicant '+number,
    'Review entry loan A-short-id','Mark entry loan '+number+' under review; then approve']){
    assert.equal(echoAdminOperationIntent(message),null)
  }
  console.log('PASS: only bounded entry-loan review commands are recognized')

  const fixture=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  if(!fixture)return
  const local=new URL(fixture)
  assert(['localhost','127.0.0.1'].includes(local.hostname),'Only isolated local PostgreSQL fixtures are supported')
  const setup=new Client({connectionString:fixture})
  await setup.connect()
  const schema='echo_admin_test_'+randomUUID().replaceAll('-','')
  await setup.query('CREATE SCHEMA '+schema)
  local.searchParams.set('options','-c search_path='+schema+',public')
  process.env.DATABASE_URL=local.toString()
  const {getPool,sql}=await import('../lib/db')
  const admin=randomUUID(),other=randomUUID(),nonAdmin=randomUUID()
  const adminToken=randomUUID(),otherToken=randomUUID(),nonAdminToken=randomUUID()
  const request=(token:string,origin='https://weavingsystem.online')=>new NextRequest('https://weavingsystem.online/api/personal-flame',{
    method:'POST',headers:{Authorization:'Bearer '+token,Origin:origin},
  })
  const intent=echoAdminOperationIntent('Mark entry loan '+number+' under review')
  assert(intent)
  const ticketId=randomUUID()
  try{
    await sql`CREATE TABLE users(
      id uuid PRIMARY KEY,email text,name text,role text,is_active boolean,avatar_url text,tron_wallet_address text
    )`
    await sql`CREATE TABLE sessions(user_id uuid,token text,expires_at timestamptz)`
    await sql`CREATE TABLE departmental_codes(id uuid PRIMARY KEY)`
    for(const [owner,role,token] of [[admin,'admin',adminToken],[other,'admin',otherToken],[nonAdmin,'agent',nonAdminToken]]){
      await sql`INSERT INTO users(id,email,name,role,is_active) VALUES(${owner},'fixture@example.invalid','Fixture',${role},true)`
      await sql`INSERT INTO sessions VALUES(${owner},${token},now()+interval '1 day')`
    }
    await prepareEchoAdminOperation()
    await sql`
      INSERT INTO departmental_entry_tickets(id,ticket_number,access_token_hash,department,status,
        price_flame_coin,trx_ngn_rate,amount_ngn,opay_account_number,expires_at)
      VALUES(${ticketId},${number},'fixture-hash','AGENT','VERIFYING',1,1,1,'fixture',now()-interval '1 day')
    `
    await sql`
      INSERT INTO department_entry_loan_requests(id,ticket_id,department,applicant_name,applicant_email,admin_note)
      VALUES(${requestId},${ticketId},'AGENT','Private Fixture','private@example.invalid','Keep original note')
    `
    assert.equal((await reviewEchoAdminOperation(request(nonAdminToken),nonAdmin,intent)).proposal,null)
    assert.equal((await reviewEchoAdminOperation(request(adminToken,'https://different.invalid'),admin,intent)).proposal,null)
    const first=await reviewEchoAdminOperation(request(adminToken),admin,intent)
    assert(first.proposal)
    assert.match(first.text,/VERIFYING and past its expiry/)
    assert.doesNotMatch(first.text,/Private Fixture|private@example.invalid/)
    const execute=async(token:string,user:string,proposal:unknown,commit=true)=>{
      const db=await getPool().connect()
      try{
        await db.query('BEGIN')
        const result=await executeEchoAdminOperation(request(token),user,proposal,{requestId:randomUUID(),db})
        await db.query(commit?'COMMIT':'ROLLBACK')
        return result
      }catch(error){
        await db.query('ROLLBACK')
        throw error
      }finally{db.release()}
    }
    assert.equal((await execute(otherToken,other,first.proposal)).performed,false)
    assert.equal((await execute(nonAdminToken,admin,first.proposal)).performed,false)
    await sql`UPDATE departmental_entry_tickets SET updated_at=updated_at+interval '1 microsecond' WHERE id=${ticketId}`
    assert.match((await execute(adminToken,admin,first.proposal)).text,/ticket changed/)
    const next=await reviewEchoAdminOperation(request(adminToken),admin,intent)
    assert(next.proposal)
    assert.equal((await execute(adminToken,admin,next.proposal,false)).performed,true)
    assert.equal((await sql`SELECT status FROM department_entry_loan_requests WHERE id=${requestId}`)[0].status,'pending')
    const done=await execute(adminToken,admin,next.proposal)
    assert.equal(done.performed,true)
    assert.equal(done.sourceId,requestId)
    assert.equal((await execute(adminToken,admin,next.proposal)).performed,false)
    const [loan]=await sql`SELECT status,reviewed_by,admin_note,approved_at,approved_principal FROM department_entry_loan_requests WHERE id=${requestId}`
    assert.deepEqual(loan,{status:'reviewing',reviewed_by:admin,admin_note:'Keep original note',approved_at:null,approved_principal:null})
    assert.deepEqual((await sql`SELECT status,verified_at FROM departmental_entry_tickets WHERE id=${ticketId}`)[0],
      {status:'VERIFYING',verified_at:null})
    assert.equal((await sql`SELECT count(*)::int AS count FROM departmental_codes`)[0].count,0)
    console.log('PASS: real queue update, expired verification unchanged, session/origin/owner gates, stale preview and rollback')
  }finally{
    await getPool().end()
    await setup.query('DROP SCHEMA '+schema+' CASCADE')
    await setup.end()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
