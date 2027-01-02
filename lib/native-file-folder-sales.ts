import type {EchoSalesCandidate,EchoSalesAction,EchoSalesCoordination} from '@/lib/echo-model'
/** Local commercial coordination; no provider, contact details or external
 * request is needed. Existing actions are proposals for assigned humans.
 * Never claim a sale is guaranteed. No deceptive pressure or false scarcity.
 * Prefer warm movement; a recorded reply is not permission to contact again.
 */
type Metrics={
 confirmedSales:number;remainingSales:number;daysRemaining:number;directPurchasesPending:number;bridgeDepositsPending:number;
 emailReplied:number;whatsappResponded:number;contactableEmailLeads:number;availableWhatsappProspects:number;
 unpricedConfirmedSales:number;confirmedValueTrx:number
}
const validCount=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
function ageOf(c:EchoSalesCandidate){return typeof c.ageHours==='number'&&Number.isFinite(c.ageHours)&&c.ageHours>=0?c.ageHours:null}
function actionFor(c:EchoSalesCandidate):EchoSalesAction|null{
 const age=ageOf(c)
 if(!c.key||!c.targetRef)return null
 const base={key:c.key,channel:c.channel,ownerRole:c.ownerRole,ownerId:c.ownerId??null,targetRef:c.targetRef}
 if(c.channel==='admin'&&c.ownerRole==='admin'&&['purchase_pending_verification','bridge_payment_pending'].includes(c.stage)){
  return {...base,priority:age!==null&&age>=24?'urgent':'high',actionType:'verify_purchase',
   reason:'A recorded File Folder payment proof is waiting for verification.',
   instruction:'Review the original payment evidence, exact amount, asset and receiving destination. Do not ask the Client to pay again or count it as a sale until authorized verification succeeds.'}
 }
 if(c.channel==='email'&&['replied','sent_no_reply'].includes(c.stage)&&(c.ownerRole==='admin'||c.ownerRole==='bridger')&&c.ownerId){
  return {...base,priority:c.stage==='replied'?'high':'normal',actionType:'review',
   reason:c.stage==='replied'?'A contactable lead with a recorded consent basis has replied.':'A previously contacted email record has no reply; review its current consent.',
   instruction:'Read the original interaction and check current permission and relevance before proposing any follow-up. Do not send anything automatically; if permission is withdrawn, stop.'}
 }
 if(c.channel==='whatsapp'&&['sent','opened','responded'].includes(c.stage)&&c.ownerRole==='bridger'&&c.ownerId){
  return {...base,priority:c.stage==='responded'?'high':'normal',actionType:'review',
   reason:'An existing messaging movement is recorded, but this source does not establish consent.',
   instruction:'Review the original conversation and current permission before any further contact. A phone number, opened message or response is not sufficient authorization for promotional outreach.'}
 }
 return null
}
export function runEchoSalesCoordination(input:{weeklyTarget:number;confirmedSales:number;remainingSales:number;daysRemaining:number;metrics:Record<string,unknown>;candidates:EchoSalesCandidate[]}):EchoSalesCoordination{
 const rank={urgent:0,high:1,normal:2} as const
 const seen=new Set<string>()
 const actions=input.candidates.flatMap(c=>{if(seen.has(c.key))return [];seen.add(c.key);const action=actionFor(c);return action?[{action,age:ageOf(c)??0}]:[]})
  .sort((a,b)=>rank[a.action.priority]-rank[b.action.priority]||Number(b.action.actionType==='verify_purchase')-Number(a.action.actionType==='verify_purchase')||b.age-a.age||a.action.key.localeCompare(b.action.key))
  .slice(0,12).map(x=>x.action)
 return {summary:actions.length?actions.length+' evidence-backed internal review movements prepared. Old payment proofs take precedence over additional acquisition; no contact, approval or sale is performed automatically.':input.remainingSales>0?'No eligible review movement is currently recorded. Inspect acquisition supply, current permissions and payment evidence; no buyer or sale is assumed.':'The recorded target is met. Maintain service quality and review later opportunities without predicting sales.',actions}
}
export function runEightSalesIntelligence(weeklyTarget:number,m:Metrics,echo:EchoSalesCoordination){
 const counts=[weeklyTarget,m.confirmedSales,m.remainingSales,m.daysRemaining,m.directPurchasesPending,m.bridgeDepositsPending,m.emailReplied,m.whatsappResponded,m.contactableEmailLeads,m.availableWhatsappProspects,m.unpricedConfirmedSales]
 if(!counts.every(validCount)||typeof m.confirmedValueTrx!=='number'||!Number.isFinite(m.confirmedValueTrx)||m.confirmedValueTrx<0)
  return {success:false,mode:'native-evidence',message:'Commercial evidence is incomplete. Review original records before treating missing totals as zero.',suggestions:[]}
 const pending=m.directPurchasesPending+m.bridgeDepositsPending
 const reply='Email: '+m.emailReplied+' consent-eligible recorded reply records; WhatsApp: '+m.whatsappResponded+' recorded responses (consent not established by the source).'
 const pace=m.confirmedSales>=weeklyTarget?'Recorded weekly target met.':'Recorded weekly target gap: '+m.remainingSales+' distinct File Numbers, '+m.daysRemaining+' calendar days remaining. No future conversion is promised.'
 // Select a single actionable constraint by evidence stages, not a fabricated
 // causal claim or comparison between unlike counts. Never claim cash income.
 const bottleneck=pending>0?'Payment proof review is the next recorded constraint.':m.emailReplied+m.whatsappResponded>0?'Recorded conversations require authorized human review; replies do not guarantee conversions.':m.contactableEmailLeads>0?'No eligible recent replies or payment proofs are recorded; inspect consented lead quality and offer fit.':'No consent-eligible email supply, replies or pending proofs are recorded; verify acquisition supply before expanding outreach.'
 const suggestions=pending>0?['Resolve original payment proofs before requesting any repeat payment.','Review active, claimed File Folder activation separately from payment approval.','Review genuinely consented replies and demonstrate the appropriate File Folder.']:m.emailReplied+m.whatsappResponded>0?['Review existing conversations and current consent, without sending automatically.','Demonstrate the relevant File Folder capabilities to interested businesses.','Track actual proof and activation before counting an outcome.']:['Inspect approved lead sources and current consent instead of treating phone numbers as qualified buyers.','Prepare a relevant File Folder demonstration for the stated business need.','Record verified conversion and activation outcomes; do not predict income.']
 return {success:true,mode:'native-evidence',message:[
  pace,
  'Recorded gross TRX-equivalent purchase quotes: '+m.confirmedValueTrx.toLocaleString('en-US',{maximumFractionDigits:8})+'; '+m.unpricedConfirmedSales+' confirmed File Numbers have unresolved/contradictory quote values. This is not external cash or profit.',
  'Payment proofs pending: '+pending+' across both recorded channels. '+reply,
  'Acquisition records: '+m.contactableEmailLeads+' consent-eligible email leads; '+m.availableWhatsappProspects+' unused number records, not verified permission.',
  bottleneck,
  'Coverage: Weave database records only. Independent Gmail campaigns and external inboxes were not inspected.',
  'Echo prepared '+echo.actions.length+' internal review movements; no customer contact, payment decision or sale took place from this analysis.'
 ].join('\n'),suggestions}
}
