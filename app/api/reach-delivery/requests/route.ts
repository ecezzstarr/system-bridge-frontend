import { createHash, randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth-api'
import { getPool } from '@/lib/db'
import { getGuidanceStaffDepartments } from '@/lib/weave-guidance-departments'
import { REACH_UUID, REACH_JOB_LABELS, REACH_JOB_VIEWS, reachKobo, reachFunding, reachText, reachDueDate } from '@/lib/reach-physical-jobs'

export const dynamic = 'force-dynamic'

type RequestKind = 'message' | 'item' | 'lawful_task'
const validKinds: RequestKind[] = ['message', 'item', 'lawful_task']

let ready:Promise<void>|undefined
function ensureSchema() {
  return ready??=initialize().catch(error=>{ready=undefined;throw error})
}
async function initialize() {
  const existing=await getPool().query(`SELECT to_regclass('public.weave_reach_physical_job_records') AS jobs, to_regclass('public.weave_reach_delivery_requests') AS requests`)
  if(existing.rows[0]?.jobs)return
  if(!existing.rows[0]?.requests){
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS weave_reach_delivery_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      public_reference varchar(20) NOT NULL UNIQUE,
      tracking_code_hash char(64) NOT NULL UNIQUE,
      request_kind varchar(20) NOT NULL CHECK (request_kind IN ('message','item','lawful_task')),
      sender_name varchar(120) NOT NULL,
      sender_phone varchar(40) NOT NULL,
      recipient_name varchar(120) NOT NULL,
      recipient_phone varchar(40),
      origin_address varchar(300) NOT NULL,
      destination_address varchar(500) NOT NULL,
      request_details text NOT NULL,
      item_budget_ngn numeric(14,2),
      status varchar(32) NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('submitted','forensic_review','quoted','ticket_issued','requester_accepted','funding_confirmed','assigned','in_movement','completed','declined','cancelled')),
      forensic_user_id uuid REFERENCES users(id),
      mandate_user_id uuid REFERENCES users(id),
      assigned_agent_id uuid REFERENCES users(id),
      item_cost_ngn numeric(14,2),
      travel_cost_ngn numeric(14,2),
      agent_compensation_ngn numeric(14,2),
      other_cost_ngn numeric(14,2),
      company_profit_ngn numeric(14,2),
      quoted_total_ngn numeric(14,2),
      forensic_note varchar(1500),
      approval_ticket varchar(40),
      ticket_issued_at timestamptz,
      requester_accepted_at timestamptz,
      funding_reference varchar(160),
      movement_started_at timestamptz,
      completed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      updated_at timestamptz NOT NULL DEFAULT NOW()
    )
  `)
  await getPool().query('CREATE INDEX IF NOT EXISTS weave_reach_delivery_status_created_idx ON weave_reach_delivery_requests(status, created_at DESC)')
  }
  await getPool().query(`
CREATE TABLE IF NOT EXISTS weave_reach_physical_job_records (
  request_id uuid PRIMARY KEY REFERENCES weave_reach_delivery_requests(id),
  regional_manager_id uuid REFERENCES users(id),
  pay_later_amount numeric(14,2) CHECK(pay_later_amount>0),
  pay_later_due date,
  pay_later_terms varchar(700),
  pay_later_accepted_at timestamptz,
  received_at_release numeric(14,2) CHECK(received_at_release>=0),
  coverage_reference varchar(160),
  posted_at timestamptz,
  job_label varchar(32),
  service_area varchar(80),
  evidence_return_note varchar(400),
  evidence_kind varchar(24) CHECK(evidence_kind IN ('original_receipt','handoff_record')),
  evidence_reference varchar(160),
  evidence_submitted_at timestamptz,
  evidence_verified_at timestamptz,
  evidence_verified_by uuid REFERENCES users(id),
  settlement_reference varchar(160),
  settled_at timestamptz,
  settled_by uuid REFERENCES users(id),
  agent_paid_at timestamptz,
  agent_paid_by uuid REFERENCES users(id),
  agent_payment_reference varchar(160) UNIQUE,
  UNIQUE(settlement_reference),
  CHECK ((pay_later_amount IS NULL)=(pay_later_due IS NULL)),
  CHECK (pay_later_accepted_at IS NULL OR pay_later_amount IS NOT NULL),
  CHECK (evidence_verified_at IS NULL OR evidence_submitted_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS weave_reach_physical_job_region_idx
ON weave_reach_physical_job_records(regional_manager_id,posted_at DESC);
`)
}

const hashCode = (value: string) => createHash('sha256').update(value).digest('hex')
const money = (value: unknown) => {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0 || number > 100000000) return null
  return Math.round(number * 100) / 100
}
const cacheHeaders={'Cache-Control':'private, no-store','Vary':'Authorization, Cookie'}
const fail=(error:string,status:number)=>NextResponse.json({success:false,error},{status,headers:cacheHeaders})
const ok=(data:object={})=>NextResponse.json({success:true,...data},{headers:cacheHeaders})
const changed=(count:number|null,data:object)=>count===1?ok(data):fail('The request changed. Refresh before trying again.',409)
const publicView = (row: Record<string, any>) => ({
  reference: row.public_reference, kind: row.request_kind, status: row.status,
  recipientName: row.recipient_name, destinationAddress: row.destination_address,
  itemCostNgn: row.item_cost_ngn, travelCostNgn: row.travel_cost_ngn,
  agentCompensationNgn: row.agent_compensation_ngn, otherCostNgn: row.other_cost_ngn,
  companyProfitNgn: row.company_profit_ngn, quotedTotalNgn: row.quoted_total_ngn,
  forensicNote: row.forensic_note, approvalTicket: row.approval_ticket,
  ticketIssuedAt: row.ticket_issued_at, createdAt: row.created_at,
  payLaterAmount: row.pay_later_amount, payLaterDue: row.pay_later_due,
  payLaterTerms: row.pay_later_terms, payLaterAccepted: Boolean(row.pay_later_accepted_at),
  paymentReceived: row.received_at_release == null ? null : Number(row.received_at_release) + (row.settled_at ? Number(row.pay_later_amount) : 0),
  outstanding: row.pay_later_accepted_at && row.received_at_release != null ? (row.settled_at ? 0 : row.pay_later_amount) : null,
  settlementVerified: Boolean(row.settled_at), evidencePending: Boolean(row.evidence_submitted_at && !row.evidence_verified_at),
  evidenceVerified: Boolean(row.evidence_verified_at), availableToAgents: Boolean(row.posted_at && row.status==='funding_confirmed'),
})

export async function POST(request: NextRequest) {
  try {
    await ensureSchema()
    const body = await request.json().catch(() => null)
    if(!body || typeof body!=='object' || Array.isArray(body))return fail('Invalid request body.',400)
    const action = typeof body.action === 'string' ? body.action : 'submit'

    if (action === 'submit') {
      const kind = body.kind as RequestKind
      const senderName = typeof body.senderName === 'string' ? body.senderName.trim() : ''
      const senderPhone = typeof body.senderPhone === 'string' ? body.senderPhone.trim() : ''
      const recipientName = typeof body.recipientName === 'string' ? body.recipientName.trim() : ''
      const recipientPhone = typeof body.recipientPhone === 'string' ? body.recipientPhone.trim() : ''
      const originAddress = typeof body.originAddress === 'string' ? body.originAddress.trim() : ''
      const destinationAddress = typeof body.destinationAddress === 'string' ? body.destinationAddress.trim() : ''
      const requestDetails = typeof body.requestDetails === 'string' ? body.requestDetails.trim() : ''
      const itemBudget = body.itemBudgetNgn == null ? null : money(body.itemBudgetNgn)
      if (!validKinds.includes(kind) || senderName.length < 2 || senderName.length > 120 || senderPhone.length < 7 || senderPhone.length > 40 ||
        recipientName.length < 2 || recipientName.length > 120 || recipientPhone.length > 40 ||
        originAddress.length < 4 || originAddress.length > 300 || destinationAddress.length < 4 || destinationAddress.length > 500 ||
        requestDetails.length < 5 || requestDetails.length > 3000 || body.consentConfirmed !== true ||
        (kind === 'item' && (itemBudget === null || itemBudget <= 0))) {
        return NextResponse.json({ success: false, error: 'Complete each required field, confirm the lawful-request declaration, and provide a valid item budget when applicable.' }, { status: 400 })
      }
      const rawCode = randomBytes(24).toString('base64url')
      const reference = 'WR-' + randomBytes(5).toString('hex').toUpperCase()
      const result = await getPool().query(`
        INSERT INTO weave_reach_delivery_requests
          (public_reference,tracking_code_hash,request_kind,sender_name,sender_phone,recipient_name,recipient_phone,
           origin_address,destination_address,request_details,item_budget_ngn,status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'submitted')
        RETURNING public_reference
      `, [reference, hashCode(rawCode), kind, senderName, senderPhone, recipientName, recipientPhone,
        originAddress, destinationAddress, requestDetails, itemBudget])
      return NextResponse.json({ success: true, trackingCode: reference + '.' + rawCode, reference: result.rows[0].public_reference, status: 'submitted' }, { status: 201 })
    }

    // Requesters use the private tracking code returned at submission. Only a quote
    // already issued by the Mandate can be accepted; accepting does not claim payment.
    if (action === 'status' || action === 'accept' || action === 'accept_pay_later' || action === 'decline_pay_later') {
      const trackingCode = typeof body.trackingCode === 'string' ? body.trackingCode : ''
      const separator = trackingCode.indexOf('.')
      if (separator < 1 || trackingCode.length > 120) return NextResponse.json({ success: false, error: 'A valid tracking code is required.' }, { status: 400 })
      const reference = trackingCode.slice(0, separator)
      const secret = trackingCode.slice(separator + 1)
      const found = await getPool().query(`SELECT r.*, j.*, j.pay_later_due::text AS pay_later_due FROM weave_reach_delivery_requests r LEFT JOIN weave_reach_physical_job_records j ON j.request_id=r.id
        WHERE r.public_reference=$1 AND r.tracking_code_hash=$2`, [reference, hashCode(secret)])
      const row = found.rows[0]
      if (!row) return NextResponse.json({ success: false, error: 'Request not found for this tracking code.' }, { status: 404 })
      if(action==='decline_pay_later'){
        const declined=await getPool().query(`UPDATE weave_reach_physical_job_records j SET pay_later_amount=NULL,pay_later_due=NULL,pay_later_terms=NULL
          FROM weave_reach_delivery_requests r WHERE r.id=j.request_id AND r.id=$1::uuid AND r.status='requester_accepted'
          AND j.pay_later_amount IS NOT NULL AND j.pay_later_accepted_at IS NULL`,[row.id])
        return changed(declined.rowCount,{message:'Pay-later offer declined. No balance was deferred.'})
      }
      if(action==='accept_pay_later'){
        const agreed=reachKobo(body.amount)
        const due=reachDueDate(body.dueDate,'0000-00-00')
        if(!agreed||!due)return fail('Review the deferred amount and due date first.',400)
        const accepted=await getPool().query(`UPDATE weave_reach_physical_job_records j SET pay_later_accepted_at=NOW()
          FROM weave_reach_delivery_requests r WHERE r.id=j.request_id AND r.id=$1::uuid AND r.status='requester_accepted'
          AND j.pay_later_amount=$2 AND j.pay_later_due=$3::date AND j.pay_later_terms=$4
          AND j.pay_later_due>(now() AT TIME ZONE 'Africa/Lagos')::date AND j.pay_later_accepted_at IS NULL`,
          [row.id,agreed/100,due,reachText(body.terms,12,700)])
        return changed(accepted.rowCount,{message:'Pay-later terms accepted. Work still needs a verified release.'})
      }
      if (action === 'accept') {
        if (row.status !== 'ticket_issued') return NextResponse.json({ success: false, error: 'The Mandate has not issued an approval ticket, or this request is no longer awaiting acceptance.' }, { status: 409 })
        const accepted=await getPool().query(`UPDATE weave_reach_delivery_requests SET status='requester_accepted',requester_accepted_at=NOW(),updated_at=NOW() WHERE id=$1::uuid AND status='ticket_issued'`, [row.id])
        return changed(accepted.rowCount,{status:'requester_accepted',message:'Quote accepted. Work release and Agent assignment are still required.'})
      }
      return ok({request:publicView(row),canAccept:row.status==='ticket_issued'})
    }

    const user = await getAuthUser(request)
    if (!user) return NextResponse.json({ success: false, error: 'Sign in with an authorized Weave position.' }, { status: 401 })
    const staffAction=['quote','issue_ticket','refer_obstacle','confirm_funding','publish_job','assign_agent','verify_completion','return_evidence','settle_deferred','settle_agent_fee'].includes(action)
    const departments=staffAction?await getGuidanceStaffDepartments(user):[]
    const isForensic = departments.includes('forensic')
    const isMandate = departments.includes('mandate')
    if(action==='publish_job'&&user.role!=='admin'&&!isMandate)return fail('Administrations or Mandate access required.',403)
    const requestId = typeof body.requestId === 'string' ? body.requestId : ''
    if (!REACH_UUID.test(requestId)) return fail('A valid request ID is required.',400)
    const found = await getPool().query(`SELECT r.*, j.*, j.pay_later_due::text AS pay_later_due FROM weave_reach_delivery_requests r LEFT JOIN weave_reach_physical_job_records j ON j.request_id=r.id WHERE r.id=$1::uuid`, [requestId])
    const row = found.rows[0]
    if (!row) return NextResponse.json({ success: false, error: 'Request not found.' }, { status: 404 })

    if (action === 'quote') {
      if (!isForensic) return NextResponse.json({ success: false, error: 'Only appointed Forensics staff may calculate and record a quote.' }, { status: 403 })
      if (!['submitted','forensic_review'].includes(row.status)) return NextResponse.json({ success: false, error: 'This request is not awaiting Forensic costing.' }, { status: 409 })
      const itemCost = money(body.itemCostNgn)
      const travelCost = money(body.travelCostNgn)
      const agentCompensation = money(body.agentCompensationNgn)
      const otherCost = money(body.otherCostNgn)
      const companyProfit = money(body.companyProfitNgn)
      const note = typeof body.forensicNote === 'string' ? body.forensicNote.trim() : ''
      if ([itemCost,travelCost,agentCompensation,otherCost,companyProfit].some(value => value === null) || note.length > 1500 ||
        (row.request_kind === 'item' && itemCost! > Number(row.item_budget_ngn))) {
        return NextResponse.json({ success: false, error: 'Provide valid non-negative cost lines; item cost cannot exceed the sender’s stated item budget.' }, { status: 400 })
      }
      const item = row.request_kind !== 'message' ? itemCost! : 0
      const total = Math.round((item + travelCost! + agentCompensation! + otherCost! + companyProfit!) * 100) / 100
      const quoted=await getPool().query(`
        UPDATE weave_reach_delivery_requests SET status='quoted',forensic_user_id=$2::uuid,
          item_cost_ngn=$3,travel_cost_ngn=$4,agent_compensation_ngn=$5,other_cost_ngn=$6,
          company_profit_ngn=$7,quoted_total_ngn=$8,forensic_note=$9,updated_at=NOW()
        WHERE id=$1::uuid AND status IN ('submitted','forensic_review')
      `, [row.id,user.id,item,travelCost,agentCompensation,otherCost,companyProfit,total,note || null])
      return changed(quoted.rowCount,{status:'quoted',quotedTotalNgn:total,message:'Forensics quote recorded. Mandate must issue the ticket.'})
    }

    if (action === 'issue_ticket') {
      if (!isMandate) return NextResponse.json({ success: false, error: 'Only appointed Mandate staff may issue the approval ticket.' }, { status: 403 })
      if (row.status !== 'quoted' || !row.quoted_total_ngn) return NextResponse.json({ success: false, error: 'Forensics must record a valid quote before Mandate can issue a ticket.' }, { status: 409 })
      const ticket = 'WRT-' + randomBytes(6).toString('hex').toUpperCase()
      const issued=await getPool().query(`
        UPDATE weave_reach_delivery_requests SET status='ticket_issued',mandate_user_id=$2::uuid,
          approval_ticket=$3,ticket_issued_at=NOW(),updated_at=NOW()
        WHERE id=$1::uuid AND status='quoted'
      `, [row.id,user.id,ticket])
      return changed(issued.rowCount,{status:'ticket_issued',approvalTicket:ticket,message:'Approval ticket issued. The requester must accept the quote.'})
    }

    if(action==='refer_obstacle'){
      if(!isMandate)return fail('Mandate access required.',403)
      const manager=body.managerId
      if(!REACH_UUID.test(String(manager||'')))return fail('Choose an active Regional Manager.',400)
      const result=await getPool().query(`INSERT INTO weave_reach_physical_job_records(request_id,regional_manager_id)
        SELECT r.id,u.id FROM weave_reach_delivery_requests r JOIN users u ON u.id=$2::uuid AND u.is_active
        JOIN weave_regional_manager_appointments a ON a.user_id=u.id AND a.status='active'
        WHERE r.id=$1::uuid AND r.request_kind='lawful_task' AND r.status='requester_accepted'
        ON CONFLICT(request_id) DO NOTHING`,[requestId,manager])
      return changed(result.rowCount,{message:'Referred to the Regional Manager for obstacle removal. No balance has been deferred yet.'})
    }

    if(action==='offer_pay_later'){
      if(!['agent','bridger'].includes(user.role)||row.regional_manager_id!==user.id)return fail('Only the referred Regional Manager may offer terms.',403)
      const amount=reachKobo(body.amount)
      const total=reachKobo(row.quoted_total_ngn)
      const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lagos'}).format(new Date())
      const due=reachDueDate(body.dueDate,today)
      const terms=reachText(body.terms,12,700)
      if(!amount||total===null||amount>total||!due||!terms)return fail('Specify a valid deferred amount, future due date and written terms.',400)
      const result=await getPool().query(`UPDATE weave_reach_physical_job_records j
        SET pay_later_amount=$3,pay_later_due=$4::date,pay_later_terms=$5
        FROM weave_reach_delivery_requests r, weave_regional_manager_appointments a
        WHERE j.request_id=r.id AND r.id=$1::uuid AND r.request_kind='lawful_task' AND r.status='requester_accepted'
        AND j.regional_manager_id=$2::uuid AND a.user_id=$2::uuid AND a.status='active'
        AND j.pay_later_amount IS NULL AND $3<=r.quoted_total_ngn`,[requestId,user.id,amount/100,due,terms])
      return changed(result.rowCount,{message:'Terms recorded. The requester must accept them in their private tracker.'})
    }

    if(action==='clear_expired_offer'){
      if(!['agent','bridger'].includes(user.role)||row.regional_manager_id!==user.id)return fail('Only the referred Regional Manager may clear expired terms.',403)
      const result=await getPool().query(`UPDATE weave_reach_physical_job_records j SET
          pay_later_amount=NULL,pay_later_due=NULL,pay_later_terms=NULL,pay_later_accepted_at=NULL
        FROM weave_reach_delivery_requests r,weave_regional_manager_appointments a WHERE r.id=j.request_id
        AND r.id=$1::uuid AND r.status='requester_accepted' AND j.regional_manager_id=$2::uuid
        AND a.user_id=$2::uuid AND a.status='active' AND j.pay_later_due<=(NOW() AT TIME ZONE 'Africa/Lagos')::date`,[requestId,user.id])
      return changed(result.rowCount,{message:'Expired terms cleared. You can offer new terms for the requester to review.'})
    }

    if(action==='confirm_funding'){
      if(!isMandate)return fail('Mandate access required.',403)
      if(row.status!=='requester_accepted')return fail('Requester acceptance is required first.',409)
      const deferred=row.pay_later_accepted_at?row.pay_later_amount:0
      const funding=reachFunding(row.quoted_total_ngn,body.receivedAmount,deferred,Boolean(row.pay_later_accepted_at))
      const receipt=reachText(body.fundingReference,4,160)
      const coverage=reachText(body.coverageReference,4,160)
      if(!funding||(funding.receivedNgn>0&&!receipt)||(funding.deferredNgn>0&&!coverage))
        return fail('Record the exact received amount, its reference if nonzero, and verified coverage for any deferred balance.',400)
      const result=await getPool().query(`WITH released AS (
        UPDATE weave_reach_delivery_requests r SET status='funding_confirmed',funding_reference=$3,updated_at=NOW()
        WHERE r.id=$1::uuid AND r.status='requester_accepted' AND r.quoted_total_ngn=$2::numeric+$4::numeric
        AND (($4::numeric=0 AND NOT EXISTS(SELECT 1 FROM weave_reach_physical_job_records j WHERE j.request_id=r.id AND j.pay_later_amount IS NOT NULL))
          OR ($4::numeric>0 AND EXISTS(SELECT 1 FROM weave_reach_physical_job_records j
            JOIN weave_regional_manager_appointments a ON a.user_id=j.regional_manager_id AND a.status='active'
            JOIN users u ON u.id=a.user_id AND u.is_active
            WHERE j.request_id=r.id AND j.pay_later_amount=$4 AND j.pay_later_accepted_at IS NOT NULL
            AND j.pay_later_due>(NOW() AT TIME ZONE 'Africa/Lagos')::date)))
        RETURNING r.id)
        INSERT INTO weave_reach_physical_job_records(request_id,received_at_release,coverage_reference)
        SELECT id,$2,$5 FROM released ON CONFLICT(request_id) DO UPDATE
        SET received_at_release=EXCLUDED.received_at_release,coverage_reference=EXCLUDED.coverage_reference`,
        [requestId,funding.receivedNgn,receipt,funding.deferredNgn,coverage])
      return changed(result.rowCount,{status:'funding_confirmed',message:'Work release recorded. Any accepted deferred balance remains unpaid.'})
    }

    if(action==='publish_job'){
      if(row.status!=='funding_confirmed'||row.request_kind!=='lawful_task')return fail('Only released physical errands can be published.',409)
      const label=String(body.jobLabel||'')
      const area=reachText(body.serviceArea,2,80)
      if(!REACH_JOB_LABELS.includes(label as typeof REACH_JOB_LABELS[number])||!area||!/^[\p{L} .'-]+$/u.test(area))
        return fail('Choose a job type and enter the town or area only.',400)
      const manager=row.regional_manager_id||body.managerId
      if(!REACH_UUID.test(String(manager||'')))return fail('Choose an active Regional Manager for this job.',400)
      const result=await getPool().query(`UPDATE weave_reach_physical_job_records j SET posted_at=NOW(),regional_manager_id=$2::uuid,job_label=$3,service_area=$4
        FROM weave_reach_delivery_requests r, weave_regional_manager_appointments a, users u
        WHERE j.request_id=r.id AND r.id=$1::uuid AND r.request_kind='lawful_task' AND r.status='funding_confirmed'
        AND a.user_id=$2::uuid AND a.status='active' AND u.id=a.user_id AND u.is_active
        AND r.assigned_agent_id IS NULL AND j.received_at_release IS NOT NULL AND j.posted_at IS NULL AND (j.regional_manager_id IS NULL OR j.regional_manager_id=$2::uuid)`,[requestId,manager,label,area])
      return changed(result.rowCount,{message:'Physical job published to the eligible regional Agents.'})
    }

    if(action==='assign_agent'||action==='claim_job'){
      const claim=action==='claim_job'
      if(claim ? user.role!=='agent' : !isMandate)return fail(claim?'Active Agent access required.':'Mandate access required.',403)
      const agent=claim?user.id:body.agentId
      if(!REACH_UUID.test(String(agent||'')))return fail('Choose an active Agent account.',400)
      const result=await getPool().query(`UPDATE weave_reach_delivery_requests r SET
          status='assigned',assigned_agent_id=u.id,updated_at=NOW()
        FROM users u WHERE r.id=$1::uuid AND r.status='funding_confirmed' AND r.assigned_agent_id IS NULL
        AND u.id=$2::uuid AND u.role='agent' AND u.is_active
        AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active AND l.employment_status='active')
        AND (NOT $3::boolean OR EXISTS(SELECT 1 FROM weave_reach_physical_job_records j
          JOIN weave_regional_manager_agents a ON a.regional_manager_user_id=j.regional_manager_id AND a.agent_user_id=u.id AND a.status='active'
          JOIN weave_regional_manager_appointments m ON m.user_id=j.regional_manager_id AND m.status='active'
          JOIN users manager ON manager.id=m.user_id AND manager.is_active
          WHERE j.request_id=r.id AND j.posted_at IS NOT NULL AND j.received_at_release IS NOT NULL AND r.request_kind='lawful_task'))
        `,[requestId,agent,claim])
      return changed(result.rowCount,{status:'assigned',message:'Agent assigned. Review the job details before starting movement.'})
    }

    if(action==='start_movement'){
      if(user.role!=='agent'||row.assigned_agent_id!==user.id)return fail('Only the assigned Agent may start movement.',403)
      const result=await getPool().query(`UPDATE weave_reach_delivery_requests SET status='in_movement',movement_started_at=NOW(),updated_at=NOW()
        WHERE id=$1::uuid AND assigned_agent_id=$2::uuid AND status='assigned'`,[requestId,user.id])
      return changed(result.rowCount,{status:'in_movement',message:'Movement recorded.'})
    }

    if(action==='complete'){
      if(user.role!=='agent'||row.assigned_agent_id!==user.id)return fail('Only the assigned Agent may submit evidence.',403)
      const kind=body.evidenceKind
      const evidence=reachText(body.evidenceReference,6,160)
      if(!['original_receipt','handoff_record'].includes(kind)||!evidence)return fail('Provide the original receipt or handoff evidence reference.',400)
      const result=await getPool().query(`INSERT INTO weave_reach_physical_job_records(request_id,evidence_kind,evidence_reference,evidence_submitted_at)
        SELECT id,$3,$4,NOW() FROM weave_reach_delivery_requests WHERE id=$1::uuid AND assigned_agent_id=$2::uuid AND status='in_movement'
        ON CONFLICT(request_id) DO UPDATE SET evidence_kind=EXCLUDED.evidence_kind,
        evidence_reference=EXCLUDED.evidence_reference,evidence_submitted_at=EXCLUDED.evidence_submitted_at,evidence_return_note=NULL
        WHERE weave_reach_physical_job_records.evidence_submitted_at IS NULL`,[requestId,user.id,kind,evidence])
      return changed(result.rowCount,{message:'Evidence submitted. Forensics must verify the work. Payment status is unchanged.'})
    }

    if(action==='return_evidence'){
      if(!isForensic||row.assigned_agent_id===user.id)return fail('Independent Forensics review required.',403)
      const note=reachText(body.evidenceNote,6,400)
      if(!note||body.evidenceReference!==row.evidence_reference||!row.evidence_submitted_at)return fail('Review the exact evidence and provide a reason.',409)
      const returned=await getPool().query(`UPDATE weave_reach_physical_job_records j SET
        evidence_kind=NULL,evidence_reference=NULL,evidence_submitted_at=NULL,evidence_return_note=$4
        FROM weave_reach_delivery_requests r WHERE r.id=j.request_id AND r.id=$1::uuid AND r.status='in_movement'
        AND r.assigned_agent_id<>$2::uuid AND j.evidence_reference=$3 AND j.evidence_verified_at IS NULL`,
        [requestId,user.id,row.evidence_reference,note])
      return changed(returned.rowCount,{message:'Evidence returned to the Agent for correction.'})
    }

    if(action==='verify_completion'){
      if(!isForensic||row.assigned_agent_id===user.id)return fail('Independent Forensics verification required.',403)
      if(body.evidenceReference!==row.evidence_reference||!row.evidence_submitted_at)return fail('Review the exact evidence before verifying completion.',409)
      const result=await getPool().query(`WITH completed AS (
        UPDATE weave_reach_delivery_requests r SET status='completed',completed_at=NOW(),updated_at=NOW()
        FROM weave_reach_physical_job_records j WHERE r.id=j.request_id AND r.id=$1::uuid AND r.status='in_movement'
        AND r.assigned_agent_id<>$2::uuid AND j.evidence_reference=$3 AND j.evidence_submitted_at IS NOT NULL AND j.evidence_verified_at IS NULL
        RETURNING r.id)
        UPDATE weave_reach_physical_job_records j SET evidence_verified_at=NOW(),evidence_verified_by=$2::uuid
        FROM completed c WHERE j.request_id=c.id`,[requestId,user.id,row.evidence_reference])
      return changed(result.rowCount,{status:'completed',message:'Physical work verified. An outstanding Client balance remains outstanding until separately settled.'})
    }

    if(action==='settle_agent_fee'){
      if(!isForensic||row.assigned_agent_id===user.id)return fail('Independent Forensics verification required.',403)
      const receipt=reachText(body.agentPaymentReference,6,160)
      const amount=reachKobo(body.receivedAmount)
      if(!receipt||!amount)return fail('Provide the actual Agent payout amount and its verified reference.',400)
      const result=await getPool().query(`UPDATE weave_reach_physical_job_records j
        SET agent_paid_at=NOW(),agent_paid_by=$2::uuid,agent_payment_reference=$3
        FROM weave_reach_delivery_requests r WHERE r.id=j.request_id AND r.id=$1::uuid AND r.status='completed'
        AND r.assigned_agent_id<>$2::uuid AND r.agent_compensation_ngn=$4
        AND j.evidence_verified_at IS NOT NULL AND j.agent_paid_at IS NULL`,[requestId,user.id,receipt,amount/100])
      return changed(result.rowCount,{message:'Agent fee marked paid from verified evidence. The Client’s balance is unchanged.'})
    }

    if(action==='settle_deferred'){
      if(!isForensic||row.assigned_agent_id===user.id)return fail('Independent Forensics verification required.',403)
      const receipt=reachText(body.settlementReference,6,160)
      const amount=reachKobo(body.receivedAmount)
      if(!receipt||!amount)return fail('Provide the actual received amount and settlement reference.',400)
      const result=await getPool().query(`UPDATE weave_reach_physical_job_records j
        SET settled_at=NOW(),settled_by=$2::uuid,settlement_reference=$3
        FROM weave_reach_delivery_requests r WHERE r.id=j.request_id AND r.id=$1::uuid AND r.status='completed'
        AND r.assigned_agent_id<>$2::uuid AND j.pay_later_accepted_at IS NOT NULL AND j.pay_later_amount=$4
        AND j.received_at_release IS NOT NULL AND j.settled_at IS NULL`,[requestId,user.id,receipt,amount/100])
      return changed(result.rowCount,{message:'Deferred balance settlement verified. This records payment; it does not move funds.'})
    }

    return NextResponse.json({ success: false, error: 'Unsupported request action.' }, { status: 400 })
  } catch (error) {
    if((error as {code?:string}).code==='23505')return fail('That payment reference has already been recorded.',409)
    console.error('[Weave Reach and Delivery]', error)
    return NextResponse.json({ success: false, error: 'Reach and Delivery is temporarily unavailable. Please try again.' }, { status: 500 })
  }
}


export async function GET(request:NextRequest){
  const user=await getAuthUser(request)
  if(!user)return fail('Sign in required.',401)
  const view=request.nextUrl.searchParams.get('view')||'forensic'
  if(view==='admin_jobs'){
    if(user.role!=='admin')return fail('Administrations access required.',403)
    try{
      await ensureSchema()
      // Publishing uses only the job reference and worker terms, never client or payment records.
      const [jobs,managers]=await Promise.all([
        getPool().query(`SELECT r.id,r.public_reference,r.travel_cost_ngn,r.agent_compensation_ngn,j.regional_manager_id
          FROM weave_reach_delivery_requests r JOIN weave_reach_physical_job_records j ON j.request_id=r.id
          WHERE r.request_kind='lawful_task' AND r.status='funding_confirmed' AND r.assigned_agent_id IS NULL
            AND j.received_at_release IS NOT NULL AND j.posted_at IS NULL
          ORDER BY r.updated_at DESC LIMIT 100`),
        getPool().query(`SELECT DISTINCT u.id,COALESCE(NULLIF(u.name,''),u.username) AS name
          FROM weave_regional_manager_appointments a JOIN users u ON u.id=a.user_id AND u.is_active
          WHERE a.status='active' ORDER BY name,u.id`),
      ])
      return NextResponse.json({success:true,jobs:jobs.rows,managers:managers.rows},{headers:{'Cache-Control':'private, no-store'}})
    }catch(error){
      console.error('[Weave Reach and Delivery] publishing queue',error)
      return fail('Unable to load the Agent publishing queue.',503)
    }
  }
  if(!(REACH_JOB_VIEWS as readonly string[]).includes(view))return fail('Unknown Reach and Delivery view.',400)
  if(view==='agent'&&user.role!=='agent')return fail('Active Agent access required.',403)
  try{
    if(view==='forensic'||view==='mandate'){
      const departments=await getGuidanceStaffDepartments(user)
      if(!departments.includes(view))return fail('An active departmental appointment is required.',403)
    }
    if(view==='regional'){
      if(!['agent','bridger'].includes(user.role))return fail('Active Regional Manager required.',403)
      const active=await getPool().query("SELECT 1 FROM weave_regional_manager_appointments WHERE user_id=$1::uuid AND status='active'",[user.id])
      if(!active.rows.length)return fail('Active Regional Manager required.',403)
    }
    await ensureSchema()
    const condition=view==='forensic'
      ? "(r.status IN ('submitted','forensic_review') OR (r.status='in_movement' AND j.evidence_submitted_at IS NOT NULL) OR (r.status='completed' AND ((j.pay_later_accepted_at IS NOT NULL AND j.settled_at IS NULL) OR (j.evidence_verified_at IS NOT NULL AND r.agent_compensation_ngn>0 AND j.agent_paid_at IS NULL))))"
      : view==='mandate' ? "r.status IN ('quoted','requester_accepted','funding_confirmed')"
      : view==='regional' ? "j.regional_manager_id=$1::uuid AND r.request_kind='lawful_task'"
      : "r.assigned_agent_id=$1::uuid AND r.status IN ('assigned','in_movement','completed')"
    const financial=view==='agent'?'':',r.other_cost_ngn,r.company_profit_ngn,r.quoted_total_ngn,j.regional_manager_id,j.pay_later_amount,j.pay_later_due::text AS pay_later_due,j.pay_later_accepted_at,j.received_at_release,j.posted_at,j.settled_at'
    const details=view==='regional'?'':',r.sender_name,r.recipient_name,r.origin_address,r.destination_address,r.request_details,r.forensic_note,r.approval_ticket'
    const evidence=view==='mandate'||view==='regional'?'':',j.evidence_kind,j.evidence_reference,j.evidence_submitted_at,j.evidence_verified_at,j.evidence_return_note,j.agent_paid_at'
    const rows=await getPool().query(`SELECT r.id,r.public_reference,r.request_kind,r.item_budget_ngn,r.status,r.item_cost_ngn,r.travel_cost_ngn,
      r.agent_compensation_ngn,r.created_at
      ${financial}${details}${evidence} FROM weave_reach_delivery_requests r LEFT JOIN weave_reach_physical_job_records j ON j.request_id=r.id
      WHERE ${condition} ORDER BY r.updated_at DESC LIMIT 100`,view==='regional'||view==='agent'?[user.id]:[])
    // Before pickup, Agents only see the job reference and costs, not contact details or receipt records.
    const market=view==='agent'?await getPool().query(`SELECT r.id,r.public_reference,r.request_kind,r.travel_cost_ngn,r.agent_compensation_ngn,j.job_label,j.service_area
      FROM weave_reach_delivery_requests r JOIN weave_reach_physical_job_records j ON j.request_id=r.id
      JOIN weave_regional_manager_agents a ON a.regional_manager_user_id=j.regional_manager_id AND a.agent_user_id=$1::uuid AND a.status='active'
      JOIN weave_regional_manager_appointments m ON m.user_id=j.regional_manager_id AND m.status='active'
      JOIN users manager ON manager.id=m.user_id AND manager.is_active
      WHERE r.request_kind='lawful_task' AND r.status='funding_confirmed' AND r.assigned_agent_id IS NULL AND j.posted_at IS NOT NULL
      ORDER BY j.posted_at DESC LIMIT 60`,[user.id]):null
    return ok({requests:rows.rows,market:market?.rows||[]})
  }catch(error){
    console.error('[Weave Reach and Delivery] GET',error)
    return fail('Unable to load Reach and Delivery requests.',503)
  }
}
