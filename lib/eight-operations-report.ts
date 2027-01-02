import 'server-only'
import type {Pool,PoolClient} from 'pg'
import {getPool} from '@/lib/db'
import {readEightContinuity,unknownEightContinuity,assertEightEvidenceRelations} from '@/lib/eight-continuity'
import {EIGHT_CONTINUITY_HANDOFFS, type EightContinuityEvidence} from '@/lib/eight-continuity-policy'
import {readFlameProviderRevenue,readFlameProviderActivities} from '@/lib/flame-provider-report'

type Count=number
type FolderEvidence={
 pending:Count; pendingOlder:Count; confirmed14d:Count
 active14d:Count; activationGap:Count; gapOlder:Count; incomplete:Count
}
type WalletEvidence={tron:Count; tronOlder:Count; paystack:Count; paystackOlder:Count}
type WithdrawalEvidence={pending:Count; older:Count}
type Revenue=Awaited<ReturnType<typeof readFlameProviderRevenue>>
type Activities=Awaited<ReturnType<typeof readFlameProviderActivities>>
type Evidence={
 observedAt:string|null; direct:FolderEvidence|null; bridge:FolderEvidence|null
 wallet:WalletEvidence|null; withdrawal:WithdrawalEvidence|null; door:Count|null; replies:Count|null
 continuity:EightContinuityEvidence[]; revenue:Revenue|null; activities:Activities|null
}

// Channel records are reported separately. File Numbers are deduplicated within
// each source, not summed across sources; neither purchase status nor funding
// requests prove external cash. Confirmed-but-unclaimed folders are actionable.
const directFolders=`WITH records AS (
 SELECT file_number,client_id,created_at,confirmed_at AS decided_at,
 status,confirmed_by IS NOT NULL AS decided_by
 FROM file_folder_purchases
 ), qualified AS (
 SELECT file_number, max(decided_at) AS decided_at,
 bool_or(EXISTS(
   SELECT 1 FROM client_file_folders f JOIN users u ON u.id=f.client_id
   WHERE f.file_number=r.file_number AND f.client_id=r.client_id
     AND u.file_number=f.file_number AND u.role='client' AND u.is_active=true
     AND f.status='active' AND f.claimed_at IS NOT NULL
 )) AS activated
 FROM records r WHERE status='confirmed' AND decided_at<=now()
 AND decided_by AND nullif(trim(file_number),'') IS NOT NULL
 GROUP BY file_number
 ) SELECT
 (SELECT count(*)::int FROM records WHERE status='pending_admin_confirmation') AS pending,
 (SELECT count(*)::int FROM records WHERE status='pending_admin_confirmation'
  AND created_at<now()-interval '24 hours') AS pending_older,
 count(*) FILTER (WHERE decided_at>=now()-interval '14 days')::int AS confirmed_14d,
 count(*) FILTER (WHERE decided_at>=now()-interval '14 days' AND activated)::int AS active_14d,
 count(*) FILTER (WHERE NOT activated)::int AS activation_gap,
 count(*) FILTER (WHERE NOT activated AND decided_at<now()-interval '24 hours')::int AS gap_older,
 (SELECT count(*)::int FROM records WHERE status='confirmed'
  AND (nullif(trim(file_number),'') IS NULL OR decided_at IS NULL OR decided_at>now() OR NOT decided_by)) AS incomplete
 FROM qualified`

