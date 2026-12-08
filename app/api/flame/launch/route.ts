import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {getPool,sql} from '@/lib/db'
import {ensureClientBusinessStoreSchema} from '@/lib/client-business-store'
import {launchId,launchRoles} from '@/lib/flame-launch'

export const dynamic='force-dynamic'
const json=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store',Vary:'Authorization, Cookie'}})
let ready:Promise<void>|undefined
function schema(){return ready??=initialize().catch(e=>{ready=undefined;throw e})}
async function initialize(){
  await ensureClientBusinessStoreSchema()
  await sql`CREATE TABLE IF NOT EXISTS weave_flame_launch_cases (
    id uuid PRIMARY KEY, bridger_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, store_id uuid NOT NULL,
    door_id uuid NOT NULL, item_id uuid NOT NULL, offer_version timestamptz NOT NULL,
    draft text NOT NULL CHECK(length(draft) BETWEEN 12 AND 2000),
    state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','shared','submitted','reviewing','approved','changes_requested','closed')),
    shared_at timestamptz, submitted_at timestamptz, reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
    decision_note text, decided_at timestamptz,
    stock_state text CHECK(stock_state IN ('confirmed','unavailable','unknown')), stock_checked_by uuid REFERENCES users(id) ON DELETE SET NULL,
    stock_checked_at timestamptz, revision integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  )`
  await sql`CREATE INDEX IF NOT EXISTS weave_flame_launch_hope ON weave_flame_launch_cases(bridger_id,updated_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS weave_flame_launch_owner ON weave_flame_launch_cases(owner_id,updated_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS weave_flame_launch_review ON weave_flame_launch_cases(submitted_at) WHERE state IN ('submitted','reviewing')`
}

// View is deliberately based on the exact recorded Door and item. An offer's
// existence or a past delivery is never treated as merchandise in stock.
const facts=`
  JOIN users o ON o.id=c.owner_id AND o.role='client' AND o.is_active=true
  JOIN users b ON b.id=c.bridger_id
  LEFT JOIN client_business_stores s ON s.id=c.store_id AND s.client_id=o.id
  LEFT JOIN client_store_items i ON i.id=c.item_id AND i.store_id=s.id
  LEFT JOIN client_built_systems d ON d.id=c.door_id AND d.client_id=o.id
    AND d.file_number=s.file_number AND d.system_type='customer_door'
`
const relationship='COALESCE(o.referred_by,o.referred_by_bridger_id)=c.bridger_id'
const workingRelationship=`(${relationship} AND b.role='bridger' AND b.is_active=true)`
const live=`s.enabled=true AND s.world_host_customer_market=true AND s.formation_status='selling'
  AND d.status='active' AND i.enabled=true AND i.offer_type='product'
  AND i.updated_at=c.offer_version AND ${workingRelationship}`
const reviewerAvailable=`EXISTS(SELECT 1 FROM users r WHERE r.id=c.reviewer_id AND r.role='admin' AND r.is_active=true)`
const freshStock=`c.stock_checked_at>now()-INTERVAL '24 hours'
  AND c.stock_checked_by=o.assigned_agent_id AND EXISTS(
    SELECT 1 FROM users a WHERE a.id=c.stock_checked_by AND a.role='agent' AND a.is_active=true)`

