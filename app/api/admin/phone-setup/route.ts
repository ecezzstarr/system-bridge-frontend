import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {phoneStagingRelease} from '@/lib/weave-phone-setup'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store'}
export async function GET(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return NextResponse.json({error:'Appointed Administrations access required.'},{status:401,headers})
 const image=process.env.WEAVE_PHONE_STAGING_IMAGE,sha=process.env.WEAVE_PHONE_STAGING_SHA
 const release=phoneStagingRelease(image,sha)
 return NextResponse.json({state:release?'configured':image||sha?'invalid':'waiting',release},{headers})
}
