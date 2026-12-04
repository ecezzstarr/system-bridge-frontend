import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {readLaptopJson} from '@/lib/weave-laptop-worker'
import {approvePhoneRuntime,phoneRuntimeStatus} from '@/lib/weave-phone-runtime'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
export async function POST(request:NextRequest){
 const auth=await requireWorkshopAuthorization(request)
 if(!auth.authorized)return NextResponse.json({error:'Appointed Administrations required.'},{status:401,headers})
 try{
  const body=await readLaptopJson(request)
  if(body.action==='status')return NextResponse.json({state:await phoneRuntimeStatus(auth.session.user.id,body.request)},{headers})
  if(body.action!=='approve')return NextResponse.json({error:'Unsupported setup action.'},{status:400,headers})
  if(await approvePhoneRuntime(auth.session.user.id,body.request,body.confirmation))
   return NextResponse.json({success:true},{status:201,headers})
  return NextResponse.json({error:'Approval refused. Open a new setup request from the phone and confirm the rehearsal.'},{status:409,headers})
 }catch{return NextResponse.json({error:'Setup approval unavailable.'},{status:503,headers})}
}
