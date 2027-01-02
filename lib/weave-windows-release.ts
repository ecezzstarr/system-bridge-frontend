import {sql} from '@/lib/db'
import {ensureReleaseWorkshopSchema,fullReleaseSha,isWindowsReleaseHost} from '@/lib/weave-release-workshop'
import {inspectWindowsReleasePackage} from '@/lib/weave-github-release'

const WINDOWS_SERVER = 'weave-windows-origin'
const KIND = 'windows-operator-v1'
const PUBLIC_READY = 'https://weavingsystem.online/api/health/ready'
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const APP_MODE = () => process.env.WEAVE_WINDOWS_RELEASE_LEDGER === '1'
export const windowsReleaseLedgerConfigured = () => isWindowsReleaseHost() && APP_MODE()

function requireLedger() {
  if (!windowsReleaseLedgerConfigured()) {
    throw new Error('Windows release records are not enabled on this laptop. Configure the release ledger during the initial host setup.')
  }
}

function requireId(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error('Invalid ' + label)
}
type ApprovalInput = { sha: unknown; operator: string; confirmation: unknown }
type DecisionInput = { jobId: unknown; operator: string; confirmation: unknown }
type LiveReconciliationInput = DecisionInput & { targetSha: unknown }

export async function readWindowsReleaseApprovals() {
  if (!windowsReleaseLedgerConfigured()) return []
  await ensureReleaseWorkshopSchema()
  return sql`SELECT id,server_key,action,target_sha,resolved_sha,previous_sha,status,
      requested_at,started_at,finished_at,verification,details
    FROM weave_release_jobs
    WHERE server_key=${WINDOWS_SERVER} AND details->>'kind'=${KIND}
    ORDER BY requested_at DESC LIMIT 20`
}

export async function approveWindowsRelease(input: ApprovalInput) {
  requireLedger()
  requireId(input.operator, 'operator')
  if (input.confirmation !== 'RELEASE') throw new Error('Type RELEASE to authorize this exact package.')
  if (!fullReleaseSha(input.sha)) throw new Error('Select the full checked GitHub main SHA.')
  const sha = input.sha.toLowerCase()
  const previous = process.env.WEAVE_RELEASE_SHA?.toLowerCase()
  if (!fullReleaseSha(previous)) throw new Error('The current laptop release is not verified.')
  if (sha === previous) throw new Error('This release is already active on the laptop.')
  const candidate = await inspectWindowsReleasePackage(sha)
  if (candidate.status !== 'ready' || !candidate.runId || !candidate.artifactId) {
    throw new Error('Wait for a verified Windows package for this exact SHA.')
  }
  await ensureReleaseWorkshopSchema()
  const details = JSON.stringify({
    kind: KIND, runId: candidate.runId, artifactId: candidate.artifactId,
    artifactName: candidate.artifactName,
    ...(candidate.artifactDigest ? { artifactDigest: candidate.artifactDigest } : {}),
  })
  try {
    const [job] = await sql`INSERT INTO weave_release_jobs(
      server_key,action,target_sha,previous_sha,requested_by,verification,details
    ) VALUES (
      ${WINDOWS_SERVER},'deploy_latest',${sha},${previous},${input.operator}::uuid,
      'Administrations authorized the exact verified Windows package; no host changes were made.',
      ${details}::jsonb
    ) RETURNING id,target_sha,previous_sha,status,details,requested_at`
    return job
  } catch (error) {
    if ((error as {code?: string})?.code === '23505') {
      throw new Error('A Windows release is already authorized or in progress.')
    }
    throw error
  }
}

export async function beginWindowsCutover(input: DecisionInput) {
  requireLedger()
  requireId(input.jobId, 'release request')
  requireId(input.operator, 'operator')
  if (input.confirmation !== 'BEGIN CUTOVER') {
    throw new Error('Type BEGIN CUTOVER only after backups and private staging passed.')
  }
  const previous = process.env.WEAVE_RELEASE_SHA?.toLowerCase()
  if (!fullReleaseSha(previous)) throw new Error('The active laptop release could not be identified.')
  await ensureReleaseWorkshopSchema()
  const [pending] = await sql`SELECT target_sha,details FROM weave_release_jobs
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER} AND status='queued'
      AND previous_sha=${previous} AND details->>'kind'=${KIND} LIMIT 1`
  if (!fullReleaseSha(pending?.target_sha)) throw new Error('No matching approval for this active laptop release.')
  // Confirm the very same artifact and rerun source/CI checks immediately before
  // recording the operator handoff. Never silently substitute a newer build.
  const candidate = await inspectWindowsReleasePackage(pending.target_sha)
  if (candidate.status !== 'ready' || candidate.runId !== pending.details?.runId
    || candidate.artifactId !== pending.details?.artifactId
    || (candidate.artifactDigest ?? null) !== (pending.details?.artifactDigest ?? null)) {
    throw new Error('The approved package changed or expired. Cancel it and approve the new verified package.')
  }
  const [job] = await sql`UPDATE weave_release_jobs SET
    status='running',started_at=now(),verification='Operator confirmed backup and private staging; waiting for the laptop cutover.',
    details=jsonb_set(details,'{startedBy}',to_jsonb(${input.operator}::text),true)
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER} AND status='queued'
      AND previous_sha=${previous} AND target_sha=${pending.target_sha}
      AND details->>'kind'=${KIND}
    RETURNING id,target_sha,status,started_at`
  if (!job) throw new Error('This approval changed before cutover. Refresh the workshop.')
  return job
}

