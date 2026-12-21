'use client'
import {useEffect,useRef,useState} from 'react'
import {getClientToken} from '@/lib/client-auth'

type RecordRow={key:string;kind:string;at:string;title:string;detail:string;evidence:string}
type Cursor={beforeAt:string;beforeKey:string}
const categories=[['all','All movement'],['construction','Construction'],['system','Systems'],['order','Orders'],['settlement','Settlements'],['legion_report','Legion reports']]
export default function FileFolderFormationHistory(){
  const [open,setOpen]=useState(false)
  const [kind,setKind]=useState('all')
  const [query,setQuery]=useState('')
  const [rows,setRows]=useState<RecordRow[]>([])
  const [next,setNext]=useState<Cursor|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef<AbortController|null>(null)
  const ownerToken=useRef<string|null>(null)
  const load=async(cursor?:Cursor)=>{
    pending.current?.abort()
    const controller=new AbortController()
    pending.current=controller
    const token=getClientToken()
    if(!cursor||token!==ownerToken.current){setRows([]);setNext(null)}
    if(!token){setError('Sign in as the File Folder owner.');setBusy(false);return}
    if(cursor&&token!==ownerToken.current){setError('Account changed. Refresh the history.');setBusy(false);return}
    ownerToken.current=token
    setBusy(true);setError('')
    try{
      const params=new URLSearchParams({view:'formation',kind,q:query})
      if(cursor){params.set('beforeAt',cursor.beforeAt);params.set('beforeKey',cursor.beforeKey)}
      const response=await fetch('/api/client/presence-continuity?'+params.toString(),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Formation records unavailable')
      if(!controller.signal.aborted&&getClientToken()===token){
        setRows(previous=>cursor?[...previous,...data.formation.records.filter((r:RecordRow)=>!previous.some(p=>p.key===r.key))]:data.formation.records)
        setNext(data.formation.next)
      }else if(!controller.signal.aborted){setRows([]);setNext(null);setError('Account changed. Refresh the history.')}
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Formation records unavailable')}
    finally{if(!controller.signal.aborted)setBusy(false)}
  }
  useEffect(()=>{
    if(!open){setRows([]);setNext(null);return}
    void load()
    return ()=>pending.current?.abort()
  // Reload on an explicit category/search change; no telemetry is collected.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[open,kind,query])
  useEffect(()=>{
    if(!open)return
    const checkOwner=()=>{
      if(ownerToken.current!==getClientToken()){
        pending.current?.abort()
        ownerToken.current=null
        setRows([]);setNext(null);setBusy(false);setOpen(false)
      }
    }
    window.addEventListener('storage',checkOwner)
    window.addEventListener('focus',checkOwner)
    const timer=window.setInterval(checkOwner,1000)
    return ()=>{window.removeEventListener('storage',checkOwner);window.removeEventListener('focus',checkOwner);window.clearInterval(timer)}
  },[open])
  const exportLoaded=()=>{
    if(!ownerToken.current||getClientToken()!==ownerToken.current){setRows([]);setNext(null);setError('Account changed. Refresh the history.');return}
    const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),scope:'loaded formation history records',records:rows},null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob)
    const link=document.createElement('a');link.href=url;link.download='weave-formation-history.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <section aria-label="Presence formation history" className="mt-5 border-t border-white/10 pt-4">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="min-h-11 text-sm font-semibold text-sky-100">
      {open?'Close':'Open'} Presence · Formation history
    </button>
    <p className="text-xs leading-5 text-slate-400">Your recorded work develops into a searchable history automatically. No diary or additional typing is required.</p>
    {open&&<>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="min-w-0 flex-1 text-xs text-slate-300">Search recorded activity
          <input value={query} maxLength={160} onChange={e=>setQuery(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-white/20 bg-black/20 p-2 text-white" placeholder="Search systems or work"/>
        </label>
        <label className="text-xs text-slate-300">Category
          <select value={kind} onChange={e=>setKind(e.target.value)} className="mt-1 block min-h-11 rounded-lg border border-white/20 bg-[#07141b] p-2 text-white">{categories.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={()=>void load()} className="min-h-11 text-xs font-semibold text-sky-200">Refresh</button>
        <button type="button" disabled={busy||!rows.length} onClick={exportLoaded} className="min-h-11 text-xs font-semibold text-sky-200 disabled:opacity-50">Export loaded records</button>
      </div>
      {error&&<p role="alert" className="text-xs text-amber-200">{error}</p>}
      {busy&&<p role="status" className="text-xs text-slate-400">Reading records…</p>}
      {!busy&&!error&&!rows.length&&<p className="text-xs text-slate-400">No matching retained records.</p>}
      <ol className="mt-2 space-y-2">{rows.map(row=><li key={row.key} className="rounded-xl border border-white/10 p-3">
        <p className="text-xs font-semibold text-white">{row.title}</p>
        <p className="text-xs text-slate-300">{row.detail}</p>
        <p className="mt-1 text-[10px] text-slate-400">{new Date(row.at).toLocaleString()} · {row.evidence==='self_reported'?'Self-reported':row.evidence==='verified'?'Verified source record':'Recorded, not proof of outcome'}</p>
      </li>)}</ol>
      {next&&<button type="button" disabled={busy} onClick={()=>void load(next)} className="mt-2 min-h-11 text-xs font-semibold text-sky-200 disabled:opacity-50">Load older records</button>}
      <p className="mt-3 text-[11px] leading-5 text-slate-400">Only retained File Folder source records are shown. No private conversations, inferred emotions or external surveillance. Export covers the records loaded above; official records are not changed.</p>
    </>}
  </section>
}
