import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
const message='Weave-owned voice synthesis is not commissioned. Record or upload narration; native video rendering remains available.'
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401,headers})
 if(user.role!=='admin')return NextResponse.json({success:false,error:'Administrations access required'},{status:403,headers})
 return NextResponse.json({success:true,available:false,engine:'WEAVE native voice',message},{headers})
}
export async function POST(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401,headers})
 if(user.role!=='admin')return NextResponse.json({success:false,error:'Administrations access required'},{status:403,headers})
 return NextResponse.json({success:false,error:message},{status:503,headers})
}
