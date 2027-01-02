import 'server-only'
import {createHash,randomBytes} from 'node:crypto'
import type {PoolClient} from 'pg'
import {getPool} from '@/lib/db'
import {trainingExchange} from '@/lib/laptop-training-transport'

export const LAPTOP_OPERATIONS={inspect:'CHECK LAPTOP',inspect_origin:'CHECK WEAVE ORIGIN',rehearse_source:'REHEARSE SOURCE',install_linux:'INSTALL LINUX',install_docker:'INSTALL DOCKER'} as const
type Operation=keyof typeof LAPTOP_OPERATIONS
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const credential=/^[0-9a-f]{64}$/
const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
export class LaptopError extends Error{
 constructor(message:string,public status=409){super(message)}
}
let initialized:Promise<void>|null=null
export async function ensureLaptopSchema(){
 if(!initialized)initialized=(async()=>{
  const pool=getPool()
  const installed=await pool.query(`SELECT COUNT(*)=34 AND EXISTS(SELECT 1 FROM pg_catalog.pg_index i WHERE i.indexrelid=to_regclass('weave_laptop_one_open_job') AND i.indrelid=to_regclass('weave_laptop_jobs') AND i.indisunique AND i.indisvalid AND i.indnkeyatts=1 AND i.indpred IS NOT NULL AND pg_catalog.pg_get_indexdef(i.indexrelid,1,true)='device_id') AS ready
 FROM (VALUES ('weave_laptop_pairings','id'),
 ('weave_laptop_pairings','code_hash'),
 ('weave_laptop_pairings','label'),
 ('weave_laptop_pairings','created_by'),
 ('weave_laptop_pairings','created_at'),
 ('weave_laptop_pairings','expires_at'),
 ('weave_laptop_pairings','used_at'),
 ('weave_laptop_devices','id'),
 ('weave_laptop_devices','label'),
 ('weave_laptop_devices','token_hash'),
 ('weave_laptop_devices','created_by'),
 ('weave_laptop_devices','created_at'),
 ('weave_laptop_devices','expires_at'),
 ('weave_laptop_devices','revoked_at'),
 ('weave_laptop_devices','last_seen_at'),
 ('weave_laptop_devices','snapshot'),
 ('weave_laptop_jobs','id'),
 ('weave_laptop_jobs','device_id'),
 ('weave_laptop_jobs','operation'),
 ('weave_laptop_jobs','status'),
 ('weave_laptop_jobs','requested_by'),
 ('weave_laptop_jobs','created_at'),
 ('weave_laptop_jobs','expires_at'),
 ('weave_laptop_jobs','claimed_at'),
 ('weave_laptop_jobs','finished_at'),
 ('weave_laptop_jobs','lease_hash'),
 ('weave_laptop_jobs','lease_until'),
 ('weave_laptop_jobs','result_code'),
 ('weave_laptop_events','id'),
 ('weave_laptop_events','device_id'),
 ('weave_laptop_events','job_id'),
 ('weave_laptop_events','actor_id'),
 ('weave_laptop_events','event'),
 ('weave_laptop_events','created_at')) AS required(relation, column_name)
 JOIN pg_catalog.pg_class c ON c.oid=to_regclass(required.relation)
 JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname=required.column_name
 WHERE c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped`)
  if(installed.rows[0]?.ready===true)return
  await pool.query(`
  CREATE TABLE IF NOT EXISTS weave_laptop_pairings(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code_hash varchar(64) NOT NULL UNIQUE,
   label varchar(80) NOT NULL,created_by uuid NOT NULL REFERENCES users(id),
   created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
   used_at timestamptz);
  CREATE TABLE IF NOT EXISTS weave_laptop_devices(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),label varchar(80) NOT NULL,
   token_hash varchar(64) NOT NULL UNIQUE,created_by uuid NOT NULL REFERENCES users(id),
   created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
   revoked_at timestamptz,last_seen_at timestamptz,snapshot jsonb NOT NULL DEFAULT '{}'::jsonb);
  CREATE TABLE IF NOT EXISTS weave_laptop_jobs(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),device_id uuid NOT NULL REFERENCES weave_laptop_devices(id),
   operation varchar(24) NOT NULL CHECK(operation IN ('inspect','install_linux','install_docker')),
   status varchar(24) NOT NULL CHECK(status IN ('queued','running','succeeded','failed','cancelled','indeterminate')),
   requested_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),
   expires_at timestamptz NOT NULL,claimed_at timestamptz,finished_at timestamptz,
   lease_hash varchar(64),lease_until timestamptz,result_code varchar(40));
  CREATE UNIQUE INDEX IF NOT EXISTS weave_laptop_one_open_job ON weave_laptop_jobs(device_id)
   WHERE status IN ('queued','running');
  CREATE TABLE IF NOT EXISTS weave_laptop_events(
   id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,device_id uuid REFERENCES weave_laptop_devices(id),
   job_id uuid REFERENCES weave_laptop_jobs(id),actor_id uuid REFERENCES users(id),
   event varchar(40) NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
 `)
 })().catch(error=>{initialized=null;throw error})
 return initialized
}
async function transaction<T>(run:(db:PoolClient)=>Promise<T>){
 await ensureLaptopSchema()
 const db=await getPool().connect()
 try{await db.query('BEGIN');const result=await run(db);await db.query('COMMIT');return result}
 catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
 finally{db.release()}
}
async function event(db:PoolClient,name:string,actor:string|null,device:string|null=null,job:string|null=null){
 await db.query('INSERT INTO weave_laptop_events(event,actor_id,device_id,job_id) VALUES($1,$2::uuid,$3::uuid,$4::uuid)',[name,actor,device,job])
}
// Re-evaluate the appointing operator on every device request, including after
// an account is disabled or the privileged Administration allowlist changes.
function operatorIds():string[]|null{
 const configured=(process.env.WEAVE_WORKSHOP_ADMIN_IDS||'').trim()
 if(!configured)return null
 const ids=configured.split(',').map(value=>value.trim().toLowerCase())
 return ids.every(value=>uuid.test(value))?ids:[]
}
const operatorClause=`u.is_active=true AND u.role='admin' AND
 (($2::uuid[] IS NULL AND (SELECT COUNT(*) FROM users WHERE role='admin' AND is_active=true)=1)
 OR u.id=ANY($2::uuid[]))`

