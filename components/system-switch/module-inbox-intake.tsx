'use client'
import {useState} from 'react'
import {getClientToken} from '@/lib/client-auth'

export default function ModuleInboxIntake({systemId,events,onWorldChange,onRefresh,onOrders}:{
  systemId:string;events:unknown;onWorldChange:(world:any)=>void;onRefresh:()=>Promise<boolean>;onOrders:()=>void
}){
  const [busy,setBusy]=useState('')
  const [confirmed,setConfirmed]=useState<string[]>([])
  const [message,setMessage]=useState('')
  const [refreshing,setRefreshing]=useState(false)
  const refresh=async()=>{
    if(refreshing||busy)return
    setRefreshing(true);setMessage('')
    try{setMessage(await onRefresh()?'Request inbox refreshed.':'Request inbox could not be refreshed. Existing records have been preserved.')}
    catch{setMessage('Request inbox could not be refreshed. Existing records have been preserved.')}
    finally{setRefreshing(false)}
  }
  const rows=Array.isArray(events)?events.filter(event=>event.target_system_id===systemId&&
    event.event_type==='customer_request'&&event.contract_key==='customer_request'):null
  const accept=async(eventId:string)=>{
    if(busy||refreshing)return
    setBusy(eventId);setMessage('')
    try{
      const token=getClientToken()
      if(!token)throw Error('Client login required.')
      const response=await fetch('/api/client/file-folder-world',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({action:'accept_customer_request',system_id:systemId,event_id:eventId}),
      })
      const receipt=await response.json()
      if(!response.ok||!receipt.success||!receipt.entryId)throw Error(receipt.error||'Request intake not confirmed. Retry the same received event.')
      setConfirmed(previous=>previous.includes(eventId)?previous:[...previous,eventId])
      try{
        const refresh=await fetch('/api/client/file-folder-world',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
        const snapshot=await refresh.json()
        if(!refresh.ok||!snapshot.world)throw Error('Queue unavailable')
        onWorldChange(snapshot.world)
        setMessage(receipt.alreadyRecorded?'Existing work item restored; no duplicate created.':'Customer request added to your work queue.')
      }catch{setMessage('Work item recorded. Refresh the File Folder if the queue does not update.')}
    }catch(error:any){setMessage(error?.message||'Could not confirm intake. Retry the same received event.')}
    finally{setBusy('')}
  }
  return <section data-operations-request-intake className="border-b border-emerald-300/20 p-5 text-white">
    <h3 className="font-bold">Incoming Customer Door requests</h3>
    <p className="mt-2 text-xs leading-5 text-slate-400">Add a received request to this Operations Board for review. This does not verify payment, reserve a time, contact a customer or fulfil an order.</p>
    <button type="button" onClick={onOrders} className="mt-3 min-h-11 rounded-lg border border-emerald-200/35 px-3 text-xs text-emerald-100">Open Orders and earnings</button>
    <button type="button" onClick={()=>void refresh()} disabled={refreshing||Boolean(busy)} className="ml-2 mt-3 min-h-11 rounded-lg border border-emerald-200/35 px-3 text-xs text-emerald-100 disabled:opacity-45">{refreshing?'Refreshing requests…':'Refresh requests'}</button>
    {rows===null?<p role="status" className="mt-3 text-xs text-amber-200">Request inbox not retrieved. Use Refresh requests.</p>:
      rows.length===0?<p className="mt-3 text-xs text-slate-400">No received requests for this Operations Board.</p>:
      <ul className="mt-3 space-y-2">{rows.map(event=>{
        const recorded=event.status==='processed'||confirmed.includes(event.id)
        const reference=String(event.source_event_key||'').replace('customer-store-order:','')
        return <li key={event.id} className="rounded-lg border border-emerald-200/15 p-3">
          <div className="text-sm font-semibold break-words">Customer request · {reference.slice(-8)}</div>
          <p className="mt-1 text-xs text-slate-400">{recorded?'Work item recorded':event.status==='received'?'Received · awaiting review':String(event.status).replaceAll('_',' ')}</p>
          {event.status==='received'&&!recorded&&<button type="button" aria-label={'Add request '+reference.slice(-8)+' to work queue'}
            disabled={Boolean(busy)||refreshing} onClick={()=>void accept(event.id)}
            className="mt-2 min-h-11 rounded-lg bg-emerald-300 px-4 text-xs font-bold text-slate-950 disabled:opacity-45">{busy===event.id?'Recording…':'Add to work queue'}</button>}
        </li>
      })}</ul>}
    {message&&<p role="status" aria-live="polite" className="mt-3 text-xs text-emerald-100">{message}</p>}
  </section>
}
