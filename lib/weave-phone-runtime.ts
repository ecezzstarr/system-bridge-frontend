import {createHash} from 'node:crypto'
import {sql} from '@/lib/db'

export const PHONE_RUNTIME_PROFILE='local-health-rehearsal-v1'
const hex=/^[a-f0-9]{64}$/
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export function phoneRuntimeHex(value:unknown):value is string{
 return typeof value==='string'&&value.length===64&&hex.test(value)
}
let initialized:Promise<unknown>|undefined
function ensure(){
 if(!initialized)initialized=sql`CREATE TABLE IF NOT EXISTS weave_phone_runtime_approvals (
   request_sha256 char(64) PRIMARY KEY, approved_by uuid NOT NULL REFERENCES users(id),
   approved_at timestamptz NOT NULL DEFAULT now(),
   expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
   consumed_at timestamptz
 )`.catch(error=>{initialized=undefined;throw error})
 return initialized
}
export async function approvePhoneRuntime(actor:string,request:unknown,confirmation:unknown){
 if(!phoneRuntimeHex(request)||confirmation!=='APPROVE PHONE REHEARSAL')return false
 await ensure()
 const rows=await sql`INSERT INTO weave_phone_runtime_approvals(request_sha256,approved_by)
   VALUES(${request},${actor}::uuid) ON CONFLICT DO NOTHING RETURNING request_sha256`
 return rows.length===1
}
export async function acceptPhoneRuntime(proof:unknown){
 if(!phoneRuntimeHex(proof))return null
 const configured=process.env.WEAVE_WORKSHOP_ADMIN_IDS?.trim()
 const operators=configured?configured.split(',').map(value=>value.trim().toLowerCase()):[]
 // Do not keep a previously approved request usable after workshop access is revoked.
 if(configured&&!operators.every(value=>uuid.test(value)))return null
 const sha=createHash('sha256').update(Buffer.from(proof,'hex')).digest('hex')
 await ensure()
 const rows=await sql`UPDATE weave_phone_runtime_approvals a SET consumed_at=now()
   WHERE a.request_sha256=${sha} AND a.consumed_at IS NULL AND a.expires_at>now()
   AND EXISTS(SELECT 1 FROM users u WHERE u.id=a.approved_by AND u.role='admin' AND u.is_active=true
    AND (CASE WHEN ${Boolean(configured)} THEN u.id=ANY(${operators}::uuid[])
       ELSE (SELECT COUNT(*) FROM users WHERE role='admin' AND is_active=true)=1 END))
   RETURNING a.request_sha256`
 return rows.length===1?{profile:PHONE_RUNTIME_PROFILE,productionApproved:false}:null
}
