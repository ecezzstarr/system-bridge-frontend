/** Fixed operational handoffs, not a financial, approval, or dispatch engine.
 * Persist only aggregate counts; derive routes and labels from this allowlist. */
export const EIGHT_CONTINUITY_HANDOFFS=[
 {id:'folder-proof',label:'File Folder payment proofs',href:'/admin/control-center#bridge',next:'Forensics and Administrations: check the original hash, network, receiving wallet, asset and exact amount before issuing a File Number.'},
 {id:'hope-credit',label:'Verified Hope rewards awaiting credit',href:'/admin/bridging',next:'Forensics: review the verified Mandate evidence and existing ledger reference before crediting a Bridger.'},
 {id:'stability-pay',label:'Verified physical jobs awaiting Agent payment',href:'/weave/reach-delivery?view=forensic',next:'Forensics: review verified job completion, agreed compensation and the external payment evidence. Do not confuse Client debt with Agent payment.'},
 {id:'hope-review',label:'Hope connections awaiting Mandate review',href:'/admin/bridging',next:'Mandate: review the submitted connection evidence. A File Folder sale is not required to earn a verified bridging reward.'},
 {id:'stability-proof',label:'Stability job evidence awaiting review',href:'/weave/reach-delivery?view=forensic',next:'Forensics: review the original receipt or handoff evidence through Reach and Delivery.'},
 {id:'outreach-fund',label:'Company visits awaiting verified provision',href:'/weave/stability-outreach',next:'Forensics: verify actual reserved reward and transport before opening the visit to Agents.'},
 {id:'outreach-review',label:'Business visits awaiting Mandate review',href:'/weave/stability-outreach',next:'Mandate: independently confirm the willing conversation and consented handoff.'},
 {id:'outreach-pay',label:'Verified business visits awaiting payout record',href:'/weave/stability-outreach',next:'Forensics: inspect actual payout evidence and exact amount. This is not a File Folder sale.'},
 {id:'launch-review',label:'Client launch reviews waiting',href:'/flame/launch',next:'Review the Client launch evidence and current offer through the authorized workshop.'},
] as const
export type EightContinuityId=typeof EIGHT_CONTINUITY_HANDOFFS[number]['id']
export type EightContinuityEvidence={id:EightContinuityId;waiting:number|null;older24h:number|null}
export function continuityHandoff(id:unknown){return EIGHT_CONTINUITY_HANDOFFS.find(queue=>queue.id===id)}
export function nextContinuityHandoff(evidence:readonly EightContinuityEvidence[]){
 const valid=EIGHT_CONTINUITY_HANDOFFS.flatMap(queue=>{
  const row=evidence.find(item=>item.id===queue.id)
  return row&&row.waiting!==null&&row.waiting>0?[{...queue,...row}]:[]
 })
 return valid.find(row=>(row.older24h??0)>0)??valid[0]??null
}
export function continuityNext(evidence:readonly EightContinuityEvidence[]):string {
 const next=nextContinuityHandoff(evidence)
 const unknown=EIGHT_CONTINUITY_HANDOFFS.filter(queue=>!evidence.find(row=>row.id===queue.id&&row.waiting!==null)).length
 if(next)return next.label+': '+next.waiting+' waiting'+(next.older24h!==null?' ('+next.older24h+' older than 24 hours)':'')+'. '+next.next+(unknown?' '+unknown+' other queue'+(unknown===1?' is':'s are')+' unverified.':'')
 return unknown?'No waiting handoff was found in readable queues; '+unknown+' queue'+(unknown===1?' is':'s are')+' unverified. Open recovery or the owning workshop to check access.':'No waiting handoffs in the checked queues at the observation time. Review work as new evidence arrives.'
}
