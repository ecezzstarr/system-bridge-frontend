import {getPool} from '@/lib/db'
import {readSecurityGuard} from '@/lib/security-guard-server'
import {SECURITY_GUARD_CHECKS,type SecurityGuardCheck} from '@/lib/security-guard'
import type {Pool} from 'pg'

const ids=SECURITY_GUARD_CHECKS.map(([id])=>id)
const intervalMs=5*60*1000
const labelOf=(id:string)=>SECURITY_GUARD_CHECKS.find(row=>row[0]===id)?.[1]||'Security signal'

export function securityGuardWatchConfigured(){return process.env.WEAVE_SECURITY_GUARD_WATCH_ENABLED==='1'}

/** Server-only, fixed scope. A verified state transition and its active
 * Administrations inbox records commit together. Unknown stays unknown and
 * does not clear an existing attention episode; stale samples cannot rewind it. */
export async function recordSecurityGuardObservation(pool:Pick<Pool,'connect'>,observedAt:string,checks:readonly SecurityGuardCheck[]){
 if(!securityGuardWatchConfigured())throw Error('Security Guard watch not configured')
 if(!Number.isFinite(Date.parse(observedAt))||checks.length!==ids.length||
    ids.some(id=>checks.filter(c=>c.id===id&&['clear','attention','unverified'].includes(c.status)).length!==1))throw Error('Incomplete security observation')
 const client=await pool.connect()
 let discard=false
 let transitions=0
 try{
  await client.query('BEGIN')
  await client.query("SET LOCAL statement_timeout='2500ms'")
  await client.query("SET LOCAL lock_timeout='500ms'")
  const {rows:[locked]}=await client.query("SELECT pg_try_advisory_xact_lock(hashtext('weave-security-guard-watch-v1')) AS locked")
  if(locked?.locked!==true){await client.query('ROLLBACK');return {processed:false,transitions:0}}
  const visibility=await client.query("SELECT NOT pg_catalog.row_security_active('weave_security_guard_state'::regclass) AND NOT pg_catalog.row_security_active('users'::regclass) AND NOT pg_catalog.row_security_active('notifications'::regclass) AS complete")
  if(visibility.rows[0]?.complete!==true)throw Error('Security Guard watch visibility not verified')
  const previous=await client.query('SELECT signal_id,last_verified_state,observed_at FROM weave_security_guard_state')
  for(const id of ids){
   const check=checks.find(c=>c.id===id)!
   const old=previous.rows.find(r=>r.signal_id===id)
   if(old&&Date.parse(String(old.observed_at))>=Date.parse(observedAt))continue
   const verified=check.status==='unverified'?(old?.last_verified_state||null):check.status
   const attention=check.status==='attention'&&old?.last_verified_state!=='attention'
   const recovered=check.status==='clear'&&old?.last_verified_state==='attention'
   if(attention||recovered){
    const title=attention?'Security Guard: review needed':'Security Guard: signal cleared'
    // Never place raw security evidence, counts, identities or credentials into
    // inbox or phone notification text; the authenticated report is separate.
    const body=labelOf(id)+(attention?' requires a review. Open Security Guard in A Time for the verified observations.':' has cleared in the latest verified check. Open Security Guard for details.')
    const sent=await client.query(`
     INSERT INTO notifications(user_id,type,title,content,from_user_name,link)
     SELECT id,$1,$2,$3,'A Time Security Guard','/admin/security-guard'
     FROM users WHERE role='admin' AND is_active=true
     RETURNING user_id`,[attention?'security_guard_attention':'security_guard_recovery',title,body])
    if(!sent.rows.length)throw Error('No active Administrations recipients')
    transitions++
   }
   await client.query(`
    INSERT INTO weave_security_guard_state(signal_id,observation_state,last_verified_state,observed_at)
    VALUES($1,$2,$3,$4::timestamptz)
    ON CONFLICT(signal_id) DO UPDATE SET observation_state=EXCLUDED.observation_state,
      last_verified_state=EXCLUDED.last_verified_state,observed_at=EXCLUDED.observed_at`,
    [id,check.status,verified,observedAt])
  }
  await client.query('COMMIT')
  return {processed:true,transitions}
 }catch(error){
  try{await client.query('ROLLBACK')}catch{discard=true}
  throw error
 }finally{client.release(discard)}
}

export async function readSecurityGuardWatchStatus(){
 if(!securityGuardWatchConfigured())return {state:'disabled' as const,observedAt:null}
 try{
  const config={
   text:"SELECT count(*)::int AS n, count(*) FILTER(WHERE observation_state='unverified')::int AS unknown, min(observed_at)::text AS oldest, NOT pg_catalog.row_security_active('weave_security_guard_state'::regclass) AS visible FROM weave_security_guard_state WHERE signal_id IN ('database-role','session-residue','auth-pressure')",
   query_timeout:1800
  }
  const result=await getPool().query(config)
  const row=result.rows[0]
  if(row?.n!==ids.length||row.visible!==true||!Number.isFinite(Date.parse(row.oldest)))return {state:'unverified' as const,observedAt:null}
  const observedAt=new Date(row.oldest).toISOString()
  const age=Date.now()-Date.parse(observedAt)
  const state=age<0||age>=3*intervalMs?'stale' as const:row.unknown>0?'partial' as const:'recent' as const
  return {state,observedAt}
 }catch{return {state:'unverified' as const,observedAt:null}}
}

const globalWatch=globalThis as typeof globalThis & {__weaveSecurityGuardWatch?:boolean}
export function startSecurityGuardWatch(){
 if(!securityGuardWatchConfigured()||globalWatch.__weaveSecurityGuardWatch)return
 globalWatch.__weaveSecurityGuardWatch=true
 let running=false
 const tick=async()=>{
  if(running)return
  running=true
  try{
   const pool=getPool()
   const config={text:'SELECT clock_timestamp()::text AS observed_at',query_timeout:1800}
   const time=await pool.query(config)
   const observedAt=new Date(time.rows[0]?.observed_at).toISOString()
   const checks=await readSecurityGuard()
   await recordSecurityGuardObservation(pool,observedAt,checks)
  }catch{console.error('[Security Guard] Scheduled observation not verified; no automatic account or system changes.')}
  finally{running=false}
 }
 const first=setTimeout(()=>void tick(),30000);first.unref()
 const timer=setInterval(()=>void tick(),intervalMs);timer.unref()
}
