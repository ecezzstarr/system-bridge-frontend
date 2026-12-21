import { getPool } from '@/lib/db'
import { notifyAdministrators, notifyUser } from '@/lib/deposit-notifications'
import type { PoolClient } from 'pg'
import { getTrxPaymentNgnRate } from '@/lib/trx-payment'
import { creditBridgerForConnection } from '@/lib/hope-bridging-credit'
import { getGuidanceStaffDepartments } from '@/lib/weave-guidance-departments'
import { ensureRegionalManagerCommissionSchema } from '@/lib/regional-manager-commission'
import { ensureHopeBridgingSchema } from '@/lib/hope-bridging-schema'
import { CARRIER_POSITIONS, STAGE_OWNER, STAGE_NEXT, validBridgingPrice, publicProfile, candidateNumber, NUMBER_BRIDGING_REWARD_NGN,
  normalizeBuyerContact, eligibleCaseClaim, connectionPaymentState, canForensicCredit, evidenceImageType, type CarrierPosition } from '@/lib/hope-bridging-policy'

type Actor = {id:string;role:string}
type Job = Record<string,any>
export class BridgingError extends Error {
  constructor(message:string, public status=400) { super(message) }
}
function requireThat(condition:unknown, message:string, status=409): asserts condition {
  if (!condition) throw new BridgingError(message,status)
}
function field(value:unknown, max:number, label:string, min=1) {
  requireThat(typeof value === 'string' && value.trim().length >= min && value.trim().length <= max,
    `${label} must contain ${min}–${max} characters.`,400)
  return value.trim()
}
function isUUID(value:unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
export async function getCarrierBridgingPositions(actor:Actor):Promise<CarrierPosition[]> {
  if (actor.role !== 'bridger') return []
  const departments = await getGuidanceStaffDepartments(actor)
  const positions: CarrierPosition[] = []
  if (departments.includes('mandate')) {
    await ensureRegionalManagerCommissionSchema()
    const { rows } = await getPool().query(
      "SELECT 1 FROM weave_regional_manager_appointments WHERE user_id=$1 AND source_role='bridger' AND status='active'",[actor.id])
    if (rows.length) positions.push('mandate')
  }
  if (departments.includes('lawyer')) positions.push('attorney')
  if (departments.includes('forensic')) positions.push('forensic')
  return positions
}

// Review is the first Carrier operation: an independent Mandate claims the
// unconfirmed connection, then directly interacts before authorizing a reward.
function casePosition(job:Job):CarrierPosition {
  return job.stage==='review'?'mandate':job.stage as CarrierPosition
}
export async function listBridging(actor:Actor, scope:string, options:{query?:string;page?:number;filter?:string}={}) {
  await ensureHopeBridgingSchema()
  const admin = actor.role === 'admin'
  const positions = scope === 'carrier' && !admin ? await getCarrierBridgingPositions(actor) : []
  const evidence = "EXISTS(SELECT 1 FROM hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id) AS has_evidence"
  const due = "j.verified_at IS NOT NULL AND j.mandate_confirmed_at IS NOT NULL AND j.mandate_confirmed_by IS NOT NULL AND j.paid_at IS NULL AND EXISTS (SELECT 1 FROM hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id)"
  const page = Math.max(0,Math.min(100000,Math.floor(Number(options.page)||0)))
  const query=String(options.query||'').trim().slice(0,160)
  const filter=String(options.filter||'all')
  const {rows} = await getPool().query(
    scope === 'hope' ? `SELECT j.*, ${evidence} FROM hope_bridging_jobs j
      WHERE ((j.stage='available' AND j.source_kind='profile') OR j.bridger_id=$1)
        AND ($2='' OR concat_ws(' ',j.platform,j.username,j.occupation,j.profile_url,j.id::text) ILIKE '%'||$2||'%')
        AND ($3='all' OR ($3='mine' AND j.bridger_id=$1) OR ($3='due' AND j.bridger_id=$1 AND ${due}) OR j.stage=$3)
      ORDER BY CASE WHEN j.bridger_id=$1 AND j.stage NOT IN ('closed','confirmed') THEN 0 ELSE 1 END,j.updated_at DESC,j.id
      LIMIT 51 OFFSET $4`
    : admin ? `SELECT j.*, ${evidence}, (SELECT COALESCE(u.name,u.username) FROM users u WHERE u.id=j.bridger_id) AS worker_name FROM hope_bridging_jobs j
      WHERE ($1::boolean=false OR j.stage='review' OR j.verified_at IS NOT NULL) ORDER BY
      CASE WHEN ${due} THEN 0 WHEN j.stage='review' THEN 1 ELSE 2 END,j.updated_at DESC LIMIT 300`
    : `SELECT j.*, ${evidence} FROM hope_bridging_jobs j WHERE (
      (j.stage IN ('review','mandate') AND 'mandate'=ANY($2::text[]) AND (j.mandate_id IS NULL OR j.mandate_id=$1)
        AND j.bridger_id IS DISTINCT FROM $1)
      OR (j.stage='attorney' AND 'attorney'=ANY($2::text[]) AND (j.attorney_id IS NULL OR j.attorney_id=$1))
      OR (j.stage='forensic' AND 'forensic'=ANY($2::text[]) AND (j.forensic_id IS NULL OR j.forensic_id=$1)
          AND j.mandate_id IS DISTINCT FROM $1 AND j.attorney_id IS DISTINCT FROM $1)
      OR ('forensic'=ANY($2::text[]) AND ((${due} AND j.bridger_id IS DISTINCT FROM $1 AND j.mandate_confirmed_by IS DISTINCT FROM $1) OR j.paid_by=$1))
      OR (j.mandate_id=$1 AND 'mandate'=ANY($2::text[]))
      OR (j.attorney_id=$1 AND 'attorney'=ANY($2::text[]))
      OR (j.forensic_id=$1 AND 'forensic'=ANY($2::text[])))
      ORDER BY CASE WHEN ${due} THEN 0 ELSE 1 END,j.updated_at DESC LIMIT 200`,
    scope === 'hope' ? [actor.id,query,filter,page*50] : admin ? [scope==='carrier'] : [actor.id,positions])
  return { positions, hasMore:scope==='hope'&&rows.length>50, jobs: rows.slice(0,scope==='hope'?50:rows.length).map(job => {
    const stage = casePosition(job)
    const ownsBridge = job.bridger_id === actor.id
    const ownsStage = scope === 'carrier' && CARRIER_POSITIONS.some(p => positions.includes(p) && job[STAGE_OWNER[p]] === actor.id)
    const mine = CARRIER_POSITIONS.includes(stage) && positions.includes(stage) && job[STAGE_OWNER[stage]] === actor.id
    const canCredit=scope==='carrier'&&canForensicCredit(actor.id,positions,job)
    const creditViewer=canCredit || (scope==='carrier'&&positions.includes('forensic')&&job.paid_by===actor.id)
    const canReadEvidence=Boolean(job.has_evidence)&&(admin||ownsBridge||(positions.includes('mandate')&&job.mandate_id===actor.id)||creditViewer)
    return {
      id:job.id, platform:job.platform, username:job.username, profileUrl:job.profile_url,
      occupation:job.occupation, priceNgn:job.price_ngn, sourceKind:job.source_kind||'profile', stage:job.stage,
      paymentState:connectionPaymentState(job), ownsBridge, ownsStage, canReadEvidence, canCredit,
      mandateConfirmed:Boolean(job.mandate_confirmed_at&&job.mandate_confirmed_by),
      hasEvidence:Boolean(job.has_evidence),
      canClaimCase: scope === 'carrier' && CARRIER_POSITIONS.includes(stage) &&
        (job.stage!=='review'||job.has_evidence) && (job.stage!=='mandate'||job.mandate_confirmed_at) && eligibleCaseClaim(stage,actor.id,positions,job),
      canConfirmConnection: job.stage==='review' && mine && Boolean(job.has_evidence),
      canCompleteCase:mine&&job.stage!=='review'&&Boolean(job.mandate_confirmed_at),
      stageAssigned:CARRIER_POSITIONS.includes(stage) && !!job[STAGE_OWNER[stage]],
      workerId:admin||creditViewer ? job.bridger_id : undefined,
      workerName:admin ? job.worker_name : undefined,
      mandateConfirmedBy:admin||creditViewer?job.mandate_confirmed_by:undefined,
      creditedBy:admin||creditViewer?job.paid_by:undefined,
      connectionNote:admin || ownsBridge || ownsStage || creditViewer ? job.connection_note : undefined,
      reviewNote:admin || ownsBridge || ownsStage ? job.review_note : undefined,
      mandateConfirmationNote:admin||ownsBridge||ownsStage||creditViewer?job.mandate_confirmation_note:undefined,
      mandateNote:admin || ownsStage ? job.mandate_note : undefined,
      attorneyNote:admin || ownsStage ? job.attorney_note : undefined,
      buyerContact:admin || ownsStage ? job.buyer_contact : undefined,
      paymentReference:admin || ownsBridge || creditViewer ? job.payment_reference : undefined,
      creditedAmount:admin||ownsBridge||creditViewer?job.credited_amount:undefined,
      creditRate:admin||ownsBridge||creditViewer?job.credit_rate_ngn:undefined,
      fileNumber:admin || ownsStage ? job.file_number : undefined,
      purchaseReference:admin || ownsStage ? job.purchase_reference : undefined,
      updatedAt:job.updated_at,
    }
  })}
}

export async function getBridgingScreenshot(actor:Actor,id:string) {
  requireThat(isUUID(id),'Invalid bridging job.',400)
  requireThat(['admin','bridger'].includes(actor.role),'Evidence access denied.',403)
  await ensureHopeBridgingSchema()
  const positions=await getCarrierBridgingPositions(actor)
  // Check all access predicates in the query before reading the binary.
  const {rows}=await getPool().query(`SELECT e.content_type,e.image_bytes FROM hope_bridging_evidence e
    JOIN hope_bridging_jobs j ON j.id=e.job_id AND e.submitted_by=j.bridger_id
    WHERE j.id=$1 AND ($2='admin' OR j.bridger_id=$3 OR
      ('mandate'=ANY($4::text[]) AND j.mandate_id=$3) OR
      ('forensic'=ANY($4::text[]) AND ((j.mandate_confirmed_at IS NOT NULL AND j.mandate_confirmed_by IS NOT NULL AND
        j.paid_at IS NULL AND j.bridger_id IS DISTINCT FROM $3 AND j.mandate_confirmed_by IS DISTINCT FROM $3)
        OR j.paid_by=$3)))`,[id,actor.role,actor.id,positions])
  requireThat(rows.length===1,'Connection screenshot not available to this position.',404)
  return {contentType:String(rows[0].content_type),bytes:rows[0].image_bytes as Buffer}
}

async function verifiedPurchase(client:PoolClient, job:Job, reference:string, source:string) {
  // Only examine the existing paid purchase, never create a purchase, issue a
  // file number, approve funds or change the established commission router.
  const query = source === 'direct'
    ? `SELECT file_number,payment_reference AS ref,buyer_phone AS phone,buyer_email AS email
         FROM file_folder_purchases WHERE lower(payment_reference)=lower($1)
         AND status='confirmed' AND bridger_id=$2 AND confirmed_at >= $3
         AND file_number IS NOT NULL AND amount_trx>0 FOR SHARE`
    : `SELECT file_number,tx_hash AS ref,prospect_phone AS phone,NULL::text AS email
         FROM bridge_deposits WHERE lower(tx_hash)=lower($1) AND status='approved'
         AND bridger_id=$2 AND verified_at >= $3 AND file_number IS NOT NULL AND tier_trx>0 FOR SHARE`
  const {rows} = await client.query(query,[reference,job.mandate_id,job.verified_at])
  requireThat(rows.length === 1, 'No unique verified purchase attributed to this Mandate was found.')
  const purchase = rows[0]
  requireThat([normalizeBuyerContact(purchase.phone), normalizeBuyerContact(purchase.email)]
    .filter(Boolean).includes(job.buyer_contact), 'The verified buyer contact does not match the Attorney handoff.')
  const folder = await client.query('SELECT 1 FROM client_file_folders WHERE file_number=$1',[purchase.file_number])
  requireThat(folder.rows.length === 1, 'The issued File Folder has not been provisioned yet.')
  return purchase
}


export function normalizeBridgingPublication(body:Record<string,unknown>){
  const platform = field(body.platform,60,'Platform').toLowerCase()
  const username = field(body.username,160,'Username').replace(/^@/,'').trim().toLowerCase()
  requireThat(username && !/\s/.test(username),'Enter a public account handle or website identifier.',400)
  const url = publicProfile(body.profileUrl)
  requireThat(url,'Enter a public HTTPS profile link.',400)
  const occupation = field(body.occupation,180,'Occupation')
  requireThat(validBridgingPrice(body.priceNgn),'Enter a whole-naira reward between ₦300 and ₦10,000.',400)
  return {platform,username,profileUrl:url,occupation,priceNgn:body.priceNgn as number}
}
export async function mutateBridging(actor:Actor, body:Record<string,unknown>, screenshot?:Uint8Array) {
  await ensureHopeBridgingSchema()
  const admin = actor.role === 'admin'
  requireThat(admin || actor.role === 'bridger','Hope or Administrations access required.',403)
  const action = body.action
  const positioned=['claim_case','complete_case','confirm_connection','return_connection','credit_bridging'].includes(String(action))
  const positions=positioned?await getCarrierBridgingPositions(actor):[]
  if(action==='credit_bridging') requireThat(positions.includes('forensic'),'Only approved Forensics may credit Bridging rewards.',403)
  // Resolve the matching existing wallet conversion before taking row locks.
  const quote=action==='credit_bridging'?await getTrxPaymentNgnRate():null
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    // Install-before-cutover and old-package rollback are safe. The trigger
    // ignores old writers; a new writer without the migration keeps the old
    // notifications rather than suppressing them or interrupting work.
    const alertMode=await client.query(`SELECT CASE WHEN EXISTS(
      SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.hope_bridging_events')
        AND tgname='weave_hope_work_event_alert' AND NOT tgisinternal AND tgenabled IN ('O','A')
    ) THEN set_config('weave.hope_work_alerts','v1',true) END AS version`)
    const transactionAlerts=alertMode.rows[0]?.version==='v1'

    const active = await client.query('SELECT id FROM users WHERE id=$1 AND role=$2 AND is_active=true FOR SHARE',[actor.id,actor.role])
    requireThat(active.rows.length,'Your current position is not active.',403)
    if (action === 'publish') {
      requireThat(admin,'Administrations publishes bridging jobs.',403)
      const {platform,username,profileUrl,occupation,priceNgn}=normalizeBridgingPublication(body)
      const {rows} = await client.query(`INSERT INTO hope_bridging_jobs
        (platform,username,profile_url,occupation,price_ngn,published_by)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [platform,username,profileUrl,occupation,priceNgn,actor.id])
      await client.query(`INSERT INTO hope_bridging_events(job_id,actor_id,action,to_stage)
        VALUES ($1,$2,'publish','available')`,[rows[0].id,actor.id])
      await client.query('COMMIT')
      return {id:rows[0].id}
    }
    if(action==='start_number_job'){
      requireThat(actor.role==='bridger','Only Bridgers may start an assigned number job.',403)
      requireThat(isUUID(body.outreachId),'Choose an assigned candidate from My Prospects.',400)
      const {rows:contacts}=await client.query(`SELECT o.id,o.status,c.phone,c.whatsapp_number
        FROM market_prospect_outreach o JOIN market_prospect_contacts c ON c.id=o.contact_id
        WHERE o.id=$1 AND o.bridger_id=$2 FOR SHARE OF o,c`,[body.outreachId,actor.id])
      const contact=contacts[0]
      requireThat(contact,'This candidate is not assigned to you.',403)
      const existing=await client.query('SELECT id,stage FROM hope_bridging_jobs WHERE source_outreach_id=$1 AND bridger_id=$2',[contact.id,actor.id])
      if(existing.rows.length){await client.query('COMMIT');return {id:existing.rows[0].id,stage:existing.rows[0].stage,existing:true}}
      requireThat(['pending','sent','responded','opened'].includes(contact.status),'This candidate cannot start a new Bridging job.')
      const number=candidateNumber(contact.whatsapp_number)||candidateNumber(contact.phone)
      requireThat(number,'This candidate does not have a validly formatted international contact number.',400)
      // Serialize retries and duplicate number claims across historical candidate rows.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['hope-number:'+number])
      const retry=await client.query('SELECT id,stage FROM hope_bridging_jobs WHERE source_outreach_id=$1 AND bridger_id=$2',[contact.id,actor.id])
      if(retry.rows.length){await client.query('COMMIT');return {id:retry.rows[0].id,stage:retry.rows[0].stage,existing:true}}
      const {rows}=await client.query(`INSERT INTO hope_bridging_jobs
        (platform,username,profile_url,occupation,price_ngn,published_by,bridger_id,stage,source_kind,source_outreach_id)
        VALUES ('whatsapp',$1,$2,'Unverified contact · occupation not established',$3,$4,$4,'bridging','number',$5) RETURNING id`,
        [number,'https://wa.me/'+number,NUMBER_BRIDGING_REWARD_NGN,actor.id,contact.id])
      await client.query(`INSERT INTO hope_bridging_events(job_id,actor_id,action,to_stage)
        VALUES ($1,$2,'start_number_job','bridging')`,[rows[0].id,actor.id])
      await client.query('COMMIT')
      return {id:rows[0].id,stage:'bridging'}
    }
    requireThat(isUUID(body.id),'Invalid bridging job.',400)
    const {rows} = await client.query(`SELECT j.*, EXISTS(SELECT 1 FROM hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id) AS has_evidence
      FROM hope_bridging_jobs j WHERE j.id=$1 FOR UPDATE OF j`,[body.id])
    const job = rows[0]
    requireThat(job,'Bridging job not found.',404)
    if (positioned) {
      const stage = action==='credit_bridging'?'forensic':casePosition(job)
      requireThat(CARRIER_POSITIONS.includes(stage) && positions.includes(stage),'An active Carrier appointment is required.',403)
      const approved = await client.query(`SELECT 1 FROM weave_guidance_staff_applications
        WHERE user_id=$1 AND source_role='bridger' AND department=$2 AND status='approved' FOR SHARE`,
        [actor.id,stage==='attorney'?'lawyer':stage])
      requireThat(approved.rows.length,'Carrier appointment is no longer approved.',403)
      if(stage==='mandate') {
        const rm=await client.query(`SELECT 1 FROM weave_regional_manager_appointments
          WHERE user_id=$1 AND source_role='bridger' AND status='active' FOR SHARE`,[actor.id])
        requireThat(rm.rows.length,'Active Regional Manager appointment required.',403)
      }
    }
    let next = job.stage
    let note: string | null = null
    const update = async (set:string, values:unknown[]=[]) => {
      // SET expressions are fixed internal strings; only values are user-provided.
      await client.query(`UPDATE hope_bridging_jobs SET ${set},updated_at=now() WHERE id=$1`,[job.id,...values])
    }
    const ownBridge = actor.role === 'bridger' && job.bridger_id === actor.id
    switch (action) {
      case 'claim':
        requireThat(actor.role === 'bridger','Only Bridgers pick up bridging jobs.',403)
        requireThat(job.stage === 'available','This job is no longer available.')
        next='bridging'
        await update("stage='bridging',bridger_id=$2",[actor.id])
        break
      case 'release':
        requireThat(ownBridge || admin,'Only the assigned Bridger or Administrations may release.',403)
        requireThat(job.stage === 'bridging','Only an unfinished bridging job can be released.')
        if(job.source_kind==='number'){
          next='closed';await update("stage='closed'")
        }else{
          next='available';await update("stage='available',bridger_id=NULL,connection_note=NULL,connected_at=NULL")
        }
        break
      case 'submit': {
        requireThat(ownBridge,'Only the assigned Bridger may submit.',403)
        requireThat(job.stage === 'bridging','Job is not in progress.')
        if(job.source_kind==='number'){
          const contact=await client.query("SELECT 1 FROM market_prospect_outreach WHERE id=$1 AND bridger_id=$2 AND status<>'invalid_number' FOR SHARE",[job.source_outreach_id,actor.id])
          requireThat(contact.rows.length,'This number is no longer an eligible assigned outreach candidate.')
        }
        requireThat(body.willingConnection === true,'Confirm that the prospect agreed to further company contact.',400)
        const mime=screenshot&&evidenceImageType(screenshot)
        requireThat(mime && screenshot,'Upload a valid PNG, JPEG or WebP connection screenshot (up to 3 MB).',400)
        note=field(body.note,2000,'Connection evidence and agreed handoff channel',20)
        next='review'
        await client.query(`INSERT INTO hope_bridging_evidence(job_id,submitted_by,content_type,image_bytes)
          VALUES($1,$2,$3,$4) ON CONFLICT(job_id) DO UPDATE SET submitted_by=EXCLUDED.submitted_by,
          content_type=EXCLUDED.content_type,image_bytes=EXCLUDED.image_bytes,submitted_at=now()`,
          [job.id,actor.id,mime,Buffer.from(screenshot)])
        await update("stage='review',connection_note=$2,connected_at=now()",[note])
        break
      }
      case 'confirm_connection':
        requireThat(job.stage==='review' && job.mandate_id===actor.id && job.bridger_id!==actor.id,
          'Only the assigned independent Mandate may confirm this connection.',403)
        requireThat(job.has_evidence && job.connected_at && !job.mandate_confirmed_at,'A new connection screenshot is required.')
        if(job.source_kind==='number'){
          const contact=await client.query("SELECT 1 FROM market_prospect_outreach WHERE id=$1 AND bridger_id=$2 AND status<>'invalid_number' FOR SHARE",[job.source_outreach_id,job.bridger_id])
          requireThat(contact.rows.length,'The assigned contact is no longer eligible for confirmation.')
        }
        requireThat(body.interactionConfirmed===true,'Confirm you actually interacted with this prospect and verified the connection.',400)
        note=field(body.note,2000,'Mandate interaction outcome',20)
        next='mandate'
        await update("stage='mandate',verified_at=now(),verified_by=$2,mandate_confirmed_at=now(),mandate_confirmed_by=$2,mandate_confirmation_note=$3",[actor.id,note])
        break
      case 'return':
      case 'return_connection':
        requireThat(admin && action==='return' || action==='return_connection' && job.mandate_id===actor.id && job.bridger_id!==actor.id,
          'Only Administrations or the appointed Mandate may return unconfirmed evidence.',403)
        requireThat(['review','mandate'].includes(job.stage)&&!job.mandate_confirmed_at&&!job.paid_at,'Only unconfirmed connections may be returned.')
        note=field(body.note,2000,'Reason for return',10)
        next='bridging'
        await client.query('DELETE FROM hope_bridging_evidence WHERE job_id=$1',[job.id])
        await update("stage='bridging',connection_note=NULL,connected_at=NULL,review_note=$2,mandate_id=NULL,verified_at=NULL,verified_by=NULL",[note])
        break
      case 'credit_bridging': {
        requireThat(canForensicCredit(actor.id,positions,job),'Credit requires a screenshot, independent Mandate confirmation and an unpaid reward.',403)
        requireThat(body.confirmCredit===true,'Confirm the fixed job reward credit.',400)
        requireThat(quote,'The NGN wallet conversion is currently unavailable.')
        const credit=await creditBridgerForConnection(client,{id:job.id,bridger_id:job.bridger_id,price_ngn:job.price_ngn},actor.id,quote)
        note='Credited '+job.price_ngn+' NGN equivalent: '+credit.amount+' TRX'
        await update('paid_at=now(),paid_by=$2,payment_reference=$3,credited_amount=$4,credit_rate_ngn=$5,credit_rate_source=$6,credit_ledger_id=$7',
          [actor.id,credit.reference,credit.amount,credit.rate,credit.rateSource,credit.ledgerId])
        break
      }
      case 'claim_case': {
        const stage=casePosition(job)
        requireThat(CARRIER_POSITIONS.includes(stage) && positions.includes(stage),'An active appointment for this Carrier position is required.',403)
        requireThat(job.stage!=='review'||job.has_evidence,'A submitted screenshot is required before Mandate can take this case.')
        requireThat(job.stage!=='mandate'||job.mandate_confirmed_at,'Return this incomplete connection for screenshot submission and Mandate confirmation.')
        requireThat(eligibleCaseClaim(stage,actor.id,positions,job),'Case already assigned or independent Forensics required.')
        await update(`${STAGE_OWNER[stage]}=$2`,[actor.id])
        break
      }
      case 'release_case': {
        const stage=casePosition(job)
        requireThat(admin,'Administrations releases unavailable position holders.',403)
        requireThat(CARRIER_POSITIONS.includes(stage) && job[STAGE_OWNER[stage]],'No active position assignment.')
        note=field(body.note,2000,'Release reason',10)
        await update(`${STAGE_OWNER[stage]}=NULL`)
        break
      }
      case 'complete_case': {
        requireThat(job.mandate_confirmed_at&&job.mandate_confirmed_by&&job.has_evidence,'Mandate must confirm the connection before the sale proceeds.')
        const stage=job.stage as CarrierPosition
        requireThat(CARRIER_POSITIONS.includes(stage) && positions.includes(stage) && job[STAGE_OWNER[stage]]===actor.id,
          'Only the active appointed holder of this stage may complete it.',403)
        note=field(body.note,2000,'Handoff or verification note',10)
        next=STAGE_NEXT[stage]
        if (stage==='mandate') {
          await update("stage='attorney',mandate_note=$2",[note])
        } else if (stage==='attorney') {
          const contact=normalizeBuyerContact(body.buyerContact)
          requireThat(contact,'Enter the prospect’s agreed purchase email or international phone.',400)
          await update("stage='forensic',attorney_note=$2,buyer_contact=$3",[note,contact])
        } else {
          const source=body.purchaseSource
          requireThat(source==='direct' || source==='bridge','Choose the existing purchase record type.',400)
          const reference=field(body.purchaseReference,255,'Verified payment reference')
          const purchase=await verifiedPurchase(client,job,reference,source)
          await update("stage='confirmed',file_number=$2,purchase_reference=$3,confirmed_at=now()",
            [purchase.file_number,String(purchase.ref).toLowerCase()])
        }
        break
      }
      case 'close':
        requireThat(admin,'Administrations closes declined or withdrawn cases.',403)
        requireThat(job.stage !== 'closed' && job.stage !== 'confirmed','This case is already final.')
        note=field(body.note,2000,'Closure reason',10)
        next='closed'
        await update("stage='closed'")
        break
      default: throw new BridgingError('Unknown bridging action.')
    }
    await client.query(`INSERT INTO hope_bridging_events(job_id,actor_id,action,from_stage,to_stage,note)
      VALUES ($1,$2,$3,$4,$5,$6)`,[job.id,actor.id,action,job.stage,next,note])
    await client.query('COMMIT')
    // Notification failures cannot roll back a completed job or duplicate payment.
    if(!transactionAlerts)try {
      if(action==='submit') await notifyAdministrators({type:'bridging_review',title:'Bridging screenshot awaiting Mandate',content:'A Bridger submitted connection evidence for direct Mandate interaction.',link:'/admin/bridging'})
      if(action==='confirm_connection') await notifyAdministrators({type:'bridging_review',title:'Bridging reward ready for Forensics',content:'Mandate confirmed the prospect connection. Forensics may now credit the Bridger.',link:'/admin/bridging'})
      if(['confirm_connection','credit_bridging','return','return_connection'].includes(String(action))) {
        await notifyUser(job.bridger_id,{type:'bridging_update',title:action==='confirm_connection'?'Mandate confirmed connection':action==='credit_bridging'?'Bridging reward credited':'Connection returned for review',
          content:action==='confirm_connection'?`Your ₦${job.price_ngn.toLocaleString('en-NG')} reward is ready for Forensics credit, independently of File Folder sale.`:action==='credit_bridging'?'Forensics credited your fixed NGN reward equivalent in your existing wallet. Check your ledger.':'Review the correction reason in Hope.',link:'/weave/market/prospects'})
      }
    } catch(error) { console.error('[Hope bridging notification]',error) }
    return {id:job.id,stage:next}
  } catch (error:any) {
    await client.query('ROLLBACK').catch(()=>{})
    if (error?.code==='23505') throw new BridgingError('This prospect, payment reference or File Folder is already recorded.',409)
    throw error
  } finally { client.release() }
}
