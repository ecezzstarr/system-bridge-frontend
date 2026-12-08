import {NextRequest,NextResponse} from 'next/server'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {getPool} from '@/lib/db'
import {readEightStudy} from '@/lib/eight-study'

export const dynamic='force-dynamic'
let operationsSnapshot:Awaited<ReturnType<typeof readEightStudy>>|null=null
let operationsAt=0
let operationsPending:ReturnType<typeof readEightStudy>|null=null
async function readOperations(){
  if(operationsPending)return operationsPending
  if(operationsSnapshot&&Date.now()-operationsAt<15000)return operationsSnapshot
  if(getPool().waitingCount>0)throw Error('Background study deferred under database pressure')
  operationsPending=readEightStudy().then(value=>{operationsSnapshot=value;operationsAt=Date.now();return value})
    .finally(()=>{operationsPending=null})
  return operationsPending
}
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}

export async function GET(request:NextRequest){
  const access=await requireWorkshopAuthorization(request)
  if(!access.authorized)return NextResponse.json({error:'Appointed A Time operator required.'},{status:403,headers})
  try{
    const operations=request.nextUrl.searchParams.get('view')==='operations'
    const study=operations?await readOperations():await readEightStudy()
    if(operations){
      const requested=request.nextUrl.searchParams.get('eight-study')
      const brief=requested?study.recent.find(row=>String(row.slot)===requested)??study.latest:study.latest
      return NextResponse.json({brief:brief?{
        slot:brief.slot,finishedAt:brief.finishedAt,observation:brief.report.source.observation,next:brief.report.source.next,
        companyNext:brief.report.company.next,production:brief.report.source.production,security:brief.report.source.security,
      }:null,runningSince:study.runningSince,latestFinishedAt:study.latest?.finishedAt??null},{headers})
    }
    return NextResponse.json(study,{headers})
  }
  catch{return NextResponse.json({error:'Eight’s study records are unavailable.'},{status:503,headers})}
}
