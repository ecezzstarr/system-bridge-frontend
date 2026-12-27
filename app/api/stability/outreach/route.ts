import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {getGuidanceStaffDepartments} from '@/lib/weave-guidance-departments'
import {readStabilityOutreach,mutateStabilityOutreach,OutreachError} from '@/lib/stability-company-outreach'
export const dynamic='force-dynamic'
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const failure=(error:unknown)=>error instanceof OutreachError?reply({success:false,error:error.message},error.status):(error as {code?:string})?.code==='23505'?reply({success:false,error:'That funding or payout reference was already used.'},409):reply({success:false,error:'Stability visits are temporarily unavailable. No new commitment has been confirmed.'},503)
export async function GET(request:NextRequest){
 const user=await getAuthUser(request);if(!user)return reply({success:false,error:'Sign in required.'},401)
 try{return reply({success:true,...await readStabilityOutreach(user,await getGuidanceStaffDepartments(user))})}catch(e){return failure(e)}
}
export async function POST(request:NextRequest){
 const user=await getAuthUser(request);if(!user)return reply({success:false,error:'Sign in required.'},401)
 try{const body=await request.json();if(!body||typeof body!=='object'||Array.isArray(body))return reply({success:false,error:'Invalid request.'},400);return reply({success:true,...await mutateStabilityOutreach(user,await getGuidanceStaffDepartments(user),body)})}catch(e){return failure(e)}
}
