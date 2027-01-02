import {NextResponse} from 'next/server'
import {getPool} from '@/lib/db'
import {IMAGE_PRESETS,IMAGE_SIZES,IMAGE_WORKSHOP_ROLES,type ImagePreset,type ImageSize} from '@/lib/weave-image-workshop'
import {FLAME_USAGE_COST} from '@/lib/flame-usage-policy'
import {FLAME_INSTITUTION} from '@/lib/company-flame'
import {FLAME_VISUAL_BRIEFS,canUseFlameVisualBrief,flameVisualBriefsFor,isFlameVisualBrief,type FlameVisualBriefId} from '@/lib/flame-visual-briefs'

export type CreativeKind='image'|'text'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const headers={'Cache-Control':'private, no-store'}
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers})
export function creativeAvailability(role:string){
 return {provider:FLAME_INSTITUTION.provider.department,image:false,text:false,costs:{image:role==='admin'?0:FLAME_USAGE_COST.creative_image,text:role==='admin'?0:FLAME_USAGE_COST.creative_text},presets:Object.keys(IMAGE_PRESETS),designs:flameVisualBriefsFor(role),sizes:IMAGE_SIZES}
}
export function flameCreativeIntent(message:string){
 const design=message.trim().match(/^(?:flame[, ]+)?(?:please\s+)?(?:generate|create) image ([a-z0-9-]+) with provider\s*:\s*([\s\S]+)$/i)
 if(design){
  const preset=design[1].toLowerCase()
  if(isFlameVisualBrief(preset))return {kind:'image' as const,preset,prompt:design[2].trim()}
 }
 const m=message.trim().match(/^(?:flame[, ]+)?(?:please\s+)?(generate image|create image|write content|draft content)\s+(?:with provider)\s*:\s*([\s\S]+)$/i)
 return m?{kind:(/image/i.test(m[1])?'image':'text') as CreativeKind,prompt:m[2].trim()}:null
}
// Historical generations remain readable by owner. No new production schema,
 // job, usage reservation or generation is created for uncommissioned tools.
export async function creativeHistory(userId:string){
 return (await getPool().query('SELECT id,kind,prompt,preset,status,asset_id,content,created_at FROM weave_creative_jobs WHERE user_id=$1::uuid ORDER BY created_at DESC LIMIT 20',[userId])).rows
}
type CreativeInput={kind:CreativeKind;prompt:string;requestId:string;preset:ImagePreset|FlameVisualBriefId|'hope-work';size:ImageSize}
function parse(body:any):CreativeInput|null{
 if(body?.allowProvider!==true||!uuid.test(String(body?.requestId||'')))return null
 if(body.kind!=='image'&&body.kind!=='text')return null
 const prompt=typeof body.prompt==='string'?body.prompt.trim():''
 if(prompt.length<5||prompt.length>4000||/(?:-----BEGIN|\bBearer\s+\S+|\b(?:password|api[_ -]?key|secret|token)\s*[:=])/i.test(prompt))return null
 const preset=body.preset??'cinematic'
 const design=isFlameVisualBrief(preset)?FLAME_VISUAL_BRIEFS[preset]:null
 const size=body.size??design?.size??'1024x1024'
 if((design&&body.kind!=='image')||(!design&&!Object.prototype.hasOwnProperty.call(IMAGE_PRESETS,preset))||!(IMAGE_SIZES as readonly unknown[]).includes(size))return null
 return {kind:body.kind,prompt,requestId:body.requestId,preset,size}
}
export async function runCreativeProduction(user:{id:string;role:string},body:unknown){
 if(!IMAGE_WORKSHOP_ROLES.has(user.role))return reply({error:'Creative workshop access denied.'},403)
 const input=parse(body)
 if(!input)return reply({error:'A valid production request, explicit provider consent and public/non-confidential brief are required.'},400)
 if(isFlameVisualBrief(input.preset)&&!canUseFlameVisualBrief(user.role,input.preset))return reply({error:'This design belongs to a different department.'},403)
 return reply({error:'Weave-owned image and writing generation is not commissioned yet. Use Image House templates, local material rendering and native draft guidance. No usage was charged.'},503)
}
export async function runHopeDot(user:{id:string;role:string},_requestId:string,_prompt:string,_render:()=>Promise<{model:string;bytes:Buffer}>){
 if(user.role!=='bridger')return reply({error:'Hope access required.'},403)
 return reply({error:'Weave-owned portrait/scene generation is not commissioned. No usage was charged.'},503)
}
