import type {PoolClient} from 'pg'
import {getPool,sql} from '@/lib/db'
import {ensureFlameUsage} from '@/lib/flame-usage'
import {flameUsageCost} from '@/lib/flame-usage-policy'
import type {EchoWorkReceipt,EchoWorkReview} from '@/lib/echo-work-receipt'

export type EchoOperationSpec={
  key:string;role:'agent'|'bridger'|'client'|'admin';title:string;department:string;href:string;linkLabel:string
  sourceAnchor?:string
}
let ready:Promise<unknown>|undefined

export function ensureEchoOperations(){
  if(!ready)ready=(async()=>{
  // The installed owner-managed schema must not require runtime DDL authority.
  const [installed]=await sql`SELECT NOT EXISTS(SELECT 1 FROM (VALUES ('weave_echo_work_operations','id'),('weave_echo_work_operations','user_id'),('weave_echo_work_operations','operation'),('weave_echo_work_operations','instruction'),('weave_echo_work_operations','payload'),('weave_echo_work_operations','units'),('weave_echo_work_operations','expires_at'),('weave_echo_work_operations','receipt'),('weave_echo_work_operations','personal_reflection'),('weave_echo_work_operations','reflection_version')) AS required(table_name,column_name)
    WHERE NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid=pg_catalog.to_regclass('public.'||required.table_name)
        AND a.attname=required.column_name AND a.attnum>0 AND NOT a.attisdropped)) AS ready`
  if(installed?.ready===true)return

    await sql`CREATE TABLE IF NOT EXISTS weave_echo_work_operations(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operation text NOT NULL, instruction text NOT NULL, payload jsonb NOT NULL,
    units integer NOT NULL CHECK(units>=0),
    expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
    receipt jsonb
  )`
    await sql`ALTER TABLE weave_echo_work_operations
      ADD COLUMN IF NOT EXISTS personal_reflection text NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS reflection_version integer NOT NULL DEFAULT 0`
    await sql`CREATE INDEX IF NOT EXISTS weave_echo_work_receipts_by_owner
      ON weave_echo_work_operations(user_id,operation,expires_at DESC) WHERE receipt IS NOT NULL`
    await sql`CREATE INDEX IF NOT EXISTS weave_echo_work_pending_by_owner
      ON weave_echo_work_operations(user_id,expires_at) WHERE receipt IS NULL`
  })().catch(error=>{ready=undefined;throw error})
  return ready
}

export async function prepareEchoWork(userId:string,spec:EchoOperationSpec,instruction:string,payload:object,summary:string):Promise<EchoWorkReview>{
  await ensureEchoOperations()
  await sql`DELETE FROM weave_echo_work_operations WHERE user_id=${userId}::uuid AND receipt IS NULL AND expires_at<=now()`
  const units=flameUsageCost(spec.role,'workshop_operation')
  const [saved]=await sql`INSERT INTO weave_echo_work_operations(user_id,operation,instruction,payload,units)
    VALUES(${userId}::uuid,${spec.key},${instruction},${JSON.stringify(payload)}::jsonb,${units})
    RETURNING id,expires_at`
  if(!saved)throw Error('Work proposal was not created')
  return {id:saved.id,title:spec.title,summary,units,expiresAt:new Date(saved.expires_at).toISOString()}
}

type WriteResult={text:string;performed:boolean;sourceId?:string;nextStep?:string}
type Outcome={kind:'confirmed';receipt:EchoWorkReceipt;replay:boolean}|{kind:'missing'|'expired'|'insufficient'|'blocked';text:string}

/** A single transaction for the existing workshop write, prepaid debit and
 * receipt. When the proposal was already committed, replay is read-only. */
