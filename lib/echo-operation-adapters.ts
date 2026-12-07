import type {NextRequest} from 'next/server'
import type {PoolClient} from 'pg'
import type {EchoOperationSpec} from '@/lib/echo-work-operations'
import {echoStabilityReceivedIntent,reviewEchoStabilityReceived,executeEchoStabilityReceived,prepareEchoStabilityReceived} from '@/lib/echo-stability-received'
import {echoHopeOperationIntent,reviewEchoHopeOperation,executeEchoHopeOperation,prepareEchoHopeOperation} from '@/lib/echo-hope-operation'
import {echoClientOperationIntent,reviewEchoClientOperation,executeEchoClientOperation,prepareEchoClientOperation} from '@/lib/echo-client-operation'
import {echoAdminOperationIntent,reviewEchoAdminOperation,executeEchoAdminOperation,prepareEchoAdminOperation} from '@/lib/echo-admin-operation'

type Review<P extends object>={text:string;proposal:P|null}
type Result={text:string;performed:boolean;sourceId?:string;nextStep?:string}
type Options={requestId:string;db?:PoolClient}
function register<I,P extends object>(
  spec:EchoOperationSpec,
  parse:(message:string)=>I|null,
  review:(request:NextRequest,userId:string,intent:I)=>Promise<Review<P>>,
  execute:(request:NextRequest,userId:string,proposal:P,options:Options)=>Promise<Result>,
  prepare:()=>Promise<unknown>,
){
  return {spec,prepare,
    match(message:string){
      const intent=parse(message)
      return intent?(request:NextRequest,userId:string)=>review(request,userId,intent):null
    },
    execute:(request:NextRequest,userId:string,payload:unknown,options:Options)=>execute(request,userId,payload as P,options),
  }
}
const adapters={
  agent:register(
    {key:'stability_outlet_receipt',role:'agent',title:'Record outlet receipt',department:'Stability · Distribution',href:'/agent/distribution',linkLabel:'Open Distribution record',sourceAnchor:'placement-'},
    echoStabilityReceivedIntent,reviewEchoStabilityReceived,executeEchoStabilityReceived,prepareEchoStabilityReceived),
  bridger:register(
    {key:'hope_social_draft',role:'bridger',title:'Save a Hope social draft',department:'Hope · Social Studio',href:'/distribution-studio',linkLabel:'Open Social Studio',sourceAnchor:'hope-draft-'},
    echoHopeOperationIntent,reviewEchoHopeOperation,executeEchoHopeOperation,prepareEchoHopeOperation),
  client:register(
    {key:'dream_lovely_offer_draft',role:'client',title:'Save Customer Door draft',department:'Dream Lovely · Customer Door',href:'/client/system-switch',linkLabel:'Open File Folder'},
    echoClientOperationIntent,reviewEchoClientOperation,executeEchoClientOperation,prepareEchoClientOperation),
  admin:register(
    {key:'a_time_entry_loan_review',role:'admin',title:'Put entry loan under review',department:'A Time · Entry-fee loan support',href:'/admin/departmental-registration',linkLabel:'Open entry-loan requests'},
    echoAdminOperationIntent,reviewEchoAdminOperation,executeEchoAdminOperation,prepareEchoAdminOperation),
} as const

export function echoOperationAdapter(role:string){
  return Object.prototype.hasOwnProperty.call(adapters,role)?adapters[role as keyof typeof adapters]:null
}
