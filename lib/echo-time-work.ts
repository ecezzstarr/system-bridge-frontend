import type {NextRequest} from 'next/server'
import {sql} from '@/lib/db'
import {fullReleaseSha,getReleaseWorkshopState} from '@/lib/weave-release-workshop'
import {requireWorkshopAuthorization} from '@/lib/workshop-auth'

type TimeIntent=
  | {kind:'status'}
  | {kind:'focus'; target:string}
  | {kind:'resume'}
  | {kind:'step'; note:string}
type TimeResult={text:string;performed:boolean;focus?:string|null}
type ReleaseState=Awaited<ReturnType<typeof getReleaseWorkshopState>>
const exactId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)

export function echoTimeIntent(message:string):TimeIntent|null{
  const text=message.trim()
  if(/^(?:(?:show|check|inspect)(?: me)? (?:the )?(?:current )?release (?:status|evidence)|what(?:'s| is) the release status)[.!?]?$/i.test(text))return{kind:'status'}
  if(/^(?:resume|continue) (?:my |the )?(?:a time )?release review[.!?]?$/i.test(text))return{kind:'resume'}
  const saved=/^(?:(?:save|record|set) (?:my |the )?(?:release next step|next release step)|(?:release next step|next release step))\s*(?::|–|—)\s*([\s\S]+)$/i.exec(text)
  if(saved)return{kind:'step',note:saved[1].trim()}
  const selected=/^(?:review|select|work on) (?:the )?(?:(latest)(?: release(?: job)?)?|release(?: job)?\s+([a-f0-9-]{36,40}))[.!?]?$/i.exec(text)
  if(selected){
    const target=(selected[1]||selected[2]).toLowerCase()
    if(target==='latest'||exactId(target)||fullReleaseSha(target))return{kind:'focus',target}
  }
  return null
}

let schemaReady:Promise<void>|null=null
function ensureEchoTimeSchema(){
  if(!schemaReady)schemaReady=(async()=>{
    await sql`CREATE TABLE IF NOT EXISTS weave_echo_time_workspace(
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      release_job_id uuid NOT NULL
    )`
    await sql`CREATE TABLE IF NOT EXISTS weave_echo_time_release_steps(
      user_id uuid REFERENCES users(id) ON DELETE CASCADE,
      release_job_id uuid NOT NULL,
      next_step varchar(600) NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(user_id,release_job_id)
    )`
  })().catch(error=>{schemaReady=null;throw error})
  return schemaReady
}

async function scopedWorkshop(request:NextRequest,userId:string){
  if(!exactId(userId))return false
  const auth=await requireWorkshopAuthorization(request)
  return auth.authorized&&auth.session.user.role==='admin'&&
    auth.session.user.id.toLowerCase()===userId.toLowerCase()
}

export async function echoTimeSnapshot(userId:string,request:NextRequest):Promise<{focus:string|null}|null>{
  if(!await scopedWorkshop(request,userId))return null
  await ensureEchoTimeSchema()
  const [row]=await sql`SELECT release_job_id FROM weave_echo_time_workspace WHERE user_id=${userId}::uuid`
  return{focus:exactId(row?.release_job_id)?row.release_job_id:null}
}

function summary(job:ReleaseState['jobs'][number]){
  const requested=fullReleaseSha(job.target_sha)?job.target_sha.toLowerCase():'not recorded'
  const resolved=fullReleaseSha(job.resolved_sha)&&job.resolved_sha.toLowerCase()!==requested
    ?' · resolved commit '+job.resolved_sha.toLowerCase():''
  return `Release job ${job.id} · ${job.action==='rollback'?'rollback':'deployment'} · ${String(job.status).replaceAll('_',' ')}. Requested commit: ${requested}${resolved}.`
}

export async function runEchoTime(
  request:NextRequest,userId:string,intent:TimeIntent,options:{requestId:string;focus:string|null},
):Promise<TimeResult>{
  if(!await scopedWorkshop(request,userId))
    return{text:'Release review in Echo is limited to Administrations accounts appointed to the Release Workshop. Nothing changed.',performed:false}
  await ensureEchoTimeSchema()
  const [review]=await sql`
    SELECT w.release_job_id,s.next_step
    FROM weave_echo_time_workspace w
    LEFT JOIN weave_echo_time_release_steps s ON s.user_id=w.user_id AND s.release_job_id=w.release_job_id
    WHERE w.user_id=${userId}::uuid
  `
  const focus=exactId(review?.release_job_id)?review.release_job_id:null
  const unavailable='The Release Workshop evidence could not be read. Your review and saved next step were not changed. Try “Show release status” again.'
  const stay=(text:string):TimeResult=>({text,performed:false,focus})

  if(intent.kind==='step'){
    if(!focus||!exactId(options.focus)||focus!==options.focus.toLowerCase())
      return stay('Your active release review changed or is not selected. Say “Resume my release review” or select the exact release job before saving a step.')
    if(!intent.note||intent.note.length>600)return stay('Write a private review step between 1 and 600 characters. No change was saved.')

    // Row lock serializes this check with a concurrent re-selection in Echo.
    // The write only touches private review state; replaying the same note is a no-op.
    const [saved]=await sql`
      WITH allowed AS MATERIALIZED (
        SELECT release_job_id FROM weave_echo_time_workspace
        WHERE user_id=${userId}::uuid AND release_job_id=${focus}::uuid
        FOR UPDATE
      ), changed AS (
        INSERT INTO weave_echo_time_release_steps(user_id,release_job_id,next_step)
        SELECT ${userId}::uuid,release_job_id,${intent.note} FROM allowed
        ON CONFLICT(user_id,release_job_id) DO UPDATE
         SET next_step=excluded.next_step,updated_at=now()
         WHERE weave_echo_time_release_steps.next_step IS DISTINCT FROM excluded.next_step
        RETURNING 1
      )
      SELECT EXISTS(SELECT 1 FROM allowed) AS allowed,EXISTS(SELECT 1 FROM changed) AS changed
    `
    if(!saved?.allowed)return{text:'Your active release review changed. Say “Resume my release review” before saving.',performed:false}
    return{text:saved.changed
      ?'Private next step saved for release job '+focus+': '+intent.note+' No release action was taken.'
      :'That next step is already saved for release job '+focus+'. No release action was taken.',
      performed:Boolean(saved.changed),focus}
  }

  if(intent.kind==='resume'&&!focus)return stay('You do not have a release review selected. Say “Review the latest release” or name the exact release job ID.')
  let state:ReleaseState
  try{state=await getReleaseWorkshopState()}catch{
    if(intent.kind==='resume'&&review?.next_step)
      return stay(unavailable+' Your saved private step: '+review.next_step)
    return stay(unavailable)
  }
  const recent=state.jobs.filter(job=>exactId(job.id))
  if(intent.kind==='status'){
    const release=fullReleaseSha(state.activeRelease)?'Reported live release: '+state.activeRelease+'.':'The workshop did not report a live commit.'
    const worker=state.workerOnline?'The release worker checked in recently.':'No recent release worker check-in was reported.'
    const jobs=recent.slice(0,3).map(summary)
    return stay([release,worker,jobs.length?'Recent Workshop evidence: '+jobs.join('\n'):'No recent release jobs were reported.',
      'Worker and job status are not proof of GitHub checks. No release action was taken.'].join('\n'))
  }
  if(intent.kind==='focus'){
    const matches=intent.target==='latest'?recent.slice(0,1):recent.filter(job=>
      exactId(intent.target)?job.id.toLowerCase()===intent.target:
      [job.target_sha,job.resolved_sha].some(sha=>fullReleaseSha(sha)&&sha.toLowerCase()===intent.target))
    if(!matches.length)
      return stay('No matching job in the current Release Workshop history. Say “Show release status” or use a job ID from the workshop.')
    if(matches.length>1)
      return stay('That commit maps to multiple jobs. Choose the exact release job ID: '+matches.slice(0,5).map(job=>job.id).join(', ')+'.')
    const job=matches[0]
    const changed=await sql`
      INSERT INTO weave_echo_time_workspace(user_id,release_job_id) VALUES(${userId}::uuid,${job.id}::uuid)
      ON CONFLICT(user_id) DO UPDATE SET release_job_id=excluded.release_job_id
      WHERE weave_echo_time_workspace.release_job_id IS DISTINCT FROM excluded.release_job_id
      RETURNING release_job_id
    `
    const [note]=await sql`SELECT next_step FROM weave_echo_time_release_steps WHERE user_id=${userId}::uuid AND release_job_id=${job.id}::uuid`
    return{text:summary(job)+' Private review selected. '+(note?.next_step?'Saved next step: '+note.next_step:'To record a private reminder, say “Save release next step: …”.'),
      performed:changed.length>0,focus:job.id}
  }
  const job=recent.find(item=>item.id.toLowerCase()===focus)
  // An older reviewed job can leave the workshop's recent window. Do not
  // invent current state; the private next step still belongs to this account.
  const details=job?summary(job):'Release job '+focus+' is no longer in the recent workshop history; current status was not verified.'
  return stay(details+' '+(review?.next_step?'Saved private next step: '+review.next_step:'No private next step saved.'))
}
