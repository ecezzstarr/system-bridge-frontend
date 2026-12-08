import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {readEightStudy} from '@/lib/eight-study'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}

export async function GET(request:NextRequest){
  const access=await requireWorkshopAuthorization(request)
  if(!access.authorized)return NextResponse.json({error:'Appointed A Time operator required.'},{status:403,headers})
  try{return NextResponse.json(await readEightStudy(),{headers})}
  catch{return NextResponse.json({error:'Eight’s study records are unavailable.'},{status:503,headers})}
}
