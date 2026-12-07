import type {NextRequest} from 'next/server'
import type {PoolClient} from 'pg'
import {getSessionByToken,sql} from '@/lib/db'
import {trustedMutationOrigin} from '@/lib/request-origin'
import {isPredictableSessionToken} from '@/lib/session-security'
import {ensureDepartmentEntryTicketSchema} from '@/lib/department-entry-tickets'
import {ensureEntryLoanSupportSchema} from '@/lib/department-entry-loan-support'

const uuid=(value:unknown):value is string=>typeof value==='string'&&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const ticketNumber=(value:unknown):value is string=>typeof value==='string'&&/^ENTRY-[AB]-[A-F0-9]{12}$/i.test(value)
const revision=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value)
type Intent={kind:'review_entry_loan';reference:string}
type Proposal={
  kind:'review_entry_loan';userId:string;sourceId:string;ticketId:string
  ticketNumber:string;ticketStatus:string;requestVersion:string;ticketVersion:string
}
type Result={text:string;performed:boolean;sourceId?:string;nextStep?:string}

export function echoAdminOperationIntent(message:string):Intent|null{
  const text=message.trim()
  const matched=/^(?:mark (?:the )?entry[- ]loan(?: request)?\s+([a-f0-9-]+|ENTRY-[AB]-[A-F0-9]{12})\s+(?:as )?under review|(?:start review (?:on|for)|review) (?:the )?entry[- ]loan(?: request)?\s+([a-f0-9-]+|ENTRY-[AB]-[A-F0-9]{12}))[.!]?$/i.exec(text)
  const ref=matched?.[1]||matched?.[2]
  if(ticketNumber(ref))return{kind:'review_entry_loan',reference:ref.toUpperCase()}
  if(uuid(ref))return{kind:'review_entry_loan',reference:String(ref).toLowerCase()}
  return null
}

// Existing admin queue's session/origin boundary; this is not a Release
// Workshop function and does not confer a Workshop appointment.
function sessionToken(request:NextRequest){
  if(!trustedMutationOrigin(request))return null
  const token=request.headers.get('Authorization')?.replace(/^Bearer\s+/i,'')||
    request.cookies.get('ssb_auth_token')?.value||''
  return token&&!isPredictableSessionToken(token)?token:null
}

let prepared:Promise<void>|null=null
export function prepareEchoAdminOperation(){
  if(!prepared)prepared=(async()=>{
    await ensureDepartmentEntryTicketSchema()
    await ensureEntryLoanSupportSchema()
  })().catch(error=>{prepared=null;throw error})
  return prepared
}

export async function reviewEchoAdminOperation(
  request:NextRequest,userId:string,intent:Intent,
):Promise<{text:string;proposal:Proposal|null}>{
  const token=sessionToken(request)
  const session=token&&uuid(userId)?await getSessionByToken(token):null
  if(session?.role!=='admin'||String(session.user_id).toLowerCase()!==userId.toLowerCase())
    return{text:'Only Administrations can mark an entry loan under review. Nothing changed.',proposal:null}
  const ref=intent.reference
  if(!uuid(ref)&&!ticketNumber(ref))return{text:'Use the exact entry ticket number or loan request ID.',proposal:null}
  await prepareEchoAdminOperation()
  const [item]=await sql`
    SELECT r.id,r.ticket_id,r.department,r.status,t.ticket_number,t.status AS ticket_status,
      to_char(r.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS request_version,
      to_char(t.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ticket_version,
      t.expires_at<=now() AS expired
    FROM department_entry_loan_requests r
    JOIN departmental_entry_tickets t ON t.id=r.ticket_id
    WHERE r.id=${uuid(ref)?ref:null}::uuid OR t.ticket_number=${ticketNumber(ref)?ref:null}
    LIMIT 1
  `
  if(!item)return{text:'No entry loan request was found for that exact ticket or request ID.',proposal:null}
  if(item.status!=='pending'){
    return{text:'Entry loan '+item.ticket_number+' is already '+(item.status==='reviewing'?'under review':item.status)+'. Only pending requests can enter review here. Nothing changed.',proposal:null}
  }
  const proposal:Proposal={
    kind:'review_entry_loan',userId:userId.toLowerCase(),sourceId:item.id,ticketId:item.ticket_id,
    ticketNumber:item.ticket_number,ticketStatus:item.ticket_status,
    requestVersion:item.request_version,ticketVersion:item.ticket_version,
  }
  return{text:'Mark '+(item.department==='AGENT'?'Stability (Agent)':'Hope (Bridger)')+' entry loan '+item.ticket_number+
    ' under review? The ticket is '+item.ticket_status+(item.expired?' and past its expiry time':'')+
    '. Confirmation changes only the loan review status. It does not contact the applicant, approve funding, verify payment, issue a code, or change a balance.',
    proposal}
}