export function cleanLaptopSnapshot(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new LaptopError('A laptop status report is required',400)
 const source=value as Record<string,unknown>
 const result:Record<string,boolean|number|string>={}
 for(const key of ['windows','wslInstalled','ubuntuInstalled','dockerInstalled','composeInstalled','setupAllowed','administrator','originProbeAllowed','sourceRehearsalAllowed','residentWorker']){
  if(typeof source[key]==='boolean')result[key]=source[key]
 }
 for(const key of ['logicalProcessors','memoryGiB','freeDiskGiB']){
  if(typeof source[key]==='number'&&Number.isFinite(source[key])&&source[key]>=0&&source[key]<=1048576)
   result[key]=Math.round(source[key]*10)/10
 }
 if(result.residentWorker===true&&(result.setupAllowed!==false||result.administrator!==false||result.originProbeAllowed!==true||result.sourceRehearsalAllowed===true))delete result.residentWorker
 // Resident route observations are coarse telemetry only; they never grant
 // permission or imply verified internet service. Ignore them on other workers.
 if(result.residentWorker===true){
  if(typeof source.networkRoutesChecked==='boolean')result.networkRoutesChecked=source.networkRoutesChecked
  if(source.networkRoutesChecked===true){
   for(const key of ['ipv4DefaultRoutePresent','ipv6DefaultRoutePresent','defaultRouteTableChanged'])if(typeof source[key]==='boolean')result[key]=source[key]
  }
  if(typeof source.powerRecoverySafe==='boolean')result.powerRecoverySafe=source.powerRecoverySafe
 }
 if(typeof source.sourceRevision==='string'&&/^[a-f0-9]{40}$/.test(source.sourceRevision))result.sourceRevision=source.sourceRevision
 if(typeof source.sourcePlanSha==='string'&&/^[a-f0-9]{64}$/.test(source.sourcePlanSha))result.sourcePlanSha=source.sourcePlanSha
 return result
}
const shaPattern=/^[a-f0-9]{40}$/
const checks=['database','accounts','media','fileFolders'] as const
type Observation={status:string;release:string|null;checks:Record<typeof checks[number],boolean>|null}
function cleanObservation(value:unknown,canonical=false):Observation {
 const v=value as Record<string,unknown>
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='checks,release,status')throw new LaptopError('Invalid origin observation',400)
 if(v.status==='unreachable'||v.status==='unverified'||canonical&&v.status==='tunnel_1033'){
  if(v.release!==null||v.checks!==null)throw new LaptopError('Unknown origin evidence cannot assert readiness',400)
  return {status:v.status,release:null,checks:null}
 }
 const c=v.checks as Record<string,unknown>
 if((v.status!=='ready'&&v.status!=='blocked')||typeof v.release!=='string'||!shaPattern.test(v.release)||!c||typeof c!=='object'||Array.isArray(c))throw new LaptopError('Invalid origin observation',400)
 // Old resident clients and stored receipts contained exactly three boolean
 // checks. Retain read compatibility, but never certify missing File Folders.
 if(Object.keys(c).sort().join(',')==='accounts,database,media'&&['database','accounts','media'].every(k=>typeof c[k]==='boolean'))
  return {status:'unverified',release:null,checks:null}
 if(Object.keys(c).sort().join(',')!=='accounts,database,fileFolders,media'||!checks.every(k=>typeof c[k]==='boolean'))throw new LaptopError('Invalid origin observation',400)
 if((v.status==='ready')!==checks.every(k=>c[k]===true))throw new LaptopError('Inconsistent origin readiness',400)
 return {status:v.status,release:v.release,checks:{database:c.database as boolean,accounts:c.accounts as boolean,media:c.media as boolean,fileFolders:c.fileFolders as boolean}}
}
function cleanOrigin(value:unknown){
 const v=value as Record<string,unknown>
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='canonical,loopback')throw new LaptopError('Invalid origin receipt',400)
 return {loopback:cleanObservation(v.loopback),canonical:cleanObservation(v.canonical,true)}
}
function appointedOrigin(){const d=process.env.WEAVE_ORIGIN_LAPTOP_DEVICE_ID?.toLowerCase()||'';return uuid.test(d)?d:null}
function expectedRelease(){const sha=process.env.WEAVE_RELEASE_SHA?.toLowerCase()||'';return (process.platform==='win32'||process.env.WEAVE_HOST_PROVIDER==='windows')&&shaPattern.test(sha)?sha:null}
async function originSchema(db:Pick<PoolClient,'query'>){
 const r=await db.query(`SELECT COUNT(*)=2 AND EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('weave_laptop_jobs') AND conname='weave_laptop_origin_scope' AND convalidated) AS ready FROM pg_catalog.pg_attribute WHERE attrelid=to_regclass('weave_laptop_jobs') AND attname IN ('expected_release','origin_evidence') AND attnum>0 AND NOT attisdropped`)
 return r.rows[0]?.ready===true
}
const planPattern=/^[a-f0-9]{64}$/
const sourcePath=/^(?:app|components|lib|tests)\/[a-zA-Z0-9_()./-]+\.(?:ts|js|mjs|cjs)$/
function matchesSource(snapshot:any,revision:string,plan:string){return snapshot?.windows===true&&snapshot.sourceRehearsalAllowed===true&&snapshot.sourceRevision===revision&&snapshot.sourcePlanSha===plan}
async function sourceSchema(db:Pick<PoolClient,'query'>){
 const r=await db.query(`SELECT COUNT(*)=3 AND EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('weave_laptop_jobs') AND conname='weave_laptop_source_scope' AND convalidated) AS ready FROM pg_catalog.pg_attribute WHERE attrelid=to_regclass('weave_laptop_jobs') AND attname IN ('source_revision','source_plan_sha','source_receipt') AND attnum>0 AND NOT attisdropped`)
 return r.rows[0]?.ready===true
}
function cleanSourceReceipt(value:unknown,revision:string,plan:string){
 const v=value as Record<string,unknown>
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='files,passed,planSha256,revision,test'||v.revision!==revision||v.planSha256!==plan||v.test!=='syntax-only'||typeof v.passed!=='boolean'||!Array.isArray(v.files)||!v.files.length||v.files.length>4)throw new LaptopError('Invalid pinned source receipt',400)
 const seen=new Set<string>()
 const files=v.files.map(f=>{
  if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).sort().join(',')!=='editedSha256,originalSha256,path,syntaxExit'||typeof f.path!=='string'||f.path.length>=180||!sourcePath.test(f.path)||f.path.includes('..')||f.path.split('/').some((x:string)=>!x||x.startsWith('.')||x.endsWith('.')||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x))||seen.has(f.path.toLowerCase())||typeof f.originalSha256!=='string'||!planPattern.test(f.originalSha256)||typeof f.editedSha256!=='string'||!planPattern.test(f.editedSha256)||(!Number.isInteger(f.syntaxExit)||f.syntaxExit<0||f.syntaxExit>255))throw new LaptopError('Invalid source file receipt',400)
  seen.add(f.path.toLowerCase())
  return {path:f.path,originalSha256:f.originalSha256,editedSha256:f.editedSha256,syntaxExit:f.syntaxExit}
 })
 if(v.passed!==files.every(f=>f.syntaxExit===0))throw new LaptopError('Inconsistent source syntax result',400)
 return {revision,planSha256:plan,test:'syntax-only',files,passed:v.passed}
}
function fresh(value:unknown,limit:number){if(!value)return false;const age=Date.now()-new Date(String(value)).getTime();return Number.isFinite(age)&&age>=0&&age<limit}

