import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {nextContinuityHandoff} from '@/lib/eight-continuity-policy'
import {readEightStudy} from '@/lib/eight-study'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}

export async function GET(request:NextRequest){
  const access=await requireWorkshopAuthorization(request)
  if(!access.authorized)return NextResponse.json({error:'Appointed A Time operator required.'},{status:403,headers})
  try{
    const study=await readEightStudy()
    if(request.nextUrl.searchParams.get('view')==='operations'){
      const requested=request.nextUrl.searchParams.get('eight-study')
      const brief=requested?study.recent.find(row=>String(row.slot)===requested)??study.latest:study.latest
      const handoff=brief?nextContinuityHandoff(brief.report.company.continuity??[]):null
      return NextResponse.json({brief:brief?{
        slot:brief.slot,finishedAt:brief.finishedAt,observation:brief.report.source.observation,next:brief.report.source.next,
        companyNext:brief.report.company.next,companyHandoff:handoff?.id??null,production:brief.report.source.production,security:brief.report.source.security,
      }:null,runningSince:study.runningSince,latestFinishedAt:study.latest?.finishedAt??null},{headers})
    }
    return NextResponse.json(study,{headers})
  }
  catch{return NextResponse.json({error:'Eight’s study records are unavailable.'},{status:503,headers})}
}
