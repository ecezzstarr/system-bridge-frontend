import {NextRequest,NextResponse} from 'next/server'
import {readLaptopJson} from '@/lib/weave-laptop-worker'
import {acceptPhoneRuntime} from '@/lib/weave-phone-runtime'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
export async function POST(request:NextRequest){
 try{
  const body=await readLaptopJson(request)
  const scope=await acceptPhoneRuntime(body.proof)
  if(scope)return NextResponse.json(scope,{headers})
  return NextResponse.json({error:'No unused approval for this request.'},{status:403,headers})
 }catch{return NextResponse.json({error:'Approval verification unavailable.'},{status:503,headers})}
}
