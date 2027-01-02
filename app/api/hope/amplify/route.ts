import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {creativeAvailability} from '@/lib/weave-creative-production'
export const runtime='nodejs'
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(user?.role!=='bridger')return fail('Active Hope Bridger required.',403)
 return NextResponse.json({dot:false,costs:creativeAvailability(user.role).costs},{headers:{'Cache-Control':'private, no-store'}})
}
export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(user?.role!=='bridger')return fail('Active Hope Bridger required.',403)
 return fail('Weave-owned portrait/scene generation is not commissioned. Native writing drafts remain available. No image was processed or usage charged.',503)
}
