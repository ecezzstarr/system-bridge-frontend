import 'server-only'
import {randomUUID} from 'node:crypto'
import {workshopOperatorIds} from '@/lib/workshop-operator-policy'
import {getPool,sql} from '@/lib/db'
import {githubMainCandidate,releaseSecurityCheck} from '@/lib/weave-github-release'
import {discoverResearch} from '@/lib/flame-institutional-intelligence'
import {readEightContinuity,unknownEightContinuity,assertEightEvidenceRelations} from '@/lib/eight-continuity'
import {continuityNext,continuityHandoff,nextContinuityHandoff} from '@/lib/eight-continuity-policy'
import {compareEightStudies,eightStudySlot,eightStudyTrack,EIGHT_STUDY_TRACKS,type EightStudyReport} from '@/lib/eight-study-policy'

let schemaReady:Promise<unknown>|undefined
function ensureSchema(){
  return schemaReady??=(async()=>{
    await sql`CREATE TABLE IF NOT EXISTS eight_background_study (
      slot bigint PRIMARY KEY, lease uuid NOT NULL, started_at timestamptz NOT NULL DEFAULT now(),
      finished_at timestamptz, report jsonb)`
  })().catch(e=>{schemaReady=undefined;throw e})
}

const asCount=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null

async function companyEvidence():Promise<EightStudyReport['company']>{
  const db=await getPool().connect()
  try{
    await db.query('BEGIN READ ONLY')
    await db.query("SET LOCAL statement_timeout = '4s'")
    const continuity=await readEightContinuity(db)
    // Historical metrics are retained, but a missing source must not erase
    // independent queue evidence or manufacture a zero.
    async function readAggregate(query:string,relation:string){
      await db.query('SAVEPOINT eight_legacy_metric')
      try{
        await assertEightEvidenceRelations(db,[relation])
        const {rows:[row]}=await db.query(query)
        return row??null
      }catch{
        await db.query('ROLLBACK TO SAVEPOINT eight_legacy_metric')
        return null
      }finally{await db.query('RELEASE SAVEPOINT eight_legacy_metric')}
    }
    const launch=await readAggregate(`SELECT count(*)::int AS waiting,
      count(*) FILTER (WHERE submitted_at < now()-interval '48 hours')::int AS older
      FROM weave_flame_launch_cases WHERE state IN ('submitted','reviewing')`,'weave_flame_launch_cases')
    const settlement=await readAggregate(`SELECT count(*)::int AS settled FROM client_customer_door_settlements
      WHERE created_at >= now()-interval '7 days'`,'client_customer_door_settlements')
    const launchWaiting=asCount(launch?.waiting),launchOlder48h=asCount(launch?.older),settled7d=asCount(settlement?.settled)
    await db.query('COMMIT')
    return {launchWaiting,launchOlder48h,settled7d,continuity,next:continuityNext(continuity)}
  }catch(err){
    await db.query('ROLLBACK').catch(()=>{})
    throw err
  }finally{db.release()}
}

async function readPinnedPublicSource(sha:string,path:string){
  // Path is selected exclusively from the fixed tracks. No credential, private
  // file, or user prompt is sent to the public code or research services.
  if(!/^[0-9a-f]{40}$/.test(sha))throw Error('No verified main revision')
  const response=await fetch('https://raw.githubusercontent.com/ecezzstarr/system-bridge-frontend/'+sha+'/'+path,{
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
  })
  if(!response.ok||!response.body)throw Error('Source unavailable')
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let read=0, text=''
  try{
    while(true){
      const chunk=await reader.read()
      if(chunk.done)break
      read+=chunk.value.byteLength
      if(read>64*1024)throw Error('Source exceeds study limit')
      text+=decoder.decode(chunk.value,{stream:true})
    }
    return text+decoder.decode()
  }finally{await reader.cancel().catch(()=>{})}
}

async function sourceEvidence(track:ReturnType<typeof eightStudyTrack>):Promise<EightStudyReport['source']>{
  let sha:string|null=null,production='unavailable',security='unavailable',markersMatched:boolean|null=null
  try{
    const main=await githubMainCandidate()
    sha=main.sha
    production=main.check.state
    const [source,check]=await Promise.allSettled([
      readPinnedPublicSource(main.sha,track.path),
      releaseSecurityCheck(main.sha,'main'),
    ])
    if(source.status==='fulfilled')markersMatched=track.markers.every(marker=>source.value.includes(marker))
    if(check.status==='fulfilled')security=check.value.state
  }catch{/* Unavailable evidence is exposed, never interpreted as success. */}
  return {sha,path:track.path,markersMatched,production,security,
    observation:markersMatched===true?track.observation:markersMatched===false
      ?'The expected source pattern did not match this revision. Inspect the file before drawing a conclusion.'
      :'The selected source could not be verified.',
    next:production==='failed'||security==='failed'
      ?'Inspect the failing checks for this exact revision in Release Workshop. No release has been attempted.'
      :track.next}
}

async function researchEvidence(track:ReturnType<typeof eightStudyTrack>):Promise<EightStudyReport['research']>{
  try{
    const result=await discoverResearch(track.topic)
    const sources=result.sources
      .filter((source:{doi:string})=>/^10\.\d{4,9}\/[A-Za-z0-9._;()/:+-]{1,180}$/.test(source.doi))
      .slice(0,3)
      .map((source:{title:string;doi:string;published:number[]|null})=>({
        title:source.title.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,180),
        doi:source.doi,
        year:Number.isInteger(source.published?.[0])?source.published![0]:null,
      }))
    return {topic:track.topic,sources,available:true}
  }catch{return {topic:track.topic,sources:[],available:false}}
}