export async function cancelWindowsApproval(input: DecisionInput) {
  requireLedger()
  requireId(input.jobId, 'release request')
  requireId(input.operator, 'operator')
  if (input.confirmation !== 'CANCEL') throw new Error('Type CANCEL to abandon this unused approval.')
  const active = process.env.WEAVE_RELEASE_SHA?.toLowerCase()
  if (!fullReleaseSha(active)) throw new Error('Cannot establish whether the approval is unused.')
  await ensureReleaseWorkshopSchema()
  const [job] = await sql`UPDATE weave_release_jobs SET
    status='cancelled',finished_at=now(),verification='Administrations cancelled before the operator handoff.',
    details=jsonb_set(details,'{cancelledBy}',to_jsonb(${input.operator}::text),true)
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER} AND status='queued'
      AND previous_sha=${active} AND target_sha<>${active}
      AND details->>'kind'=${KIND} RETURNING id,status`
  if (!job) throw new Error('Only an unused Windows approval for the current previous release can be cancelled.')
  return job
}

/** Recovery of a missing *record*, never deployment or retrospective staging approval.
 * An already-active, previously approved exact package must not be restarted merely
 * because the operator missed the normal pre-cutover ledger transition. */
export async function reconcileWindowsLiveApproval(input: LiveReconciliationInput) {
  requireLedger()
  requireId(input.jobId, 'release request')
  requireId(input.operator, 'operator')
  if (input.confirmation !== 'RECONCILE LIVE') throw new Error('Confirm the observed live package explicitly.')
  const active = process.env.WEAVE_RELEASE_SHA?.toLowerCase()
  if (!fullReleaseSha(active) || !fullReleaseSha(input.targetSha) || input.targetSha.toLowerCase() !== active)
    throw new Error('The confirmed target must equal the running laptop release.')
  await ensureReleaseWorkshopSchema()
  const [pending] = await sql`SELECT target_sha,previous_sha,details FROM weave_release_jobs
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER} AND action='deploy_latest'
      AND status='queued' AND target_sha=${active} AND previous_sha<>${active}
      AND started_at IS NULL AND finished_at IS NULL AND resolved_sha IS NULL
      AND worker_key IS NULL AND lease_token IS NULL AND details->>'kind'=${KIND} LIMIT 1`
  if (pending?.target_sha !== active || !fullReleaseSha(pending?.previous_sha))
    throw new Error('No matching unresolved approval for the exact live package. Refresh the workshop.')
  const details = pending.details
  if (!Number.isSafeInteger(details?.runId) || details.runId <= 0 ||
      !Number.isSafeInteger(details?.artifactId) || details.artifactId <= 0 ||
      details.artifactName !== 'weave-windows-candidate-'+active ||
      typeof details.artifactDigest !== 'string' || !/^sha256:[a-f0-9]{64}$/i.test(details.artifactDigest))
    throw new Error('The existing approval lacks a pinned package digest or identity. Review it with the laptop operator.')
  // Never accept an operator's description, fallback page or different SHA as evidence.
  // The immutable approval need not still be latest GitHub main or downloadable.
  await assertWindowsPublicRelease(active)
  const [job] = await sql`UPDATE weave_release_jobs SET
    status='healthy',resolved_sha=${active},finished_at=now(),
    verification='Exact previously approved SHA is running and publicly ready (database, accounts, media and File Folder entrances). Reconciled after the fact; the pre-cutover handoff and backup/staging were not verified by this record.',
    details=jsonb_set(jsonb_set(details,'{reconciledLive}', 'true'::jsonb,true),'{verifiedBy}',to_jsonb(${input.operator}::text),true)
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER} AND action='deploy_latest'
      AND status='queued' AND target_sha=${active} AND previous_sha=${pending.previous_sha}
      AND started_at IS NULL AND finished_at IS NULL AND resolved_sha IS NULL
      AND worker_key IS NULL AND lease_token IS NULL AND details=${JSON.stringify(details)}::jsonb
      AND details->>'kind'=${KIND}
    RETURNING id,status,resolved_sha,finished_at`
  if (!job) throw new Error('Approval changed before reconciliation. Refresh and inspect the release history.')
  return job
}

