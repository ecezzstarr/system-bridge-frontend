import {continuityHandoff,type EightContinuityEvidence} from '@/lib/eight-continuity-policy'
/** Fixed, public study questions and known source files. No user text is sent to search. */
export const EIGHT_STUDY_PERIOD = 6 * 60 * 60 * 1000
export const EIGHT_STUDY_PATH = '/admin/eight-study'
export const EIGHT_STUDY_TRACKS = [
  {
    topic:'inventory reservation and order fulfilment for small retailers',
    path:'app/api/flame/launch/route.ts',
    markers:["INTERVAL '24 hours'", "c.stock_state='confirmed'", 'target.revision=$3'],
    observation:'The launch review requires fresh Agent stock evidence and checks the current offer revision.',
    next:'Compare launch approval with an actual stock reservation before promising same-day outlet pickup.',
  },
  {
    topic:'mobile low bandwidth accessible conversational interfaces',
    path:'components/flame-chat-ui.module.css',
    markers:['min-height:0', 'max-width:46rem', 'overflow-wrap:anywhere'],
    observation:'The shared chat surface bounds conversation width and wraps long responses.',
    next:'Verify the active composer and controls on a narrow phone and with keyboard-only navigation.',
  },
  {
    topic:'merchant payment verification and idempotent transaction reconciliation',
    path:'lib/customer-door-settlement.ts',
    markers:['client_customer_door_settlements', 'receipt_number', 'verifiedReference'],
    observation:'Customer Door checks reference evidence and keeps a separate settlement receipt.',
    next:'Trace a repeat payment reference and a cancelled order in regression tests before changing settlement.',
  },
  {
    topic:'small business local supply chain traceability and last mile delivery',
    path:'app/api/flame/food/orders/route.ts',
    markers:['available_quantity=l.available_quantity-', "await client.query('COMMIT')", 'No payment has been taken'],
    observation:'The food workflow reserves actual stock and separates reservation from payment.',
    next:'Study which steps can transfer to a non-food Customer Door without weakening outlet or return responsibilities.',
  },
] as const

export function eightStudySlot(now = Date.now()) {
  return Math.floor(now / EIGHT_STUDY_PERIOD)
}

export function eightStudyTrack(slot:number) {
  return EIGHT_STUDY_TRACKS[((slot % EIGHT_STUDY_TRACKS.length) + EIGHT_STUDY_TRACKS.length) % EIGHT_STUDY_TRACKS.length]
}

export function eightStudyIntent(command:string){
  return /^(?:what did you learn(?: today)?|what have you learned(?: today)?|(?:show |read )?(?:your |the )?(?:latest )?(?:study brief|research brief|study findings)|what (?:are you studying|did you study))(?:[.!?]+)?$/i.test(command.trim())
}

export type EightStudyReport = {
  changes?:string[]
  source: {sha:string|null;path:string;markersMatched:boolean|null;production:string;security:string;observation:string;next:string}
  research: {topic:string;sources:{title:string;doi:string;year:number|null}[];available:boolean}
  company: {launchWaiting:number|null;launchOlder48h:number|null;settled7d:number|null;next:string;continuity?:EightContinuityEvidence[]}
}

/** Compare observations from the same study track, not unrelated snapshots.
 * These deltas are evidence for a review, not health or revenue conclusions. */
export function compareEightStudies(previous:EightStudyReport|null,current:EightStudyReport):string[]{
  if(!previous)return ['First retained observation for this study track.']
  const changes:string[]=[]
  if(previous.source.sha!==current.source.sha&&current.source.sha)
    changes.push('GitHub main is now '+current.source.sha.slice(0,8)+'; the previous study used '+(previous.source.sha?.slice(0,8)??'an unverified revision')+'.')
  if(previous.source.markersMatched!==current.source.markersMatched)
    changes.push('The selected file’s source evidence changed. Compare both revisions before deciding why.')
  if(previous.source.production!==current.source.production||previous.source.security!==current.source.security)
    changes.push('The reported Production or Security check state changed.')
  const before=previous.company.launchOlder48h, after=current.company.launchOlder48h
  if(before!==null&&after!==null&&before!==after)changes.push('Launch reviews waiting over 48 hours: '+before+' → '+after+'.')
  if(before!==null&&after===null)changes.push('The launch review count could not be verified this cycle.')
  for(const row of current.company.continuity??[]){
    const prior=previous.company.continuity?.find(item=>item.id===row.id)
    const handoff=continuityHandoff(row.id)
    if(!prior||!handoff)continue
    if(prior.waiting!==null&&row.waiting===null)changes.push(handoff.label+': current evidence unavailable.')
    else if(prior.waiting===null&&row.waiting!==null)changes.push(handoff.label+': evidence is readable again ('+row.waiting+' waiting).')
    else if(prior.waiting!==null&&row.waiting!==null&&prior.waiting!==row.waiting)
      changes.push(handoff.label+': '+prior.waiting+' → '+row.waiting+' waiting.')
    else if(prior.older24h!==null&&row.older24h!==null&&prior.older24h!==row.older24h)
      changes.push(handoff.label+': '+prior.older24h+' → '+row.older24h+' older than 24 hours.')
  }
  const seen=new Set(previous.research.sources.map(item=>item.doi))
  const fresh=current.research.sources.filter(item=>!seen.has(item.doi)).length
  if(fresh>0&&previous.research.available)changes.push(fresh+' new bibliographic lead'+(fresh===1?'':'s')+' in the returned shortlist. Verify before use.')
  return changes.length?changes:['No material change in the measured evidence for this track.']
}
