import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { BridgingError,listBridging,mutateBridging } from '@/lib/hope-bridging'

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
  try { return NextResponse.json(await listBridging(actor,scope),{headers:{'Cache-Control':'private, no-store'}}) }
  catch(error) { return failure(error) }
}
export async function POST(request:NextRequest) {
  const actor=await getAuthUser(request)
  if (!actor) return NextResponse.json({error:'Sign in required.'},{status:401})
  if (!['admin','bridger'].includes(actor.role)) return NextResponse.json({error:'Position not authorized.'},{status:403})
  const body=await request.json().catch(()=>null)
  if (!body || typeof body!=='object' || Array.isArray(body)) return NextResponse.json({error:'Invalid request.'},{status:400})
  try { return NextResponse.json(await mutateBridging(actor,body)) }
  catch(error) { return failure(error) }
}
