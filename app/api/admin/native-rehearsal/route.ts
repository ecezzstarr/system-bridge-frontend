import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {readNativeRehearsalStatus} from '@/lib/weave-native-rehearsal-status'

export const dynamic='force-dynamic'
export const runtime='nodejs'

const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return reply({state:'unavailable'},401)
 return reply(await readNativeRehearsalStatus())
}
