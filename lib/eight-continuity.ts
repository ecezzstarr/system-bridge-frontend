import 'server-only'
import type {PoolClient} from 'pg'
import {EIGHT_CONTINUITY_HANDOFFS,type EightContinuityEvidence,type EightContinuityId} from '@/lib/eight-continuity-policy'

// Only fixed, source-grounded queries from the owning operations. No names,
// transaction references, evidence bytes, sensitive details or monetary sums
// are returned. Time is a review signal, not a promised SLA.
const queues:Record<EightContinuityId,string>={
 'folder-proof':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE created_at < now()-interval '24 hours')::int AS older
   FROM public.file_folder_purchases WHERE status='pending_admin_confirmation'`,
 'hope-credit':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.mandate_confirmed_at < now()-interval '24 hours')::int AS older
   FROM public.hope_bridging_jobs j
   WHERE j.verified_at IS NOT NULL AND j.mandate_confirmed_at IS NOT NULL AND j.mandate_confirmed_by IS NOT NULL
     AND j.paid_at IS NULL AND EXISTS(SELECT 1 FROM public.hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id)`,
 'stability-pay':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.evidence_verified_at < now()-interval '24 hours')::int AS older
   FROM public.weave_reach_physical_job_records j JOIN public.weave_reach_delivery_requests r ON r.id=j.request_id
   WHERE r.status='completed' AND j.evidence_verified_at IS NOT NULL AND r.agent_compensation_ngn>0 AND j.agent_paid_at IS NULL`,
 'hope-review':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.connected_at < now()-interval '24 hours')::int AS older
   FROM public.hope_bridging_jobs j
   WHERE j.stage='review' AND j.connected_at IS NOT NULL AND j.mandate_confirmed_at IS NULL
     AND EXISTS(SELECT 1 FROM public.hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id)`,
 'stability-proof':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.evidence_submitted_at < now()-interval '24 hours')::int AS older
   FROM public.weave_reach_physical_job_records j JOIN public.weave_reach_delivery_requests r ON r.id=j.request_id
   WHERE r.status='in_movement' AND j.evidence_submitted_at IS NOT NULL AND j.evidence_verified_at IS NULL`,
 'outreach-fund':`SELECT count(*)::int AS waiting,count(*) FILTER (WHERE created_at < now()-interval '24 hours')::int AS older FROM weave_stability_outreach_jobs WHERE status='draft'`,
 'outreach-review':`SELECT count(*)::int AS waiting,count(*) FILTER (WHERE submitted_at < now()-interval '24 hours')::int AS older FROM weave_stability_outreach_jobs WHERE status='review' AND submitted_at IS NOT NULL`,
 'outreach-pay':`SELECT count(*)::int AS waiting,count(*) FILTER (WHERE verified_at < now()-interval '24 hours')::int AS older FROM weave_stability_outreach_jobs WHERE status='verified' AND verified_at IS NOT NULL AND paid_at IS NULL`,
 'launch-review':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE submitted_at < now()-interval '24 hours')::int AS older
   FROM public.weave_flame_launch_cases WHERE state IN ('submitted','reviewing')`,
}
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null

/** Caller holds a bounded READ ONLY transaction. Isolate unavailable source
 * queries so one missing table, column or grant does not hide other motions. */
export async function readEightContinuity(db:Pick<PoolClient,'query'>):Promise<EightContinuityEvidence[]>{
 const result:EightContinuityEvidence[]=[]
 await db.query("SET LOCAL statement_timeout = '1500ms'")
 for(const {id} of EIGHT_CONTINUITY_HANDOFFS){
  await db.query('SAVEPOINT eight_continuity_queue')
  try{
   const response=await db.query(queues[id])
   const row=response.rows[0]
   const waiting=count(row?.waiting),older=count(row?.older)
   result.push({id,waiting,older24h:waiting!==null&&older!==null&&older<=waiting?older:null})
  }catch{
   await db.query('ROLLBACK TO SAVEPOINT eight_continuity_queue')
   result.push({id,waiting:null,older24h:null})
  }
  await db.query('RELEASE SAVEPOINT eight_continuity_queue')
 }
 return result
}
export function unknownEightContinuity():EightContinuityEvidence[]{
 return EIGHT_CONTINUITY_HANDOFFS.map(({id})=>({id,waiting:null,older24h:null}))
}
