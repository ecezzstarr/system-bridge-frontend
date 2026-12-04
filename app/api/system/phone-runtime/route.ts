import {NextRequest,NextResponse} from 'next/server'
import {readLaptopJson} from '@/lib/weave-laptop-worker'
import {acceptPhoneRuntime,reportPhoneRuntime} from '@/lib/weave-phone-runtime'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
export async function POST(request:NextRequest){
 try{
  const body=await readLaptopJson(request)
  if(body.action==='report'){
   if(await reportPhoneRuntime(body.proof,body.result))return NextResponse.json({recorded:true,productionApproved:false},{headers})
   return NextResponse.json({error:'Phone report refused.'},{status:403,headers})
  }
  if(body.action!=='accept')return NextResponse.json({error:'Unsupported phone action.'},{status:400,headers})
  const scope=await acceptPhoneRuntime(body.proof)
  if(scope)return NextResponse.json(scope,{headers})
  return NextResponse.json({error:'No unused approval for this request.'},{status:403,headers})
 }catch{return NextResponse.json({error:'Approval verification unavailable.'},{status:503,headers})}
}