const bridgeFolders=`WITH records AS (
 SELECT file_number,created_at,verified_at AS decided_at,status
 FROM bridge_deposits
 ), qualified AS (
 SELECT file_number,max(decided_at) AS decided_at,
 bool_or(EXISTS(
   SELECT 1 FROM client_file_folders f JOIN users u ON u.id=f.client_id
   WHERE f.file_number=r.file_number AND u.file_number=f.file_number
     AND u.role='client' AND u.is_active=true
     AND f.status='active' AND f.claimed_at IS NOT NULL
 )) AS activated
 FROM records r WHERE status='approved' AND decided_at<=now()
 AND nullif(trim(file_number),'') IS NOT NULL GROUP BY file_number
 ) SELECT
 (SELECT count(*)::int FROM records WHERE status='pending') AS pending,
 (SELECT count(*)::int FROM records WHERE status='pending' AND created_at<now()-interval '24 hours') AS pending_older,
 count(*) FILTER (WHERE decided_at>=now()-interval '14 days')::int AS confirmed_14d,
 count(*) FILTER (WHERE decided_at>=now()-interval '14 days' AND activated)::int AS active_14d,
 count(*) FILTER (WHERE NOT activated)::int AS activation_gap,
 count(*) FILTER (WHERE NOT activated AND decided_at<now()-interval '24 hours')::int AS gap_older,
 (SELECT count(*)::int FROM records WHERE status='approved'
  AND (nullif(trim(file_number),'') IS NULL OR decided_at IS NULL OR decided_at>now())) AS incomplete
 FROM qualified`

const walletQueues=`SELECT
 count(*) FILTER (WHERE d.method='tron' AND u.role='client')::int AS tron,
 count(*) FILTER (WHERE d.method='tron' AND u.role='client' AND d.created_at<now()-interval '24 hours')::int AS tron_older,
 count(*) FILTER (WHERE d.method='paystack')::int AS paystack,
 count(*) FILTER (WHERE d.method='paystack' AND d.created_at<now()-interval '24 hours')::int AS paystack_older
 FROM deposits d JOIN users u ON u.id=d.user_id WHERE d.status='pending'`
const withdrawalQueue=`SELECT count(*)::int AS pending,
 count(*) FILTER (WHERE w.created_at<now()-interval '24 hours')::int AS older
 FROM withdrawal_requests w JOIN users u ON u.id=w.user_id WHERE w.status='pending'`
const leadReplies=`SELECT count(DISTINCT o.lead_id)::int AS replies
 FROM weave_email_outreach o JOIN weave_email_prospect_leads l ON l.id=o.lead_id
 WHERE o.status='replied' AND l.contactable=true AND nullif(trim(l.consent_basis),'') IS NOT NULL
 AND o.replied_at BETWEEN now()-interval '14 days' AND now()`
const doorActivity=`SELECT count(DISTINCT order_id)::int AS orders FROM client_customer_door_settlements
 WHERE created_at BETWEEN now()-interval '14 days' AND now()`

function count(value:unknown):Count{
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw Error('Invalid aggregate')
 return value
}
function folder(row:Record<string,unknown>):FolderEvidence{
 const pending=count(row.pending), pendingOlder=count(row.pending_older),
 confirmed14d=count(row.confirmed_14d), active14d=count(row.active_14d),
 activationGap=count(row.activation_gap),gapOlder=count(row.gap_older),incomplete=count(row.incomplete)
 if(pendingOlder>pending||active14d>confirmed14d||gapOlder>activationGap)throw Error('Invalid aggregate relationship')
 return {pending,pendingOlder,confirmed14d,active14d,activationGap,gapOlder,incomplete}
}
const empty=():Evidence=>({observedAt:null,direct:null,bridge:null,wallet:null,withdrawal:null,door:null,replies:null,
 continuity:unknownEightContinuity(),revenue:null,activities:null})

/** Call only after appointed-workshop authorization. Uses the owning runtime
 * search_path, never a second ledger or public-schema assumption. All reads
 * share one read-only snapshot; each missing relation/grant/timeout is isolated.
 * No schema initialization, model, provider API, outreach or company writes. */