export async function assertWindowsPublicRelease(sha: string, fetcher: typeof fetch = fetch) {
  if (!fullReleaseSha(sha)) throw new Error('Invalid release SHA.')
  const response = await fetcher(PUBLIC_READY, {
    method: 'GET', cache: 'no-store', redirect: 'manual', credentials: 'omit',
    signal: AbortSignal.timeout(6000),
  })
  if (response.status !== 200 || !response.headers.get('content-type')?.includes('application/json')) {
    await response.body?.cancel().catch(() => {})
    throw new Error('The main domain did not report application readiness. A public fallback does not verify a release.')
  }
  const body = await response.json()
  if (typeof body?.releaseSha !== 'string' || body.releaseSha.toLowerCase() !== sha || body?.status !== 'ready'
    || !['database','accounts','media','fileFolders'].every(key => body?.checks?.[key] === true)) {
    throw new Error('The exact approved Windows release is not ready over public HTTPS.')
  }
}

export async function verifyWindowsCutover(input: DecisionInput) {
  requireLedger()
  requireId(input.jobId, 'release request')
  requireId(input.operator, 'operator')
  if (input.confirmation !== 'VERIFY') throw new Error('Confirm the operator cutover before verifying.')
  const active = process.env.WEAVE_RELEASE_SHA?.toLowerCase()
  if (!fullReleaseSha(active)) throw new Error('This workshop cannot identify the running laptop release.')
  await ensureReleaseWorkshopSchema()
  const [running] = await sql`SELECT target_sha,status FROM weave_release_jobs
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER}
      AND details->>'kind'=${KIND} AND status IN ('running','healthy') LIMIT 1`
  if (running?.target_sha !== active) {
    throw new Error('This laptop is not running the approved package yet. A package approval is not a deployment.')
  }
  await assertWindowsPublicRelease(active)
  const [job] = await sql`UPDATE weave_release_jobs SET
    status='healthy',resolved_sha=${active},finished_at=COALESCE(finished_at,now()),
    verification='The laptop reports the approved SHA; public HTTPS verified the same SHA and ready database, accounts, media and File Folder entrances.',
    details=CASE WHEN status='running' THEN jsonb_set(details,'{verifiedBy}',to_jsonb(${input.operator}::text),true) ELSE details END
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER} AND target_sha=${active}
      AND status IN ('running','healthy') AND details->>'kind'=${KIND}
    RETURNING id,status,resolved_sha,finished_at`
  if (!job) throw new Error('Release state changed before recording the result.')
  return job
}

export async function recordWindowsRestore(input: DecisionInput) {
  requireLedger()
  requireId(input.jobId, 'release request')
  requireId(input.operator, 'operator')
  if (input.confirmation !== 'RESTORED') throw new Error('Type RESTORED after the laptop operator restores the prior app.')
  const active = process.env.WEAVE_RELEASE_SHA?.toLowerCase()
  if (!fullReleaseSha(active)) throw new Error('This workshop cannot identify the running laptop release.')
  await ensureReleaseWorkshopSchema()
  const [job] = await sql`SELECT previous_sha,status FROM weave_release_jobs
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER}
      AND details->>'kind'=${KIND} AND status='running' LIMIT 1`
  if (job?.previous_sha !== active) throw new Error('The laptop is not running the recorded previous release.')
  await assertWindowsPublicRelease(active)
  const [result] = await sql`UPDATE weave_release_jobs SET status='rolled_back',resolved_sha=${active},
    finished_at=now(),verification='The recorded previous application release is verified ready over public HTTPS. No database rollback is implied.',
    details=jsonb_set(details,'{verifiedRestoreBy}',to_jsonb(${input.operator}::text),true)
    WHERE id=${input.jobId}::uuid AND server_key=${WINDOWS_SERVER}
      AND status='running' AND previous_sha=${active} AND details->>'kind'=${KIND}
    RETURNING id,resolved_sha,status,finished_at`
  if (!result) throw new Error('The Windows release changed before recording the restore.')
  return result
}
