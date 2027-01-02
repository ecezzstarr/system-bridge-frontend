import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {sql} from '@/lib/db'
import {riverNativeReply} from '@/lib/river-native-dialogue'
import {flameUsageCost} from '@/lib/flame-usage-policy'
import {withFlameUsage} from '@/lib/flame-usage'
import {echoWalletSecretMention,echoWalletTool} from '@/lib/echo-wallet-intent'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store','Vary':'Authorization'}
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers})
const ready=()=>false
let schema:Promise<unknown>|undefined
function ensure(){
 return schema??=(async()=>{
  // The installed owner-managed schema must not require runtime DDL authority.
  const [installed]=await sql`SELECT NOT EXISTS(SELECT 1 FROM (VALUES ('weave_river_board_turns','id'),('weave_river_board_turns','user_id'),('weave_river_board_turns','message'),('weave_river_board_turns','response'),('weave_river_board_turns','created_at')) AS required(table_name,column_name)
    WHERE NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid=pg_catalog.to_regclass('public.'||required.table_name)
        AND a.attname=required.column_name AND a.attnum>0 AND NOT a.attisdropped)) AS ready`
  if(installed?.ready===true)return

  await sql`CREATE TABLE IF NOT EXISTS weave_river_board_turns (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   message text NOT NULL, response text NOT NULL, created_at timestamptz NOT NULL DEFAULT NOW()
  )`
  await sql`CREATE INDEX IF NOT EXISTS weave_river_board_turns_owner ON weave_river_board_turns(user_id,created_at DESC,id DESC)`
 })().catch(e=>{schema=undefined;throw e})
}
async function readTurns(userId:string){
 const rows=await sql`SELECT message,response FROM weave_river_board_turns
   WHERE user_id=${userId}::uuid ORDER BY created_at DESC,id DESC LIMIT 20`
 return rows.reverse().flatMap(r=>[
  {role:'user' as const,content:String(r.message)},{role:'assistant' as const,content:String(r.response)},
 ])
}
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Sign in to open River.'},401)
 try{await ensure();return reply({ready:ready(),nativeUnits:flameUsageCost(user.role,'native_reply'),units:flameUsageCost(user.role,'model_reply'),messages:await readTurns(user.id)})}
 catch{return reply({error:'River’s previous chats are temporarily unavailable.'},503)}
}
export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return reply({error:'Sign in to message River.'},401)
 const body=await request.json().catch(()=>null)
 const message=typeof body?.message==='string'?body.message.trim():''
 if(!message||message.length>4000||echoWalletSecretMention(message)||echoWalletTool(message))
  return reply({error:'Enter a guidance question without account or payment details.'},400)
 const procedure=riverNativeReply(message)
 const kind='native_reply'
 if(!procedure){
  if(body?.allowProvider===true)return reply({error:'River uses Weave native guidance only. Broader generation is not commissioned; no usage was charged.'},503)
  return reply({error:'This topic is not covered by a verified native answer yet. Ask a simpler guidance question; no usage was charged.'},409)
 }
 if(body?.mode!=='procedure'||body.allowProvider!==false||body.units!==flameUsageCost(user.role,kind))
  return reply({error:'Review the current Weave guidance cost before continuing.'},409)
 try{
  await ensure()
  return await withFlameUsage(user.id,user.role,kind,async()=>{
   // Only earlier River turns belong here. Echo and Eight data are never loaded.
   const turns=await readTurns(user.id)
   const result=riverNativeReply(message,turns)??procedure
   await sql`INSERT INTO weave_river_board_turns(user_id,message,response)
     VALUES(${user.id}::uuid,${message},${result})`
   return reply({messages:[...turns.slice(-38),{role:'user',content:message},{role:'assistant',content:result}]})
  })
 }catch{return reply({error:'River could not complete this reply.'},503)}
}
