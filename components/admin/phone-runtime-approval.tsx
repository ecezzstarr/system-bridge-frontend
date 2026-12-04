'use client'
import {useEffect,useRef,useState} from 'react'

const openApp='intent://setup#Intent;scheme=weavephone;package=com.weave.phone.runtime;end'
export default function PhoneRuntimeApproval({token}:{token:string|null}){
 const [request,setRequest]=useState('')
 const [confirmation,setConfirmation]=useState('')
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 const [approved,setApproved]=useState('')
 const [receipt,setReceipt]=useState('')
 const active=useRef(token)
 active.current=token
 useEffect(()=>{
  const value=new URLSearchParams(window.location.hash.slice(1)).get('runtime')||''
  if(value.length===64&&/^[0-9a-f]{64}$/.test(value)){
    setRequest(value)
    window.history.replaceState(null,'',window.location.pathname+window.location.search)
  }
 },[])
 useEffect(()=>{setNotice('');setConfirmation('');setApproved('');setReceipt('')},[token])
 useEffect(()=>{
  if(!token||!approved)return
  const controller=new AbortController()
  const read=async()=>{
   if(document.visibilityState==='hidden')return
   try{
    const r=await fetch('/api/admin/phone-runtime',{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'status',request:approved})})
    if(!r.ok||controller.signal.aborted)return
    const body=await r.json()
    if(!controller.signal.aborted&&active.current===token)setReceipt(typeof body.state==='string'?body.state:'')
   }catch{/* A network failure cannot be displayed as a phone report. */}
  }
  void read()
  const timer=window.setInterval(()=>{void read()},5000)
  document.addEventListener('visibilitychange',read)
  return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',read)}
 },[token,approved])
 async function approve(){
  if(!token||!request||busy||confirmation!=='APPROVE PHONE REHEARSAL')return
  setBusy(true);setNotice('')
  try{
   const r=await fetch('/api/admin/phone-runtime',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({action:'approve',request,confirmation})})
   const body=await r.json()
   if(!r.ok||!body.success)throw Error(body.error||'Approval refused.')
   if(active.current!==token)return
   setApproved(request);setReceipt('approved');setRequest('');setConfirmation('')
   setNotice('Approved for ten minutes. Return to the same phone app and tap Verify and start. Nothing has been started remotely.')
  }catch(error){if(active.current===token)setNotice(error instanceof Error?error.message:'Approval unavailable.')}
  finally{setBusy(false)}
 }
 return <section id="native-companion" className="space-y-3 rounded-3xl border border-cyan-200/30 bg-[#0c2032] p-5" aria-label="Weave Phone Runtime approval">
  <h2 className="font-bold text-[#f2d5a4]">Weave Phone Runtime · Native companion</h2>
  <p className="text-sm text-slate-200">Flame can open this setup guide. A prepared phone must request its own approval. Only the phone can accept it and start the private health rehearsal. This is not a Weave application deployment.</p>
  {request?<form className="space-y-3" onSubmit={e=>{e.preventDefault();void approve()}}>
    <p className="break-all font-mono text-xs">Phone request: {request}</p>
    <label className="block text-sm">Type APPROVE PHONE REHEARSAL
      <input autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-white/15 bg-black/20 px-3"/>
    </label>
    <button disabled={busy||!token||confirmation!=='APPROVE PHONE REHEARSAL'} className="min-h-11 rounded-lg bg-cyan-100 px-4 font-bold text-slate-950 disabled:opacity-45">Approve local rehearsal</button>
  </form>:<p className="text-sm text-slate-300">On a phone with the companion installed, open it and choose Request Administrations approval.</p>}
  {approved&&<p role="status" className="text-sm text-slate-200">{receipt==='healthy'?'The phone reported a passing local health rehearsal. This is not production evidence.':receipt==='not_completed'?'The phone reported that the local rehearsal didn’t complete.':receipt==='expired'?'This approval expired before a result was received.':receipt==='accepted'?'The phone accepted the approval; waiting for its rehearsal result.':'Waiting for the same phone to accept.'}</p>}
  {notice&&<p role="status" className="text-sm text-cyan-100">{notice}</p>}
  <a href={openApp} className="inline-flex min-h-11 items-center rounded-lg border border-cyan-200/30 px-4 text-sm">Open the installed companion</a>
 </section>
}
