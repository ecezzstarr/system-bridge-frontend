import 'server-only'
import type {PoolClient} from 'pg'
import {EIGHT_CONTINUITY_HANDOFFS,type EightContinuityEvidence,type EightContinuityId} from '@/lib/eight-continuity-policy'

// Only fixed, source-grounded queries from the owning operations. No names,
// transaction references, evidence bytes, sensitive details or monetary sums
// are returned. Resolve the same runtime search_path as the owning routes;
// a public schema copy is not necessarily the live table on Windows.
// Time is a review signal, not a promised SLA.
const queues:Record<EightContinuityId,string>={
 'folder-proof':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE created_at < now()-interval '24 hours')::int AS older
   FROM file_folder_purchases WHERE status='pending_admin_confirmation'`,
 'hope-credit':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.mandate_confirmed_at < now()-interval '24 hours')::int AS older
   FROM hope_bridging_jobs j
   WHERE j.verified_at IS NOT NULL AND j.mandate_confirmed_at IS NOT NULL AND j.mandate_confirmed_by IS NOT NULL
     AND j.paid_at IS NULL AND EXISTS(SELECT 1 FROM hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id)`,
 'stability-pay':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.evidence_verified_at < now()-interval '24 hours')::int AS older
   FROM weave_reach_physical_job_records j JOIN weave_reach_delivery_requests r ON r.id=j.request_id
   WHERE r.status='completed' AND j.evidence_verified_at IS NOT NULL AND r.agent_compensation_ngn>0 AND j.agent_paid_at IS NULL`,
 'hope-review':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.connected_at < now()-interval '24 hours')::int AS older
   FROM hope_bridging_jobs j
   WHERE j.stage='review' AND j.connected_at IS NOT NULL AND j.mandate_confirmed_at IS NULL
     AND EXISTS(SELECT 1 FROM hope_bridging_evidence e WHERE e.job_id=j.id AND e.submitted_by=j.bridger_id)`,
 'stability-proof':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE j.evidence_submitted_at < now()-interval '24 hours')::int AS older
   FROM weave_reach_physical_job_records j JOIN weave_reach_delivery_requests r ON r.id=j.request_id
   WHERE r.status='in_movement' AND j.evidence_submitted_at IS NOT NULL AND j.evidence_verified_at IS NULL`,
 'launch-review':`SELECT count(*)::int AS waiting,
   count(*) FILTER (WHERE submitted_at < now()-interval '24 hours')::int AS older
   FROM weave_flame_launch_cases WHERE state IN ('submitted','reviewing')`,
}
// Runtime-owned relations resolve through the same configured search_path as
// their operation. Owner-managed financial, Flame usage, work and settlement
// relations were installed in public by the reviewed owner migrations. A
// runtime shadow must never make an owner ledger, role or work queue look empty.
const ownerRelations=new Set(['users','deposits','withdrawal_requests','ledger_entries',
 'weave_flame_usage_purchases','weave_flame_usage_movements','client_customer_door_settlements',
 'hope_bridging_jobs','hope_bridging_evidence','weave_reach_delivery_requests','weave_reach_physical_job_records'])
export async function assertEightEvidenceRelations(db:Pick<PoolClient,'query'>,relations:readonly string[]){
 const {rows:[row]}=await db.query(`SELECT coalesce(bool_and(coalesce(
    c.relkind IN ('r','p') AND NOT c.relrowsecurity AND n.nspname NOT LIKE 'pg_temp_%'
    AND pg_catalog.has_schema_privilege(n.oid,'USAGE')
    AND (NOT $2::boolean OR n.nspname IN ('public','weave_runtime'))
    AND (NOT $2::boolean OR NOT (q.relation=ANY($3::text[]))
      OR c.oid=pg_catalog.to_regclass('public.'||q.relation)),false)),false) AS ready
    FROM unnest($1::text[]) AS q(relation)
    LEFT JOIN pg_catalog.pg_class c ON c.oid=pg_catalog.to_regclass(pg_catalog.quote_ident(q.relation))
    LEFT JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace`,[relations,process.env.NODE_ENV==='production',[...ownerRelations]])
 if(row?.ready!==true)throw Error('Evidence relation unavailable or mismatched')
}
const relationsById:Record<EightContinuityId,readonly string[]>={
 'folder-proof':['file_folder_purchases'],
 'hope-credit':['hope_bridging_jobs','hope_bridging_evidence'],
 'stability-pay':['weave_reach_physical_job_records','weave_reach_delivery_requests'],
 'hope-review':['hope_bridging_jobs','hope_bridging_evidence'],
 'stability-proof':['weave_reach_physical_job_records','weave_reach_delivery_requests'],
 'launch-review':['weave_flame_launch_cases'],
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
   await assertEightEvidenceRelations(db,relationsById[id])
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
