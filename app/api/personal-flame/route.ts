import {ECHO_SUNSHINE_PACKAGE_PATH,echoSunshineEntryIntent,readEchoSunshineEntry} from '@/lib/echo-sunshine-entry'
import {ECHO_REGIONAL_TEAM_GUIDE,ECHO_REGIONAL_TEAM_PATH,echoRegionalTeamIntent} from '@/lib/echo-regional-team'
import {FLAME_LAUNCH_PATH,launchRoles,launchIntent} from '@/lib/flame-launch'
import { SUNSHINE_PRESENCE_PATH, presenceRoles, sunshinePresenceIntent } from '@/lib/sunshine-presence'
import {FLAME_INSTITUTION} from '@/lib/company-flame'
import {echoCorpusGuidance} from '@/lib/echo-corpus-guidance'
import {echoOperationAdapter} from '@/lib/echo-operation-adapters'
import {prepareEchoWork,confirmEchoWork,readEchoWorkReceipts,receiptReflection} from '@/lib/echo-work-operations'
import {echoEarningGuide,echoPositionGuide} from '@/lib/echo-earning-guide'
import {findNamedFlamePage} from '@/lib/weave-action-search'
import {echoNamedPage} from '@/lib/echo-named-page'
import {createHash} from 'node:crypto'
import {departmentWorkForMessage,echoDepartmentRole,echoDepartmentSnapshot,isDepartmentNoteRequest,type EchoDepartmentRole} from '@/lib/echo-department-work'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'
import {echoHopeIntent} from '@/lib/echo-hope-intent'
import {echoHopeSnapshot,echoHopeTurn} from '@/lib/echo-hope-work'
import {echoWalletSecretMention,echoWalletTool} from '@/lib/echo-wallet-intent'
import { flameTaskCommand } from '@/lib/flame-task-command'
import { handleFlameTask } from '@/lib/flame-task-records'
import {flameCapabilities,flameHelpReply,isFlameHelpQuestion} from '@/lib/flame-capabilities'
import {creativeAvailability} from '@/lib/weave-creative-production'
import {flameCreativeIntent,runCreativeProduction} from '@/lib/weave-creative-production'
import {flameWebQuery,flameWebSearchReply} from '@/lib/flame-web-search'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { getPool, sql } from '@/lib/db'
import {echoPhysicalJobsIntent,readEchoPhysicalJobs} from '@/lib/echo-physical-jobs'
import {readStabilityOutreach} from '@/lib/stability-company-outreach'
import { chatWithRiver } from '@/lib/river-assistant'
import { withFlameUsage } from '@/lib/flame-usage'
import { flameDirections, flameOperationIntent, flameFollowupDirection } from '@/lib/flame-environment'
import { runFlameEnvironment } from '@/lib/flame-environment-runtime'
import type { FlameMovement } from '@/lib/flame-environment'
import { PERSONAL_FLAME_DAILY_MODEL_LIMIT, PERSONAL_FLAME_MAX_MESSAGE, personalFlameNativeReply, personalFlameListeningReply, nativeFlameClarification, personalFlameModelContext, type PersonalFlameMessage } from '@/lib/personal-flame'

