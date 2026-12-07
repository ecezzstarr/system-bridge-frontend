import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {randomUUID} from 'node:crypto'
import {Pool,type PoolClient} from 'pg'
import type {NextRequest} from 'next/server'
import {echoClientOperationIntent,executeEchoClientOperation,writeEchoClientDraft,type EchoClientOperationProposal} from '../lib/echo-client-operation'

const client='11111111-1111-4111-8111-111111111111'
const other='11111111-1111-4111-8111-222222222222'
const store='22222222-2222-4222-8222-222222222222'
const workshop='33333333-3333-4333-8333-333333333333'
const door='44444444-4444-4444-8444-444444444444'
const request='55555555-5555-4555-8555-555555555555'
const again='66666666-6666-4666-8666-666666666666'
const owner={store_id:store,file_number:'FF-OWNER',door_id:door,workshop_id:workshop}
const command='Save Customer Door draft: product | Orange soap | 4500 NGN | Hand-cut orange soap'
const intent=echoClientOperationIntent(command)
assert.ok(intent?.draft)
const proposal:EchoClientOperationProposal={...intent.draft,storeId:store,fileNumber:owner.file_number,doorId:door,workshopId:workshop}

test('draft commands only allow a complete non-crypto offer and indicative currency',()=>{
  assert.equal(echoClientOperationIntent('Publish this offer'),null)
  assert.equal(echoClientOperationIntent('Save Customer Door draft: crypto | Token | 1 USD | Transfer')?.draft,null)
  assert.equal(echoClientOperationIntent('Save Customer Door draft: service | Cleaning | -5 NGN | Full wash')?.draft,null)
  assert.equal(echoClientOperationIntent('Save Customer Door draft: service | Cleaning | 5 | Full wash')?.draft,null)
  assert.deepEqual(echoClientOperationIntent(command)?.draft,{
    offerType:'product',name:'Orange soap',price:'4500',currency:'NGN',description:'Hand-cut orange soap',
  })
})

function fakeScope(active=true){
  const calls:{statement:string;values:unknown[]}[]=[]
  const persisted=new Map<string,unknown[]>()
  const db={query:async(statement:string,values:unknown[]=[]):Promise<{rows:object[]}>=>{
    calls.push({statement,values})
    if(statement.includes('FROM sessions s'))return {rows:active?[{id:client}]:[]}
    if(statement.includes('FROM users u'))return {rows:active&&values[0]===client?[owner]:[]}
    if(statement.includes('to_regclass'))return {rows:[{name:null}]}
    if(statement.includes('INSERT INTO client_store_items')){
      assert.ok(statement.includes('false,true'))
      assert.ok(statement.includes('enabled=false AND echo_private_draft=true'))
      const [id,...item]=values
      if(persisted.has(String(id))||[...persisted.values()].some(saved=>JSON.stringify(saved)===JSON.stringify(item)))return {rows:[]}
      persisted.set(String(id),item)
      return {rows:[{id:String(id),enabled:false}]}
    }
    throw Error('Unexpected query')
  }} as Pick<PoolClient,'query'>
  return {db,calls,persisted}
}

test('the transaction locks authenticated scope and writes only one real disabled draft',async()=>{
  const {db,calls,persisted}=fakeScope()
  const output=await writeEchoClientDraft(db,client,proposal,request)
  assert.equal(output.performed,true)
  assert.match(output.text,/private Customer Door draft/)
  assert.ok(output.sourceId)
  assert.ok(calls[0].statement.includes('FOR UPDATE OF u,f,w,s,d'))
  assert.deepEqual(persisted.get(output.sourceId),[store,'Orange soap','Hand-cut orange soap','4500','NGN','product'])
  assert.equal((await writeEchoClientDraft(db,client,proposal,request)).performed,false)
  assert.equal((await writeEchoClientDraft(db,client,proposal,again)).performed,false)
  assert.equal((await writeEchoClientDraft(db,other,proposal,again)).performed,false)
  assert.equal((await writeEchoClientDraft(db,client,{...proposal,doorId:other},again)).performed,false)
  assert.equal(persisted.size,1)
  assert.ok(calls.every(call=>!/UPDATE client_business_stores|BEGIN|COMMIT|ROLLBACK/.test(call.statement)))
})

