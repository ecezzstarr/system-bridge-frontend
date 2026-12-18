import {randomUUID} from 'node:crypto'
import {sql} from '@/lib/db'
import {listHealthyWeaveReleases,listWeaveDeploymentRecords} from '@/lib/weave-deployment-records'

export type ReleaseAction='deploy_latest'|'rollback'
export type ReleaseJobStatus='queued'|'running'|'healthy'|'rolled_back'|'failed'|'cancelled'
export const fullReleaseSha=(value:unknown):value is string=>
  typeof value==='string'&&/^[0-9a-f]{40}$/i.test(value)
export const isWindowsReleaseHost=()=>process.platform==='win32'||process.env.WEAVE_HOST_PROVIDER==='windows'
const serverKey=()=>process.env.WEAVE_DEPLOYMENT_SERVER||(isWindowsReleaseHost()?'weave-windows-origin':'weave-selfhost')

let schemaReady:Promise<void>|null=null
export function ensureReleaseWorkshopSchema(){
  if(schemaReady)return schemaReady
  schemaReady=(async()=>{
    if(isWindowsReleaseHost()){
      const [ledger]=await sql`SELECT CASE
        WHEN to_regclass('public.weave_release_jobs') IS NULL
          OR to_regclass('public.weave_release_workers') IS NULL
          OR to_regclass('public.weave_release_active_server') IS NULL THEN false
        ELSE has_table_privilege(current_user,'public.weave_release_jobs','SELECT')
          AND has_table_privilege(current_user,'public.weave_release_jobs','INSERT')
          AND has_table_privilege(current_user,'public.weave_release_jobs','UPDATE')
        END AS ready`
      if(ledger?.ready!==true)throw new Error('The Windows release ledger needs the database-owner setup before it can be used.')
      return
    }
    await sql`CREATE TABLE IF NOT EXISTS weave_release_jobs(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      server_key varchar(120) NOT NULL,
      action varchar(24) NOT NULL CHECK(action IN ('deploy_latest','rollback')),
      target_sha varchar(40),
      resolved_sha varchar(40),
      previous_sha varchar(40),
      status varchar(24) NOT NULL DEFAULT 'queued'
        CHECK(status IN ('queued','running','healthy','rolled_back','failed','cancelled')),
      requested_by uuid NOT NULL REFERENCES users(id),
      worker_key varchar(120),
      lease_token uuid,
      requested_at timestamptz NOT NULL DEFAULT now(),
      started_at timestamptz,
      finished_at timestamptz,
      verification text,
      details jsonb NOT NULL DEFAULT '{}'::jsonb
    )`
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS weave_release_active_server
      ON weave_release_jobs(server_key) WHERE status IN ('queued','running')`
    await sql`CREATE INDEX IF NOT EXISTS weave_release_jobs_history
      ON weave_release_jobs(server_key,requested_at DESC)`
    await sql`CREATE TABLE IF NOT EXISTS weave_release_workers(
      server_key varchar(120) PRIMARY KEY,
      worker_key varchar(120) NOT NULL,
      last_seen_at timestamptz NOT NULL DEFAULT now()
    )`
  })().catch(error=>{schemaReady=null;throw error})
  return schemaReady
}

export async function getReleaseWorkshopState(){
  if(isWindowsReleaseHost())return {jobs:[],healthyReleases:[],history:[],healthyReleaseCount:0,
    executionMode:'windows_manual' as const,serverKey:serverKey(),hostProvider:'Weave-owned Windows laptop',
    workerOnline:false,workerLastSeen:null,activeRelease:process.env.WEAVE_RELEASE_SHA||null}
  await ensureReleaseWorkshopSchema()
  const [jobs,history,workers,healthyReleases]=await Promise.all([
    sql`SELECT id,server_key,action,target_sha,resolved_sha,previous_sha,
        status,requested_by,requested_at,started_at,finished_at,verification,details
        FROM weave_release_jobs WHERE server_key=${serverKey()}
        ORDER BY requested_at DESC LIMIT 30`,
    listWeaveDeploymentRecords(30),
    sql`SELECT worker_key,last_seen_at FROM weave_release_workers WHERE server_key=${serverKey()} LIMIT 1`,
    listHealthyWeaveReleases(serverKey()),
  ])
  const activeRelease=process.env.WEAVE_RELEASE_SHA||null
  const lastSeen=workers[0]?.last_seen_at?new Date(workers[0].last_seen_at):null
  const workerOnline=Boolean(lastSeen&&Date.now()-lastSeen.getTime()<60000)
  return {jobs,healthyReleases,history,executionMode:'host_worker' as const,serverKey:serverKey(),
    healthyReleaseCount:healthyReleases.length,
    hostProvider:process.env.WEAVE_HOST_PROVIDER==='oracle'?'Oracle Cloud':'Self-hosted Linux',
    workerOnline,workerLastSeen:lastSeen?.toISOString()||null,
    activeRelease}
}

export async function requestReleaseJob(input:{action:ReleaseAction;targetSha?:string;userId:string;confirmation:string}){
  if(isWindowsReleaseHost())throw new Error('Use the verified Windows package handoff; this host cannot queue Linux releases.')
  await ensureReleaseWorkshopSchema()
  if(input.confirmation!==(input.action==='rollback'?'ROLL BACK':'DEPLOY'))
    throw new Error('Type the exact release confirmation before submitting.')
  if(input.action==='rollback'){
    if(!fullReleaseSha(input.targetSha))throw new Error('Select a full verified historical release SHA.')
    const [known]=await sql`SELECT id FROM weave_deployment_records
      WHERE lower(release_sha)=${input.targetSha} AND status IN ('healthy','rolled_back')
      AND server_key=${serverKey()} LIMIT 1`
    if(!known)throw new Error('Rollback is restricted to a previously healthy release on this WEAVE server.')
    if(input.targetSha===process.env.WEAVE_RELEASE_SHA?.toLowerCase())throw new Error('Selected release is already active.')
  }else if(input.action==='deploy_latest'){
    if(!fullReleaseSha(input.targetSha))throw new Error('Select the exact CI-verified main commit before deployment.')
  }else{
    throw new Error('Unsupported release operation.')
  }
  try{
    const [job]=await sql`INSERT INTO weave_release_jobs(
      server_key,action,target_sha,requested_by,verification
    ) VALUES (
      ${serverKey()},${input.action},${input.targetSha},
      ${input.userId}::uuid,'Administration approved exact GitHub release SHA'
    ) RETURNING id,server_key,action,target_sha,status,requested_at`
    return job
  }catch(error:any){
    if(error?.code==='23505')throw new Error('A release is already queued or running. Verify its outcome first.')
    throw error
  }
}

export async function claimReleaseJob(workerKey:string){
  await ensureReleaseWorkshopSchema()
  const lease=randomUUID()
  await sql`INSERT INTO weave_release_workers(server_key,worker_key,last_seen_at)
    VALUES(${serverKey()},${workerKey},now())
    ON CONFLICT(server_key) DO UPDATE SET worker_key=excluded.worker_key,last_seen_at=now()`
  const [job]=await sql`
    UPDATE weave_release_jobs SET
      status='running',started_at=now(),worker_key=${workerKey},
      lease_token=${lease}::uuid,verification='Independent host worker accepted request'
    WHERE id=(
      SELECT id FROM weave_release_jobs
      WHERE server_key=${serverKey()} AND status='queued'
      ORDER BY requested_at ASC FOR UPDATE SKIP LOCKED LIMIT 1
    )
    RETURNING id,action,target_sha,status,lease_token,server_key,requested_by
  `
  return job||null
}

export async function completeReleaseJob(input:{
  id:string;leaseToken:string;status:'healthy'|'rolled_back'|'failed'
  resolvedSha?:string|null;previousSha?:string|null;verification?:string
}){
  await ensureReleaseWorkshopSchema()
  if(!/^[0-9a-f-]{36}$/i.test(input.id)||!/^[0-9a-f-]{36}$/i.test(input.leaseToken))
    throw new Error('Invalid release job identity')
  if(input.resolvedSha&&!fullReleaseSha(input.resolvedSha))throw new Error('Invalid resulting SHA')
  if(input.previousSha&&!fullReleaseSha(input.previousSha))throw new Error('Invalid previous SHA')
  const resolvedSha=input.resolvedSha?.toLowerCase()||null
  const previousSha=input.previousSha?.toLowerCase()||null
  const verification=String(input.verification||'').slice(0,1500)
  const [job]=await sql`UPDATE weave_release_jobs SET
    status=${input.status},resolved_sha=${resolvedSha},
    previous_sha=${previousSha},verification=${verification},finished_at=now()
    WHERE id=${input.id}::uuid AND lease_token=${input.leaseToken}::uuid
      AND server_key=${serverKey()} AND status='running'
      AND (${input.status}='failed' OR lower(target_sha)=${resolvedSha})
      AND ((action='deploy_latest' AND ${input.status} IN ('healthy','failed'))
        OR (action='rollback' AND ${input.status} IN ('rolled_back','failed')))
    RETURNING id,status,resolved_sha,previous_sha,finished_at`
  if(job)return job
  // A host can lose the response as the container recovers. An identical
  // completion on the same private lease may read back its committed result.
  const [completed]=await sql`SELECT id,status,resolved_sha,previous_sha,finished_at
    FROM weave_release_jobs
    WHERE id=${input.id}::uuid AND lease_token=${input.leaseToken}::uuid
      AND server_key=${serverKey()} AND status=${input.status}
      AND resolved_sha IS NOT DISTINCT FROM ${resolvedSha}
      AND previous_sha IS NOT DISTINCT FROM ${previousSha}
      AND verification=${verification}`
  if(!completed)throw new Error('This result does not match the authorized release and host lease.')
  return completed
}

/** Only not-yet-claimed operations may be cancelled. A running Docker
 * operation must be allowed to verify or automatically recover.
 */
export async function cancelQueuedReleaseJob(id:string,userId:string){
  await ensureReleaseWorkshopSchema()
  if(!/^[0-9a-f-]{36}$/i.test(id))throw new Error('Invalid release job identifier')
  const [job]=await sql`UPDATE weave_release_jobs
    SET status='cancelled',finished_at=now(),
      verification=${'Queued release cancelled by Administration before host execution'},
      details=jsonb_set(details,'{cancelledBy}',to_jsonb(${userId}::text),true)
    WHERE id=${id}::uuid AND server_key=${serverKey()} AND status='queued'
    RETURNING id,status,finished_at`
  if(!job)throw new Error('Only a queued release can be cancelled. Running operations cannot be interrupted here.')
  return job
}