export const dynamic = 'force-dynamic'
const headers = {'Cache-Control':'private, no-store'}
const reply = (body:object,status=200) => NextResponse.json(body,{status,headers})
let schemaReady:Promise<void>|undefined
function ensureSchema(){
  if(!schemaReady)schemaReady=initializeSchema().catch(error=>{schemaReady=undefined;throw error})
  return schemaReady
}
async function initializeSchema(){
  // The installed owner-managed schema must not require runtime DDL authority.
  const [installed]=await sql`SELECT NOT EXISTS(SELECT 1 FROM (VALUES ('weave_personal_flame_turns','id'),('weave_personal_flame_turns','user_id'),('weave_personal_flame_turns','instruction'),('weave_personal_flame_turns','response'),('weave_personal_flame_turns','mode'),('weave_personal_flame_turns','movement'),('weave_personal_flame_turns','conversation_only'),('weave_personal_flame_turns','private_work'),('weave_personal_flame_turns','department_work_role'),('weave_personal_flame_turns','created_at'),('weave_echo_department_requests','id'),('weave_echo_department_requests','user_id'),('weave_echo_department_requests','department_role'),('weave_echo_department_requests','fingerprint'),('weave_echo_department_requests','finished'),('weave_personal_flame_usage','user_id'),('weave_personal_flame_usage','usage_day'),('weave_personal_flame_usage','requests')) AS required(table_name,column_name)
    WHERE NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid=pg_catalog.to_regclass('public.'||required.table_name)
        AND a.attname=required.column_name AND a.attnum>0 AND NOT a.attisdropped)) AS ready`
  if(installed?.ready===true)return

  await sql`CREATE TABLE IF NOT EXISTS weave_personal_flame_turns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    instruction text NOT NULL, response text NOT NULL,
    mode text NOT NULL CHECK(mode IN ('native','model')), created_at timestamptz NOT NULL DEFAULT NOW()
  )`
  await sql`ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS movement jsonb`
  await sql`ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS conversation_only boolean NOT NULL DEFAULT false`
  await sql`ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS private_work boolean NOT NULL DEFAULT false`
  await sql`ALTER TABLE weave_personal_flame_turns ADD COLUMN IF NOT EXISTS department_work_role text`
  await sql`CREATE TABLE IF NOT EXISTS weave_echo_department_requests(
    id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_role text NOT NULL,fingerprint text NOT NULL,finished boolean NOT NULL DEFAULT false
  )`
  await sql`CREATE INDEX IF NOT EXISTS weave_personal_flame_turns_user_time ON weave_personal_flame_turns(user_id,created_at DESC)`
  await sql`CREATE TABLE IF NOT EXISTS weave_personal_flame_usage (
    user_id uuid NOT NULL, usage_day date NOT NULL, requests integer NOT NULL DEFAULT 0,
    PRIMARY KEY(user_id,usage_day)
  )`
}
async function departmentHistoryRole(request:NextRequest,userId:string,role:string):Promise<EchoDepartmentRole|'bridger'|'admin_work'|null>{
  if(role==='bridger')return 'bridger'
  const department=echoDepartmentRole(role)
  if(department!=='admin')return department
  // Do not display stored workshop evidence after an appointment is withdrawn.
  const access=await requireWorkshopAuthorization(request)
  return access.authorized&&access.session.user.id===userId?'admin':'admin_work'
}
const interactionId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
async function history(userId:string,departmentRole:EchoDepartmentRole|'bridger'|'admin_work'|null=null,conversationOnly=false):Promise<PersonalFlameMessage[]>{
  const rows=await sql`SELECT instruction,response,mode,movement,conversation_only FROM weave_personal_flame_turns
    WHERE user_id=${userId}::uuid
    AND conversation_only=${conversationOnly}
    AND (department_work_role IS NULL OR department_work_role=${departmentRole}
      OR (${departmentRole}='admin' AND department_work_role='admin_work'))
    ORDER BY created_at DESC,id DESC LIMIT 30`
  return rows.reverse().flatMap(row=>[
    {role:'user' as const,content:String(row.instruction),mode:row.mode as PersonalFlameMessage['mode'],conversationOnly},
    {role:'assistant' as const,content:String(row.response),mode:row.mode as PersonalFlameMessage['mode'],conversationOnly,...(row.movement?{movement:row.movement as FlameMovement}:{})},
  ])
}
function conversationModelReady(){
  return Boolean(process.env.OPENAI_API_KEY||process.env.GOOGLE_AI_KEY||process.env.GEMINI_API_KEY)
}
async function generateConversationReply(userId:string,role:string,previous:PersonalFlameMessage[],message:string,conversationOnly=false){
  if(!conversationModelReady())return {status:503,error:'Conversational replies are not available right now.'} as const
  const reserved=role==='admin'?[{requests:0}]:await sql`INSERT INTO weave_personal_flame_usage(user_id,usage_day,requests)
    VALUES(${userId}::uuid,(NOW() AT TIME ZONE 'UTC')::date,1)
    ON CONFLICT(user_id,usage_day) DO UPDATE SET requests=weave_personal_flame_usage.requests+1
    WHERE weave_personal_flame_usage.requests<${PERSONAL_FLAME_DAILY_MODEL_LIMIT}
    RETURNING requests`
  if(!reserved.length)return {status:429,error:'Daily conversational reply allowance reached. You can still use native personal conversation and guided reflection.'} as const
  const text=await chatWithRiver(personalFlameModelContext(previous,message,conversationOnly),{personalFlame:true})
  if(!text||text.includes('AI connection is not configured on this server yet.')||text==='I am having trouble connecting. Please try again.')
    return {status:503,error:'Conversational replies are temporarily unavailable. No reply was recorded.'} as const
  return {text} as const
}
export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return reply({error:'Active WEAVE login required.'},401)
  if(request.nextUrl.searchParams.get('view')==='availability')
    return reply({capabilities:flameCapabilities(user.role,Boolean(process.env.WEAVE_WEB_SEARCH_API_KEY?.trim()),creativeAvailability(user.role))})
  try{
    await ensureSchema()
    if(request.nextUrl.searchParams.get('view')==='conversation'){
      return reply({messages:await history(user.id,null,true),conversationModelReady:conversationModelReady()})
    }
    const department=await departmentHistoryRole(request,user.id,user.role)
    const adapter=echoOperationAdapter(user.role)
    const [messages,hope,departmentWork,operationReceipts]=await Promise.all([
      history(user.id,department),
      user.role==='bridger'?echoHopeSnapshot(user.id).catch(()=>null):null,
      department&&department!=='bridger'&&department!=='admin_work'?echoDepartmentSnapshot(department,request,user.id).catch(()=>null):null,
      adapter&&(department===user.role||department==='admin_work')?readEchoWorkReceipts(user.id,adapter.spec).catch(()=>[]):[],
    ])
    return reply({identity:{name:FLAME_INSTITUTION.types.echo.name,owner:FLAME_INSTITUTION.owner,provider:FLAME_INSTITUTION.provider.department,scope:'personal'},capabilities:flameCapabilities(user.role,Boolean(process.env.WEAVE_WEB_SEARCH_API_KEY?.trim()),creativeAvailability(user.role)),messages,hope,departmentWork,operationReceipts})
  }catch{return reply({error:'Echo conversation records are temporarily unavailable.'},503)}
}
export async function POST(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return reply({error:'Active WEAVE login required.'},401)
  try{
    const body=await request.json().catch(()=>null)
    const adapter=echoOperationAdapter(user.role)
    if(body?.olderReceipts!==undefined){
      if(!adapter||typeof body.olderReceipts!=='string'||!interactionId.test(body.olderReceipts))
        return reply({error:'Choose a receipt from your workspace.'},400)
      return reply({receipts:await readEchoWorkReceipts(user.id,adapter.spec,body.olderReceipts)})
    }
    if(body?.workReflection!==undefined){
      const entry=body.workReflection
      if(!adapter||typeof entry?.id!=='string'||!interactionId.test(entry.id))
        return reply({error:'Choose a confirmed operation from your workspace.'},400)
      if(entry.action!=='read' && entry.action!=='save')
        return reply({error:'Choose read or save.'},400)
      if(entry.action==='save' && (typeof entry.text!=='string'||entry.text.length>2000||
        !Number.isSafeInteger(entry.version)||entry.version<0||entry.version>2147483646))
        return reply({error:'Enter up to 2,000 characters and reload the saved version.'},400)
      const edit=entry.action==='save'?{text:entry.text.trim(),version:entry.version}:undefined
      const result=await receiptReflection(user.id,adapter.spec,entry.id,edit)
      return reply(result.body,result.status)
    }
    if(body?.confirmWorkReview!==undefined){
      if(!adapter)return reply({error:'This position cannot confirm a workshop operation.'},403)
      if(body.previewOnly||typeof body.confirmWorkReview!=='string'||!interactionId.test(body.confirmWorkReview))
        return reply({error:'Choose a valid operation review from this conversation.'},400)
      const historyRole=await departmentHistoryRole(request,user.id,user.role)
      await ensureSchema()
      await adapter.prepare()
      const id=body.confirmWorkReview
      const result=await confirmEchoWork(user.id,id,adapter.spec,(db,payload)=>adapter.execute(request,user.id,payload,{requestId:id,db}))
      if(result.kind!=='confirmed')return reply({error:result.text,code:'ECHO_WORK_'+result.kind.toUpperCase()},result.kind==='insufficient'?402:409)
      return reply({messages:await history(user.id,historyRole),operationReceipt:result.receipt,replayed:result.replay})
    }
    const message=typeof body?.message==='string'?body.message.trim():''
    if(!message||message.length>PERSONAL_FLAME_MAX_MESSAGE)return reply({error:'Enter a message of up to 4,000 characters.'},400)
    if(body?.conversationOnly===true){
      if(body?.previewOnly===true)return reply({movement:null})
      if(echoWalletSecretMention(message)||echoWalletTool(message))
        return reply({error:'Keep payment instructions and login details out of personal chat. Use the protected wallet for transactions.'},422)
      const useModel=body?.allowExternal===true
      if(useModel&&!conversationModelReady())return reply({error:'Conversational replies are not available right now. You can turn them off to use native personal conversation and guided reflection.'},503)
      await ensureSchema()
      const previous=await history(user.id,null,true)
      const local=useModel?null:personalFlameListeningReply(message,previous)
      const respond=async()=>{
        const result=local??await generateConversationReply(user.id,user.role,previous,message,true)
        if('error' in result)return reply({error:result.error},result.status)
        const mode=useModel?'model':'native'
        const newTurns:PersonalFlameMessage[]=[
          {role:'user',content:message,mode,conversationOnly:true},
          {role:'assistant',content:result.text,mode,conversationOnly:true},
        ]
        await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,conversation_only)
          VALUES(${user.id}::uuid,${message},${result.text},${mode},true)`
        return reply({messages:[...previous.slice(-58),...newTurns],mode,movement:null})
      }
      if(useModel||local?.guided)return await withFlameUsage(user.id,user.role,useModel?'model_reply':'native_reply',respond)
      return await respond()
    }

    // The local workspace routes this to an authorized private form rather
    // than saving or forwarding financial instructions and credentials as chat.
    if(echoWalletSecretMention(message)||echoWalletTool(message))
      return reply({error:'Use the protected wallet or prepaid usage panel for this request.',code:'WORKSPACE_PANEL_REQUIRED'},422)

    if(echoSunshineEntryIntent(message)){
      if(body?.previewOnly===true)return reply({movement:null})
      if(!['agent','bridger'].includes(user.role))return reply({error:'A signed-in Agent or Bridger position is required to inspect a returning-staff package.'},403)
      const response=await readEchoSunshineEntry(getPool(),user.id,user.role).catch(()=>undefined)
      if(response===undefined)return reply({error:'Sunshine package records are temporarily unavailable. Nothing was changed.'},503)
      if(response===null)return reply({error:'This staff position is no longer available.'},403)
      await ensureSchema()
      const movement:FlameMovement={kind:'inspection',state:'verified',summary:response,
        directions:[{href:ECHO_SUNSHINE_PACKAGE_PATH,title:'Open my returning-staff package',detail:'Review your own package, submit proof or claim an issued package.',requirements:'Administrations verification and your explicit claim are required; no task or extra payment.'}]}
      // Native account-only inspection: no model, quota, disclosure or grant.
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement,private_work,department_work_role)
        VALUES(${user.id}::uuid,'Sunshine package status',${response},'native',${JSON.stringify(movement)}::jsonb,true,${user.role})`
      return reply({messages:await history(user.id,user.role==='agent'?'agent':'bridger'),mode:'native',movement})
    }

    if(/^(?:echo[, ]+)?(?:please )?(?:check|show|list) (?:my )?(?:stability )?(?:business visits|physical outreach)[.?!]?$/i.test(message)){
      if(body?.previewOnly===true)return reply({movement:null})
      if(user.role!=='agent')return reply({error:'An active Agent position is required to inspect company visits.'},403)
      const snapshot=await readStabilityOutreach(user,[]).catch(()=>null)
      if(!snapshot)return reply({error:'Company visit records are unavailable. Nothing was changed.'},503)
      const claimable=snapshot.jobs.filter(j=>j.can_claim),assigned=snapshot.jobs.filter(j=>j.agent_id===user.id&&j.status==='claimed'),review=snapshot.jobs.filter(j=>j.agent_id===user.id&&j.status==='review'),due=snapshot.jobs.filter(j=>j.agent_id===user.id&&j.status==='verified')
      const response=['From your latest '+snapshot.jobs.length+' accessible visit records: '+claimable.length+' available to claim, '+assigned.length+' assigned, '+review.length+' waiting for Mandate, '+due.length+' verified payout due.',...claimable.slice(0,3).map(j=>'• '+j.company_name+' · '+j.service_area+' · ₦'+Number(j.reward_ngn).toLocaleString('en-NG')+' reward, ₦'+Number(j.transport_ngn).toLocaleString('en-NG')+' transport.'),'Nothing was claimed, submitted or paid.'].join('\n')
      await ensureSchema()
      const movement:FlameMovement={kind:'inspection',state:'verified',summary:response,directions:[{href:'/weave/stability-outreach',title:'Open my business visits',detail:'Review the exact visit before claiming; submit willing interaction evidence to Mandate.',requirements:'Active regional Agent and verified company provision required.'}]}
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement,private_work,department_work_role) VALUES(${user.id}::uuid,${message},${response},'native',${JSON.stringify(movement)}::jsonb,true,'agent')`
      return reply({messages:await history(user.id,'agent'),mode:'native',movement})
    }
    if(echoPhysicalJobsIntent(message)){
      if(body?.previewOnly===true)return reply({movement:null})
      if(user.role!=='agent')return reply({error:'An active Agent position is required to check physical jobs.'},403)
      const counts=await readEchoPhysicalJobs(getPool(),user.id).catch(()=>undefined)
      if(counts===undefined)return reply({error:'I couldn’t check physical jobs right now. Try again in Agent Work.'},503)
      if(counts===null)return reply({error:'An active Agent position is required to check physical jobs.'},403)
      const response=counts.assigned||counts.moving||counts.claimable
        ? `At this check: ${counts.assigned} assigned to start, ${counts.moving} in movement, and ${counts.claimable} available to claim in your regional operation(s). Nothing was claimed or assigned.`
        : 'At this check you have no assigned or in-movement jobs, and no regional jobs available to claim. Nothing was claimed or assigned.'
      await ensureSchema()
      const movement:FlameMovement={kind:'inspection',state:'verified',summary:response,
        directions:[{href:'/agent/work',title:'Open Agent Work',detail:'Review your own work and regional opportunities.',requirements:'Active Agent access required.'}]}
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement,private_work,department_work_role)
        VALUES(${user.id}::uuid,${message},${response},'native',${JSON.stringify(movement)}::jsonb,true,'agent')`
      return reply({messages:await history(user.id,'agent'),mode:'native',movement})
    }

    if(user.role==='admin'&&echoRegionalTeamIntent(message)){
      if(body?.previewOnly===true)return reply({movement:null})
      await ensureSchema()
      const role=await departmentHistoryRole(request,user.id,user.role)
      const movement:FlameMovement={kind:'navigation',state:'ready',summary:'Review appointed staff. No assignments were changed.',
        directions:[{href:ECHO_REGIONAL_TEAM_PATH,title:'Open regional team setup',detail:'Review and assign an employed lead.',requirements:'Administrations access required.'}]}
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement)
        VALUES(${user.id}::uuid,${message},${ECHO_REGIONAL_TEAM_GUIDE},'native',${JSON.stringify(movement)}::jsonb)`
      return reply({messages:await history(user.id,role),mode:'native',movement})
    }

    if(user.role==='bridger'&&/^(?:echo[, ]+)?(?:please )?amplify (?:this |a |my )?(?:threads )?post[.!?]?$/i.test(message.trim())){
      if(body?.previewOnly===true)return reply({movement:null})
      await ensureSchema()
      const role=await departmentHistoryRole(request,user.id,user.role)
      const response='Open Threads in Social Studio. Confirm what the person does or prepare a question first. You can review the image and reply there before sharing.'
      const movement:FlameMovement={kind:'navigation',state:'ready',summary:'Prepare a private Threads draft.',
        directions:[{href:'/distribution-studio#hope-threads',title:'Amplify with Echo',detail:'Review work details and image permissions.',requirements:'Hope Bridger access required.'}]}
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement)
        VALUES(${user.id}::uuid,${message},${response},'native',${JSON.stringify(movement)}::jsonb)`
      return reply({messages:await history(user.id,role),mode:'native',movement})
    }

    if(isFlameHelpQuestion(message)){
      if(body?.previewOnly===true)return reply({movement:null})
      await ensureSchema()
      const role=await departmentHistoryRole(request,user.id,user.role)
      const capabilities=flameCapabilities(user.role,Boolean(process.env.WEAVE_WEB_SEARCH_API_KEY?.trim()),creativeAvailability(user.role))
      const suggestions=role==='admin_work'?{...capabilities,actions:capabilities.actions.filter(item=>item.id!=='release')}:capabilities
      const response=flameHelpReply(user.role,suggestions)
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode) VALUES(${user.id}::uuid,${message},${response},'native')`
      return reply({messages:await history(user.id,role),mode:'native',movement:null,capabilities})
    }

    if ((presenceRoles as readonly string[]).includes(user.role) && sunshinePresenceIntent(message)) {
      // Do not store the personal disclosure or send it to River/any other model.
      if (body?.previewOnly === true) return reply({movement:null})
      const text = 'You can save a private Sunshine support case and choose what Administrations sees. Nothing has been sent. This does not apply for funding.'
      const movement:FlameMovement = {kind:'navigation',state:'ready',summary:text,directions:[{
        title:'Open Sunshine support',href:SUNSHINE_PRESENCE_PATH,detail:'Save or resume a private support case.',requirements:'Only the summary you choose to share goes to Administrations.'
      }]}
      await ensureSchema()
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement,private_work)
        VALUES(${user.id}::uuid,'Sunshine support',${text},'native',${JSON.stringify(movement)}::jsonb,true)`
      return reply({messages:await history(user.id,await departmentHistoryRole(request,user.id,user.role)),mode:'native',movement})
    }

    if (launchRoles.includes(user.role) && launchIntent(message)) {
      if (body?.previewOnly === true) return reply({movement:null})
      const text='We can prepare a launch for an authorized Customer Door. Check the current evidence below or open the workspace to choose the offer and draft. Nothing has been posted.'
      const movement:FlameMovement={kind:'navigation',state:'ready',summary:text,directions:[{
        title:'Open Customer Door launch',href:FLAME_LAUNCH_PATH,detail:'Continue the saved launch or start a draft.',requirements:'Each department confirms only its own part.'
      }]}
      await ensureSchema()
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement,private_work)
        VALUES(${user.id}::uuid,'Customer Door launch',${text},'native',${JSON.stringify(movement)}::jsonb,true)`
      return reply({messages:await history(user.id,await departmentHistoryRole(request,user.id,user.role)),mode:'native',movement})
    }

    const requestedOperation=adapter?.match(message)
    if(adapter&&requestedOperation){
      const reviewed=await requestedOperation(request,user.id)
      if(!reviewed.proposal)return reply({operationNotice:reviewed.text})
      return reply({operationReview:await prepareEchoWork(user.id,adapter.spec,message,reviewed.proposal,reviewed.text)})
    }

    const hope = user.role==='bridger'?echoHopeIntent(message):null
    if(hope){
      if(body?.previewOnly===true)return reply({movement:null})
      if(typeof body?.requestId!=='string'||!interactionId.test(body.requestId))
        return reply({error:'A valid interaction reference is required.'},400)
      await ensureSchema()
      return await withFlameUsage(user.id,user.role,'workshop_operation',async()=>{
        const result=await echoHopeTurn(user.id,body.requestId,message,hope,typeof body.hopeFocus==='string'?body.hopeFocus:null)
        if(result.conflict)return reply({error:'This interaction reference is already in use.'},409)
        return reply({messages:await history(user.id,'bridger'),movement:null,hope:await echoHopeSnapshot(user.id).catch(()=>null),hopePerformed:result.performed})
      },b=>b.hopePerformed===true)
    }
    const departmentRole=echoDepartmentRole(user.role)
    const departmentWork=departmentRole?departmentWorkForMessage(departmentRole,message):null
    if(departmentRole&&departmentWork){
      if(body?.previewOnly===true)return reply({movement:null})
      const requestId=typeof body?.requestId==='string'?body.requestId:''
      if(!interactionId.test(requestId))return reply({error:'A valid interaction reference is required.'},400)
      const fingerprint=createHash('sha256').update(message).digest('hex')
      const authorizedRole=await departmentHistoryRole(request,user.id,user.role)
      if(authorizedRole!==departmentRole)return reply({error:'Appointed workshop authority is required for this review.'},403)
      await ensureSchema()
      return await withFlameUsage(user.id,user.role,'workshop_operation',async()=>{
        // Claim the interaction before an adapter can change a work record. A replay
        // can read the receipt, but never run a second adapter with the same ID.
        const [claimed]=await sql`INSERT INTO weave_echo_department_requests(id,user_id,department_role,fingerprint)
          VALUES(${requestId}::uuid,${user.id}::uuid,${departmentRole},${fingerprint})
          ON CONFLICT(id) DO NOTHING RETURNING id`
        let performed=false
        let resultFocus:string|null|undefined
        if(!claimed){
          const [previous]=await sql`SELECT fingerprint,department_role,finished FROM weave_echo_department_requests
            WHERE user_id=${user.id}::uuid AND id=${requestId}::uuid`
          if(!previous||previous.fingerprint!==fingerprint||previous.department_role!==departmentRole)
            return reply({error:'This interaction reference is already in use.'},409)
          if(!previous.finished)return reply({error:'The previous request is not yet confirmed. Resume your department work to check its saved state before repeating it.'},409)
        }else{
          const result=await departmentWork(request,user.id,{requestId,focus:typeof body.departmentFocus==='string'?body.departmentFocus:null})
          resultFocus=result.focus
          await sql`WITH recorded AS (
            INSERT INTO weave_personal_flame_turns(id,user_id,instruction,response,mode,private_work,department_work_role)
            VALUES(${requestId}::uuid,${user.id}::uuid,${message},${result.text},'native',true,${departmentRole})
            RETURNING id
          )
          UPDATE weave_echo_department_requests q SET finished=true
          FROM recorded WHERE q.id=recorded.id AND q.user_id=${user.id}::uuid`
          performed=result.performed
        }
        const departmentState=await echoDepartmentSnapshot(departmentRole,request,user.id)
          .catch(()=>resultFocus===undefined?null:{focus:resultFocus})
        return reply({messages:await history(user.id,departmentRole),movement:null,departmentWork:departmentState,departmentPerformed:performed})
      },b=>b.departmentPerformed===true)
    }
    if(departmentRole&&isDepartmentNoteRequest(departmentRole,message))
      return reply({error:'Use the private next-step command with a short note. Nothing was saved or sent.'},422)
    const earnings=echoPositionGuide(user.role,message)??echoEarningGuide(user.role,message)
    if(earnings){
      if(body?.previewOnly===true)return reply({movement:null})
      await ensureSchema()
      const role=await departmentHistoryRole(request,user.id,user.role)
      return await withFlameUsage(user.id,user.role,'native_reply',async()=>{
        const response=[earnings.title,earnings.explanation,'What counts: '+earnings.evidence,'Start here: '+earnings.firstStep].join('\n\n')
        const movement:FlameMovement={kind:'navigation',state:'ready',summary:'Suggested next steps. No operation was submitted.',directions:flameDirections(user.role,earnings.links)}
        await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement)
          VALUES(${user.id}::uuid,${message},${response},'native',${JSON.stringify(movement)}::jsonb)`
        return reply({messages:await history(user.id,role),mode:'native',movement})
      })
    }
    const namedPage=findNamedFlamePage(user.role,message)
    if(namedPage){
      if(body?.previewOnly===true)return reply({movement:null})
      const movement=await echoNamedPage(namedPage.entries)
      await ensureSchema()
      const role=await departmentHistoryRole(request,user.id,user.role)
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement)
        VALUES(${user.id}::uuid,${message},${movement.summary},'native',${JSON.stringify(movement)}::jsonb)`
      return reply({messages:await history(user.id,role),mode:'native',movement})
    }
    const guidance=echoCorpusGuidance(message,user.role)
    if(guidance){
      if(body?.previewOnly===true)return reply({movement:null})
      await ensureSchema()
      const role=await departmentHistoryRole(request,user.id,user.role)
      return await withFlameUsage(user.id,user.role,'native_reply',async()=>{
        const movement:FlameMovement={kind:'navigation',state:'ready',summary:'Company guidance. No workshop action was submitted.',directions:guidance.directions,guidanceSources:guidance.sources}
        await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement)
          VALUES(${user.id}::uuid,${message},${guidance.guidance},'native',${JSON.stringify(movement)}::jsonb)`
        return reply({messages:await history(user.id,role),mode:'native',movement})
      })
    }
    const task = flameTaskCommand(message)
    if (task) {
      if (body?.previewOnly === true) return reply({movement:null})
      return reply({taskResult:await handleFlameTask(user.id,task),movement:null})
    }
    await ensureSchema()
    const historyRole=await departmentHistoryRole(request,user.id,user.role)
    const previous=await history(user.id,historyRole)
    const priorMovement=previous[previous.length-1]?.movement
    const operationMessage=flameFollowupDirection(user.role,message,priorMovement)??message
    if(body?.previewOnly===true)return reply({movement:await runFlameEnvironment(request,user.role,operationMessage,true)})
    const creative=flameCreativeIntent(message)
    if(creative){
      const result=await runCreativeProduction(user,{...creative,allowProvider:true,requestId:body.requestId})
      if(!result.ok)return result
      const output=await result.json()
      const creativeImage=output.kind==='image'&&typeof output.assetId==='string'&&interactionId.test(output.assetId)?{assetId:output.assetId}:undefined
      const response=creativeImage?'Image saved to your private workshop. Nothing was published.':String(output.content||'')
      const movement:FlameMovement={kind:'execution',state:'verified',summary:creativeImage?'Private image saved.':'Private writing draft saved.',directions:[],creativeImage}
      await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement) VALUES(${user.id}::uuid,${message},${response},'native',${JSON.stringify(movement)}::jsonb)`
      return reply({messages:await history(user.id,historyRole),mode:'native',movement})
    }
    const webQuery=flameWebQuery(message)
    const intent=flameOperationIntent(operationMessage)
    const native=personalFlameNativeReply(message,previous,user.role)
    const operation=async()=>{
    const movement=webQuery!==null?null:await runFlameEnvironment(request,user.role,operationMessage)
    let response=(webQuery!==null?await flameWebSearchReply(user.id,webQuery):null)??movement?.summary??native??(body?.allowExternal!==true?nativeFlameClarification(message,user.role):null)
    let mode:'native'|'model'='native'
    if(response===null){
      if(body?.allowExternal!==true)return reply({error:'This question requires advanced conversation. Enable external model assistance to continue, or use a native command.',code:'CONSENT_REQUIRED'},409)
      const result=await generateConversationReply(user.id,user.role,previous,message)
      if('error' in result)return reply({error:result.error},result.status)
      response=result.text
      mode='model'
    }
    await sql`INSERT INTO weave_personal_flame_turns(user_id,instruction,response,mode,movement)
      VALUES(${user.id}::uuid,${message},${response},${mode},${movement?JSON.stringify(movement):null}::jsonb)`
    return reply({messages:await history(user.id,historyRole),mode,movement})
    }
    if(webQuery!==null)return await withFlameUsage(user.id,user.role,'workshop_operation',async()=>{try{return await operation()}catch(error){return reply({error:error instanceof Error?error.message:'Web search unavailable.'},503)}})
    if(intent?.kind==='navigate')return await operation()
    return await withFlameUsage(user.id,user.role,intent?'workshop_operation':(native!==null||body?.allowExternal!==true)?'native_reply':'model_reply',operation,b=>b.movement?.state!=='blocked')
  }catch{return reply({error:'Echo could not complete this interaction.'},503)}
}
export async function DELETE(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return reply({error:'Active WEAVE login required.'},401)
  try{
    await ensureSchema()
    await sql`DELETE FROM weave_personal_flame_turns WHERE user_id=${user.id}::uuid`
    return reply({messages:[]})
  }catch{return reply({error:'Unable to clear your personal conversation.'},503)}
}