export async function confirmEchoWork(
  userId:string,id:string,spec:EchoOperationSpec,apply:(db:PoolClient,payload:unknown)=>Promise<WriteResult>,
):Promise<Outcome>{
  await ensureEchoOperations()
  await ensureFlameUsage()
  const db=await getPool().connect()
  try{
    await db.query('BEGIN')
    const rollback=async(kind:Exclude<Outcome['kind'],'confirmed'>,text:string):Promise<Outcome>=>{
      await db.query('ROLLBACK')
      return {kind,text}
    }
    const {rows:[proposal]}=await db.query(`SELECT instruction,payload,units,receipt,(expires_at>now()) AS current
      FROM weave_echo_work_operations WHERE id=$1::uuid AND user_id=$2::uuid AND operation=$3 FOR UPDATE`,[id,userId,spec.key])
    if(!proposal)return await rollback('missing','No matching review is available for this account.')
    if(proposal.receipt){
      await db.query('COMMIT')
      return {kind:'confirmed',receipt:proposal.receipt as EchoWorkReceipt,replay:true}
    }
    const cost=flameUsageCost(spec.role,'workshop_operation')
    if(!proposal.current||proposal.units!==cost)
      return await rollback('expired','This review has expired or its usage quote changed. Ask again to review the current record. No units were used.')
    if(cost>0){
      const {rows:[balance]}=await db.query('SELECT units FROM weave_flame_usage_accounts WHERE user_id=$1::uuid FOR UPDATE',[userId])
      if(!balance||Number(balance.units)<cost)return await rollback('insufficient','You need '+cost+' prepaid units to confirm. No workshop record was changed.')
    }
    const work=await apply(db,proposal.payload)
    if(!work.performed)return await rollback('blocked',work.text+' No units were used.')
    if(!work.sourceId||!work.nextStep)throw Error('Authoritative work record was not confirmed')
    const href=spec.sourceAnchor&&/^[a-z0-9_-]{1,120}$/i.test(work.sourceId)?spec.href+'#'+spec.sourceAnchor+work.sourceId:spec.href
    const receipt:EchoWorkReceipt={id,sourceId:work.sourceId,department:spec.department,summary:work.text,
      units:cost,nextStep:work.nextStep,href,linkLabel:spec.linkLabel,completedAt:new Date().toISOString()}
    if(cost>0){
      const debit=await db.query('UPDATE weave_flame_usage_accounts SET units=units-$2,updated_at=now() WHERE user_id=$1::uuid AND units>=$2 RETURNING units',[userId,cost])
      if(debit.rowCount!==1)throw Error('Usage debit was not confirmed')
    }
    await db.query(`INSERT INTO weave_flame_usage_movements(id,user_id,kind,units,status,completed_at)
      VALUES($1::uuid,$2::uuid,'workshop_operation',$3,'used',now())`,[id,userId,cost])
    const movement={kind:'execution',state:'verified',summary:work.text,directions:[],receipt}
    await db.query(`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement,private_work,department_work_role)
      VALUES($1::uuid,$2,$3,'native',$4::jsonb,true,$5)`,[userId,proposal.instruction,work.text,JSON.stringify(movement),spec.role==='admin'?'admin_work':spec.role])
    await db.query('UPDATE weave_echo_work_operations SET receipt=$3::jsonb,instruction=\'\',payload=\'{}\'::jsonb WHERE id=$1::uuid AND user_id=$2::uuid',[id,userId,JSON.stringify(receipt)])
    await db.query('COMMIT')
    return {kind:'confirmed',receipt,replay:false}
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  finally{db.release()}
}

export async function readEchoWorkReceipts(userId:string,spec:EchoOperationSpec,before:string|null=null):Promise<EchoWorkReceipt[]>{
  const [schema]=await sql`SELECT to_regclass('weave_echo_work_operations') IS NOT NULL AS present`
  if(!schema?.present)return []
  const rows=await sql`SELECT receipt FROM weave_echo_work_operations WHERE user_id=${userId}::uuid AND operation=${spec.key}
    AND receipt IS NOT NULL AND (${before}::uuid IS NULL OR (expires_at,id) < (
      SELECT expires_at,id FROM weave_echo_work_operations WHERE user_id=${userId}::uuid
      AND operation=${spec.key} AND receipt IS NOT NULL AND id=${before}::uuid))
    ORDER BY expires_at DESC,id DESC LIMIT 10`
  return rows.map(row=>row.receipt as EchoWorkReceipt)
}

/** Personal testimony alongside the receipt. The receipt JSON remains the workshop's evidence. */
export async function receiptReflection(userId:string,spec:EchoOperationSpec,id:string,edit?:{text:string;version:number}){
  await ensureEchoOperations()
  if(edit){
    const [saved]=await sql`UPDATE weave_echo_work_operations SET personal_reflection=${edit.text},
      reflection_version=reflection_version+1 WHERE user_id=${userId}::uuid AND id=${id}::uuid
      AND operation=${spec.key} AND receipt IS NOT NULL AND reflection_version=${edit.version}
      RETURNING personal_reflection AS text,reflection_version AS version`
    if(saved)return {status:200,body:{text:String(saved.text),version:Number(saved.version)}}
  }
  const [row]=await sql`SELECT personal_reflection AS text,reflection_version AS version
    FROM weave_echo_work_operations WHERE user_id=${userId}::uuid AND id=${id}::uuid
    AND operation=${spec.key} AND receipt IS NOT NULL`
  if(!row)return {status:404,body:{error:'That confirmed work is unavailable.'}}
  return {status:edit && row.text!==edit.text ? 409 : 200,body:{text:String(row.text),version:Number(row.version)}}
}
