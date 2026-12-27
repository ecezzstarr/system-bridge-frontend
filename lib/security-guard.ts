export const SECURITY_GUARD_CHECKS = [
  ['database-role','Database runtime privileges'],
  ['session-residue','Invalid or inactive session residue'],
  ['auth-pressure','Authentication rate-limit pressure'],
] as const
export type SecurityGuardStatus='clear'|'attention'|'unverified'
export type SecurityGuardCheck={id:typeof SECURITY_GUARD_CHECKS[number][0];label:string;status:SecurityGuardStatus;detail:string}
type Query=(text:string)=>Promise<{rows:unknown[]}>
const check=(index:number,status:SecurityGuardStatus,detail:string):SecurityGuardCheck=>{
 const [id,label]=SECURITY_GUARD_CHECKS[index]
 return {id,label,status,detail}
}
const roleSql=`SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls AS elevated
 FROM pg_catalog.pg_roles WHERE rolname=current_user`
const sessionSql=`SELECT NOT pg_catalog.row_security_active('sessions'::regclass)
 AND NOT pg_catalog.row_security_active('users'::regclass) AS complete, count(*)::int AS count FROM (
 SELECT 1 FROM sessions s LEFT JOIN users u ON u.id=s.user_id
 WHERE s.expires_at>now() AND (
   u.id IS NULL OR u.is_active IS DISTINCT FROM true OR
   s.token ~* '^ssb_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_[0-9]+$'
 ) LIMIT 101
 ) bounded`
const pressureSql=`SELECT NOT pg_catalog.row_security_active('weave_auth_attempts'::regclass) AS complete, count(*)::int AS count FROM (
 SELECT 1 FROM weave_auth_attempts
 WHERE reset_at>now() AND attempts>10
 AND scope IN ('login-client','login-email','login-username','password-change')
 LIMIT 101
 ) bounded`
function countValue(result:{rows:unknown[]}):number|null{
 const count=(result.rows.length===1?result.rows[0] as {count?:unknown}:null)?.count
 return typeof count==='number'&&Number.isInteger(count)&&count>=0&&count<=101?count:null
}
const countLabel=(n:number)=>n===101?'100+':String(n)
async function countCheck(query:Query,index:number,sql:string,describe:(count:number)=>SecurityGuardCheck){
 try{
  // Query fixed, code-owned relation names only. Partial RLS visibility
  // must not turn a missing result into a false all-clear.
  const result=await query(sql)
  if(result.rows.length!==1||(result.rows[0] as {complete?:unknown}).complete!==true)throw Error('Visibility not verified')
  const n=countValue(result)
  if(n===null)throw Error('Result missing')
  return describe(n)
 }catch{
  return check(index,'unverified','The required data or full visibility could not be verified. Review the database access and schema in rehearsal.')
 }
}
/** No private identifiers, credential values, request strings, or user-controlled SQL are returned. */
export async function inspectSecurityGuard(query:Query):Promise<SecurityGuardCheck[]>{
 const role=async()=>{
  try{
   const result=await query(roleSql)
   const flag=(result.rows.length===1?result.rows[0] as {elevated?:unknown}:null)?.elevated
   if(typeof flag!=='boolean')throw Error('Role not verified')
   return check(0,flag?'attention':'clear',flag?'The configured runtime role has an elevated PostgreSQL capability. Review least-privilege grants with the owner; do not change grants from this screen.':'The current runtime role has none of the five checked elevated PostgreSQL capabilities. This does not prove all grants or inherited permissions are safe.')
  }catch{
   return check(0,'unverified','The current PostgreSQL runtime role could not be verified.')
  }
 }
 // Sequential, fixed number of reads; query wrapper gives each operation a deadline.
 const roleResult=await role()
 const sessions=await countCheck(query,1,sessionSql,n=>check(1,n?'attention':'clear',n?
  countLabel(n)+' unexpired stored sessions have an inactive/missing account or a retired token format. These are review signals, not proof of successful access.':
  'No unexpired records matching the checked inactive account or retired token conditions were found. This does not inspect encrypted browser tokens.'))
 const pressure=await countCheck(query,2,pressureSql,n=>check(2,n?'attention':'clear',n?
  countLabel(n)+' active authentication buckets are above the current ten-attempt threshold. Review legitimate usage and throttling; this is not proof of an attack.':
  'No active buckets above the checked threshold were found. This is not a history of authentication attempts or network attacks.'))
 return [roleResult,sessions,pressure]
}
export function parseSecurityGuard(payload:unknown){
 if(!payload||typeof payload!=='object')return null
 const row=payload as {observedAt?:unknown;checks?:unknown;watch?:{state?:unknown;observedAt?:unknown}}
 if(typeof row.observedAt!=='string'||!Number.isFinite(Date.parse(row.observedAt))||!Array.isArray(row.checks))return null
 const supplied=row.checks as Record<string,unknown>[]
 const checks=SECURITY_GUARD_CHECKS.map(([id,label],index)=>{
  const hits=supplied.filter(v=>v&&typeof v==='object'&&v.id===id)
  const value=hits.length===1?hits[0]:null
  if(!value||!['clear','attention','unverified'].includes(String(value.status))||typeof value.detail!=='string'||!value.detail.trim())
   return check(index,'unverified','No unambiguous result was returned.')
  return {id,label,status:value.status as SecurityGuardStatus,detail:value.detail.slice(0,350)}
 })
 const watchState=String(row.watch?.state||'unverified')
 const watchAt=typeof row.watch?.observedAt==='string'&&Number.isFinite(Date.parse(row.watch.observedAt))?row.watch.observedAt:null
 const watch=watchState==='disabled'?{state:'disabled',observedAt:null}:['recent','stale','partial'].includes(watchState)&&watchAt?{state:watchState,observedAt:watchAt}:{state:'unverified',observedAt:null}
 return {observedAt:row.observedAt,checks,watch}
}