export async function readEightOperations(db:Pick<Pool,'connect'>=getPool()):Promise<Evidence>{
 let conn:PoolClient|undefined
 let discard=false
 const result=empty()
 try{
   conn=await db.connect()
   const c=conn
   await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
   await c.query("SET LOCAL statement_timeout = '1500ms'")
   await c.query("SET LOCAL lock_timeout = '500ms'")
   const {rows:[clock]}=await c.query('SELECT transaction_timestamp() AS at')
   const at=new Date(clock?.at)
   result.observedAt=at.toISOString()
   async function isolated<T>(read:()=>Promise<T>):Promise<T|null>{
     await c.query('SAVEPOINT eight_ops_read')
     try{return await read()}
     catch{await c.query('ROLLBACK TO SAVEPOINT eight_ops_read');return null}
     finally{await c.query('RELEASE SAVEPOINT eight_ops_read')}
   }
   const row=async(text:string,relations:string[])=>{await assertEightEvidenceRelations(c,relations);return (await c.query(text)).rows[0] as Record<string,unknown>}
   result.direct=await isolated(async()=>folder(await row(directFolders,['file_folder_purchases','client_file_folders','users'])))
   result.bridge=await isolated(async()=>folder(await row(bridgeFolders,['bridge_deposits','client_file_folders','users'])))
   result.wallet=await isolated(async()=>{
     const w=await row(walletQueues,['deposits','users']),tron=count(w.tron),tronOlder=count(w.tron_older),
       paystack=count(w.paystack),paystackOlder=count(w.paystack_older)
     if(tronOlder>tron||paystackOlder>paystack)throw Error('Invalid aggregate relationship')
     return {tron,tronOlder,paystack,paystackOlder}
   })
   result.withdrawal=await isolated(async()=>{
     const w=await row(withdrawalQueue,['withdrawal_requests','users']),pending=count(w.pending),older=count(w.older)
     if(older>pending)throw Error('Invalid aggregate relationship')
     return {pending,older}
   })
   result.door=await isolated(async()=>count((await row(doorActivity,['client_customer_door_settlements'])).orders))
   result.replies=await isolated(async()=>count((await row(leadReplies,['weave_email_outreach','weave_email_prospect_leads'])).replies))
   result.continuity=await isolated(()=>readEightContinuity(c))??unknownEightContinuity()
   result.revenue=await isolated(async()=>{await assertEightEvidenceRelations(c,['weave_flame_usage_purchases','ledger_entries']);return readFlameProviderRevenue(c,14,at)})
   result.activities=await isolated(async()=>{await assertEightEvidenceRelations(c,['weave_flame_usage_movements']);return readFlameProviderActivities(c,14,at)})
   return result
 }catch{return empty()}
 finally{
   if(conn){
     try{await conn.query('ROLLBACK')}catch{discard=true}
     conn.release(discard)
   }
 }
}

