import { getPool } from '@/lib/db'
import { notifyAdministrators, notifyUser } from '@/lib/deposit-notifications'
import type { PoolClient } from 'pg'
import { getGuidanceStaffDepartments } from '@/lib/weave-guidance-departments'
import { ensureRegionalManagerCommissionSchema } from '@/lib/regional-manager-commission'
import { ensureHopeBridgingSchema } from '@/lib/hope-bridging-schema'
import { CARRIER_POSITIONS, STAGE_OWNER, STAGE_NEXT, validBridgingPrice, publicProfile,
  normalizeBuyerContact, eligibleCaseClaim, connectionPaymentState, type CarrierPosition } from '@/lib/hope-bridging-policy'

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

export async function listBridging(actor:Actor, scope:string) {
  await ensureHopeBridgingSchema()
  const admin = actor.role === 'admin'
  const positions = scope === 'carrier' && !admin ? await getCarrierBridgingPositions(actor) : []
  const {rows} = await getPool().query(
    scope === 'hope' ? `SELECT * FROM hope_bridging_jobs
      WHERE stage='available' OR bridger_id=$1 ORDER BY updated_at DESC LIMIT 200`
    : admin ? `SELECT j.*, (SELECT COALESCE(u.name,u.username) FROM users u WHERE u.id=j.bridger_id) AS worker_name FROM hope_bridging_jobs j
      WHERE ($1::boolean=false OR verified_at IS NOT NULL) ORDER BY
      CASE WHEN stage='review' THEN 0 WHEN verified_at IS NOT NULL AND paid_at IS NULL THEN 1 ELSE 2 END,
      updated_at DESC LIMIT 300`
    : `SELECT * FROM hope_bridging_jobs WHERE verified_at IS NOT NULL AND (
      (stage='mandate' AND 'mandate'=ANY($2::text[]) AND (mandate_id IS NULL OR mandate_id=$1))
      OR (stage='attorney' AND 'attorney'=ANY($2::text[]) AND (attorney_id IS NULL OR attorney_id=$1))
      OR (stage='forensic' AND 'forensic'=ANY($2::text[]) AND (forensic_id IS NULL OR forensic_id=$1)
          AND mandate_id IS DISTINCT FROM $1 AND attorney_id IS DISTINCT FROM $1)
      OR (mandate_id=$1 AND 'mandate'=ANY($2::text[]))
      OR (attorney_id=$1 AND 'attorney'=ANY($2::text[]))
      OR (forensic_id=$1 AND 'forensic'=ANY($2::text[])))
      ORDER BY updated_at DESC LIMIT 200`,
    scope === 'hope' ? [actor.id] : admin ? [scope==='carrier'] : [actor.id,positions])
  return { positions, jobs: rows.map(job => {
    const stage = job.stage as CarrierPosition
    const ownsBridge = job.bridger_id === actor.id
    const ownsStage = scope === 'carrier' && CARRIER_POSITIONS.some(p => positions.includes(p) && job[STAGE_OWNER[p]] === actor.id)
    const mine = CARRIER_POSITIONS.includes(stage) && positions.includes(stage) && job[STAGE_OWNER[stage]] === actor.id
    return {
      id:job.id, platform:job.platform, username:job.username, profileUrl:job.profile_url,
      occupation:job.occupation, priceNgn:job.price_ngn, stage:job.stage,
      paymentState:connectionPaymentState(job), ownsBridge, ownsStage,
      canClaimCase: scope === 'carrier' && CARRIER_POSITIONS.includes(stage) && eligibleCaseClaim(stage,actor.id,positions,job),
      canCompleteCase:mine, stageAssigned:CARRIER_POSITIONS.includes(stage) && !!job[STAGE_OWNER[stage]],
      workerId:admin ? job.bridger_id : undefined,
      workerName:admin ? job.worker_name : undefined,
      connectionNote:admin || ownsBridge || ownsStage ? job.connection_note : undefined,
      reviewNote:admin || ownsBridge ? job.review_note : undefined,
      mandateNote:admin || ownsStage ? job.mandate_note : undefined,
      attorneyNote:admin || ownsStage ? job.attorney_note : undefined,
      buyerContact:admin || ownsStage ? job.buyer_contact : undefined,
      paymentReference:admin || ownsBridge ? job.payment_reference : undefined,
      fileNumber:admin || ownsStage ? job.file_number : undefined,
      purchaseReference:admin || ownsStage ? job.purchase_reference : undefined,
      updatedAt:job.updated_at,
    }
  })}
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

export async function mutateBridging(actor:Actor, body:Record<string,unknown>) {
  await ensureHopeBridgingSchema()
  const admin = actor.role === 'admin'
  requireThat(admin || actor.role === 'bridger','Hope or Administrations access required.',403)
  const action = body.action
  const positions = action === 'claim_case' || action === 'complete_case' ? await getCarrierBridgingPositions(actor) : []
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const active = await client.query('SELECT id FROM users WHERE id=$1 AND role=$2 AND is_active=true FOR SHARE',[actor.id,actor.role])
    requireThat(active.rows.length,'Your current position is not active.',403)
    if (action === 'publish') {
      requireThat(admin,'Administrations publishes bridging jobs.',403)
      const platform = field(body.platform,60,'Platform').toLowerCase()
      const username = field(body.username,160,'Username').replace(/^@/,'').trim().toLowerCase()
      requireThat(username && !/\s/.test(username),'Enter a social username.',400)
      const url = publicProfile(body.profileUrl)
      requireThat(url,'Enter a public HTTPS profile link.',400)
      const occupation = field(body.occupation,180,'Occupation')
      requireThat(validBridgingPrice(body.priceNgn),'Choose ₦1,000, ₦5,000 or ₦10,000.',400)
      const {rows} = await client.query(`INSERT INTO hope_bridging_jobs
        (platform,username,profile_url,occupation,price_ngn,published_by)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [platform,username,url,occupation,body.priceNgn,actor.id])
      await client.query(`INSERT INTO hope_bridging_events(job_id,actor_id,action,to_stage)
        VALUES ($1,$2,'publish','available')`,[rows[0].id,actor.id])
      await client.query('COMMIT')
      return {id:rows[0].id}
    }
    requireThat(isUUID(body.id),'Invalid bridging job.',400)
    const {rows} = await client.query('SELECT * FROM hope_bridging_jobs WHERE id=$1 FOR UPDATE',[body.id])
    const job = rows[0]
    requireThat(job,'Bridging job not found.',404)
    if (action === 'claim_case' || action === 'complete_case') {
      const stage = job.stage as CarrierPosition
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
        next='available'
        await update("stage='available',bridger_id=NULL,connection_note=NULL,connected_at=NULL")
        break
      case 'submit':
        requireThat(ownBridge,'Only the assigned Bridger may submit.',403)
        requireThat(job.stage === 'bridging','Job is not in progress.')
        requireThat(body.willingConnection === true,'Confirm that the prospect agreed to further company contact.',400)
        note=field(body.note,2000,'Connection evidence and agreed handoff channel',20)
        next='review'
        await update("stage='review',connection_note=$2,connected_at=now()",[note])
        break
      case 'verify':
        requireThat(admin,'Administrations verifies connection completion.',403)
        requireThat(job.stage === 'review' && job.bridger_id && job.connected_at,'No submitted connection to verify.')
        note=field(body.note,2000,'Verification note',10)
        next='mandate'
        // This is when the NGN obligation is earned, irrespective of sale.
        await update("stage='mandate',verified_at=now(),verified_by=$2,review_note=$3",[actor.id,note])
        break
      case 'return':
        requireThat(admin,'Administrations reviews connection completion.',403)
        requireThat(job.stage === 'review','Only submitted connections may be returned.')
        note=field(body.note,2000,'Reason for return',10)
        next='bridging'
        await update("stage='bridging',connection_note=NULL,connected_at=NULL,review_note=$2",[note])
        break
      case 'record_payment':
        requireThat(admin,'Only Administrations can record company payment.',403)
        requireThat(job.verified_at && !job.paid_at,'Payment is not due or is already recorded.')
        requireThat(body.amountNgn === job.price_ngn && body.paidExternally === true,
          'Confirm an actual NGN transfer for the full earned amount.',400)
        note=field(body.paymentReference,180,'Actual company transfer reference',5).toLowerCase()
        await update('paid_at=now(),paid_by=$2,payment_reference=$3',[actor.id,note])
        break
      case 'claim_case': {
        const stage=job.stage as CarrierPosition
        requireThat(CARRIER_POSITIONS.includes(stage) && positions.includes(stage),'An active appointment for this Carrier position is required.',403)
        requireThat(eligibleCaseClaim(stage,actor.id,positions,job),'Case already assigned or independent Forensics required.')
        await update(`${STAGE_OWNER[stage]}=$2`,[actor.id])
        break
      }
      case 'release_case': {
        const stage=job.stage as CarrierPosition
        requireThat(admin,'Administrations releases unavailable position holders.',403)
        requireThat(CARRIER_POSITIONS.includes(stage) && job[STAGE_OWNER[stage]],'No active position assignment.')
        note=field(body.note,2000,'Release reason',10)
        await update(`${STAGE_OWNER[stage]}=NULL`)
        break
      }
      case 'complete_case': {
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
    try {
      if(action==='submit') await notifyAdministrators({type:'bridging_review',title:'Bridging connection awaiting review',content:'A Bridger submitted a willing prospect connection.',link:'/admin/bridging'})
      if(action==='verify' || action==='record_payment' || action==='return') {
        await notifyUser(job.bridger_id,{type:'bridging_update',title:action==='verify'?'Bridging completed':action==='record_payment'?'Bridging payment recorded':'Connection returned for review',
          content:action==='verify'?`Your connection earned ₦${job.price_ngn.toLocaleString('en-NG')}. Payment is due independently of any File Folder sale.`:action==='record_payment'?'Administrations recorded your NGN transfer. Check the payment reference.':'Review the correction reason in Hope.',link:'/bridger/bridging'})
      }
    } catch(error) { console.error('[Hope bridging notification]',error) }
    return {id:job.id,stage:next}
  } catch (error:any) {
    await client.query('ROLLBACK').catch(()=>{})
    if (error?.code==='23505') throw new BridgingError('This prospect, payment reference or File Folder is already recorded.',409)
    throw error
  } finally { client.release() }
}