async function expireJobs(db:PoolClient,deviceId:string|null=null){
 await db.query(`WITH expired AS (
  UPDATE weave_laptop_jobs SET status=CASE WHEN status='running' THEN 'indeterminate' ELSE 'cancelled' END,
   finished_at=now(),result_code='expired'
  WHERE ($1::uuid IS NULL OR device_id=$1::uuid) AND
   ((status='queued' AND expires_at<=now()) OR (status='running' AND lease_until<=now()))
  RETURNING id,device_id,status)
  INSERT INTO weave_laptop_events(event,device_id,job_id)
   SELECT status,device_id,id FROM expired`,[deviceId])
}
export async function laptopState(actor:string|null=null){
 return transaction(async db=>{
  await expireJobs(db)
  const devices=await db.query(`SELECT id,label,created_at,created_by,expires_at,revoked_at,last_seen_at,snapshot
   FROM weave_laptop_devices ORDER BY (revoked_at IS NULL AND expires_at>now()) DESC,created_at DESC LIMIT 40`)
  const sourceAvailable=await sourceSchema(db)
  const jobs=await db.query(`SELECT id,device_id,operation,status,created_at,claimed_at,finished_at,result_code
   ${sourceAvailable?',CASE WHEN requested_by=$1::uuid THEN source_revision ELSE NULL END AS source_revision,CASE WHEN requested_by=$1::uuid THEN source_plan_sha ELSE NULL END AS source_plan_sha,CASE WHEN requested_by=$1::uuid THEN source_receipt ELSE NULL END AS source_receipt':''}
   FROM weave_laptop_jobs ${sourceAvailable?"WHERE operation<>'rehearse_source' OR requested_by=$1::uuid":''} ORDER BY (status IN ('queued','running')) DESC,created_at DESC LIMIT 60`,sourceAvailable?[actor]:[])
  const own=devices.rows.some(d=>d.id===appointedOrigin()&&d.created_by===actor)
  return {sourceRehearsalAvailable:sourceAvailable,originInspectionAvailable:await originSchema(db),originDeviceId:own?appointedOrigin():null,activeWindowsRelease:own?expectedRelease():null,devices:devices.rows.map(({created_by,...device})=>({...device,snapshot:created_by===actor?device.snapshot:Object.fromEntries(Object.entries(device.snapshot||{}).filter(([key])=>!key.startsWith('source')&&!['networkRoutesChecked','ipv4DefaultRoutePresent','ipv6DefaultRoutePresent','defaultRouteTableChanged','powerRecoverySafe'].includes(key))),owned:created_by===actor,online:!device.revoked_at&&
   new Date(device.expires_at).getTime()>Date.now()&&Boolean(device.last_seen_at&&Date.now()-new Date(device.last_seen_at).getTime()<90000)})),jobs:jobs.rows}
 })
}
export async function createLaptopPairing(actor:string,label:unknown,confirmation:unknown){
 if(confirmation!=='CONNECT LAPTOP')throw new LaptopError('Type CONNECT LAPTOP to issue a one-time connection code',400)
 if(typeof label!=='string'||!label.trim()||label.trim().length>80||/[\u0000-\u001f]/.test(label))
  throw new LaptopError('Enter a laptop label of 1–80 characters',400)
 const code=randomBytes(32).toString('hex')
 return transaction(async db=>{
  await db.query('SELECT id FROM users WHERE id=$1::uuid FOR UPDATE',[actor])
  const recent=await db.query("SELECT COUNT(*)::int AS count FROM weave_laptop_pairings WHERE created_by=$1::uuid AND created_at>now()-interval '1 hour'",[actor])
  if(Number(recent.rows[0].count)>=20)throw new LaptopError('Connection code limit reached; wait before issuing another',429)
  const active=await db.query('SELECT COUNT(*)::int AS count FROM weave_laptop_devices WHERE revoked_at IS NULL AND expires_at>now()')
  if(Number(active.rows[0].count)>=10)throw new LaptopError('Disconnect an unused laptop before connecting another')
  await db.query('UPDATE weave_laptop_pairings SET expires_at=now() WHERE created_by=$1::uuid AND used_at IS NULL',[actor])
  const result=await db.query(`INSERT INTO weave_laptop_pairings(code_hash,label,created_by,expires_at)
   VALUES($1,$2,$3::uuid,now()+interval '10 minutes') RETURNING id,expires_at`,[digest(code),label.trim(),actor])
  await event(db,'pairing_issued',actor)
  return {code,expiresAt:result.rows[0].expires_at}
 })
}
export async function pairLaptop(code:unknown){
 if(typeof code!=='string'||!credential.test(code))throw new LaptopError('Invalid or expired connection code',401)
 const token=randomBytes(32).toString('hex')
 return transaction(async db=>{
  const result=await db.query(`UPDATE weave_laptop_pairings p SET used_at=now() FROM users u
   WHERE p.code_hash=$1 AND p.used_at IS NULL AND p.expires_at>now() AND u.id=p.created_by
   AND ${operatorClause} RETURNING p.label,p.created_by`,[digest(code),operatorIds()])
  const pairing=result.rows[0]
  if(!pairing)throw new LaptopError('Invalid or expired connection code',401)
  const device=await db.query(`INSERT INTO weave_laptop_devices(label,token_hash,created_by,expires_at)
   VALUES($1,$2,$3::uuid,now()+interval '30 days') RETURNING id,label,expires_at`,[pairing.label,digest(token),pairing.created_by])
  await event(db,'paired',pairing.created_by,device.rows[0].id)
  return {deviceId:device.rows[0].id,label:device.rows[0].label,expiresAt:device.rows[0].expires_at,token}
 })
}
export async function queueLaptopJob(actor:string,deviceId:unknown,operation:unknown,confirmation:unknown,source?:{revision:unknown;planSha:unknown}){
 if(typeof deviceId!=='string'||!uuid.test(deviceId)||typeof operation!=='string'||!Object.hasOwn(LAPTOP_OPERATIONS,operation))
  throw new LaptopError('Choose a connected laptop and a supported operation',400)
 const sourceJob=operation==='rehearse_source'
 if(sourceJob&&(typeof source?.revision!=='string'||!shaPattern.test(source.revision)||typeof source.planSha!=='string'||!planPattern.test(source.planSha)))throw new LaptopError('Exact source revision and reviewed plan SHA required',400)
 if(confirmation!==(sourceJob?'REHEARSE '+source!.planSha:LAPTOP_OPERATIONS[operation as Operation]))throw new LaptopError('Type the exact operation confirmation',400)
 return transaction(async db=>{
  const selected=await db.query('SELECT * FROM weave_laptop_devices WHERE id=$1::uuid FOR UPDATE',[deviceId])
  const device=selected.rows[0]
  if(!device||device.revoked_at||new Date(device.expires_at).getTime()<=Date.now())throw new LaptopError('Laptop connection is unavailable')
  if(!device.last_seen_at||Date.now()-new Date(device.last_seen_at).getTime()>=90000)throw new LaptopError('Start the local worker and wait for a fresh laptop report')
  if(device.snapshot?.windows!==true)throw new LaptopError('This worker supports a Windows laptop only')
  const expected=operation==='inspect_origin'?expectedRelease():null
  if(operation==='inspect_origin'){
   if(!(await db.query(`SELECT 1 FROM users u WHERE u.id=$1::uuid AND ${operatorClause}`,[actor,operatorIds()])).rowCount)throw new LaptopError('Active appointed administration required',403)
   if(!await originSchema(db))throw new LaptopError('Origin inspection requires owner-installed evidence schema')
   if(!expected||appointedOrigin()!==deviceId.toLowerCase()||String(device.created_by)!==actor)throw new LaptopError('Choose your appointed Windows production laptop; current release identity must be known',403)
   if(device.snapshot?.originProbeAllowed!==true)throw new LaptopError('Start the local worker with -OriginProbe')
  }
  if(sourceJob){
   if(!(await db.query(`SELECT 1 FROM users u WHERE u.id=$1::uuid AND ${operatorClause}`,[actor,operatorIds()])).rowCount||appointedOrigin()!==deviceId.toLowerCase()||String(device.created_by)!==actor)throw new LaptopError('Choose your appointed Windows laptop',403)
   if(!await sourceSchema(db))throw new LaptopError('Owner-installed source rehearsal schema required')
   if(!matchesSource(device.snapshot,source!.revision as string,source!.planSha as string))throw new LaptopError('Local worker must opt in to the exact reviewed source plan')
  }
  if(operation.startsWith('install_')&&device.snapshot?.setupAllowed!==true)throw new LaptopError('Restart the local worker with -AllowSetup to permit Linux/Docker installation')
  if(operation==='install_linux'&&device.snapshot?.administrator!==true)throw new LaptopError('Linux installation needs the local worker started by Windows Administrator')
  if(operation==='install_docker'&&device.snapshot?.ubuntuInstalled!==true)throw new LaptopError('Finish Ubuntu installation and its first local account setup before installing Docker')
  await expireJobs(db,deviceId)
  const pending=await db.query("SELECT id FROM weave_laptop_jobs WHERE device_id=$1::uuid AND status IN ('queued','running')",[deviceId])
  if(pending.rowCount)throw new LaptopError('This laptop already has a pending operation')
  const result=sourceJob?await db.query(`INSERT INTO weave_laptop_jobs(device_id,operation,status,requested_by,expires_at,source_revision,source_plan_sha) VALUES($1::uuid,$2,'queued',$3::uuid,now()+interval '10 minutes',$4,$5) RETURNING id`,[deviceId,operation,actor,source!.revision,source!.planSha]):expected?await db.query(`INSERT INTO weave_laptop_jobs(device_id,operation,status,requested_by,expires_at,expected_release) VALUES($1::uuid,$2,'queued',$3::uuid,now()+interval '10 minutes',$4) RETURNING id`,[deviceId,operation,actor,expected]):await db.query(`INSERT INTO weave_laptop_jobs(device_id,operation,status,requested_by,expires_at)
   VALUES($1::uuid,$2,'queued',$3::uuid,now()+interval '10 minutes') RETURNING id`,[deviceId,operation,actor])
  await event(db,'queued',actor,deviceId,result.rows[0].id)
  return {jobId:result.rows[0].id}
 })
}
export async function revokeLaptop(actor:string,deviceId:unknown,confirmation:unknown){
 if(typeof deviceId!=='string'||!uuid.test(deviceId)||confirmation!=='DISCONNECT LAPTOP')throw new LaptopError('Type DISCONNECT LAPTOP for the selected device',400)
 return transaction(async db=>{
  const result=await db.query('UPDATE weave_laptop_devices SET revoked_at=now() WHERE id=$1::uuid AND revoked_at IS NULL RETURNING id',[deviceId])
  if(!result.rowCount)throw new LaptopError('Connection already disconnected or not found')
  await db.query(`UPDATE weave_laptop_jobs SET status=CASE WHEN status='running' THEN 'indeterminate' ELSE 'cancelled' END,
   finished_at=now(),result_code='disconnected' WHERE device_id=$1::uuid AND status IN ('queued','running')`,[deviceId])
  await event(db,'disconnected',actor,deviceId)
  return {disconnected:true}
 })
}
export async function laptopExchange(token:string,body:Record<string,unknown>){
 if(!credential.test(token))throw new LaptopError('Laptop connection refused',401)
 const action=body.action
 if(!['poll','heartbeat','result','training_poll','training_result','source_poll','source_result','source_done'].includes(String(action)))throw new LaptopError('Unsupported worker request',400)
 const snapshot=body.snapshot===undefined?null:cleanLaptopSnapshot(body.snapshot)
 if(snapshot&&action!=='source_poll'&&action!=='source_result'&&action!=='source_done'){delete snapshot.sourceRehearsalAllowed;delete snapshot.sourceRevision;delete snapshot.sourcePlanSha}
 if((action==='poll'||action==='source_poll'||action==='source_result'||action==='source_done')&&!snapshot)throw new LaptopError('Laptop status required',400)
 if(action==='source_done'&&(!snapshot||snapshot.windows!==true||snapshot.sourceRehearsalAllowed!==false||typeof snapshot.sourceRevision!=='string'||typeof snapshot.sourcePlanSha!=='string'))throw new LaptopError('Invalid source opt-out report',400)
 if((action==='source_poll'||action==='source_result')&&(!snapshot||snapshot.windows!==true||snapshot.sourceRehearsalAllowed!==true||typeof snapshot.sourceRevision!=='string'||typeof snapshot.sourcePlanSha!=='string'))throw new LaptopError('Exact local source approval report required',400)
 return transaction(async db=>{
  const selected=await db.query(`SELECT d.id,d.created_by FROM weave_laptop_devices d JOIN users u ON u.id=d.created_by
   WHERE d.token_hash=$1 AND d.revoked_at IS NULL AND d.expires_at>now() AND ${operatorClause}
   FOR UPDATE OF d`,[digest(token),operatorIds()])
  const device=selected.rows[0]
  if(!device)throw new LaptopError('Laptop connection refused',401)
  if((action==='source_poll'||action==='source_result'||action==='source_done')&&(appointedOrigin()!==String(device.id)||!await sourceSchema(db)))throw new LaptopError('Appointed source rehearsal device unavailable',403)
  await db.query('UPDATE weave_laptop_devices SET last_seen_at=now(),snapshot=COALESCE($2::jsonb,snapshot) WHERE id=$1::uuid',[device.id,snapshot?JSON.stringify(snapshot):null])
  if(action==='training_poll'||action==='training_result')return trainingExchange(db,device.id,body)
  await expireJobs(db,device.id)
  if(action==='result'||action==='source_result'){
   if(typeof body.jobId!=='string'||!uuid.test(body.jobId)||typeof body.lease!=='string'||!credential.test(body.lease))
    throw new LaptopError('Invalid operation receipt',400)
   const job=(await db.query('SELECT * FROM weave_laptop_jobs WHERE id=$1::uuid AND device_id=$2::uuid FOR UPDATE',[body.jobId,device.id])).rows[0]
   if(!job||job.lease_hash!==digest(body.lease))throw new LaptopError('Operation receipt refused',401)
   const origin=job.operation==='inspect_origin',sourceJob=job.operation==='rehearse_source'
   if(sourceJob!==(action==='source_result'))throw new LaptopError('Wrong worker receipt lane',403)
   if(sourceJob&&(appointedOrigin()!==String(device.id)||String(device.created_by)!==String(job.requested_by)||!matchesSource(snapshot,job.source_revision,job.source_plan_sha)))throw new LaptopError('Source appointment or local plan changed; receipt refused',403)
   const sourceReceipt=sourceJob&&body.status==='succeeded'?cleanSourceReceipt(body.sourceReceipt,job.source_revision,job.source_plan_sha):null
   if(body.sourceReceipt!==undefined&&!sourceReceipt)throw new LaptopError('Unexpected source receipt',400)
   if(origin&&(appointedOrigin()!==String(device.id)||String(device.created_by)!==String(job.requested_by)||job.expected_release!==expectedRelease()))throw new LaptopError('Origin appointment changed; receipt refused',403)
   if(origin&&body.status==='succeeded'&&snapshot?.originProbeAllowed!==true)throw new LaptopError('Local origin permission not reported',403)
   const evidence=origin&&body.status==='succeeded'?cleanOrigin(body.originEvidence):null
   if(body.originEvidence!==undefined&&!evidence)throw new LaptopError('Unexpected origin evidence',400)
   const success:Record<string,string[]>={inspect:['checked'],inspect_origin:['origin_checked'],rehearse_source:['source_checked'],install_linux:['linux_installed','restart_required'],install_docker:['docker_installed']}
   const failures=['local_setup_required','local_admin_required','operation_failed','operation_timeout']
   const valid=body.status==='succeeded'?success[job.operation]?.includes(String(body.code)):
    body.status==='failed'&&(failures.includes(String(body.code))||(origin&&body.code==='origin_probe_disabled')||(sourceJob&&body.code==='source_refused'))
   if(!valid)throw new LaptopError('Unsupported operation result',400)
   if(job.status===body.status&&job.result_code===body.code){
    if(sourceJob&&JSON.stringify(sourceReceipt)!==JSON.stringify(job.source_receipt?cleanSourceReceipt(job.source_receipt,job.source_revision,job.source_plan_sha):null))throw new LaptopError('Source receipt differs from accepted result')
    if(origin&&JSON.stringify(evidence)!==JSON.stringify(job.origin_evidence?cleanOrigin(job.origin_evidence):null))throw new LaptopError('Origin receipt differs from accepted result')
    return {accepted:true}
   }
   if(job.status!=='running'||new Date(job.lease_until).getTime()<=Date.now())throw new LaptopError('Operation receipt expired; inspect the laptop before retrying')
   if(sourceJob)await db.query('UPDATE weave_laptop_jobs SET status=$2,result_code=$3,finished_at=now(),source_receipt=$4::jsonb WHERE id=$1::uuid',[job.id,body.status,body.code,sourceReceipt?JSON.stringify(sourceReceipt):null])
   else if(origin)await db.query('UPDATE weave_laptop_jobs SET status=$2,result_code=$3,finished_at=now(),origin_evidence=$4::jsonb WHERE id=$1::uuid',[job.id,body.status,body.code,evidence?JSON.stringify(evidence):null])
   else await db.query('UPDATE weave_laptop_jobs SET status=$2,result_code=$3,finished_at=now() WHERE id=$1::uuid',[job.id,body.status,body.code])
   await event(db,String(body.status),null,device.id,job.id)
   return {accepted:true}
  }
  if(action==='heartbeat'||action==='source_done')return {accepted:true}
  const pending=await db.query(`SELECT * FROM weave_laptop_jobs WHERE device_id=$1::uuid AND status='queued'
   AND expires_at>now() AND (operation='rehearse_source')=$2 ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`,[device.id,action==='source_poll'])
  const job=pending.rows[0]
  if(!job)return {job:null}
  if(job.operation==='rehearse_source'&&(appointedOrigin()!==String(device.id)||String(device.created_by)!==String(job.requested_by)||!matchesSource(snapshot,job.source_revision,job.source_plan_sha))){
   await db.query("UPDATE weave_laptop_jobs SET status='cancelled',finished_at=now(),result_code='source_scope_changed' WHERE id=$1::uuid",[job.id])
   await event(db,'cancelled',null,device.id,job.id)
   return {job:null}
  }
  if(job.operation==='inspect_origin'&&(appointedOrigin()!==String(device.id)||job.expected_release!==expectedRelease()||String(device.created_by)!==String(job.requested_by)||snapshot?.originProbeAllowed!==true)){
   await db.query("UPDATE weave_laptop_jobs SET status='cancelled',finished_at=now(),result_code='origin_scope_changed' WHERE id=$1::uuid",[job.id])
   await event(db,'cancelled',null,device.id,job.id)
   return {job:null}
  }
  const lease=randomBytes(32).toString('hex')
  await db.query("UPDATE weave_laptop_jobs SET status='running',claimed_at=now(),lease_hash=$2,lease_until=now()+CASE WHEN operation='rehearse_source' THEN interval '3 minutes' WHEN operation='inspect_origin' THEN interval '90 seconds' ELSE interval '30 minutes' END WHERE id=$1::uuid",[job.id,digest(lease)])
  await event(db,'claimed',null,device.id,job.id)
  return {job:{id:job.id,operation:job.operation,lease,...(job.operation==='rehearse_source'?{revision:job.source_revision,planSha:job.source_plan_sha}:{})}}
 })
}