export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return json({error:'Sign in to open the launch workspace.'},401)
  if(!launchRoles.includes(user.role))return json({error:'This position cannot open launch cases.'},403)
  try{
    await schema()
    const db=getPool()
    const args=[user.id,user.role]
    const {rows}=await db.query(`SELECT c.id,
      CASE WHEN $2='admin' AND c.state='reviewing' AND NOT ${reviewerAvailable} THEN 'submitted' ELSE c.state END AS state,
      c.revision,
      CASE WHEN $2<>'agent' THEN c.draft ELSE NULL END AS draft,
      CASE WHEN $2<>'agent' THEN c.decision_note ELSE NULL END AS decision_note,
      COALESCE(i.name,'Offer no longer available') AS offer,
      CASE WHEN ${live} THEN s.public_slug ELSE NULL END AS door_slug,
      CASE WHEN ${live} AND ${freshStock} THEN c.stock_state ELSE 'unknown' END AS availability,
      CASE WHEN ${live} AND ${freshStock} THEN c.stock_checked_at ELSE NULL END AS stock_checked_at,
      ($2='admin' AND c.reviewer_id=$1::uuid) AS my_review,
      CASE WHEN ${live} THEN 'live' ELSE 'not_verified' END AS door_state
      FROM weave_flame_launch_cases c ${facts}
      WHERE (($2='bridger' AND c.bridger_id=$1::uuid AND ${workingRelationship})
        OR ($2='client' AND c.owner_id=$1::uuid)
        OR ($2='agent' AND o.assigned_agent_id=$1::uuid AND ${workingRelationship}
            AND c.shared_at IS NOT NULL AND c.state NOT IN ('draft','closed'))
        OR ($2='admin' AND ${workingRelationship} AND c.submitted_at IS NOT NULL
            AND (c.state='submitted' OR c.reviewer_id=$1::uuid OR (c.state='reviewing' AND NOT ${reviewerAvailable}))
            AND c.state<>'closed'))
      ORDER BY c.updated_at DESC,c.id LIMIT 40`,args)
    const offers=user.role==='bridger'?(await db.query(`SELECT i.id,i.name AS offer,s.name AS door
      FROM users o JOIN client_business_stores s ON s.client_id=o.id
      JOIN client_store_items i ON i.store_id=s.id
      WHERE COALESCE(o.referred_by,o.referred_by_bridger_id)=$1::uuid AND o.is_active=true AND o.role='client'
        AND s.enabled=true AND s.world_host_customer_market=true AND s.formation_status='selling'
        AND i.enabled=true AND i.offer_type='product'
        AND EXISTS(SELECT 1 FROM client_built_systems d WHERE d.client_id=o.id AND d.file_number=s.file_number
          AND d.system_type='customer_door' AND d.status='active')
      ORDER BY s.name,i.name,i.id LIMIT 60`,[user.id])).rows:[]
    return json({cases:rows,offers})
  }catch{return json({error:'Launch records are unavailable. No readiness was confirmed.'},503)}
}

