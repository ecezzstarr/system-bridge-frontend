import type { NextRequest } from 'next/server'
import type { PoolClient } from 'pg'
import { ensureAgilitySchema } from '@/lib/agility'
import { ensureAgentDistributionSchema } from '@/lib/agent-distribution'
import { getPool, sql } from '@/lib/db'

type StabilityIntent =
  | { kind:'list' | 'resume' }
  | { kind:'inspect' | 'focus'; outlet:string }
  | { kind:'step' | 'delivery'; note:string }
  | { kind:'clarify'; guidance:string }

type StabilityResult = {text:string; performed:boolean; focus?:string|null}
type Options = {requestId:string; focus:string|null}
type Outlet = {id:string; name:string; exact:boolean}
type OutletWork = {id:string; name:string; step:string|null; delivery:string|null; open_placements:number}

const safeText=(value:string)=>value.replace(/[\u0000-\u001f\u007f]/g,' ').trim()
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const reply=(text:string,performed=false,focus?:string|null):StabilityResult=>({text,performed,...(focus===undefined?{}:{focus})})

export function echoStabilityIntent(message:string):StabilityIntent|null{
  const text=safeText(message)
  if(/^(?:(?:show|list) (?:my )?(?:stability |distribution )?outlets|(?:my )?(?:stability|distribution) outlets)[.!?]*$/i.test(text))return {kind:'list'}
  if(/^(?:resume|continue) (?:my )?(?:stability|distribution|outlet) work[.!?]*$/i.test(text))return {kind:'resume'}
  const selection=/^(inspect|show|select|open|work on) (?:my )?(?:distribution )?outlet(?:\s+(.+))?$/i.exec(text)
  if(selection){
    const outlet=(selection[2]||'').replace(/\?$/,'').trim()
    if(!outlet||outlet.length>180)return {kind:'clarify',guidance:'Say “Work on outlet” followed by its name or reference from “Show my outlets.”'}
    const kind=/^(inspect|show)$/i.test(selection[1])?'inspect':'focus'
    return {kind,outlet}
  }
  const plan=/^(?:save|record|set|note) (?:my )?(?:(?:private )?(next step)|(?:private )?(delivery prep(?:aration)?))(?=\s|:|$)(?:\s*:\s*|\s+)?(.*)$/i.exec(text)
  if(plan){
    const note=plan[3].trim()
    if(note.length<3||note.length>400)return {kind:'clarify',guidance:'Give a private plan of 3 to 400 characters, such as “Save delivery prep: confirm cartons and pickup time.”'}
    return {kind:plan[1]?'step':'delivery',note}
  }
  return null
}

let schema:Promise<unknown>|undefined
function ensureStabilityWork(){
  if(!schema)schema=(async()=>{
    await ensureAgilitySchema()
    await ensureAgentDistributionSchema()
    await sql`CREATE TABLE IF NOT EXISTS weave_echo_stability_work (
      agent_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      outlet_id uuid NOT NULL REFERENCES agent_distribution_outlets(id) ON DELETE CASCADE,
      focused_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      next_step text CHECK (length(next_step) <= 400),
      delivery_prep text CHECK (length(delivery_prep) <= 400),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (agent_id, outlet_id)
    )`
    await sql`CREATE INDEX IF NOT EXISTS idx_weave_echo_stability_focus
      ON weave_echo_stability_work(agent_id,focused_at DESC,outlet_id)`
  })().catch(error=>{schema=undefined;throw error})
  return schema
}

const ownedFocus=`FROM weave_echo_stability_work w
  JOIN agent_distribution_outlets o ON o.id=w.outlet_id AND o.agent_id=w.agent_id
  WHERE w.agent_id=$1::uuid AND o.active=true
  ORDER BY w.focused_at DESC,o.id LIMIT 1`

const details=`SELECT o.id,o.name,w.next_step AS step,w.delivery_prep AS delivery,
  (SELECT count(*)::int FROM agility_outlet_placements p
    WHERE p.agent_id=o.agent_id AND p.outlet_id=o.id AND p.status<>'settled') AS open_placements`

const reference=(record:Outlet)=>record.name+' (#'+record.id.slice(0,8)+')'
const summary=(outlet:OutletWork)=>outlet.name+'. Unsettled placements in Distribution: '+outlet.open_placements+'.'+
  '\nPrivate next step: '+(outlet.step||'Not saved.')+
  '\nPrivate delivery prep: '+(outlet.delivery||'Not saved.')

