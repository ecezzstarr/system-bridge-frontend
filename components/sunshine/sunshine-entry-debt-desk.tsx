'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {ECHO_WORKSPACE_OPEN} from '@/lib/echo-workspace'

type Package={id:string;reason:string;evidence_reference:string;state:'requested'|'issued'|'declined'|'claimed'|'closed';requested_amount:string;approved_amount:string|null;claimed_amount:string|null;reviewer_note:string|null;name?:string;role?:string}
type Debt={remaining:string;hasDebt:boolean}
const endpoint='/api/sunshine/entry-debt'
const button='min-h-11 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium disabled:opacity-50'
const field='mt-2 w-full min-w-0 rounded-lg border border-border bg-background p-3 text-sm'
const states={requested:'Awaiting Administrations',issued:'Ready to claim',declined:'Not approved',claimed:'Debt relief recorded',closed:'Debt already cleared'}
export function SunshineEntryDebtDesk({token,admin}:{token:string;admin:boolean}){
 const [data,setData]=useState<{packages:Package[];published:boolean;debt?:Debt|null;canRequest?:boolean;loanReview?:'reconciled'|'needs_reconciliation'|'unverified'}|null>(null)
 const [reason,setReason]=useState('')
 const [evidence,setEvidence]=useState('')
 const [notes,setNotes]=useState<Record<string,string>>({})
 const [verified,setVerified]=useState<Record<string,boolean>>({})
 const [claim,setClaim]=useState(false)
 const [publishConfirmed,setPublishConfirmed]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const lock=useRef(false)
 const load=useCallback(async(signal?:AbortSignal)=>{
   const res=await fetch(endpoint,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal})
   const result=await res.json().catch(()=>null)
   if(!result)throw Error('The package desk could not reach the live service. Refresh the record; do not pay again.')
   if(!res.ok)throw Error(result.error||'Package records unavailable')
   if(!signal?.aborted)setData(result)
 },[token])
 useEffect(()=>{const controller=new AbortController();void load(controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[load])
 async function act(body:Record<string,unknown>){
   if(lock.current)return
   lock.current=true;setBusy(true);setError('');setNotice('')
   try{
     const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
     const result=await res.json().catch(()=>null)
     if(!result)throw Error('Package confirmation is unavailable. Refresh before retrying; no additional payment is required.')
     if(!res.ok)throw Error(result.error||'Package action not confirmed')
     setNotice(result.alreadyRecorded?'This action was already recorded.':result.needsReconciliation?'Review requested. Administrations must reconcile your entry record before issuing the package.':result.state==='closed'?'Your debt had already been cleared. No payment was added.':'Sunshine package updated.')
     setClaim(false)
     setPublishConfirmed(false)
     await load()
   }catch(e){setError(e instanceof Error?e.message:'Unable to confirm package change.');await load().catch(()=>{})}
   finally{setBusy(false);lock.current=false}
 }
 return <section id="sunshine-entry-debt" className="scroll-mt-24 space-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground" data-sunshine-entry-debt>
   <div><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Sunshine · Administrations package</p>
   <h2 className="mt-1 text-lg font-semibold">Returning staff · Account package</h2>
   <p className="mt-2 text-sm text-muted-foreground">{admin?'Verify the returning staff member’s previous participation before issuing a one-time package against their reconciled entry-loan debt.':'If you returned through an approved registration loan, explain your reason. Administrations can issue a package against verified outstanding entry debt.'} The package also covers permanent Agentic-Bridger attainment. No Sunshine task is required; it is not a cash bonus or external withdrawal.</p></div>
   {!admin&&<button type="button" className={button} onClick={()=>window.dispatchEvent(new Event(ECHO_WORKSPACE_OPEN))}>Work with Echo at Sunshine</button>}
   {error&&<p role="alert" className="break-words text-sm text-destructive">{error}</p>}
   {notice&&<p role="status" className="text-sm">{notice}</p>}
   {!data&&!error&&<p role="status">Opening package record…</p>}
   {data&&<div className="space-y-3 rounded-lg border border-border p-3" data-sunshine-package-publication>
     <p className="text-sm font-semibold">{data.published?'Returning staff package published':'Returning staff package not yet published'}</p>
     <p className="text-sm text-muted-foreground">{data.published?'Returning staff may request review using proof of previous participation. Every claim still requires individual approval from Administrations.':admin?'Publish availability to active Agents and Bridgers. They will receive a general notice to check Sunshine; no application is approved and no balance or access changes.':'Administrations has not yet opened new requests. Existing package records can still be reviewed and claimed if already issued.'}</p>
     {admin&&!data.published&&<div className="space-y-2">
       <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={publishConfirmed} onChange={e=>setPublishConfirmed(e.target.checked)}/>I authorize publication of the returning staff package opportunity to Agents and Bridgers, without approving individual claims.</label>
       <button className={button} disabled={busy||!publishConfirmed} onClick={()=>void act({action:'publish',confirmPublication:true})}>Publish returning staff package</button>
     </div>}
   </div>}
   {data&&!admin&&<>
     {data.debt?.hasDebt?<p className="text-sm">Verified outstanding entry debt: <strong>{data.debt.remaining} TRX</strong></p>:<p className="text-sm text-muted-foreground">{data.debt?'No outstanding entry debt.':data.loanReview==='needs_reconciliation'?'Your opening entry loan is verified. Later records need reconciliation. You can request review now with your previous staff proof; Administrations cannot issue or clear debt until the current record is verified.':'No verified opening entry loan was found. Administrations must review your original entry record. Do not take another loan, make an additional payment, or complete a Sunshine task to qualify.'}</p>}
     {data.published&&data.loanReview==='unverified'&&!data.packages.length&&<div className="rounded-lg border border-border p-3 space-y-2 text-sm">
       <p>Submit your previous staff reference as an entry-record review in the Sunshine support case desk. Choose “Another need”, save your private draft, then submit it for Administrations. This is not a job or a payment.</p>
       <Link className={button+' inline-flex items-center'} href="#sunshine-support-case">Open entry-record support</Link>
     </div>}
     {data.published&&data.debt&&!data.canRequest&&!data.packages.length&&<p className="text-sm text-muted-foreground">Your entry debt is cleared and Agentic-Bridger access is already active. No additional package is required.</p>}
     {data.published&&data.canRequest&&!data.packages.length&&<form onSubmit={e=>{e.preventDefault();void act({action:'request',reason,evidenceReference:evidence})}} className="space-y-3">
       <label className="block text-sm">State why you are returning to Weave and your previous staff participation<textarea className={field} value={reason} onChange={e=>setReason(e.target.value)} minLength={12} maxLength={1200} required rows={4}/></label>
       <label className="block text-sm">Previous staff proof or reference<textarea className={field} value={evidence} onChange={e=>setEvidence(e.target.value)} minLength={6} maxLength={240} required rows={2} placeholder="Previous verified staff ID, account or receipt reference"/></label>
       <p className="text-xs text-muted-foreground">Your reason is shared privately with Administrations. Do not enter passwords or bank details.</p>
       <button className={button} disabled={busy||reason.trim().length<12||evidence.trim().length<6}>Request package review</button>
     </form>}
   </>}
   {data&&admin&&!data.packages.length&&<p className="text-sm">No entry-debt requests.</p>}
   {data?.packages.map(item=><article key={item.id} className="space-y-3 rounded-lg border border-border p-3">
     <h3 className="font-semibold break-words">{admin?item.name+' · '+item.role:'My entry-debt package'}</h3>
     <p className="text-sm font-medium">{states[item.state]}</p>
     {item.state==="requested"&&<p className="text-sm">Review ceiling: {item.requested_amount} TRX · only the reconciled outstanding entry debt may be approved, plus Agentic-Bridger attainment</p>}
     <p className="whitespace-pre-wrap break-words text-sm">{item.reason}</p>
     <p className="break-words text-sm">Previous staff proof: {item.evidence_reference}</p>
     {item.reviewer_note&&<p className="break-words text-sm"><strong>Review:</strong> {item.reviewer_note}</p>}
     {item.approved_amount&&<p className="text-sm">Approved debt relief: up to {item.approved_amount} TRX</p>}
     {!admin&&item.state==='requested'&&data?.loanReview==='needs_reconciliation'&&<p className="text-sm text-muted-foreground">Proof received. Administrations must reconcile your entry record before issuing relief. You do not need to complete a task or pay again.</p>}
     {admin&&item.state==='requested'&&<p className="text-sm text-muted-foreground">The review ceiling is not a verified outstanding balance. Verify previous staff participation and reconcile the complete loan record before issuing. If reconciliation is incomplete the issue action stays blocked.</p>}
     {item.claimed_amount&&<p className="text-sm">Applied against entry debt: {item.claimed_amount} TRX</p>}
     {admin&&item.state==='requested'&&<div className="space-y-3">
       <label className="block text-sm">Verification reference and decision reason<textarea value={notes[item.id]||''} onChange={e=>setNotes({...notes,[item.id]:e.target.value})} className={field} maxLength={1200} rows={3}/></label>
       <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={Boolean(verified[item.id])} onChange={e=>setVerified({...verified,[item.id]:e.target.checked})}/>I verified the applicant matches the previous staff identity, confirmed their participation and authorize the package for entry debt and permanent Agentic-Bridger attainment.</label>
       <div className="flex flex-wrap gap-2">
       <button className={button} disabled={busy||!verified[item.id]||(notes[item.id]||'').trim().length<12} onClick={()=>void act({action:'issue',id:item.id,note:notes[item.id],confirmVerifiedReturningStaff:true})}>Issue claimable package</button>
       <button className={button} disabled={busy||(notes[item.id]||'').trim().length<12} onClick={()=>void act({action:'decline',id:item.id,note:notes[item.id]})}>Decline request</button></div>
     </div>}
     {!admin&&item.state==='issued'&&<div className="space-y-2">
        {!data?.debt&&<p className="text-sm text-muted-foreground">Your package is issued, but claiming is temporarily blocked until Administrations reconciles your current entry debt. Refresh after review; no new payment or work is required.</p>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={claim} onChange={e=>setClaim(e.target.checked)}/>Apply the package against my remaining verified entry debt and activate my Agentic-Bridger entitlement. Already cleared costs are not refunded.</label>
        <button className={button} disabled={busy||!claim||!data?.debt} onClick={()=>void act({action:'claim',id:item.id,confirmClaim:true})}>Claim staff package</button>
     </div>}
   </article>)}
   <button className={button} disabled={busy} onClick={()=>{setError('');void load().catch(e=>setError(e.message))}}>Refresh packages</button>
   {!admin&&<Link className="ml-3 text-sm underline" href="/wallet">Open wallet record</Link>}
 </section>
}
