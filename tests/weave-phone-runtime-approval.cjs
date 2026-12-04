const assert=require('node:assert/strict')
const fs=require('node:fs')
const {stripTypeScriptTypes}=require('node:module')
const {createHash,randomBytes,randomUUID}=require('node:crypto')
const read=filename=>fs.readFileSync(filename,'utf8').replace(/\r\n/g,'\n')
function load(sql){
 const source=stripTypeScriptTypes(read('lib/weave-phone-runtime.ts').replace(/^import .*\n/gm,'').replace(/^export /gm,''))
 return new Function('sql','createHash',source+'\nreturn {approvePhoneRuntime,acceptPhoneRuntime}')(sql,createHash)
}
const actor=randomUUID()
const secret=()=>randomBytes(32).toString('hex')
const fingerprint=proof=>createHash('sha256').update(Buffer.from(proof,'hex')).digest('hex')
;(async()=>{
 let calls=[]
 const mock=load(async(strings,...params)=>{calls.push({text:strings.join('?'),params});return [{request_sha256:params[0]}]})
 const proof=secret(),id=fingerprint(proof)
 assert.equal(await mock.approvePhoneRuntime(actor,id,'yes'),false)
 assert.equal(await mock.acceptPhoneRuntime(id+'\n'),null)
 assert.equal(calls.length,0)
 assert.equal(await mock.approvePhoneRuntime(actor,id,'APPROVE PHONE REHEARSAL'),true)
 assert.match(calls[1].text,/ON CONFLICT DO NOTHING/)
 assert.deepEqual(calls[1].params,[id,actor])
 assert.equal((await mock.acceptPhoneRuntime(proof)).productionApproved,false)
 assert.equal(calls[2].params[0],id)
 assert.match(calls[2].text,/consumed_at IS NULL AND a\.expires_at>now\(\)/)
 assert(!calls[2].params.includes(proof))
 const api=read('app/api/admin/phone-runtime/route.ts')
 assert(api.indexOf('await requireWorkshopAuthorization')<api.indexOf('await readLaptopJson'))
 assert(read('app/(app)/admin/phone-setup/page.tsx').includes('<PhoneRuntimeApproval token={token}/>'))
 console.log('Phone runtime restricted setup, proof hashing and authority checks passed.')

 const database=process.env.WEAVE_LAPTOP_TEST_DATABASE_URL
 if(!database)return
 const {Pool}=require('pg'),control=new Pool({connectionString:database})
 const schema='weave_phone_test_'+randomBytes(5).toString('hex')
 const pool=new Pool({connectionString:database,options:'-c search_path='+schema+',public'})
 const previous=process.env.WEAVE_WORKSHOP_ADMIN_IDS
 try{
  await control.query('CREATE SCHEMA '+schema)
  await pool.query('CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean)')
  await pool.query("INSERT INTO users VALUES($1,'admin',true)",[actor])
  process.env.WEAVE_WORKSHOP_ADMIN_IDS=actor
  const db=load((strings,...params)=>pool.query(strings.reduce((a,v,i)=>a+(i?'$'+i:'')+v,''),params).then(r=>r.rows))
  assert.equal(await db.acceptPhoneRuntime(proof),null)
  assert.equal(await db.approvePhoneRuntime(actor,id,'APPROVE PHONE REHEARSAL'),true)
  assert.equal(await db.acceptPhoneRuntime(secret()),null)
  const race=await Promise.all(Array.from({length:6},()=>db.acceptPhoneRuntime(proof)))
  assert.equal(race.filter(v=>v?.profile==='local-health-rehearsal-v1').length,1)
  assert.equal(await db.approvePhoneRuntime(actor,id,'APPROVE PHONE REHEARSAL'),false)
  const expired=secret()
  await db.approvePhoneRuntime(actor,fingerprint(expired),'APPROVE PHONE REHEARSAL')
  await pool.query("UPDATE weave_phone_runtime_approvals SET expires_at=now()-interval '1 second' WHERE request_sha256=$1",[fingerprint(expired)])
  assert.equal(await db.acceptPhoneRuntime(expired),null)
  const rev=secret()
  await db.approvePhoneRuntime(actor,fingerprint(rev),'APPROVE PHONE REHEARSAL')
  await pool.query("UPDATE users SET is_active=false WHERE id=$1",[actor])
  assert.equal(await db.acceptPhoneRuntime(rev),null)
  console.log('Phone approval database: exact proof, expiry, revocation and one concurrent acceptance passed.')
 }finally{
  if(previous===undefined)delete process.env.WEAVE_WORKSHOP_ADMIN_IDS;else process.env.WEAVE_WORKSHOP_ADMIN_IDS=previous
  await pool.end()
  await control.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE')
  await control.end()
 }
})().catch(error=>{console.error(error);process.exitCode=1})