export async function applyEchoStability(
  db:Pick<PoolClient,'query'>,userId:string,intent:StabilityIntent,expectedFocus:string|null,
):Promise<StabilityResult>{
  if(intent.kind==='clarify')return reply(intent.guidance)
  if(intent.kind==='list'){
    const {rows}=await db.query<Outlet>(`SELECT id,name FROM agent_distribution_outlets
      WHERE agent_id=$1::uuid AND active=true ORDER BY lower(name),id LIMIT 11`,[userId])
    if(!rows.length)return reply('I could not find an active outlet in your Distribution records.',true)
    return reply('Your Distribution outlets:\n'+rows.slice(0,10).map(reference).join('\n')+
      (rows.length>10?'\nShowing the first 10; you can still search for another by name.':''),true)
  }
  if(intent.kind==='focus'||intent.kind==='inspect'){
    const ref=/^#([0-9a-f]{8})$/i.exec(intent.outlet)
    const {rows}=await db.query<Outlet>(`SELECT id,name,(lower(trim(name))=lower($2)) AS exact
      FROM agent_distribution_outlets WHERE agent_id=$1::uuid AND active=true
        AND (CASE WHEN $3::boolean THEN lower(left(id::text,8))=lower($2)
          ELSE strpos(lower(trim(name)),lower($2))=1 END)
      ORDER BY exact DESC,lower(name),id LIMIT 6`,[userId,ref?.[1]||intent.outlet,Boolean(ref)])
    const exact=rows.filter(row=>row.exact)
    const matches=exact.length?exact:rows
    if(!matches.length)return reply('No active outlet matching that name or reference was found in your Distribution records.')
    if(matches.length>1)return reply('More than one of your outlets matches. Choose a reference from these records:\n'+matches.slice(0,5).map(reference).join('\n')+'\nNo outlet was switched.')
    const outlet=matches[0]
    const {rows:[record]}=await db.query<OutletWork>(`${details} FROM agent_distribution_outlets o
      LEFT JOIN weave_echo_stability_work w ON w.outlet_id=o.id AND w.agent_id=o.agent_id
      WHERE o.agent_id=$1::uuid AND o.id=$2::uuid AND o.active=true${intent.kind==='focus'?' FOR UPDATE OF o':''}`,[userId,outlet.id])
    if(!record)return reply('That outlet is no longer available in your Distribution records.')
    if(intent.kind==='inspect')return reply(summary(record),true)
    const {rows:[current]}=await db.query<{id:string}>(`SELECT o.id ${ownedFocus}`,[userId])
    if(current?.id===outlet.id)return reply('Already working on '+summary(record),false,record.id)
    const {rowCount:focused}=await db.query(`INSERT INTO weave_echo_stability_work(agent_id,outlet_id)
      SELECT agent_id,id FROM agent_distribution_outlets WHERE agent_id=$1::uuid AND id=$2::uuid AND active=true
      ON CONFLICT (agent_id,outlet_id) DO UPDATE SET focused_at=clock_timestamp()
      RETURNING outlet_id`,[userId,outlet.id])
    if(focused!==1)return reply('That outlet is no longer available. No focus was saved.')
    return reply('Working on '+summary(record),true,record.id)
  }
  const {rows:[current]}=await db.query<OutletWork>(`${details} ${ownedFocus}${intent.kind==='resume'?'':' FOR UPDATE OF w,o'}`,[userId])
  if(!current)return reply('No active outlet is selected. Say “Show my outlets” or “Work on outlet” followed by its name.',false,null)
  if(intent.kind==='resume')return reply('Resuming '+summary(current),true,current.id)
  if(intent.kind!=='step'&&intent.kind!=='delivery')return reply('No outlet change was made.')
  if(expectedFocus!==current.id)return reply('The selected outlet changed or was not loaded. Say “Resume my Stability work,” then repeat the plan. Nothing was saved.')
  // The only writable columns are Echo's private plan; the Distribution ledger is read-only here.
  const field=intent.kind==='step'?'next_step':'delivery_prep'
  const note=intent.note.trim()
  if(note.length<3||note.length>400)return reply('The private plan must contain 3 to 400 characters. Nothing was saved.')
  const label=intent.kind==='step'?'Private next step':'Private delivery prep'
  const {rowCount:changed}=await db.query(`UPDATE weave_echo_stability_work w SET ${field}=$3,updated_at=now()
    FROM agent_distribution_outlets o
    WHERE w.agent_id=$1::uuid AND w.outlet_id=$2::uuid AND o.id=w.outlet_id
      AND o.agent_id=w.agent_id AND o.active=true AND w.${field} IS DISTINCT FROM $3 RETURNING w.outlet_id`,[userId,current.id,note])
  if(changed!==1){
    if((intent.kind==='step'?current.step:current.delivery)===note)return reply(label+' for '+current.name+' was already saved and is unchanged.',false,current.id)
    return reply('That outlet is no longer available. Nothing was saved.')
  }
  return reply(label+' saved for '+current.name+':\n'+note+
    '\nNo stock movement, delivery or payment was recorded.',true,current.id)
}

export async function runEchoStability(request:NextRequest,userId:string,intent:StabilityIntent,options:Options):Promise<StabilityResult>{
  if(!uuid.test(userId)||!uuid.test(options.requestId))return reply('I could not establish a valid workspace request.')
  if(request.signal.aborted)return reply('The request was interrupted. No outlet change was started.')
  if(intent.kind==='clarify')return reply(intent.guidance)
  await ensureStabilityWork()
  const db=await getPool().connect()
  try{
    await db.query('BEGIN')
    if(intent.kind==='focus'||intent.kind==='step'||intent.kind==='delivery'){
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['echo-stability:'+userId])
    }
    if(request.signal.aborted){
      await db.query('ROLLBACK')
      return reply('The request was interrupted. No outlet change was started.')
    }
    const result=await applyEchoStability(db,userId,intent,options.focus)
    await db.query('COMMIT')
    return result
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  finally{db.release()}
}

export async function echoStabilitySnapshot(userId:string):Promise<{focus:string|null}>{
  if(!uuid.test(userId))return {focus:null}
  const [table]=await sql`SELECT to_regclass('weave_echo_stability_work') IS NOT NULL AS ready`
  if(!table?.ready)return {focus:null}
  const {rows:[current]}=await getPool().query<{id:string}>(`SELECT o.id ${ownedFocus}`,[userId])
  return {focus:current?.id||null}
}