export async function POST(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return json({error:'Sign in to work on a launch.'},401)
  const body=await request.json().catch(()=>null)
  if(!body||typeof body.id!=='string'||!launchId.test(body.id))return json({error:'A valid launch reference is required.'},422)
  const actor:Record<string,string>={create:'bridger',share:'client',stock:'agent',submit:'bridger',claim:'admin',decide:'admin',close:'client'}
  const action=body.action
  if(typeof action!=='string'||!Object.hasOwn(actor,action))return json({error:'Unknown launch action.'},422)
  if(actor[action]!==user.role)return json({error:'Your position cannot take this action.'},403)
  if(action!=='create'&&(!Number.isInteger(body.revision)||body.revision<0||body.revision>=2147483647))
    return json({error:'Reload before taking this action.'},422)
  try{
    await schema()
    const db=getPool(),args=[body.id,user.id,body.revision]
    if(action==='create'){
      const draft=typeof body.draft==='string'?body.draft.trim():''
      if(typeof body.itemId!=='string'||!launchId.test(body.itemId)||draft.length<12||draft.length>2000)
        return json({error:'Select a real offer and write a draft of 12–2,000 characters.'},422)
      const {rows}=await db.query(`INSERT INTO weave_flame_launch_cases(id,bridger_id,owner_id,store_id,door_id,item_id,offer_version,draft)
        SELECT $1::uuid,$2::uuid,o.id,s.id,d.id,i.id,i.updated_at,$4 FROM client_store_items i
        JOIN client_business_stores s ON s.id=i.store_id JOIN users o ON o.id=s.client_id
        JOIN LATERAL (SELECT id FROM client_built_systems x WHERE x.client_id=o.id AND x.file_number=s.file_number
          AND x.system_type='customer_door' AND x.status='active' ORDER BY x.id LIMIT 1) d ON true
        WHERE i.id=$3::uuid AND i.enabled=true AND i.offer_type='product' AND s.enabled=true
          AND s.world_host_customer_market=true AND s.formation_status='selling' AND o.role='client' AND o.is_active=true
          AND COALESCE(o.referred_by,o.referred_by_bridger_id)=$2::uuid
        ON CONFLICT(id) DO NOTHING RETURNING id`,[body.id,user.id,body.itemId,draft])
      if(rows.length)return json({id:body.id},201)
      const retry=await db.query(`SELECT c.id FROM weave_flame_launch_cases c JOIN users o ON o.id=c.owner_id AND o.is_active=true AND o.role='client'
        WHERE c.id=$1::uuid AND c.bridger_id=$2::uuid AND c.item_id=$3::uuid AND c.draft=$4 AND ${relationship}`,[body.id,user.id,body.itemId,draft])
      if(retry.rows.length)return json({id:body.id})
      return json({error:'The offer is not available to your Hope position, or this reference is already in use.'},409)
    }
    let update:string, condition:string
    if(action==='share'){
      if(body.confirm!==true)return json({error:'Confirm the Client approves internal use of this exact draft and offer.'},422)
      update="state='shared',shared_at=now()"
      condition=`c.owner_id=$2::uuid AND c.state='draft' AND ${live}`
    }else if(action==='stock'){
      if(body.confirm!==true||!['confirmed','unavailable','unknown'].includes(body.availability))
        return json({error:'Choose what you verified for the exact offer.'},422)
      args.push(body.availability)
      update='stock_state=$4,stock_checked_by=$2::uuid,stock_checked_at=now()'
      condition=`o.assigned_agent_id=$2::uuid AND c.shared_at IS NOT NULL AND c.state IN ('shared','submitted','reviewing') AND ${live}`
    }else if(action==='submit'){
      if(body.confirm!==true)return json({error:'Confirm submitting the selected draft to A Time.'},422)
      update="state='submitted',submitted_at=now()"
      condition=`c.bridger_id=$2::uuid AND c.state='shared' AND ${live}`
    }else if(action==='claim'){
      update="state='reviewing',reviewer_id=$2::uuid"
      condition=`c.state IN ('submitted','reviewing') AND NOT ${reviewerAvailable} AND ${workingRelationship}`
    }else if(action==='decide'){
      const note=typeof body.note==='string'?body.note.trim():''
      if(body.confirm!==true||!['approved','changes_requested'].includes(body.decision)||note.length<12||note.length>1200)
        return json({error:'Choose a decision, write a reason, and confirm.'},422)
      args.push(body.decision,note)
      update='state=$4,decision_note=$5,decided_at=now()'
      condition=`c.state='reviewing' AND c.reviewer_id=$2::uuid AND ${workingRelationship}
        AND ($4='changes_requested' OR (${live} AND ${freshStock} AND c.stock_state='confirmed'))`
    }else{
      update="state='closed',shared_at=NULL,submitted_at=NULL"
      condition="c.owner_id=$2::uuid AND c.state<>'closed'"
    }
    const {rows}=await db.query(`UPDATE weave_flame_launch_cases target SET ${update},revision=target.revision+1,updated_at=now()
      FROM weave_flame_launch_cases c ${facts} WHERE target.id=c.id AND target.id=$1::uuid
        AND target.revision=$3 AND c.revision=$3 AND (${condition}) RETURNING target.id`,args)
    return rows.length?json({id:body.id}):json({error:'Action not applied. Refresh and check the current permissions, offer and availability.'},409)
  }catch{return json({error:'Change could not be verified. Refresh before retrying.'},503)}
}
