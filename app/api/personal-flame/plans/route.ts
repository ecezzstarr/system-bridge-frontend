import {NextRequest, NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {sql} from '@/lib/db'
import {planChange} from '@/lib/rain-and-dance'

export const dynamic='force-dynamic'
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const unavailable=()=>reply({error:'Your plans could not be read or confirmed. Reopen My plans to check.'},503)
const stale=()=>reply({error:'This plan has changed or is no longer available. Reopen My plans to check.'},409)

// A plan is a private native turn. It follows the existing clear-history
// policy but is read only here, outside the chat window and model context.
export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return reply({error:'Active WEAVE login required.'},401)
  const offset=Number(request.nextUrl.searchParams.get('offset')||0)
  if(!Number.isSafeInteger(offset)||offset<0)return reply({error:'Invalid page.'},400)
  try{
    const rows=await sql`SELECT id,instruction AS purpose,response AS step,movement
      FROM weave_personal_flame_turns
      WHERE user_id=${user.id}::uuid AND conversation_only AND mode='native'
        AND movement->>'kind'='rain_and_dance'
      ORDER BY created_at DESC,id DESC LIMIT 11 OFFSET ${offset}`
    return reply({plans:rows.slice(0,10).map(({id,purpose,step,movement})=>({
      id,purpose,step,people:movement.people,circumstances:movement.circumstances,outcomes:movement.outcomes,
    })),more:rows.length>10})
  }catch{return unavailable()}
}

export async function POST(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return reply({error:'Active WEAVE login required.'},401)
  const change=planChange(await request.json().catch(()=>null))
  if(!change)return reply({error:'Check the required fields. Keep payment instructions and login details out of your plan.'},400)
  try{
    if(change.action==='start'){
      const {purpose,people,circumstances,step}=change.draft
      const data=JSON.stringify({kind:'rain_and_dance',people,circumstances,outcomes:[]})
      const [row]=await sql`INSERT INTO weave_personal_flame_turns
        (user_id,instruction,response,mode,conversation_only,movement)
        VALUES(${user.id}::uuid,${purpose},${step},'native',true,${data}::jsonb) RETURNING id`
      return reply({id:row.id},201)
    }
    if(change.action==='remove'){
      const [row]=await sql`DELETE FROM weave_personal_flame_turns
        WHERE user_id=${user.id}::uuid AND id=${change.id}::uuid AND conversation_only
          AND mode='native' AND movement->>'kind'='rain_and_dance' RETURNING id`
      return row?reply({removed:true}):stale()
    }
    // The restricted app can insert and delete turns, never UPDATE. Replace
    // exactly one revision atomically. A stale tab cannot overwrite a later step.
    // A finished plan has no next step and stays available for review.
    const [row]=await sql`WITH prior AS (
      DELETE FROM weave_personal_flame_turns
      WHERE user_id=${user.id}::uuid AND id=${change.id}::uuid AND conversation_only
        AND mode='native' AND movement->>'kind'='rain_and_dance' AND response<>''
      RETURNING user_id,instruction,response,movement
    )
    INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,conversation_only,movement)
      SELECT user_id,instruction,${change.step},'native',true,
        jsonb_set(movement,'{outcomes}',(movement->'outcomes') ||
          jsonb_build_object('step',response,'result',${change.result}::text))
      FROM prior RETURNING id`
    return row?reply({id:row.id}):stale()
  }catch{return unavailable()}
}