type Handoff={label:string; count:string; aged:Count; next:string; href:string}
const countString=(value:unknown)=>typeof value==='string'&&/^\d{1,30}$/.test(value)?BigInt(value):null
const trxString=(value:unknown)=>typeof value==='string'&&/^\d{1,30}(?:\.\d{1,12})?$/.test(value)?value:null
function usd(value:bigint){return '$'+(value/BigInt(100)).toString()+'.'+String(value%BigInt(100)).padStart(2,'0')}
function countLabel(value:Count,aged:Count){return value+' waiting ('+aged+' older than 24 hours)'}
function reportEightOperations(r:Evidence){
 const lines:string[]=[
   'A Time · Operating brief',
   r.observedAt?'Live database observation: '+r.observedAt+'.':'No current database observation could be verified.',
   'Dream Lovely · File Folder conversion',
 ]
 const handoffs:Handoff[]=[]
 const unknown:string[]=[]
 const handoff=(label:string,n:Count,aged:Count,next:string,href:string)=>{
   if(n>0)handoffs.push({label,count:String(n),aged,next,href})
 }
 const folderLine=(name:string,f:FolderEvidence|null)=>{
   if(!f){lines.push(name+': evidence unavailable.');unknown.push(name);return}
   lines.push(name+': '+countLabel(f.pending,f.pendingOlder)+' for proof review; '+f.confirmed14d+
    ' distinct confirmed File Numbers in the last 14 days, '+f.active14d+' with matched active, claimed Client records.')
   lines.push(name+' activation: '+f.activationGap+' confirmed File Numbers lack complete active claim evidence; '+f.incomplete+' confirmed records lack full decision evidence.')
   handoff(name+' proof review',f.pending,f.pendingOlder,'Forensics and Administrations: match the original payment evidence, amount, asset and receiving wallet before issuing the File Number. Never ask for a second payment to repair the same proof.','/admin/control-center#bridge')
   handoff(name+' activation review',f.activationGap,f.gapOlder,'Administrations: inspect issued File Numbers and the owning Client registration before correcting any activation. A paid purchase is not proof of an active account.','/admin/file-folder-health')
   handoff(name+' incomplete decision evidence',f.incomplete,0,'Administrations: reconcile the original decision record; do not count it as a new confirmed sale.','/admin/control-center#bridge')
 }
 folderLine('Direct purchase records',r.direct)
 folderLine('Legacy Bridge purchase records',r.bridge)
 lines.push('Channels may overlap; these are recorded File Numbers, not a combined sales total or cash income.')
 lines.push('A Time · Funding and withdrawal review')
 if(r.wallet){
   lines.push('Client TRON deposits: '+countLabel(r.wallet.tron,r.wallet.tronOlder)+'. Paystack deposits: '+countLabel(r.wallet.paystack,r.wallet.paystackOlder)+'. Pending is not verified money or income.')
   handoff('Client TRON deposits',r.wallet.tron,r.wallet.tronOlder,'Forensics: review original proof and exact receipt; use the existing verification workflow.','/admin/client-deposits')
   handoff('Paystack deposits',r.wallet.paystack,r.wallet.paystackOlder,'Administrations: reconcile the original successful charge to its saved deposit once under the authorized workflow.','/admin/control-center#deposits')
 }else {lines.push('Wallet deposit queues: evidence unavailable.');unknown.push('wallet deposit queues')}
 if(r.withdrawal){
   lines.push('Withdrawal approval requests: '+countLabel(r.withdrawal.pending,r.withdrawal.older)+'. Approval is not verified external payout.')
   handoff('Withdrawal approval requests',r.withdrawal.pending,r.withdrawal.older,'Forensics and Administrations: review the existing request and funds under the authorized withdrawal procedure. Keep external payout separate.','/admin/control-center#withdrawals')
 }else {lines.push('Withdrawal approval queue: evidence unavailable.');unknown.push('withdrawal requests')}
 lines.push('Hope and Stability · Work continuity')
 for(const q of EIGHT_CONTINUITY_HANDOFFS){
   // Direct purchase proof is already read from the same snapshot above.
   if(q.id==='folder-proof'&&r.direct)continue
   const item=r.continuity.find(x=>x.id===q.id)
   if(!item||item.waiting===null){lines.push(q.label+': evidence unavailable.');unknown.push(q.label);continue}
   lines.push(q.label+': '+item.waiting+' waiting'+(item.older24h===null?' (age unavailable)':' ('+item.older24h+' older than 24 hours)')+'.')
   handoff(q.label,item.waiting,item.older24h??0,q.next,q.href)
 }
 lines.push('Dream Lovely · Customer Door: '+(r.door===null?'settlement records unavailable':r.door+' distinct order settlement records in the last 14 days')+'. Client commercial activity is not Weave income.')
 if(r.door===null)unknown.push('Customer Door settlements')
 lines.push('A Time · Flame provider')
 const revenue=r.revenue, cents=revenue?countString(revenue.usd_cents):null,
   packs=revenue?countString(revenue.reconciled_purchases):null,
   unmatched=revenue?countString(revenue.unmatched_purchases):null,
   trx=revenue?trxString(revenue.amount_trx):null
 if(cents!==null&&packs!==null&&unmatched!==null&&trx!==null){
   lines.push('Verified gross internal Flame settlement over 14 days: '+usd(cents)+' USD / '+trx+' TRX-equivalent, '+packs+' matched prepaid packs; '+unmatched+' unmatched purchase records.')
   if(unmatched>BigInt(0))handoffs.push({label:'Flame settlement reconciliation',count:String(unmatched),aged:0,next:'Administrations: reconcile purchase and both ledger movements before recognizing gross internal settlement.',href:'/admin/flame-provider'})
 }else{lines.push('Flame settlement evidence unavailable; do not treat as zero income.');unknown.push('Flame settlement')}
 if(r.activities){
   let used=BigInt(0),returned=BigInt(0),reserved=BigInt(0),valid=true
   for(const a of r.activities){
     const n=countString(a.units_used),f=countString(a.units_released),p=countString(a.units_reserved)
     if(n===null||f===null||p===null){valid=false;break}
     used+=n;returned+=f;reserved+=p
   }
   if(valid)lines.push('Metered Flame usage: '+used+' units used and '+returned+' returned over 14 days; '+reserved+' currently reserved.')
   else{lines.push('Flame activity evidence unavailable.');unknown.push('Flame activity')}
 }else{lines.push('Flame activity evidence unavailable.');unknown.push('Flame activity')}
 // A fixed triage: unresolved older customer/staff handoffs before newer ones.
 // No inferred profit, predicted sale or automatic action; all doors require a human review.
 lines.push('Hope · Prospect replies: '+(r.replies===null?'reply evidence unavailable':r.replies+' distinct contactable leads with recorded replies and a recorded consent basis in the last 14 days')+'. Recorded replies are not confirmed sales.')
 lines.push('Reply evidence covers Weave database records only. Independent Gmail campaigns and external inboxes have not been inspected; no conclusion about their replies can be drawn.')
 if(r.replies===null)unknown.push('prospect replies')
 else handoff('Recorded prospect replies',r.replies,0,'Hope and Administrations: inspect the actual conversation, current consent and business need first. Offer the appropriate File Folder only when relevant.','/admin/email-outreach')
 lines.push('Next work · prioritized review')
 const priority=[...handoffs.filter(x=>x.aged>0),...handoffs.filter(x=>x.aged===0)].slice(0,3)
 if(priority.length)priority.forEach((h,i)=>lines.push((i+1)+'. '+h.label+': '+h.count+' to review. '+h.next+' Open '+h.href+'.'))
 else lines.push(unknown.length?'No waiting item in readable queues. Check unavailable evidence before treating the operation as clear.':'No waiting item in these queues at observation time. Review new evidence as it arrives.')
 if(r.direct&&r.bridge&&r.direct.confirmed14d===0&&r.bridge.confirmed14d===0&&r.direct.pending===0&&r.bridge.pending===0)
   lines.push('Growth focus: neither purchase channel recorded confirmed File Numbers in the last 14 days or a pending proof. Review actual consented conversations and demonstrate a suitable File Folder at /admin/file-folder-sales-manager; do not predict a sale.')
 if(cents===BigInt(0)&&packs===BigInt(0)&&unmatched===BigInt(0)&&r.activities?.some(a=>(countString(a.units_used)??BigInt(0))>BigInt(0)))
   lines.push('Growth focus: usage was recorded, but no matched new Flame pack settlement appeared in the 14-day window. Check prepaid balances, provider readiness and purchase usability at /admin/flame-provider before changing pricing.')
 if(unknown.length)lines.push('Unverified evidence: '+unknown.join('; ')+'.')
 lines.push('These observations are not external cash receipts, profit, forecasts or proof that every service works. No record, account, payment, outreach or release was changed.')
 return {message:lines.join('\n'),operationsLinks:[...new Set(priority.map(h=>h.href))]}
}
export function formatEightOperations(r:Evidence){return reportEightOperations(r).message}
export async function readEightOperationsReply(){return reportEightOperations(await readEightOperations())}