function residentNetworkEvidence(snapshot:Record<string,unknown>|null):string{
 if(snapshot?.residentWorker!==true)return ''
 const boolean=(key:string)=>snapshot[key]===true?'present':snapshot[key]===false?'absent':'unverified'
 const routes=snapshot.networkRoutesChecked===true?'Default route table: IPv4 '+boolean('ipv4DefaultRoutePresent')+', IPv6 '+boolean('ipv6DefaultRoutePresent')+'. '+(snapshot.defaultRouteTableChanged===true?'A table change was observed within the past five minutes. ': '')+'This does not prove working internet or identify the carrier.':'Default route table not verified.'
 const power=snapshot.powerRecoverySafe===true?'AC and battery guard permits consideration of a locally approved recovery.':snapshot.powerRecoverySafe===false?'AC/battery guard blocks recovery.':'Power recovery guard not verified.'
 return '\nResident observation: '+routes+' '+power+' This read-only report does not confirm a repair.'
}
export async function eightReadOriginEvidence(actor:string){
 const expected=expectedRelease(),device=appointedOrigin()
 if(!expected||!device)return 'The appointed Windows origin or active release is not configured. I cannot verify this computer.'
 const pool=getPool()
 if(!await originSchema(pool))return 'The owner must rehearse and install the origin evidence schema first.'
 const r=await pool.query(`SELECT d.last_seen_at,d.snapshot,j.expected_release,j.finished_at,j.status,j.origin_evidence
 FROM weave_laptop_devices d JOIN users u ON u.id=d.created_by LEFT JOIN LATERAL (
 SELECT expected_release,finished_at,status,origin_evidence FROM weave_laptop_jobs
 WHERE device_id=d.id AND operation='inspect_origin' AND requested_by=$2::uuid ORDER BY created_at DESC,id DESC LIMIT 1) j ON true
 WHERE d.id=$1::uuid AND d.created_by=$2::uuid AND d.revoked_at IS NULL AND d.expires_at>now() AND ${operatorClause.replaceAll('$2','$3')}`,[device,actor,operatorIds()])
 const row=r.rows[0]
 if(!row)return 'No active appointed origin belongs to this administrator.'
 if(!fresh(row.last_seen_at,90000))return 'No fresh worker heartbeat. I cannot verify the computer.'
 const network=residentNetworkEvidence(row.snapshot)
 if(row.status==='queued'||row.status==='running')return 'Authorized origin inspection is '+row.status+'; no new readiness receipt.'+network
 if(row.snapshot?.originProbeAllowed!==true)return 'Local worker has not enabled -OriginProbe.'
 if(row.status!=='succeeded'||!row.origin_evidence||row.expected_release!==expected||!fresh(row.finished_at,120000))return 'No fresh inspection receipt matches the active release. Authorize CHECK WEAVE ORIGIN in the laptop workshop.'+network
 const e=cleanOrigin(row.origin_evidence)
 const describe=(label:string,x:Observation)=>label+': '+x.status+(x.release?' · '+x.release:'')+(x.checks?' · '+checks.map(k=>k+' '+(x.checks![k]?'ready':'blocked')).join(', '):'')
 const verdict=e.loopback.status==='ready'&&e.canonical.status==='ready'&&e.loopback.release===expected&&e.canonical.release===expected?'Both paths report matching readiness for the pinned release.':
 e.loopback.status==='blocked'?'The laptop responds but one or more local dependencies are blocked. Inspect the original owning workshop before release.':
 e.loopback.status!=='ready'?'Local application readiness is unverified. Check the existing startup task and local listener; a public tunnel error alone cannot explain local failure.':
 e.loopback.release!==expected?'Local readiness reports a release different from the pinned expected SHA. Verify the approved release; do not release.':
 e.canonical.status==='tunnel_1033'?'Local readiness passed; public HTTPS reports Cloudflare Tunnel error 1033. Verify the existing connector and per-family edge reachability locally. Do not restart a healthy application or infer the cause.':
 e.canonical.release&&e.canonical.release!==e.loopback.release?'Local and public releases differ. Check routing and pinned release; do not release.':
 'One or both paths differ, are blocked or unverified; do not release.'
 return 'Receipt '+new Date(row.finished_at).toISOString()+'; expected '+expected+'\n'+describe('Laptop loopback',e.loopback)+'\n'+describe('Canonical HTTPS',e.canonical)+'\n'+verdict+' Read-only evidence, not backup, schema or deployment approval.'+network
}

