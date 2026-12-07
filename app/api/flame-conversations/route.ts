import {NextRequest,NextResponse} from 'next/server'
import type {PoolClient} from 'pg'
import {getAuthUser} from '@/lib/auth-api'
import {getPool} from '@/lib/db'
import {trustedMutationOrigin} from '@/lib/request-origin'
import {eligibleManagers,ensureCompanySupportSchema,managerAssignedTo,managerKinds} from '@/lib/company-support'
import {ensureRegionalOperationsSchema,regionalTeam} from '@/lib/regional-manager-operations'
import {directLiveChannel,isLiveRole,liveConversationHref,liveConversationSchema,nextLiveState,uuid,type LivePerson,type LiveState} from '@/lib/flame-live-conversations'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store'}
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers})
const fail=(error:string,status:number)=>json({error},status)
const personFields='id,name,role,assigned_agent_id,referred_by,referred_by_bridger_id'
let schema:Promise<void>|undefined
function ensureLiveSchema(){
 if(!schema)schema=(async()=>{for(const statement of liveConversationSchema)await getPool().query(statement)})().catch(error=>{schema=undefined;throw error})
 return schema
}
async function people(ids:string[]){
 const r=await getPool().query<LivePerson>(`SELECT ${personFields} FROM users WHERE id=ANY($1::uuid[])
   AND is_active=true AND role IN ('admin','agent','bridger','client')`,[ids])
 return r.rows
}
// Food Preparation is one Stability team. Reuse the workshop's approved,
// active Agent appointments without granting separate Company Support rights.
async function foodPreparationContacts(id:string,otherId:string|null=null):Promise<string[]>{
 const pool=getPool()
 const table=await pool.query("SELECT to_regclass('weave_food_preparation_managers') AS preparation")
 if(!table.rows[0]?.preparation)return []
 const result=await pool.query<{id:string}>(`
   SELECT peer.agent_id AS id
   FROM weave_food_preparation_managers own
   JOIN users own_user ON own_user.id=own.agent_id AND own_user.is_active=true AND own_user.role='agent'
   JOIN weave_food_preparation_managers peer ON
     ((own.position='manager' AND peer.position='assistant') OR
      (own.position='assistant' AND peer.position='manager'))
     AND peer.status='approved'
   JOIN users peer_user ON peer_user.id=peer.agent_id AND peer_user.is_active=true AND peer_user.role='agent'
   WHERE own.agent_id=$1::uuid AND own.status='approved'
     AND ($2::uuid IS NULL OR peer.agent_id=$2::uuid)
   ORDER BY peer.reviewed_at,peer.agent_id LIMIT 3`,[id,otherId])
 return result.rows.map(row=>row.id)
}
async function channelFor(a:LivePerson,b:LivePerson){
 if(a.id===b.id)return null
 const direct=directLiveChannel(a,b)
 if(direct)return direct
 if(a.role==='agent'&&b.role==='agent'&&(await foodPreparationContacts(a.id,b.id)).length)return 'Food Preparation Management · Assigned team'
 const manager=await managerAssignedTo(a.id,b.id)?b.id:await managerAssignedTo(b.id,a.id)?a.id:null
 if(!manager)return null
 const kinds=await managerKinds(manager)
 if(kinds.includes('regional'))return 'Regional Management · Assigned team'
 if(kinds.includes('distribution_lead'))return 'Distribution Management · Assigned team'
 if(kinds.includes('food_distribution_lead'))return 'Food Distribution Management · Assigned team'
 if(kinds.includes('food_preparation_lead'))return 'Food Preparation Management · Assigned team'
 return 'Assigned management · Company Support'
}
async function directory(user:LivePerson,search:string){
 const pool=getPool()
 if(user.role==='admin'){
  if(search.length<2)return []
  const r=await pool.query<LivePerson>(`SELECT ${personFields} FROM users WHERE id<>$1::uuid
    AND is_active=true AND role IN ('agent','bridger','client')
    AND strpos(lower(COALESCE(name,'')),lower($2))>0 ORDER BY name,id LIMIT 20`,[user.id,search])
  return r.rows.map(({id,name,role})=>({id,name,role,channel:'Administrations'}))
 }
 const r=await pool.query<LivePerson>(`SELECT ${personFields} FROM users WHERE id<>$1::uuid AND is_active=true AND (
  role='admin' OR id=$2::uuid OR id=$3::uuid
  OR ($4='agent' AND role IN ('bridger','client') AND assigned_agent_id=$1::uuid)
  OR ($4='bridger' AND role='client' AND COALESCE(referred_by,referred_by_bridger_id)=$1::uuid))
  ORDER BY CASE WHEN role='admin' THEN 0 ELSE 1 END,name,id LIMIT 100`,
  [user.id,user.assigned_agent_id||null,user.referred_by||user.referred_by_bridger_id||null,user.role])
 const contacts=new Map<string,{id:string;name:string;role:string;channel:string}>()
 for(const other of r.rows){
  const channel=directLiveChannel(user,other)
  if(channel)contacts.set(other.id,{id:other.id,name:other.name,role:other.role,channel})
 }
 if(user.role!=='client'){
  const managers=await eligibleManagers(user.id)
  const preparationTeam=user.role==='agent'?await foodPreparationContacts(user.id):[]
  const ids=new Set<string>([...preparationTeam,...managers.map(m=>String(m.id))])
  const kinds=await managerKinds(user.id)
  if(kinds.length){
   await ensureCompanySupportSchema()
   const assigned=await pool.query('SELECT worker_id FROM weave_company_support_assignments WHERE manager_id=$1::uuid AND active=true LIMIT 70',[user.id])
   for(const row of assigned.rows)ids.add(String(row.worker_id))
   if(kinds.includes('regional')){
    await ensureRegionalOperationsSchema()
    for(const row of (await regionalTeam(user.id,null)).slice(0,70))ids.add(row.user_id)
   }
   const table=await pool.query("SELECT to_regclass('weave_distribution_assistants') AS assistants, to_regclass('weave_food_distribution_employment') AS food")
   if(kinds.includes('distribution_lead')&&table.rows[0]?.assistants){
    const team=await pool.query("SELECT user_id FROM weave_distribution_assistants WHERE manager_user_id=$1::uuid AND status='approved' LIMIT 70",[user.id])
    for(const row of team.rows)ids.add(String(row.user_id))
   }
   if(kinds.includes('food_distribution_lead')&&table.rows[0]?.food){
    const team=await pool.query("SELECT user_id FROM weave_food_distribution_employment WHERE manager_user_id=$1::uuid AND position='assistant' AND status='approved' LIMIT 70",[user.id])
    for(const row of team.rows)ids.add(String(row.user_id))
   }
  }
  const related=await people([...ids].slice(0,100))
  for(const other of related){
   if(contacts.has(other.id))continue
   const channel=await channelFor(user,other)
   if(channel)contacts.set(other.id,{id:other.id,name:other.name,role:other.role,channel})
  }
 }
 return [...contacts.values()].filter(other=>!search||other.name?.toLowerCase().includes(search.toLowerCase()))
}

