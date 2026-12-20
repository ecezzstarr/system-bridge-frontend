import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { BridgingError,getBridgingScreenshot } from '@/lib/hope-bridging'

export const dynamic='force-dynamic'
export async function GET(request:NextRequest) {
  const actor=await getAuthUser(request)
  if(!actor)return NextResponse.json({error:'Sign in required.'},{status:401})
  try {
    const proof=await getBridgingScreenshot(actor,request.nextUrl.searchParams.get('id')||'')
    return new NextResponse(new Uint8Array(proof.bytes),{headers:{
      'Content-Type':proof.contentType,'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
    }})
  } catch(error) {
    if(error instanceof BridgingError)return NextResponse.json({error:error.message},{status:error.status})
    console.error('[Bridging screenshot]',error)
    return NextResponse.json({error:'Screenshot unavailable.'},{status:500})
  }
}
