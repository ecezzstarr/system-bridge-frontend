'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import type {LaunchState} from '@/lib/flame-launch'

type Case = {id:string;offer:string;door_slug:string|null;door_state:'live'|'not_verified';availability:'confirmed'|'unavailable'|'unknown';stock_checked_at:string|null;state:LaunchState;revision:number;my_review:boolean;decision_note:string|null;draft:string|null}
type Offer = {id:string;offer:string;door:string|null}
const states:Record<LaunchState,string>={draft:'Waiting for Client consent',shared:'Ready for internal submission',submitted:'Waiting for A Time',reviewing:'Under review',approved:'Approved internally',changes_requested:'Changes requested',closed:'Closed'}
const input='w-full rounded-lg border border-border bg-background p-2.5'
const button='inline-flex min-h-11 items-center rounded-lg border border-border px-3 py-2 text-sm font-medium disabled:opacity-50'
const path='/api/flame/launch'

export function LaunchMovement({compact=false}:{compact?:boolean}){
  const {token,user,isInitialized}=useAuth()
  if(!isInitialized)return <p role="status">Opening launch work…</p>
  if(!token||!user)return <p>Sign in to open launch work.</p>
  return <LaunchDesk key={user.id+':'+user.role} token={token} role={user.role??''} compact={compact}/>
}
function LaunchDesk({token,role,compact}:{token:string;role:string;compact:boolean}){
  const [cases,setCases]=useState<Case[]>([])
  const [offers,setOffers]=useState<Offer[]>([])
  const [item,setItem]=useState('')
  const [draft,setDraft]=useState('')
  const [notes,setNotes]=useState<Record<string,string>>({})
  const [stock,setStock]=useState<Record<string,string>>({})
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const entry=useRef<{key:string;id:string}|null>(null)
  const load=useCallback(async(signal?:AbortSignal)=>{
    const res=await fetch(path,{headers:{Authorization:'Bearer '+token},signal,cache:'no-store'})
    const data=await res.json()
    if(!res.ok)throw Error(data.error||'Launch status unavailable.')
    if(!signal?.aborted){setCases(data.cases);setOffers(data.offers)}
  },[token])
  useEffect(()=>{
    const control=new AbortController()
    void load(control.signal).catch(e=>{if(!control.signal.aborted)setError(e.message)}).finally(()=>{if(!control.signal.aborted)setLoading(false)})
    return ()=>control.abort()
  },[load])
  async function update(payload:Record<string,unknown>,message:string){
    if(lock.current)return
    lock.current=true;setBusy(true);setNotice('');setError('')
    try{
      const res=await fetch(path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)})
      const data=await res.json()
      if(!res.ok){
        if(res.status===409)await load().catch(()=>{})
        throw Error(data.error||'The change was not confirmed.')
      }
      if(payload.action==='create'){setDraft('');entry.current=null}
      setNotice(message)
      try{await load()}catch{setError('Saved. Refresh to see the updated case.')}
    }catch(e){setError(e instanceof Error?e.message:'Status uncertain. Refresh before retrying.')}
    finally{lock.current=false;setBusy(false)}
  }
  function create(){
    const key=JSON.stringify([item,draft.trim()])
    if(entry.current?.key!==key)entry.current={key,id:crypto.randomUUID()}
    void update({id:entry.current.id,action:'create',itemId:item,draft},'Draft saved for the Client to review. Nothing was posted.')
  }
  return <div className="space-y-4">
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {loading&&<p role="status" className="text-sm">Checking launch records…</p>}
    {!compact&&role==='bridger'&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();create()}}>
      <label className="block text-sm">Client’s live product offer<select className={input} value={item} onChange={e=>setItem(e.target.value)} required>
        <option value="">Select an offer</option>{offers.map(o=><option key={o.id} value={o.id}>{o.door||'Customer Door'} · {o.offer}</option>)}
      </select></label>
      {!loading&&!offers.length&&<p className="text-sm text-muted-foreground">No live product offers from your connected Clients.</p>}
      <button type="button" className={button} disabled={busy||!item||!!draft.trim()} onClick={()=>{
        const selected=offers.find(o=>o.id===item)
        if(selected)setDraft(('Discover '+selected.offer+(selected.door?' at '+selected.door:'')+'. Open the Customer Door to see the latest offer details.').slice(0,2000))
      }}>Prepare a starter caption</button>
      <label className="block text-sm">Launch draft<textarea className={input} value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} minLength={12} rows={4} required/></label>
      <p className="text-sm text-muted-foreground">The Client will see this draft. It will only go to A Time if the Client consents and you submit it.</p>
      <button className={button} disabled={busy||!item||draft.trim().length<12}>Save draft for Client review</button>
    </form>}
    <button className={button} disabled={busy||loading} onClick={()=>{setError('');void load().catch(e=>setError(e.message))}}>Refresh launch status</button>
    {!loading&&!cases.length&&<p className="text-sm text-muted-foreground">No cases to show for your position.</p>}
    {cases.slice(0,compact?3:40).map(c=>{
      const act=(action:string,extra:Record<string,unknown>,msg:string)=>void update({id:c.id,revision:c.revision,action,...extra},msg)
      return <article key={c.id} className="space-y-2 border-t border-border pt-3">
        <h3 className="font-medium break-words">{c.offer} <span className="text-xs text-muted-foreground">· {c.id.slice(0,8)}</span></h3>
        <p className="text-sm">{states[c.state]}</p>
        <ul className="space-y-1 text-sm">
          <li>Dream Lovely: {c.door_state==='live'&&c.door_slug?<a className="underline" href={'/market/'+encodeURIComponent(c.door_slug)+'?checkout=1'}>Live Customer Door and unchanged offer</a>:'Door or offer not verified'}</li>
          <li>Stability: {c.availability==='confirmed'?'Availability confirmed by the assigned Agent':c.availability==='unavailable'?'Assigned Agent reported unavailable':'Availability not confirmed'}</li>
          <li>A Time: {c.decision_note||'No decision recorded'}</li>
        </ul>
        {c.stock_checked_at&&<p className="text-xs text-muted-foreground">Availability checked <time dateTime={c.stock_checked_at}>{new Date(c.stock_checked_at).toLocaleString()}</time>. This is not a stock reservation.</p>}
        {!compact&&c.draft&&<details><summary className="cursor-pointer text-sm">Read launch draft</summary><p className="whitespace-pre-wrap break-words text-sm">{c.draft}</p></details>}
        {!compact&&role==='client'&&c.state==='draft'&&<button className={button} disabled={busy||c.door_state!=='live'} onClick={()=>act('share',{confirm:true},'Client consent recorded. Nothing was posted.')}>Approve this draft for internal review</button>}
        {!compact&&role==='client'&&c.state!=='closed'&&<button className={button} disabled={busy} onClick={()=>act('close',{},'Case closed. Agent and A Time access was withdrawn.')}>Close and stop sharing</button>}
        {!compact&&role==='bridger'&&c.state==='shared'&&<button className={button} disabled={busy||c.door_state!=='live'} onClick={()=>act('submit',{confirm:true},'Sent to the A Time queue. Nothing was posted.')}>Submit this draft to A Time</button>}
        {!compact&&role==='agent'&&['shared','submitted','reviewing'].includes(c.state)&&<div className="space-y-2">
          <label className="block text-sm">Availability you checked for this offer<select className={input} value={stock[c.id]||''} onChange={e=>setStock({...stock,[c.id]:e.target.value})}>
            <option value="">Choose an observation</option><option value="confirmed">Available now</option><option value="unavailable">Not available</option><option value="unknown">Not verified</option>
          </select></label><button className={button} disabled={busy||!stock[c.id]||c.door_state!=='live'} onClick={()=>act('stock',{confirm:true,availability:stock[c.id]},'Availability observation saved.')}>Record this observation</button>
        </div>}
        {!compact&&role==='admin'&&c.state==='submitted'&&<button className={button} disabled={busy} onClick={()=>act('claim',{},'You are now reviewing this case.')}>Take this review</button>}
        {!compact&&role==='admin'&&c.state==='reviewing'&&c.my_review&&<div className="space-y-2">
          <label className="block text-sm">Decision reason<textarea className={input} rows={3} value={notes[c.id]||''} maxLength={1200} onChange={e=>setNotes({...notes,[c.id]:e.target.value})}/></label>
          <div className="flex flex-wrap gap-2"><button className={button} disabled={busy||(notes[c.id]||'').trim().length<12||c.availability!=='confirmed'||c.door_state!=='live'} onClick={()=>act('decide',{confirm:true,decision:'approved',note:notes[c.id]},'Internal approval recorded. Nothing was posted.')}>Approve for preparation</button>
          <button className={button} disabled={busy||(notes[c.id]||'').trim().length<12} onClick={()=>act('decide',{confirm:true,decision:'changes_requested',note:notes[c.id]},'Changes requested. Nothing was posted.')}>Request changes</button></div>
        </div>}
      </article>
    })}
    <p className="text-sm text-muted-foreground">This workflow does not post publicly, reserve stock, or take payment.</p>
  </div>
}
