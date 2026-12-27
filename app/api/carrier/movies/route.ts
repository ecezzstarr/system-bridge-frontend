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
// This is a public guest endpoint on the company host. Bound actual bytes,
// including chunked requests without a Content-Length header, before parsing.
async function readMovieMutation(request:NextRequest){
 const limit=8192
 if(Number(request.headers.get('content-length')||0)>limit)throw new MovieError('Movie Center request is too large.',413)
 if(!request.body)throw new MovieError('A request body is required.')
 const reader=request.body.getReader(),decoder=new TextDecoder()
 let bytes=0,raw=''
 while(true){
  const {done,value}=await reader.read();if(done)break
  bytes+=value.byteLength
  if(bytes>limit){await reader.cancel();throw new MovieError('Movie Center request is too large.',413)}
  raw+=decoder.decode(value,{stream:true})
 }
 raw+=decoder.decode()
 try{return JSON.parse(raw)}catch{throw new MovieError('Invalid Movie Center request.')}
}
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
  const body=await readMovieMutation(request)
  if(actor)return respond({success:true,result:await movieMutation(getPool(),actor,body)})
  if(body?.action!=='comment'||request.headers.has('authorization'))return respond({error:'Sign in required.'},401)
  const secret=process.env.WEAVE_CARRIER_GUEST_SECRET||process.env.NEXTAUTH_SECRET||process.env.JWT_SECRET||''
  const guest=carrierGuest(request.headers,secret)
  const response=respond({success:true,result:await movieMutation(getPool(),guest.actor,body)})
  if(guest.cookie)response.headers.set('Set-Cookie',guest.cookie)
  return response
 }catch(e){return fail(e)}
}
