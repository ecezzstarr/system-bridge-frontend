import {dotConfig,renderDot} from '@/lib/hope-dot'
import sharp from 'sharp'
import {createHash} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {creativeAvailability,runHopeDot} from '@/lib/weave-creative-production'

export const runtime='nodejs'
export const maxDuration=150
const limit=4*1024*1024
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{'Cache-Control':'private, no-store'}})

export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(user?.role!=='bridger')return fail('Active Hope Bridger required.',403)
 return NextResponse.json({dot:Boolean(dotConfig()),costs:creativeAvailability(user.role).costs},{headers:{'Cache-Control':'private, no-store'}})
}

export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(user?.role!=='bridger')return fail('Active Hope Bridger required.',403)
 if(!dotConfig())return fail('DOT is not configured.',503)
 const type=request.headers.get('content-type')||''
 if(!request.body||!type.startsWith('multipart/form-data;'))return fail('Expected a portrait form.')
 let form:FormData
 try{
  const reader=request.body.getReader()
  const chunks:Uint8Array[]=[]
  let size=0
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>limit){await reader.cancel();return fail('Use a smaller portrait.',413)}
   chunks.push(value)
  }
  form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':type}}).formData()
 }catch{return fail('Invalid portrait form.')}
 const image=form.get('image'),job=form.get('work'),detail=form.get('detail')
 if((image!==null&&form.get('permission')!=='yes')||form.get('process')!=='yes')return fail('Confirm permission to process this request.')
 if(typeof job!=='string'||!job.trim()||job.length>80||typeof detail!=='string'||!detail.trim()||detail.length>300||
    !['direct','published'].includes(String(form.get('source'))))return fail('Confirm the work and scene first.')
 let reference:Blob|undefined
 let fingerprint:string|undefined
 if(image!==null){
  if(typeof image==='string'||image.type!=='image/jpeg'||image.size<100)return fail('Select a JPEG portrait.')
  const bytes=Buffer.from(await image.arrayBuffer())
  if(bytes.readUIntBE(0,3)!==0xffd8ff||bytes.readUInt16BE(bytes.length-2)!==0xffd9)return fail('Invalid JPEG.')
  let clean:Buffer
  try{
   clean=await sharp(bytes,{limitInputPixels:12000000,failOn:'error'}).rotate()
    .resize(1600,1600,{fit:'inside',withoutEnlargement:true}).jpeg({quality:94}).toBuffer()
  }catch{return fail('Unreadable or oversized portrait.')}
  // Bind retries to this image without saving the reference or its filename.
  reference=new Blob([new Uint8Array(clean)],{type:'image/jpeg'})
  fingerprint=createHash('sha256').update(user.id).update(bytes).digest('hex')
 }
 const requestId=String(form.get('requestId')||'')
 const prompt=JSON.stringify({work:job.trim(),detail:detail.trim(),source:form.get('source'),portrait:fingerprint})
 try{
  return await runHopeDot(user,requestId,prompt,()=>renderDot(requestId,job.trim(),detail.trim(),reference))
 }catch{return fail('Check private workshop history before retrying.',503)}
}