type Room={id:string;starter_id:string;recipient_id:string;channel:string;state:LiveState;created_at:string;updated_at:string}
function otherId(room:Room,id:string){return room.starter_id===id?room.recipient_id:room.starter_id}
async function notify(db:PoolClient,recipient:string,roomId:string,accepted=false){
 await db.query(`INSERT INTO notifications(user_id,type,title,content,from_user_name,link)
   VALUES ($1::uuid,'flame_live_conversation',$2,$3,'WEAVE',$4)`,
   [recipient,accepted?'Weave conversation accepted':'Weave conversation request',
   accepted?'Your private conversation is open.':'Open Weave to accept or decline a private conversation.',
   liveConversationHref+'?conversation='+roomId])
}

export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user||!isLiveRole(user.role))return fail('An active Weave position is required.',401)
 try{
  const [self]=await people([user.id])
  if(!self||self.role!==user.role)return fail('An active Weave position is required.',403)
  await ensureLiveSchema()
  const params=request.nextUrl.searchParams
  if(params.has('people'))return json({contacts:await directory(self,(params.get('people')||'').trim().slice(0,80))})
  const id=params.get('conversation')
  if(id){
   if(!uuid(id))return fail('Conversation not found.',404)
   const {rows:[room]}=await getPool().query<Room>(`SELECT * FROM weave_live_conversations
    WHERE id=$1::uuid AND (starter_id=$2::uuid OR recipient_id=$2::uuid)`,[id,user.id])
   if(!room)return fail('Conversation not found.',404)
   const [other]=await people([otherId(room,user.id)])
   if(!other||!await channelFor(self,other))return fail('This contact is no longer available to this position.',403)
   const {rows}=await getPool().query(`SELECT id::text,author_id,body,created_at FROM weave_live_conversation_messages
    WHERE conversation_id=$1::uuid ORDER BY weave_live_conversation_messages.id DESC LIMIT 80`,[id])
   return json({room:{...room,state:room.state==='pending'&&Date.now()-Date.parse(room.created_at)>30*60_000?'expired':room.state,other:{id:other.id,name:other.name,role:other.role}},messages:rows.reverse()})
  }
  const {rows}=await getPool().query<Room&{other_name:string;other_role:LivePerson['role']}>(`SELECT r.*,u.name AS other_name,u.role AS other_role
   FROM weave_live_conversations r JOIN users u ON u.id=CASE WHEN r.starter_id=$1::uuid THEN r.recipient_id ELSE r.starter_id END
   WHERE (r.starter_id=$1::uuid OR r.recipient_id=$1::uuid) AND u.is_active=true
   ORDER BY r.updated_at DESC,r.id DESC LIMIT 40`,[user.id])
  return json({rooms:rows.map(room=>({id:room.id,channel:room.channel,state:room.state==='pending'&&Date.now()-Date.parse(room.created_at)>30*60_000?'expired':room.state,other:{name:room.other_name,role:room.other_role}}))})
 }catch(error){console.error('[Flame live conversations read]',error);return fail('Live conversations are temporarily unavailable.',503)}
}

