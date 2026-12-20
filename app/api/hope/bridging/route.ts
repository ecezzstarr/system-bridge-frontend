import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { BridgingError,listBridging,mutateBridging } from '@/lib/hope-bridging'
import { SCREENSHOT_MAX_BYTES } from '@/lib/hope-bridging-policy'

export const dynamic='force-dynamic'
function failure(error:unknown) {
  if (error instanceof BridgingError) return NextResponse.json({error:error.message},{status:error.status})
  console.error('[Hope bridging]',error)
  return NextResponse.json({error:'Bridging is temporarily unavailable.'},{status:500})
}
export async function GET(request:NextRequest) {
  const actor=await getAuthUser(request)
  const scope=request.nextUrl.searchParams.get('scope') || 'hope'
  if (!actor) return NextResponse.json({error:'Sign in required.'},{status:401})
  if ((scope==='admin' && actor.role!=='admin') || (scope==='hope' && actor.role!=='bridger') ||
      (scope==='carrier' && !['admin','bridger'].includes(actor.role)) || !['admin','hope','carrier'].includes(scope))
    return NextResponse.json({error:'This work belongs to an authorized position.'},{status:403})
  try { return NextResponse.json(await listBridging(actor,scope,{query:request.nextUrl.searchParams.get('q')||'',page:Number(request.nextUrl.searchParams.get('page')||0),filter:request.nextUrl.searchParams.get('filter')||'all'}),{headers:{'Cache-Control':'private, no-store'}}) }
  catch(error) { return failure(error) }
}
export async function POST(request:NextRequest) {
  const actor=await getAuthUser(request)
  if (!actor) return NextResponse.json({error:'Sign in required.'},{status:401})
  if (!['admin','bridger'].includes(actor.role)) return NextResponse.json({error:'Position not authorized.'},{status:403})
  try {
    if((request.headers.get('content-type')||'').startsWith('multipart/form-data')) {
      // Limit the actual request stream, not just a caller-supplied Content-Length.
      const max=SCREENSHOT_MAX_BYTES+64*1024
      const reader=request.body?.getReader()
      if(!reader)throw new BridgingError('Missing screenshot upload.')
      const chunks:Uint8Array[]=[]
      let received=0
      for(;;){
        const {done,value}=await reader.read()
        if(done)break
        received+=value.byteLength
        if(received>max){await reader.cancel();throw new BridgingError('Screenshot upload must be at most 3 MB.',413)}
        chunks.push(value)
      }
      const raw=new Uint8Array(received)
      let offset=0
      for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength}
      const form=await new Response(raw,{headers:{'Content-Type':request.headers.get('content-type')!}}).formData()
        .catch(()=>{throw new BridgingError('Invalid screenshot upload.')})
      const proof=form.get('screenshot')
      if(form.get('action')!=='submit'||!proof||typeof proof==='string'||proof.size>SCREENSHOT_MAX_BYTES)
        throw new BridgingError('A connection screenshot is required (up to 3 MB).')
      return NextResponse.json(await mutateBridging(actor,{action:'submit',id:form.get('id'),note:form.get('note'),
        willingConnection:form.get('willingConnection')==='true'},new Uint8Array(await proof.arrayBuffer())))
    }
    const body=await request.json().catch(()=>null)
    if (!body || typeof body!=='object' || Array.isArray(body)) return NextResponse.json({error:'Invalid request.'},{status:400})
    return NextResponse.json(await mutateBridging(actor,body))
  } catch(error) { return failure(error) }
}
