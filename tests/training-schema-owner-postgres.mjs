import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import * as crypto from 'node:crypto'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const embedded=process.env.WEAVE_TRAINING_SCHEMA_PGLITE_MODULE
const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Use only a disposable loopback PostgreSQL test database or embedded test database.')
const db=embedded?new (require(embedded).PGlite)():new (require('pg').Client)({connectionString:url})
if(!embedded){await db.connect();db.exec=db.query.bind(db)}
const suffix=crypto.randomBytes(6).toString('hex'), schema='weave_train_schema_'+suffix, role='weave_train_role_'+suffix
let createdRole=false,createdSchema=false
const query=async (sql,args)=>{if(/^\s*CREATE TABLE[\s\S]*;[\s\S]*CREATE (?:TABLE|UNIQUE INDEX)/i.test(sql)&&!args)return db.exec(sql);const result=await db.query(sql,args);return {...result,rowCount:result.rowCount??(result.rows.length||result.affectedRows||0)}}
const pool={query,connect:async()=>({query,release(){}})}
const actor='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002'
const load=(file,deps)=>{const module={exports:{}},{outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});new Function('module','exports','require',outputText)(module,module.exports,key=>{if(!(key in deps))throw Error('Unexpected dependency '+key);return deps[key]});return module.exports}
const baseBindings={'server-only':{},'node:crypto':crypto,'@/lib/db':{getPool:()=>pool}}
const prior=process.env.WEAVE_WORKSHOP_ADMIN_IDS, trainingPrior=process.env.WEAVE_FLAME_TRAINING_DEVICE_ID
try {
 process.env.WEAVE_WORKSHOP_ADMIN_IDS=actor; delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID
 await db.exec('CREATE ROLE '+role);createdRole=true
 await db.exec('CREATE SCHEMA '+schema);createdSchema=true
 await db.exec('SET search_path='+schema+',pg_catalog; GRANT USAGE ON SCHEMA '+schema+' TO '+role+'; CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean NOT NULL); GRANT SELECT(id,role,is_active), UPDATE(id) ON users TO '+role+';')
 // Existing base-role user lock permission modeled only in this synthetic fixture;
 // training migration does not grant users table mutation.
 await db.query("INSERT INTO users VALUES($1,'admin',true),($2,'admin',true)",[actor,other])
 const migration=fs.readFileSync('migrations/20261222_training_transport_owner_schema.sql','utf8').replaceAll('weave_app',role).replaceAll('public',schema)
 await db.exec(migration);await db.exec(migration)
 await db.exec('SET ROLE '+role)
 assert.equal((await db.query('SELECT has_schema_privilege(current_user,$1,\'CREATE\') AS ok',[schema])).rows[0].ok,false)
 await assert.rejects(db.exec('CREATE INDEX IF NOT EXISTS weave_laptop_one_open_job ON weave_laptop_jobs(device_id)'),/permission denied|must be owner/)
 const tr=load('lib/laptop-training-transport.ts',baseBindings)
 const wk=load('lib/weave-laptop-worker.ts',{...baseBindings,'@/lib/laptop-training-transport':tr})
 const code=await wk.createLaptopPairing(actor,'Synthetic fixture node','CONNECT LAPTOP')
 const device=await wk.pairLaptop(code.code);assert(device.token)
 await assert.rejects(wk.pairLaptop(code.code),/expired connection code/)
 await assert.rejects(wk.laptopExchange('f'.repeat(64),{action:'heartbeat'}),/refused/)
 assert.equal(await tr.selectedTrainingDevice(),null)
 await assert.rejects(tr.appointTrainingNode(other,device.deviceId,'USE PRIVATE TRAINING NODE'),/own active paired laptop/)
 await tr.appointTrainingNode(actor,device.deviceId,'USE PRIVATE TRAINING NODE')
 const status={ready:true,productionEnabled:false,runs:[],deployment:{current:null,previous:null}}
 await wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})
 assert.equal((await tr.requestLaptopTraining(actor)).productionEnabled,false)
 // Synthetic report command only. No install, training, or deployment operation invoked.
 const queued=await tr.requestLaptopTraining(actor,{action:'report',id:'a'.repeat(32)})
 assert.equal(queued.queued,true)
 await assert.rejects(tr.requestLaptopTraining(other),/fresh authenticated report/)
 await assert.rejects(tr.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE'),/Finish or inspect/)
 const job=(await wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})).job
 assert.equal(job.payload.action,'report');assert.equal(job.payload.actor,actor)
 assert.equal((await wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status})).job,null)
 const receipt={action:'training_result',jobId:job.id,lease:job.lease,result:{success:true,result:{synthetic:true}}}
 await assert.rejects(wk.laptopExchange(device.token,{...receipt,lease:'f'.repeat(64)}),/receipt refused/)
 await wk.laptopExchange(device.token,receipt);await wk.laptopExchange(device.token,receipt)
 await assert.rejects(wk.laptopExchange(device.token,{...receipt,result:{success:true,result:{changed:true}}}),/differs/)
 assert.equal((await tr.requestLaptopTraining(actor,undefined,queued.jobId)).status,'completed')
 assert.equal((await db.query('SELECT payload FROM weave_laptop_training_jobs WHERE id=$1',[job.id])).rows[0].payload,null)
 const state=await wk.laptopState();assert(!JSON.stringify(state).includes(device.token));assert(!JSON.stringify(state).includes(job.lease))
 await tr.appointTrainingNode(actor,null,'CLEAR PRIVATE TRAINING NODE');await assert.rejects(wk.laptopExchange(device.token,{action:'training_poll',trainingStatus:status}),/not the appointed/)
 await wk.revokeLaptop(actor,device.deviceId,'DISCONNECT LAPTOP');await assert.rejects(wk.laptopExchange(device.token,{action:'heartbeat'}),/refused/)
 console.log('PASS: seven owner-managed training tables, owner DDL refused, restricted actual pairing/status/node/report/poll/receipt replay/payload scrub/revocation. No worker instruction executed or checkpoint activated.')
}finally{if(prior===undefined)delete process.env.WEAVE_WORKSHOP_ADMIN_IDS;else process.env.WEAVE_WORKSHOP_ADMIN_IDS=prior;if(trainingPrior===undefined)delete process.env.WEAVE_FLAME_TRAINING_DEVICE_ID;else process.env.WEAVE_FLAME_TRAINING_DEVICE_ID=trainingPrior;try{await db.exec('ROLLBACK');await db.exec('RESET ROLE');if(createdSchema)await db.exec('DROP SCHEMA '+schema+' CASCADE');if(createdRole)await db.exec('DROP ROLE '+role)}finally{await (embedded?db.close():db.end())}}
