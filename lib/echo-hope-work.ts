import type {PoolClient} from 'pg'
import {getPool,sql} from '@/lib/db'
import {ensureMarketTables} from '@/lib/market'
import {hopeFollowupDay,type HopeIntent} from '@/lib/echo-hope-intent'

let schema:Promise<unknown>|undefined
function ensureHopeWork(){
  if(!schema)schema=(async()=>{
    if(!await ensureMarketTables())throw Error('Prospect Market unavailable')
    await sql`CREATE TABLE IF NOT EXISTS weave_echo_hope_work (
      bridger_id uuid NOT NULL, outreach_id uuid NOT NULL REFERENCES market_prospect_outreach(id) ON DELETE CASCADE,
      focused_at timestamptz NOT NULL DEFAULT now(), draft text, followup_note text,
      followup_on date, updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (bridger_id,outreach_id)
    )`
    await sql`CREATE INDEX IF NOT EXISTS weave_echo_hope_work_due
      ON weave_echo_hope_work (bridger_id,followup_on) WHERE followup_on IS NOT NULL`
  })().catch(error=>{schema=undefined;throw error})
  return schema
}

type Candidate={id:string;name:string;draft:string|null;note:string|null;day:string|null}
const owned=`FROM market_prospect_outreach o
  JOIN market_prospect_contacts c ON c.id=o.contact_id
  JOIN weave_echo_hope_work w ON w.outreach_id=o.id AND w.bridger_id=o.bridger_id
  WHERE o.bridger_id=$1::uuid`
const eligible="o.status <> 'invalid_number' AND c.status <> 'invalid'"
const summary=(p:Candidate)=>'Working on '+p.name+'.'+(p.day?' Follow-up: '+p.day+(p.note?' · '+p.note:'')+'.':' No follow-up date saved.')+(p.draft?'\n\nSaved draft (not sent):\n'+p.draft:'')
const done=(text:string,performed=false)=>({text,performed})

