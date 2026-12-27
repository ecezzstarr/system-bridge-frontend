import {getPool} from '@/lib/db'
import {reachKobo,reachText,REACH_UUID} from '@/lib/reach-physical-jobs'
type Actor={id:string;role:string}
type Position='mandate'|'forensic'|'lawyer'
type Query={query:(text:string,values?:any[])=>Promise<{rows:any[]}>}
export class OutreachError extends Error{constructor(message:string,public status=400){super(message)}}
function requireThat(condition:unknown,message:string,status=400):asserts condition{if(!condition)throw new OutreachError(message,status)}
const managerActive="EXISTS(SELECT 1 FROM weave_regional_manager_appointments m JOIN users u ON u.id=m.user_id AND u.is_active WHERE m.user_id=j.regional_manager_id AND m.status='active')"
const eligibleAgent=`${managerActive} AND EXISTS(SELECT 1 FROM weave_regional_manager_agents a WHERE a.regional_manager_user_id=j.regional_manager_id AND a.agent_user_id=$1::uuid AND a.status='active') AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=$1::uuid AND l.active AND l.employment_status='active')`
/** Match the existing Lifestyle purchase and approved appointment gates,
 * without runtime schema creation or relaxing access on an unavailable table. */
export async function readStabilityOutreachPositions(actor:Actor,db:Query=getPool()):Promise<Position[]>{
 if(!['agent','bridger'].includes(actor.role))return []
 const result=await db.query(`SELECT g.department FROM users u
  JOIN bridger_agentic_purchases p ON p.user_id=u.id
  JOIN weave_guidance_staff_applications g ON g.user_id=u.id AND g.source_role=u.role AND g.status='approved'
  WHERE u.id=$1::uuid AND u.role=$2 AND u.is_active AND g.department IN ('mandate','forensic','lawyer')`,[actor.id,actor.role])
 return result.rows.map(r=>r.department)
}
export async function readStabilityOutreach(actor:Actor,positions:Position[]){
 const pool=getPool()
 const permitted=actor.role==='admin'||actor.role==='agent'||positions.includes('mandate')||positions.includes('forensic')
 if(!permitted)throw new OutreachError('Stability or appointed Administrations access required.',403)
 const authority=actor.role==='admin'||positions.includes('mandate')||positions.includes('forensic')
 // Unclaimed Agents see only the business and visit conditions. Exact addresses,
 // evidence, private handoffs and financial references are restricted to owners.
 const rows=await pool.query(`SELECT j.id,j.company_name,j.service_area,j.assignment,j.reward_ngn,j.transport_ngn,j.status,j.agent_id,j.created_at,j.updated_at,
 CASE WHEN $2::boolean OR j.agent_id=$1::uuid THEN j.public_address END AS public_address,
 CASE WHEN $2::boolean OR j.agent_id=$1::uuid THEN j.evidence_reference END AS evidence_reference,
 CASE WHEN $2::boolean OR j.agent_id=$1::uuid THEN j.interaction_summary END AS interaction_summary,
 CASE WHEN $2::boolean OR j.agent_id=$1::uuid THEN j.interaction_seconds END AS interaction_seconds,
 CASE WHEN $2::boolean OR j.agent_id=$1::uuid THEN j.return_note END AS return_note,
 CASE WHEN $2::boolean THEN j.funding_reference END AS funding_reference,
 CASE WHEN $2::boolean THEN j.payout_reference END AS payout_reference,
 j.verified_at,j.paid_at,($3::boolean AND j.status='available' AND ${eligibleAgent}) AS can_claim
 FROM weave_stability_outreach_jobs j WHERE $2::boolean OR
 ($3::boolean AND (j.agent_id=$1::uuid OR (j.status='available' AND ${eligibleAgent})))
 ORDER BY j.updated_at DESC LIMIT 150`,[actor.id,authority,actor.role==='agent'])
 const managers=actor.role==='admin'?await pool.query(`SELECT DISTINCT u.id,u.name FROM users u JOIN weave_regional_manager_appointments a ON a.user_id=u.id AND a.status='active' WHERE u.is_active ORDER BY u.name LIMIT 300`):{rows:[]}
 return {jobs:rows.rows,managers:managers.rows,positions}
}
type Check=(value:unknown,message:string,status?:number)=>asserts value
const check:Check=requireThat
export function normalizeStabilityOutreachDraft(body:Record<string,unknown>){
 const companyName=reachText(body.companyName,2,160),serviceArea=reachText(body.serviceArea,2,120),publicAddress=reachText(body.publicAddress,3,300),assignment=reachText(body.assignment,12,700)
 const reward=reachKobo(body.rewardNgn),transport=reachKobo(body.transportNgn),managerId=String(body.managerId||'')
 check(companyName&&serviceArea&&publicAddress&&assignment&&reward&&transport!==null&&REACH_UUID.test(managerId),'Enter a business, public visit location, assignment, region and positive reward.')
 return {companyName,serviceArea,publicAddress,assignment,rewardNgn:reward/100,transportNgn:transport/100,managerId}
}
export async function mutateStabilityOutreach(actor:Actor,positions:Position[],body:Record<string,unknown>){
 const pool=getPool(),action=String(body.action||'')
 requireThat(actor.role==='admin'||actor.role==='agent'||positions.includes('mandate')||positions.includes('forensic'),'Stability or appointed Administrations access required.',403)
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  const active=await db.query('SELECT id FROM users WHERE id=$1::uuid AND role=$2 AND is_active',[actor.id,actor.role])
  check(active.rows.length,'Your current position is not active.',403)
  // Recheck authorization in the transaction on the actual appointed records.
  if(['fund','verify','return','settle'].includes(action))positions=await readStabilityOutreachPositions(actor,db)
  let job:any
  if(action==='create'){
   check(actor.role==='admin','Only Administrations prepares company prospect visits.',403)
   const draft=normalizeStabilityOutreachDraft(body)
   const key=typeof body.draftKey==='string'&&/^[0-9a-f]{64}$/.test(body.draftKey)?body.draftKey:null
   const inserted=await db.query(`INSERT INTO weave_stability_outreach_jobs(company_name,service_area,public_address,assignment,reward_ngn,transport_ngn,regional_manager_id,published_by,draft_key)
    SELECT $2,$3,$4,$5,$6,$7,u.id,$1::uuid,$9 FROM users u JOIN weave_regional_manager_appointments a ON a.user_id=u.id AND a.status='active' WHERE u.id=$8::uuid AND u.is_active LIMIT 1 ON CONFLICT(draft_key) DO NOTHING RETURNING *`,[actor.id,draft.companyName,draft.serviceArea,draft.publicAddress,draft.assignment,draft.rewardNgn,draft.transportNgn,draft.managerId,key])
   if(!inserted.rows.length&&key){const existing=await db.query('SELECT id,status FROM weave_stability_outreach_jobs WHERE draft_key=$1 AND published_by=$2::uuid',[key,actor.id]);if(existing.rows.length){await db.query('COMMIT');return {id:existing.rows[0].id,status:existing.rows[0].status,replayed:true}}}
   check(inserted.rows.length===1,'Regional Manager is not active or draft already exists.',409);job=inserted.rows[0]
  }else{
   const id=String(body.jobId||'');check(REACH_UUID.test(id),'Choose a job.')
   const locked=await db.query('SELECT * FROM weave_stability_outreach_jobs WHERE id=$1::uuid FOR UPDATE',[id])
   check(locked.rows.length===1,'Job unavailable.',404);job=locked.rows[0]
   let changed
   switch(action){
    case 'fund': {
     check(positions.includes('forensic')&&job.published_by!==actor.id,'Independent Forensics funding verification required.',403)
     const ref=reachText(body.fundingReference,6,160),amount=reachKobo(body.amountNgn)
     check(ref&&amount!==null&&amount===((reachKobo(job.reward_ngn)??-1)+(reachKobo(job.transport_ngn)??-1)),'Verify the full reward and transport provision.')
     changed=await db.query(`UPDATE weave_stability_outreach_jobs j SET status='available',funding_reference=$3,funded_by=$1::uuid,funded_at=now(),updated_at=now()
      WHERE id=$2::uuid AND status='draft' AND ${managerActive} RETURNING *`,[actor.id,id,ref]);break
    }
    case 'claim':{
     check(actor.role==='agent','Only eligible Stability Agents claim visits.',403)
     changed=await db.query(`UPDATE weave_stability_outreach_jobs j SET status='claimed',agent_id=$1::uuid,claimed_at=now(),updated_at=now()
      WHERE id=$2::uuid AND status='available' AND ${eligibleAgent} RETURNING *`,[actor.id,id]);break
    }
    case 'submit':{
     check(actor.role==='agent'&&job.agent_id===actor.id,'Only the assigned Agent submits the visit.',403)
     const seconds=Number(body.interactionSeconds),ref=reachText(body.evidenceReference,6,160),summary=reachText(body.interactionSummary,20,1000)
     check(Number.isInteger(seconds)&&seconds>=300&&seconds<=86400&&ref&&summary&&body.followupAllowed===true,'Record at least five minutes of willing interaction, evidence and permission for Mandate follow-up.')
     changed=await db.query(`UPDATE weave_stability_outreach_jobs SET status='review',evidence_reference=$3,interaction_summary=$4,interaction_seconds=$5,followup_allowed=true,submitted_at=now(),return_note=NULL,updated_at=now()
      WHERE id=$2::uuid AND agent_id=$1::uuid AND status='claimed' RETURNING *`,[actor.id,id,ref,summary,seconds]);break
    }
    case 'verify':case 'return':{
     check(positions.includes('mandate')&&actor.id!==job.agent_id,'Independent appointed Mandate review required.',403)
     const note=reachText(body.reviewNote,10,400)
     check(note&&body.evidenceReference===job.evidence_reference,'Review the exact evidence reference and record the review.')
     if(action==='verify'){
      check(body.connectionConfirmed===true,'Confirm the willing conversation and accepted handoff independently.')
      changed=await db.query(`UPDATE weave_stability_outreach_jobs SET status='verified',mandate_id=$1::uuid,mandate_note=$3,verified_at=now(),updated_at=now() WHERE id=$2::uuid AND status='review' RETURNING *`,[actor.id,id,note])
     }else changed=await db.query(`UPDATE weave_stability_outreach_jobs SET status='claimed',return_note=$3,evidence_reference=NULL,interaction_summary=NULL,interaction_seconds=NULL,followup_allowed=NULL,submitted_at=NULL,updated_at=now() WHERE id=$2::uuid AND status='review' AND agent_id<>$1::uuid RETURNING *`,[actor.id,id,note])
     break
    }
    case 'settle':{
     check(positions.includes('forensic')&&actor.id!==job.agent_id&&actor.id!==job.mandate_id,'Independent Forensics payout verification required.',403)
     const ref=reachText(body.payoutReference,6,160),amount=reachKobo(body.amountNgn)
     check(ref&&amount!==null&&amount===((reachKobo(job.reward_ngn)??-1)+(reachKobo(job.transport_ngn)??-1)),'Record the actual full paid reward and transport amount.')
     check(ref.toLowerCase()!==String(job.funding_reference||'').toLowerCase(),'Use the actual payout reference, not the budget reservation.')
     changed=await db.query(`UPDATE weave_stability_outreach_jobs SET status='paid',payout_reference=$3,paid_by=$1::uuid,paid_at=now(),updated_at=now()
      WHERE id=$2::uuid AND status='verified' AND verified_at IS NOT NULL RETURNING *`,[actor.id,id,ref]);break
    }
    case 'cancel_draft':{
     check(actor.role==='admin','Only Administrations cancels an unfunded draft.',403)
     changed=await db.query(`UPDATE weave_stability_outreach_jobs SET status='cancelled',updated_at=now() WHERE id=$2::uuid AND status='draft' AND published_by=$1::uuid RETURNING *`,[actor.id,id]);break
    }
    default:throw new OutreachError('Unsupported outreach action.')
   }
   check(changed?.rows.length===1,'This job is unavailable or has already moved.',409);job=changed.rows[0]
  }
  await db.query('INSERT INTO weave_stability_outreach_events(job_id,actor_id,action,resulting_status) VALUES ($1,$2,$3,$4)',[job.id,actor.id,action,job.status])
  // Record notices in the same transaction; no private evidence or prospect data in the bell.
  await db.query(`INSERT INTO notifications(user_id,type,title,content,from_user_id,from_user_name,link)
   SELECT DISTINCT u.id,'stability_outreach','Stability business visit',$3,$1::uuid,'WEAVE','/weave/stability-outreach'
   FROM users u WHERE u.is_active AND u.id<>$1::uuid AND (u.role='admin' OR u.id=$2::uuid OR u.id=$4::uuid OR
    ($5::boolean AND u.role='agent' AND EXISTS(SELECT 1 FROM weave_regional_manager_agents a WHERE a.agent_user_id=u.id AND a.regional_manager_user_id=$4::uuid AND a.status='active') AND NOT EXISTS(SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active AND l.employment_status='active')) OR
    EXISTS(SELECT 1 FROM weave_guidance_staff_applications g WHERE g.user_id=u.id AND g.source_role=u.role AND g.status='approved' AND g.department=$6))`,
   [actor.id,job.agent_id,'Company visit '+String(job.id).slice(0,8)+' · '+job.status,job.regional_manager_id,job.status==='available',job.status==='draft'||job.status==='verified'?'forensic':job.status==='review'?'mandate':''])
  await db.query('COMMIT');return {id:job.id,status:job.status}
 }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}finally{db.release()}
}
