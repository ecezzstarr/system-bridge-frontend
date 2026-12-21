export const REACH_UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// Normalize form strings or JSON numbers once, then compare integer kobo.
export function reachKobo(value:unknown):number|null {
  if(typeof value!=='number'&&typeof value!=='string')return null
  const source=String(value).trim()
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(source))return null
  const [naira,fraction='']=source.split('.')
  return Number(naira)*100+Number(fraction.padEnd(2,'0'))
}
export function reachFunding(total:unknown,received:unknown,deferred:unknown,accepted:boolean){
  const quote=reachKobo(total),paid=reachKobo(received),later=reachKobo(deferred)
  if(quote===null||paid===null||later===null||quote<=0||paid+later!==quote||(later>0&&!accepted))return null
  return {receivedNgn:paid/100,deferredNgn:later/100}
}
export function reachText(value:unknown,min:number,max:number):string|null {
  if(typeof value!=='string')return null
  const s=value.trim()
  return s.length>=min&&s.length<=max?s:null
}
export function reachDueDate(value:unknown,today:string):string|null {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<=today)return null
  const date=new Date(value+'T00:00:00.000Z')
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:null
}
export const REACH_JOB_VIEWS=['forensic','mandate','agent','regional'] as const
export const REACH_JOB_LABELS=['Bank deposit and receipt','Document pickup or delivery','Local in-person errand'] as const

export function reachJobPublication(label:unknown,serviceArea:unknown){
  const area=reachText(serviceArea,2,80)
  return typeof label==='string'&&REACH_JOB_LABELS.includes(label as typeof REACH_JOB_LABELS[number])&&area&&/^[\p{L} .'-]+$/u.test(area)
    ? {jobLabel:label,serviceArea:area} : null
}

/** A plain-language explanation of the existing queue state, not a permission or candidate check. */
export function reachMandatePostedHandoff(view:typeof REACH_JOB_VIEWS[number]|null,row:{
  request_kind:string;status:string;posted_at?:string|null;regional_manager_id?:string|null;received_at_release:number|string|null
}){
  if(view!=='mandate'||row.request_kind!=='lawful_task'||row.status!=='funding_confirmed'||
    !row.posted_at||!row.regional_manager_id||row.received_at_release==null)return null
  return {
    status:'Posted to the recorded regional operation',
    next:'An active, eligible Stability Agent in that operation can claim this job from Agent Work.',
    note:'This does not confirm that an Agent is available. Direct assignment is a separate Mandate action.',
  }
}
