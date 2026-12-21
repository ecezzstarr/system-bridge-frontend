import type {Pool} from 'pg'

export const STABILITY_YIELD_DAYS=14
const operationPattern=/^[0-9a-f]{64}$/
const operationAlias=(column:'j.regional_manager_id'|'id')=>"encode(sha256(convert_to('stability-work-yield:'||"+column+"::text,'UTF8')),'hex')"
export const validYieldOperation=(value:string)=>operationPattern.test(value)

export async function readStabilityWorkYield(db:Pick<Pool,'query'>,operation:string|null){
  // Options contain only opaque identifiers; never send names, contacts, areas or individual records.
  if(operation===null){
    const options=await db.query(`SELECT DISTINCT ${operationAlias('j.regional_manager_id')} AS id
      FROM weave_reach_physical_job_records j
      JOIN weave_reach_delivery_requests r ON r.id=j.request_id AND r.request_kind='lawful_task'
      WHERE j.regional_manager_id IS NOT NULL AND j.posted_at<=NOW()
      ORDER BY id`)
    return {operations:options.rows.map(({id})=>({id,label:'Operation '+id.slice(0,8).toUpperCase()}))}
  }
  const response=await db.query(`
    WITH clock AS (SELECT NOW() AS at, NOW()-($2::int*INTERVAL '1 day') AS cutoff),
    jobs AS (
      SELECT r.status,j.posted_at,j.posted_at>=clock.cutoff AS in_window,
        r.assigned_agent_id IS NOT NULL AS has_assignment,
        r.movement_started_at BETWEEN j.posted_at AND clock.at AS moved,
        r.status='completed' AND j.evidence_verified_at BETWEEN j.posted_at AND clock.at AS verified,
        r.status IN ('funding_confirmed','assigned','in_movement') AS open_work,
        r.agent_compensation_ngn>0 AS has_fee,
        j.agent_paid_at BETWEEN j.posted_at AND clock.at AS fee_paid,
        j.pay_later_accepted_at IS NOT NULL AND j.pay_later_amount>0 AS has_repayment,
        j.settled_at BETWEEN j.posted_at AND clock.at AS repaid,
        EXTRACT(EPOCH FROM (clock.at-j.posted_at))/3600 AS age
      FROM weave_reach_physical_job_records j
      JOIN weave_reach_delivery_requests r ON r.id=j.request_id AND r.request_kind='lawful_task'
      CROSS JOIN clock
      WHERE j.regional_manager_id=(SELECT id FROM users WHERE ${operationAlias('id')}=$1) AND j.posted_at<=clock.at
    )
    SELECT COUNT(*)::int AS operation_total,
      COUNT(*) FILTER (WHERE in_window)::int AS posted,
      COUNT(*) FILTER (WHERE in_window AND has_assignment)::int AS assigned,
      COUNT(*) FILTER (WHERE in_window AND moved)::int AS started,
      COUNT(*) FILTER (WHERE in_window AND verified)::int AS verified,
      COUNT(*) FILTER (WHERE in_window AND open_work AND NOT has_assignment)::int AS waiting_assignment,
      COUNT(*) FILTER (WHERE in_window AND open_work AND has_assignment)::int AS assigned_open,
      COUNT(*) FILTER (WHERE in_window AND status='completed' AND verified IS NOT TRUE)::int AS completion_unknown,
      COUNT(*) FILTER (WHERE in_window AND status IN ('cancelled','declined'))::int AS closed_without_completion,
      COUNT(*) FILTER (WHERE NOT in_window AND open_work)::int AS older_open,
      FLOOR(MAX(age) FILTER (WHERE in_window AND open_work))::int AS oldest_open_hours,
      FLOOR(MAX(age) FILTER (WHERE NOT in_window AND open_work))::int AS oldest_backlog_hours,
      COUNT(*) FILTER (WHERE in_window AND verified AND has_fee)::int AS verified_with_agent_fee,
      COUNT(*) FILTER (WHERE in_window AND verified AND has_fee AND fee_paid)::int AS agent_fee_paid,
      COUNT(*) FILTER (WHERE in_window AND has_repayment)::int AS accepted_repayments,
      COUNT(*) FILTER (WHERE in_window AND has_repayment AND repaid)::int AS client_repaid
    FROM jobs`,[operation,STABILITY_YIELD_DAYS])
  const {operation_total,...counts}=response.rows[0]
  if(!operation_total)return null
  return {days:STABILITY_YIELD_DAYS,counts}
}