async function eightSourceRehearsalRecord(actor:string){
 const device=appointedOrigin(),pool=getPool()
 if(!device||!await sourceSchema(pool))return {message:'Source rehearsal is not appointed or schema is unavailable.',row:null}
 const r=await pool.query(`SELECT j.source_revision,j.source_plan_sha,j.source_receipt,j.finished_at,j.status FROM weave_laptop_devices d JOIN users u ON u.id=d.created_by LEFT JOIN LATERAL (
 SELECT source_revision,source_plan_sha,source_receipt,finished_at,status FROM weave_laptop_jobs WHERE operation='rehearse_source' AND device_id=d.id AND requested_by=$2::uuid ORDER BY created_at DESC,id DESC LIMIT 1) j ON true WHERE d.id=$1::uuid AND d.created_by=$2::uuid AND d.revoked_at IS NULL AND d.expires_at>now() AND ${operatorClause.replaceAll('$2','$3')}`,[device,actor,operatorIds()])
 const row=r.rows[0]
 if(!row)return {message:'No source rehearsal belongs to this appointed administrator.',row:null}
 if(!row.status)return {message:'No source rehearsal requested.',row:null}
 return {message:null,row}
}
export async function eightPassedSourceReceipt(actor:string){
 const {row}=await eightSourceRehearsalRecord(actor)
 if(!row||row.status!=='succeeded'||!row.source_receipt)return null
 const receipt=cleanSourceReceipt(row.source_receipt,row.source_revision,row.source_plan_sha)
 return receipt.passed?receipt:null
}
export async function eightReadSourceRehearsal(actor:string){
 const {message,row}=await eightSourceRehearsalRecord(actor)
 if(!row)return message||'No source rehearsal requested.'
 if(row.status!=='succeeded'||!row.source_receipt)return 'Source rehearsal is '+row.status+'; no successful syntax receipt.'
 const receipt=cleanSourceReceipt(row.source_receipt,row.source_revision,row.source_plan_sha)
 return 'Source rehearsal '+new Date(row.finished_at).toISOString()+' · revision '+receipt.revision+' · plan '+receipt.planSha256+'\n'+receipt.files.map(f=>f.path+': syntax exit '+f.syntaxExit+' · edited '+f.editedSha256).join('\n')+'\n'+(receipt.passed?'All fixed syntax checks passed.':'Syntax checks failed.')+' No behavioral tests, typecheck, merge or deployment performed.'
}
/** Bound actual streamed bytes, including requests without Content-Length. */
export async function readLaptopJson(request:Request){
 if(!request.headers.get('content-type')?.toLowerCase().includes('application/json'))throw new LaptopError('JSON required',415)
 const reader=request.body?.getReader()
 if(!reader)throw new LaptopError('Request body required',400)
 let size=0;const chunks:Uint8Array[]=[]
 try{
  while(true){const {value,done}=await reader.read();if(done)break
   size+=value.length;if(size>327680){await reader.cancel();throw new LaptopError('Request too large',413)}chunks.push(value)}
 }finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
 let body:unknown
 try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{throw new LaptopError('Valid JSON required',400)}
 if(!body||typeof body!=='object'||Array.isArray(body))throw new LaptopError('JSON object required',400)
 if(size>8192&&!['training_poll','training_result'].includes(String((body as Record<string,unknown>).action)))throw new LaptopError('Request too large',413)
 return body as Record<string,unknown>
}
