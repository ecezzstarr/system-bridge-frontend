import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {hostingContinuityEvidence} from '@/lib/weave-hosting-continuity'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store'}
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return NextResponse.json({error:'Login required'},{status:401,headers})
 if(user.role!=='admin')return NextResponse.json({error:'Administrations only'},{status:403,headers})
 return NextResponse.json(await hostingContinuityEvidence(),{headers})
}
