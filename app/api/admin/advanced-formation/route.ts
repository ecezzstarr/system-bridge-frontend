import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {sql} from '@/lib/db'
import {validateFormationRecipe} from '@/lib/advanced-formation'
export const dynamic='force-dynamic'
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
async function ensure(){
 await sql`CREATE TABLE IF NOT EXISTS weave_advanced_formation_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 recipe jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
 )`
 await sql`CREATE INDEX IF NOT EXISTS weave_advanced_formation_owner_time ON weave_advanced_formation_drafts(actor_id,created_at DESC)`
}
export async function GET(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return auth.response
 try{
  await ensure()
  const drafts=await sql`SELECT id,recipe,created_at FROM weave_advanced_formation_drafts WHERE actor_id=${auth.session.user.id}::uuid ORDER BY created_at DESC LIMIT 30`
  return reply({success:true,drafts})
 }catch{return reply({error:'Formation draft register unavailable.'},503)}
}
export async function POST(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return auth.response
 if(!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Expected JSON.'},400)
 let recipe
 try{
  const reader=request.body?.getReader()
  if(!reader)return reply({error:'Missing request.'},400)
  const chunks:Uint8Array[]=[];let bytes=0
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>8192){await reader.cancel();return reply({error:'Request too large.'},413)}chunks.push(value)}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(body?.action!=='save_draft')return reply({error:'Only design draft saving is supported.'},400)
  recipe=validateFormationRecipe(body.recipe)
 }catch{return reply({error:'Invalid formation recipe.'},400)}
 try{
  await ensure()
  const [draft]=await sql`INSERT INTO weave_advanced_formation_drafts(actor_id,recipe) VALUES(${auth.session.user.id}::uuid,${JSON.stringify(recipe)}::jsonb) RETURNING id,recipe,created_at`
  return reply({success:true,draft},201)
 }catch{return reply({error:'Draft save not confirmed. Reload the register before retrying.'},503)}
}
