import type {Pool} from 'pg'

export const echoPhysicalJobsIntent=(message:string)=>
  /^(?:echo[, ]+)?(?:please )?(?:check|show|list) my (?:stability )?physical jobs[.?!]?$/i.test(message.trim())

/** Same owning Agent and regional claim scopes as Reach Work; project only current counts.
 * Recheck account state, including exclusive Legion employment, in the same read. */
export async function readEchoPhysicalJobs(db:Pick<Pool,'query'>,userId:string){
  const result=await db.query<{assigned:number;moving:number;claimable:number}>(`
    SELECT
      (SELECT COUNT(*)::int FROM weave_reach_delivery_requests r WHERE r.request_kind='lawful_task' AND r.assigned_agent_id=u.id AND r.status='assigned') AS assigned,
      (SELECT COUNT(*)::int FROM weave_reach_delivery_requests r WHERE r.request_kind='lawful_task' AND r.assigned_agent_id=u.id AND r.status='in_movement') AS moving,
      (SELECT COUNT(*)::int FROM weave_reach_delivery_requests r
        JOIN weave_reach_physical_job_records j ON j.request_id=r.id
        WHERE r.request_kind='lawful_task' AND r.status='funding_confirmed' AND r.assigned_agent_id IS NULL
          AND j.posted_at IS NOT NULL AND j.received_at_release IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM weave_regional_manager_agents a
            JOIN weave_regional_manager_appointments m ON m.user_id=a.regional_manager_user_id AND m.status='active'
            JOIN users manager ON manager.id=m.user_id AND manager.is_active
            WHERE a.regional_manager_user_id=j.regional_manager_id AND a.agent_user_id=u.id AND a.status='active'
          )) AS claimable
    FROM users u WHERE u.id=$1::uuid AND u.role='agent' AND u.is_active
      AND NOT EXISTS (SELECT 1 FROM enterprise_legions l WHERE l.source_user_id=u.id AND l.active AND l.employment_status='active')`,[userId])
  return result.rows[0]??null
}