/** This workload has no workshop dispatch, direct outreach, trained-model writes,
 * repository mutation or release permissions. Writes are limited to evidence and its generic inbox notice. */
export async function runEightStudy(){
  await ensureSchema()
  const slot=eightStudySlot()
  const lease=randomUUID()
  const claimed=await sql`INSERT INTO eight_background_study(slot,lease) VALUES(${slot},${lease}::uuid)
    ON CONFLICT(slot) DO UPDATE SET lease=excluded.lease,started_at=now()
    WHERE eight_background_study.finished_at IS NULL
      AND eight_background_study.started_at < now()-interval '10 minutes'
    RETURNING slot`
  if(!claimed.length)return {status:'already-claimed' as const,slot}
  const track=eightStudyTrack(slot)
  const [source,research,company]=await Promise.all([
    sourceEvidence(track),researchEvidence(track),companyEvidence().catch(()=>({
      launchWaiting:null,launchOlder48h:null,settled7d:null,
      continuity:unknownEightContinuity(),next:'Company evidence could not be read. Do not infer zero activity.',
    })),
  ])
  const [previous]=await sql`SELECT report FROM eight_background_study
    WHERE slot < ${slot} AND finished_at IS NOT NULL
      AND MOD(slot,${EIGHT_STUDY_TRACKS.length})=MOD(${slot}::bigint,${EIGHT_STUDY_TRACKS.length})
    ORDER BY slot DESC LIMIT 1`
  const report:EightStudyReport={source,research,company}
  report.changes=compareEightStudies(previous?.report??null,report)
  // Finalize the lease and enqueue one generic, private inbox notice in the
  // same statement. Concurrent/stale leases cannot send a second notice.
  const ids=workshopOperatorIds(process.env.WEAVE_WORKSHOP_ADMIN_IDS)
  const link='/admin/dashboard?eight-study='+slot
  // The notice contains no client, worker, payment or queue details. It
  // prompts the already appointed operator to open the measured handoff.
  const notice=nextContinuityHandoff(company.continuity??[])
    ?'I found a waiting operational handoff. Open Operations console to inspect the evidence and current queue.'
    :'I saved my findings and the next thing to review in your Operations console.'
  const saved=await sql`WITH completed AS (
    UPDATE eight_background_study SET report=${JSON.stringify(report)}::jsonb,finished_at=now()
    WHERE slot=${slot} AND lease=${lease}::uuid AND finished_at IS NULL RETURNING slot
  ), recipients AS (
    SELECT id FROM users WHERE role='admin' AND is_active=true
      AND (CASE WHEN ${ids}::text[] IS NULL THEN
        (SELECT count(*) FROM users WHERE role='admin' AND is_active=true)=1
      ELSE lower(id::text)=ANY(${ids}::text[]) END)
  ), inbox AS (
    INSERT INTO notifications (user_id,type,title,content,from_user_name,link)
    SELECT r.id,'company_activity_eight_study','Eight finished a study',
      ${notice},'Eight',${link}
    FROM completed CROSS JOIN recipients r
    WHERE NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=r.id
      AND n.type='company_activity_eight_study' AND n.link=${link})
    RETURNING user_id
  )
  SELECT completed.slot,(SELECT count(*)::int FROM inbox) AS notified FROM completed`
  return {status:saved.length?'recorded' as const:'lease-lost' as const,slot,notified:saved[0]?.notified??0}

}

export async function readEightStudy(){
  // Reads do not initialize, schedule, or rerun the study.
  const [check]=await sql`SELECT to_regclass('eight_background_study') AS present`
  if(!check?.present)return {latest:null,recent:[],runningSince:null}
  const [rows,running]=await Promise.all([
    sql`SELECT slot,finished_at,report FROM eight_background_study
      WHERE finished_at IS NOT NULL ORDER BY slot DESC LIMIT 12`,
    sql`SELECT started_at FROM eight_background_study
      WHERE slot=${eightStudySlot()} AND finished_at IS NULL LIMIT 1`,
  ])
  const recent=rows.map(r=>({slot:Number(r.slot),finishedAt:new Date(r.finished_at).toISOString(),report:r.report as EightStudyReport}))
  return {latest:recent[0]??null,recent,
    runningSince:running[0] ? new Date(running[0].started_at).toISOString() : null}
}

export async function readEightStudyReply(){
  const {latest}=await readEightStudy()
  if(!latest)return 'I don’t have a completed background study yet. Open the Eight Study Brief at /admin/eight-study to check its status.'
  const {source,research,company}=latest.report
  return [
    'Last background study: '+latest.finishedAt,
    source.sha?'Code: main '+source.sha.slice(0,8)+'; Production '+source.production+', Security '+source.security+'.':'Code: main revision unavailable.',
    source.observation, source.next,
    'Company: '+(company.launchWaiting??'unknown')+' launch reviews waiting; '+(company.settled7d??'unknown')+' Customer Door settlements in seven days.',
    company.next,
    ...(company.continuity??[]).map(row=>{
      const handoff=continuityHandoff(row.id)
      return (handoff?.label??'Unrecognized queue')+': '+(row.waiting===null?'unknown':row.waiting+' waiting')+
        (row.older24h===null?'':', '+row.older24h+' older than 24 hours')+'.'
    }),
    ...(latest.report.changes||[]),
    'Public research: '+research.topic+'. '+(research.available?research.sources.length+' leads to verify.':'Research index unavailable.'),
    'Open /admin/eight-study for evidence. I did not change the company or deploy anything.',
  ].join('\n')
}
