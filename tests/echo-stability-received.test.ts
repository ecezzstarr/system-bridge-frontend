import assert from 'node:assert/strict'
import test from 'node:test'
import { Client, type PoolClient } from 'pg'
import {
  echoStabilityReceivedIntent, reviewStabilityPlacement, writeStabilityReceipt,
} from '../lib/echo-stability-received'

const agent='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const outlet='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const placement='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const second='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const order='ffffffff-ffff-4fff-8fff-ffffffffffff'
const when='2026-12-06T07:00:00.123456Z'
const row={id:placement,outlet_id:outlet,outlet_name:'Sunrise Store',order_id:order,
  variant_id:'agility',carton_count:'2.0',package_count:20,supplied_at:when,receipt_at:null,exact:true}
const intent=(message:string)=>{
  const result=echoStabilityReceivedIntent(message)
  assert.ok(result,message)
  return result
}

function mock(...results:unknown[][]){
  const queries:Array<{text:string;params:unknown[]}>=[]
  const db={query:async(text:string,params:unknown[]=[])=>{
    queries.push({text,params})
    assert.ok(results.length,'Unexpected statement: '+text)
    return {rows:results.shift()}
  }} as unknown as Pick<PoolClient,'query'>
  return {db,queries}
}

test('recognizes an explicit outlet receipt, not inventory or payment commands',()=>{
  assert.deepEqual(intent('Record that Sunrise received two cartons'),{outlet:'Sunrise',cartons:2,placementRef:null})
  assert.deepEqual(intent('Confirm outlet #cccccccc received two and a half cartons for placement #dddddddd.'),{
    outlet:'#cccccccc',cartons:2.5,placementRef:'#dddddddd',
  })
  for(const message of ['Record payment for Sunrise','Place new stock with Sunrise','Record that Sunrise received 2.25 cartons','Record that Sunrise received 0 cartons']){
    assert.equal(echoStabilityReceivedIntent(message),null)
  }
})