export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user||!isLiveRole(user.role))return fail('An active Weave position is required.',401)
 if(!trustedMutationOrigin(request)||!request.headers.get('content-type')?.includes('application/json'))return fail('Use the Weave conversation panel.',403)
 if(Number(request.headers.get('content-length')||0)>20000)return fail('Conversation request is too large.',413)
 const body=await request.json().catch(()=>null)
 if(!body||typeof body!=='object'||Array.isArray(body))return fail('Invalid conversation request.',400)
 try{
  const [self]=await people([user.id])
  if(!self||self.role!==user.role)return fail('An active Weave position is required.',403)
  await ensureLiveSchema()
  // Authorization checks can use the existing management services. Do not
  // hold a connection while those services resolve assignment evidence.
  let target:string
  if(body.action==='invite'){
   if(!uuid(body.recipientId)||!uuid(body.requestId))return fail('Choose a contact and try again.',400)
   target=body.recipientId
  }else{
   if(!uuid(body.conversationId))return fail('Conversation not found.',404)
   const {rows:[r]}=await getPool().query<Room>(`SELECT * FROM weave_live_conversations
    WHERE id=$1::uuid AND (starter_id=$2::uuid OR recipient_id=$2::uuid)`,[body.conversationId,user.id])
   if(!r)return fail('Conversation not found.',404)
   target=otherId(r,user.id)
  }
  const [other]=await people([target])
  const channel=other?await channelFor(self,other):null
  if(!channel)return fail('This contact is not available to your position.',403)
  const db=await getPool().connect()
  const abort=async(error:string,status:number)=>{await db.query('ROLLBACK');return fail(error,status)}
  try{
   await db.query('BEGIN')
   if(body.action==='invite'){
    await db.query("SELECT pg_advisory_xact_lock(hashtext('weave-live-invite:'||$1::text))",[user.id])
    const {rows:[replay]}=await db.query<Room>('SELECT * FROM weave_live_conversations WHERE starter_id=$1::uuid AND request_id=$2::uuid',[user.id,body.requestId])
    if(replay){
     if(replay.recipient_id!==target)return await abort('Invitation reference conflict.',409)
     await db.query('COMMIT');return json({id:replay.id,state:replay.state,replayed:true})
    }
    await db.query(`UPDATE weave_live_conversations SET state='expired',updated_at=now()
     WHERE LEAST(starter_id,recipient_id)=LEAST($1::uuid,$2::uuid) AND GREATEST(starter_id,recipient_id)=GREATEST($1::uuid,$2::uuid)
      AND state='pending' AND created_at<now()-interval '30 minutes'`,[user.id,target])
    const {rows:[existing]}=await db.query<Room>(`SELECT * FROM weave_live_conversations
      WHERE state IN ('pending','accepted') AND LEAST(starter_id,recipient_id)=LEAST($1::uuid,$2::uuid)
      AND GREATEST(starter_id,recipient_id)=GREATEST($1::uuid,$2::uuid)`,[user.id,target])
    if(existing){await db.query('COMMIT');return json({id:existing.id,state:existing.state,replayed:true})}
    const {rows:[limit]}=await db.query("SELECT count(*)::int AS n FROM weave_live_conversations WHERE starter_id=$1::uuid AND created_at>=now()-interval '1 hour'",[user.id])
    if(Number(limit.n)>=10)return await abort('Too many requests. Try again later.',429)
    const {rows:[room]}=await db.query<Room>(`INSERT INTO weave_live_conversations(starter_id,recipient_id,request_id,channel)
     VALUES($1::uuid,$2::uuid,$3::uuid,$4) ON CONFLICT DO NOTHING RETURNING *`,[user.id,target,body.requestId,channel])
    if(!room)return await abort('A conversation is already opening. Check the conversation list.',409)
    await notify(db,target,room.id)
    await db.query('COMMIT')
    return json({id:room.id,state:room.state},201)
   }
   const {rows:[room]}=await db.query<Room>(`SELECT * FROM weave_live_conversations
    WHERE id=$1::uuid AND (starter_id=$2::uuid OR recipient_id=$2::uuid) FOR UPDATE`,[body.conversationId,user.id])
   if(!room)return await abort('Conversation not found.',404)
   if(body.action==='message'){
    const content=typeof body.content==='string'?body.content.trim():''
    if(!content||content.length>4000||!uuid(body.requestId))return await abort('Enter a message of up to 4,000 characters.',400)
    if(room.state!=='accepted')return await abort('Both people must join before messages can be exchanged.',409)
    const {rows:[previous]}=await db.query('SELECT id::text,body FROM weave_live_conversation_messages WHERE conversation_id=$1::uuid AND author_id=$2::uuid AND request_id=$3::uuid',[room.id,user.id,body.requestId])
    if(previous){
     if(previous.body!==content)return await abort('Message reference conflict.',409)
     await db.query('COMMIT');return json({id:previous.id,replayed:true})
    }
    const {rows:[m]}=await db.query('INSERT INTO weave_live_conversation_messages(conversation_id,author_id,request_id,body) VALUES($1::uuid,$2::uuid,$3::uuid,$4) RETURNING id::text',[room.id,user.id,body.requestId,content])
    await db.query('UPDATE weave_live_conversations SET updated_at=now() WHERE id=$1::uuid',[room.id])
    await db.query('COMMIT');return json({id:m.id},201)
   }
   if(room.state==='pending'&&Date.now()-Date.parse(room.created_at)>30*60_000)return await abort('This request has expired.',409)
   const state=nextLiveState(room.state,body.action,room.recipient_id===user.id)
   if(!state)return await abort('This action is not available to you in this conversation.',409)
   await db.query('UPDATE weave_live_conversations SET state=$2,updated_at=now() WHERE id=$1::uuid',[room.id,state])
   if(state==='accepted')await notify(db,room.starter_id,room.id,true)
   await db.query('COMMIT');return json({id:room.id,state})
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  finally{db.release()}
 }catch(error){console.error('[Flame live conversations write]',error);return fail('The conversation action was not confirmed.',503)}
}