test('expired sessions and missing confirmation transactions cannot execute',async()=>{
  const req={headers:new Headers({authorization:'Bearer '+randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','')}),signal:new AbortController().signal} as NextRequest
  const {db,calls}=fakeScope(false)
  assert.equal((await executeEchoClientOperation(req,client,proposal,{requestId:request})).performed,false)
  assert.equal((await executeEchoClientOperation(req,client,proposal,{requestId:request,db:db as PoolClient})).performed,false)
  assert.equal(calls.filter(call=>call.statement.includes('INSERT')).length,0)
})

test('private owner listings distinguish Echo drafts; public purchase and display filter enabled offers',()=>{
  const checkout=readFileSync('app/api/public/store/[slug]/orders/route.ts','utf8')
  const publicStore=readFileSync('app/api/public/store/[slug]/route.ts','utf8')
  const publicWorld=readFileSync('app/api/public/client-world/[slug]/route.ts','utf8')
  const ownerStore=readFileSync('app/api/client/business-store/route.ts','utf8')
  const ownerUi=readFileSync('components/system-switch/client-customer-door-panel.tsx','utf8')
  assert.match(checkout,/store_id=[\s\S]*AND enabled=true/)
  assert.match(publicStore,/AND enabled=true/)
  assert.match(publicWorld,/FROM client_store_items\s+WHERE store_id=.*AND enabled=true/)
  assert.match(ownerStore,/i\.enabled=false AND to_jsonb\(i\)->>'echo_private_draft'='true'/)
  assert.match(ownerUi,/data-client-private-offer-drafts/)
})

const isolated=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
test('PostgreSQL: exact owner, disabled offer, duplicate no-op and outer rollback', {skip:!isolated},async()=>{
  const url=new URL(isolated!)
  assert.equal(url.pathname,'/weave_switch_test','Use only the disposable test database')
  assert.ok(['127.0.0.1','localhost','::1','[::1]'].includes(url.hostname))
  const dbPool=new Pool({connectionString:isolated})
  const db=await dbPool.connect()
  try{
    await db.query(`
      CREATE TEMP TABLE users(id uuid,role text,is_active boolean,file_number text);
      CREATE TEMP TABLE client_file_folders(client_id uuid,file_number text,status text,workshop_type text);
      CREATE TEMP TABLE client_system_workshops(id uuid,client_id uuid,file_number text);
      CREATE TEMP TABLE client_business_stores(id uuid,client_id uuid,file_number text,enabled boolean);
      CREATE TEMP TABLE client_built_systems(id uuid,client_id uuid,file_number text,status text,system_type text);
      CREATE TEMP TABLE client_store_items(
        id uuid PRIMARY KEY,store_id uuid,name text,description text,price numeric,currency text,offer_type text,
        enabled boolean NOT NULL,echo_private_draft boolean NOT NULL DEFAULT false);
    `)
    await db.query("INSERT INTO users VALUES($1,'client',true,'FF-OWNER')",[client])
    await db.query("INSERT INTO client_file_folders VALUES($1,'FF-OWNER','active','formation')",[client])
    await db.query("INSERT INTO client_system_workshops VALUES($1,$2,'FF-OWNER')",[workshop,client])
    await db.query("INSERT INTO client_business_stores VALUES($1,$2,'FF-OWNER',true)",[store,client])
    await db.query("INSERT INTO client_built_systems VALUES($1,$2,'FF-OWNER','active','customer_door')",[door,client])
    await db.query('BEGIN')
    assert.equal((await writeEchoClientDraft(db,client,proposal,request)).performed,true)
    assert.equal((await writeEchoClientDraft(db,client,proposal,request)).performed,false)
    assert.equal((await writeEchoClientDraft(db,other,proposal,again)).performed,false)
    assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM client_store_items WHERE enabled=true')).rows[0].count,0)
    assert.deepEqual((await db.query('SELECT name,enabled,echo_private_draft FROM client_store_items')).rows,
      [{name:'Orange soap',enabled:false,echo_private_draft:true}])
    await db.query('ROLLBACK')
    assert.equal((await db.query('SELECT COUNT(*)::int AS count FROM client_store_items')).rows[0].count,0)
  }finally{await db.query('ROLLBACK').catch(()=>{});db.release();await dbPool.end()}
})