test('review is read-only and requires one exact full placement and an authorized Agent',async()=>{
  const blank=mock([])
  assert.equal((await reviewStabilityPlacement(blank.db,agent,intent('Record that Sunrise received two cartons'))).proposal,null)
  const duplicate=mock([row,{...row,id:second}])
  assert.match((await reviewStabilityPlacement(duplicate.db,agent,intent('Record that Sunrise received two cartons'))).text,/#eeeeeeee/)
  const unique=mock([row])
  const result=await reviewStabilityPlacement(unique.db,agent,intent('Record that Sunrise received two cartons for placement #dddddddd'))
  assert.equal(result.proposal?.placementId,placement)
  assert.equal(result.proposal?.packages,20)
  assert.match(result.text,/will not move stock, record a sale, change payment terms or credit money/)
  assert.equal(unique.queries.length,1)
  assert.match(unique.queries[0].text,/WHERE p.agent_id=\$1::uuid/)
  assert.match(unique.queries[0].text,/AND p.carton_count=\$3/)
  assert.deepEqual(unique.queries[0].params,[agent,'Sunrise',2,false,'dddddddd'])
})

test('write rejects stale/replayed placements and only inserts the linked receipt',async()=>{
  const proposal=(await reviewStabilityPlacement(mock([row]).db,agent,intent('Record that Sunrise received two cartons'))).proposal!
  const changed=mock([{...row,package_count:21}])
  assert.equal((await writeStabilityReceipt(changed.db,agent,proposal)).performed,false)
  assert.equal(changed.queries.length,1)
  const already=mock([{...row,receipt_at:when}])
  assert.equal((await writeStabilityReceipt(already.db,agent,proposal)).performed,false)
  assert.equal(already.queries.length,1)
  const saved=mock([row],[{placement_id:placement}])
  const result=await writeStabilityReceipt(saved.db,agent,proposal)
  assert.equal(result.performed,true)
  assert.equal(result.sourceId,placement)
  assert.match(saved.queries[0].text,/FOR UPDATE OF p,o/)
  assert.match(saved.queries[1].text,/INSERT INTO agent_distribution_outlet_receipts/)
  assert.match(saved.queries[1].text,/ON CONFLICT\(placement_id\) DO NOTHING RETURNING placement_id/)
  assert.deepEqual(saved.queries[1].params,[agent,placement])
})

test('PostgreSQL: acknowledgement is unique, owned and leaves placement terms/inventory untouched',{
  skip:!process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,
},async()=>{
  const connectionString=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL!
  assert.ok(['127.0.0.1','localhost'].includes(new URL(connectionString).hostname),'Test only against isolated local PostgreSQL')
  const db=new Client({connectionString})
  await db.connect()
  try{
    await db.query('BEGIN')
    await db.query(`CREATE TEMP TABLE agent_distribution_outlets (id uuid PRIMARY KEY,agent_id uuid,name text) ON COMMIT DROP;
      CREATE TEMP TABLE agility_stock_orders (id uuid PRIMARY KEY,agent_id uuid) ON COMMIT DROP;
      CREATE TEMP TABLE agility_outlet_placements (id uuid PRIMARY KEY,agent_id uuid,outlet_id uuid,order_id uuid,variant_id text,
        carton_count numeric(6,1),package_count integer,supplied_at timestamptz,supply_mode text,agreed_amount_ngn numeric,
        packages_reported_sold integer,amount_collected_ngn numeric,status text) ON COMMIT DROP;
      CREATE TEMP TABLE agent_distribution_outlet_receipts (placement_id uuid PRIMARY KEY REFERENCES agility_outlet_placements(id),
        agent_id uuid,carton_count numeric(6,1),package_count integer,recorded_at timestamptz DEFAULT clock_timestamp()) ON COMMIT DROP;`)
    await db.query("INSERT INTO agent_distribution_outlets VALUES($1,$2,'Sunrise Store')",[outlet,agent])
    await db.query("INSERT INTO agility_stock_orders VALUES($1,$2)",[order,agent])
    await db.query(`INSERT INTO agility_outlet_placements
      VALUES($1,$2,$3,$4,'agility',2,20,$5,'pay_after_sale',20000,0,0,'with_outlet')`,[placement,agent,outlet,order,when])
    const message=intent('Record that Sunrise received two cartons')
    assert.equal((await reviewStabilityPlacement(db,other,message)).proposal,null)
    assert.equal((await reviewStabilityPlacement(db,agent,intent('Record that Sunrise received one carton'))).proposal,null)
    const {proposal}=await reviewStabilityPlacement(db,agent,message)
    assert.ok(proposal)
    assert.equal((await db.query('SELECT * FROM agent_distribution_outlet_receipts')).rowCount,0)
    assert.equal((await writeStabilityReceipt(db,other,proposal)).performed,false)
    assert.equal((await writeStabilityReceipt(db,agent,{...proposal,cartons:1})).performed,false)
    await db.query('SAVEPOINT atomic_receipt')
    assert.equal((await writeStabilityReceipt(db,agent,proposal)).performed,true)
    await db.query('ROLLBACK TO SAVEPOINT atomic_receipt')
    assert.equal((await db.query('SELECT * FROM agent_distribution_outlet_receipts')).rowCount,0,'An aborted receipt/debit transaction leaves no receipt')
    assert.equal((await writeStabilityReceipt(db,agent,proposal)).sourceId,placement)
    assert.equal((await writeStabilityReceipt(db,agent,proposal)).performed,false)
    const {rows:[receipt]}=await db.query('SELECT * FROM agent_distribution_outlet_receipts')
    assert.deepEqual([receipt.placement_id,receipt.agent_id,Number(receipt.carton_count),receipt.package_count],[placement,agent,2,20])
    const {rows:[unchanged]}=await db.query('SELECT * FROM agility_outlet_placements')
    assert.deepEqual([unchanged.status,unchanged.supply_mode,Number(unchanged.agreed_amount_ngn),unchanged.packages_reported_sold,Number(unchanged.amount_collected_ngn)],
      ['with_outlet','pay_after_sale',20000,0,0])
  }finally{
    await db.query('ROLLBACK').catch(()=>{})
    await db.end()
  }
})