function isProposal(value:unknown):value is Proposal{
  if(!value||typeof value!=='object')return false
  const p=value as Partial<Proposal>
  return p.kind==='review_entry_loan'&&uuid(p.userId)&&uuid(p.sourceId)&&uuid(p.ticketId)&&ticketNumber(p.ticketNumber)&&
    typeof p.ticketStatus==='string'&&p.ticketStatus.length<=24&&revision(p.requestVersion)&&revision(p.ticketVersion)
}

export async function executeEchoAdminOperation(
  request:NextRequest,userId:string,proposal:unknown,options:{requestId:string;db?:PoolClient},
):Promise<Result>{
  const db=options.db
  if(!db||!isProposal(proposal)||!uuid(userId)||proposal.userId!==userId.toLowerCase()||!uuid(options.requestId))
    return{text:'A current entry loan confirmation is required. Nothing changed.',performed:false}
  const token=sessionToken(request)
  if(!token)return{text:'Only Administrations can mark an entry loan under review. Nothing changed.',performed:false}

  // Revalidate the signed-in active employee against the same session table,
  // on the same transaction that will record the operation and its receipt.
  const allowed=await db.query(`SELECT u.id
     FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token=$1 AND s.expires_at>NOW() AND u.is_active=true AND u.role='admin'
       AND u.id=$2::uuid FOR SHARE OF s,u`,[token,userId])
  if(!allowed.rowCount)return{text:'Only Administrations can mark an entry loan under review. Nothing changed.',performed:false}

  // Match the exact previewed ticket and both database row versions. A
  // payment/status change or concurrent reviewer invalidates the proposal.
  const ticket=await db.query(`SELECT id FROM departmental_entry_tickets
    WHERE id=$1::uuid AND ticket_number=$2 AND status=$3 AND updated_at=$4::timestamptz
    FOR SHARE`,[proposal.ticketId,proposal.ticketNumber,proposal.ticketStatus,proposal.ticketVersion])
  if(!ticket.rowCount)return{text:'The ticket changed after your review. Request a fresh preview. Nothing changed.',performed:false}

  const changed=await db.query(`UPDATE department_entry_loan_requests
    SET status='reviewing',reviewed_by=$1::uuid,reviewed_at=now(),updated_at=now()
    WHERE id=$2::uuid AND ticket_id=$3::uuid AND status='pending' AND updated_at=$4::timestamptz
    RETURNING id`,[userId,proposal.sourceId,proposal.ticketId,proposal.requestVersion])
  if(!changed.rowCount)return{text:'This request has changed or is no longer pending. Request a fresh preview. Nothing changed.',performed:false}
  return{
    text:'Entry loan '+proposal.ticketNumber+' is now under review in Departmental Registration. No applicant message, approval, code, payment, or balance change was made.',
    performed:true,sourceId:proposal.sourceId,
    nextStep:'Review the applicant’s existing ticket in Departmental Registration before any further decision.',
  }
}