async function apply(db:PoolClient,user:string,intent:HopeIntent,expected:string|null){
  if(intent.kind==='clarify')return done(intent.message)
  if(intent.kind==='due'){
    const {rows}=await db.query<Candidate>(`SELECT c.name,w.followup_on::text AS day,w.followup_note AS note ${owned}
      AND ${eligible} AND w.followup_on<=(now() AT TIME ZONE 'Africa/Lagos')::date ORDER BY w.followup_on,o.id LIMIT 11`,[user])
    return done(rows.length?'Hope follow-ups due (Lagos time):\n'+rows.slice(0,10).map(p=>p.name+' · '+p.day+(p.note?' · '+p.note:'')).join('\n')+(rows.length>10?'\nShowing the first 10.':''):'No Echo follow-ups are due.',true)
  }
  if(intent.kind==='focus'){
    const {rows}=await db.query<{id:string;name:string;exact:boolean}>(`SELECT o.id,c.name,lower(trim(c.name))=lower($2) AS exact
      FROM market_prospect_outreach o JOIN market_prospect_contacts c ON c.id=o.contact_id
      WHERE o.bridger_id=$1::uuid AND o.status <> 'invalid_number' AND c.status <> 'invalid'
      AND strpos(lower(trim(c.name)),lower($2))=1
      ORDER BY exact DESC,c.name,o.id LIMIT 6`,[user,intent.name])
    const exact=rows.filter(p=>p.exact)
    const matches=exact.length?exact:rows
    if(matches.length===0)return done('I could not find that name in your active My Prospects records. No work was switched.')
    if(matches.length>1)return done('More than one of your prospects matches. Use the exact name if it is unique. I did not switch records. Matches: '+matches.slice(0,5).map(p=>p.name).join(', ')+'.')
    const {id,name}=matches[0]
    const {rows:[item]}=await db.query<Pick<Candidate,'day'|'note'|'draft'>>(`INSERT INTO weave_echo_hope_work(bridger_id,outreach_id)
      SELECT o.bridger_id,o.id FROM market_prospect_outreach o JOIN market_prospect_contacts c ON c.id=o.contact_id
      WHERE o.id=$2::uuid AND o.bridger_id=$1::uuid AND ${eligible}
      ON CONFLICT (bridger_id,outreach_id) DO UPDATE SET focused_at=clock_timestamp()
      RETURNING followup_on::text AS day,followup_note AS note,draft`,[user,id])
    return item?done(summary({id,name,...item}),true):done('This prospect is no longer available to you. No work was switched.')
  }
  const {rows:[current]}=await db.query<Candidate & {eligible:boolean}>(`SELECT o.id,c.name,w.draft,w.followup_note AS note,w.followup_on::text AS day,(${eligible}) AS eligible ${owned}
    ORDER BY w.focused_at DESC,o.id LIMIT 1 FOR UPDATE OF w,o`,[user])
  if(!current?.eligible)return done('There is no active Hope prospect in this conversation. Say “Work on” followed by a name from My Prospects.')
  if(intent.kind==='resume')return done(summary(current),true)
  if(expected!==current.id)return done('Your active Hope prospect changed or was not loaded. Ask “Resume my Hope work,” then repeat the request. No prospect was updated.')
  if(intent.kind==='draft'){
    // Deliberately local: do not invent a relationship or include contact details.
    if(!intent.detail&&current.draft)return done('Saved draft for '+current.name+' (not sent):\n\n'+current.draft,true)
    const first=current.name.trim().split(/\s+/)[0]||'there'
    const detail=intent.detail.replace(/[.!?]+$/,'')
    const visit=/^I bought (.{1,160}?) there yesterday$/i.exec(detail)
    const opening=visit?'Thanks for helping me with '+visit[1]+' when I stopped by yesterday. ':detail?detail+'. ':'I’m reaching out from Weave. '
    const draft='Hi '+first+', '+opening+'Would you be open to a short conversation about what you’re working on and where a hand would be useful?'
    await db.query('UPDATE weave_echo_hope_work SET draft=$3,updated_at=now() WHERE bridger_id=$1::uuid AND outreach_id=$2::uuid',[user,current.id,draft])
    return done('Draft saved for '+current.name+'. Nothing was sent.\n\n'+draft,true)
  }
  if(intent.kind==='done'){
    if(!current.day)return done('There is no open follow-up for '+current.name+'.')
    await db.query('UPDATE weave_echo_hope_work SET followup_on=NULL,updated_at=now() WHERE bridger_id=$1::uuid AND outreach_id=$2::uuid',[user,current.id])
    return done('Marked the follow-up for '+current.name+' complete. This does not record that a message was sent.',true)
  }
  if(intent.kind!=='followup')return done('No change was made.')
  const {rows:[calendar]}=await db.query<{today:string;tomorrow:string}>(`SELECT ((now() AT TIME ZONE 'Africa/Lagos')::date)::text AS today,
    ((now() AT TIME ZONE 'Africa/Lagos')::date+1)::text AS tomorrow`)
  const day=hopeFollowupDay(intent.date,calendar.today,calendar.tomorrow)
  if(!day)return done('Use today, tomorrow, or a valid date in YYYY-MM-DD. No follow-up was saved.')
  await db.query('UPDATE weave_echo_hope_work SET followup_on=$3::date,followup_note=$4,updated_at=now() WHERE bridger_id=$1::uuid AND outreach_id=$2::uuid',[user,current.id,day,intent.note||current.note])
  return done('Follow-up saved for '+current.name+' on '+day+' (Lagos time). Echo can show this when you return. No message or push notification was scheduled.',true)
}

export async function echoHopeTurn(user:string,requestId:string,message:string,intent:HopeIntent,expected:string|null){
  await ensureHopeWork()
  const db=await getPool().connect()
  try{
    await db.query('BEGIN')
    // Serialize one Bridger’s focus and follow-ups, including across tabs.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['echo-hope:'+user])
    const {rows:[previous]}=await db.query('SELECT instruction FROM weave_personal_flame_turns WHERE user_id=$1::uuid AND id=$2::uuid AND private_work',[user,requestId])
    if(previous){
      await db.query('COMMIT')
      return {performed:false,conflict:previous.instruction!==message}
    }
    const result=await apply(db,user,intent,expected)
    await db.query(`INSERT INTO weave_personal_flame_turns(id,user_id,instruction,response,mode,private_work)
      VALUES($1::uuid,$2::uuid,$3,$4,'native',true)`,[requestId,user,message,result.text])
    await db.query('COMMIT')
    return {performed:result.performed,conflict:false}
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  finally{db.release()}
}

export async function echoHopeSnapshot(user:string){
  // GET does not create work tables for accounts that have never used Hope.
  const [table]=await sql`SELECT to_regclass('weave_echo_hope_work') IS NOT NULL AS ready`
  if(!table?.ready)return {due:0,focus:null}
  const {rows:[row]}=await getPool().query(`SELECT count(*)::int AS count ${owned}
     AND ${eligible} AND w.followup_on<=(now() AT TIME ZONE 'Africa/Lagos')::date`,[user])
  const {rows:[focus]}=await getPool().query(`SELECT o.id ${owned} ORDER BY w.focused_at DESC,o.id LIMIT 1`,[user])
  return {due:Number(row?.count||0),focus:typeof focus?.id==='string'?focus.id:null}
}
