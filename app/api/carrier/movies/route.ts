import { carrierGuest } from '@/lib/carrier-guest'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { getPool } from '@/lib/db'
import { listMovieComments,movieDesk,movieMutation,MovieError } from '@/lib/carrier-movie-moderation'
import { trustedMutationOrigin } from '@/lib/request-origin'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const respond=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}})
const fail=(e:unknown)=>e instanceof MovieError?respond({error:e.message},e.status):respond({error:'Movie Center moderation is temporarily unavailable.'},503)
export async function GET(request:NextRequest){
 try{
  if(request.nextUrl.searchParams.has('postId'))return respond({comments:await listMovieComments(getPool(),request.nextUrl.searchParams.get('postId'))})
  const actor=await getAuthUser(request)
  if(!actor)return respond({error:'Sign in required.'},401)
  return respond(await movieDesk(getPool(),actor))
 }catch(e){return fail(e)}
}
export async function POST(request:NextRequest){
 try{
  if(!trustedMutationOrigin(request))return respond({error:'Request origin not allowed.'},403)
  const actor=await getAuthUser(request)
  const body=await request.json().catch(()=>null)
  if(actor)return respond({success:true,result:await movieMutation(getPool(),actor,body)})
  if(body?.action!=='comment'||request.headers.has('authorization'))return respond({error:'Sign in required.'},401)
  const secret=process.env.WEAVE_CARRIER_GUEST_SECRET||process.env.NEXTAUTH_SECRET||process.env.JWT_SECRET||''
  const guest=carrierGuest(request.headers,secret)
  const response=respond({success:true,result:await movieMutation(getPool(),guest.actor,body)})
  if(guest.cookie)response.headers.set('Set-Cookie',guest.cookie)
  return response
 }catch(e){return fail(e)}
}
