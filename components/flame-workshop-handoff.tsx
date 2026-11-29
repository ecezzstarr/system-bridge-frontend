'use client'

import {useEffect,useSyncExternalStore} from 'react'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useAuth} from '@/lib/auth-provider'
import {getClientToken} from '@/lib/client-auth'
import {notifyFlameUsage} from '@/components/flame-subscription'
import {claimHandoff,dismissHandoff,emptyHandoff,finishHandoff,flameHandoffOwner,getHandoff,scopeHandoff,subscribeHandoff,setFlameDraft,setFlameConsoleOpen} from '@/lib/flame-workshop-handoff'

export function FlameHandoffScope(){
  const {user,isInitialized,isAuthenticated}=useAuth()
  const item=useSyncExternalStore(subscribeHandoff,getHandoff,emptyHandoff)
  useEffect(()=>{
    if(isInitialized)scopeHandoff(isAuthenticated&&user?.id?flameHandoffOwner(user.id,user.role||''):null)
  },[isInitialized,isAuthenticated,user?.id,user?.role])
  useEffect(()=>{
    if(!item||item.state!=='ready')return
    const timer=window.setTimeout(()=>dismissHandoff(item.owner,item.id),Math.max(0,item.expiresAt-Date.now()))
    return()=>window.clearTimeout(timer)
  },[item])
  return null
}

/** A requested operation becomes part of its destination, never an overlay.
 * Arrival alone is not execution or proof of permission. */
export function FlameWorkshopHandoff(){
  const {user,isAuthenticated}=useAuth()
  const pathname=usePathname()
  const item=useSyncExternalStore(subscribeHandoff,getHandoff,emptyHandoff)
  const owner=isAuthenticated&&user?.id?flameHandoffOwner(user.id,user.role||''):''
  if(!item||!owner||item.owner!==owner||item.href!==pathname)return null
  async function run(){
    const pending=claimHandoff(owner,pathname||'',item!.id)
    if(!pending)return
    try{
      const token=getClientToken()
      const response=await fetch('/api/personal-flame',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},signal:AbortSignal.timeout(45000),body:JSON.stringify({message:pending.message,allowExternal:false,requestId:pending.id})})
      const data=await response.json()
      if(response.status===402){
        setFlameDraft(owner,pending.message)
        setFlameConsoleOpen(owner,true)
        window.dispatchEvent(new Event('weave:flame-draft-restored'))
        finishHandoff(pending.id,'Usage units required. The instruction is saved in this tab; continue with Flame to refill and review it again.',true)
        return
      }
      if(!response.ok||data.movement?.state!=='verified'){
        finishHandoff(pending.id,data.movement?.state==='blocked'?String(data.movement.summary):'The operation was not confirmed. Check the original workshop records before retrying.',true)
        return
      }
      finishHandoff(pending.id,String(data.movement.summary))
      if(getHandoff()?.id===pending.id)window.dispatchEvent(new Event('weave:flame-workshop-confirmed'))
    }catch{
      finishHandoff(pending.id,'The result could not be verified. Check the original records before retrying.',true)
    }finally{notifyFlameUsage()}
  }
  return <aside aria-label="Requested Flame operation" className="mx-3 my-3 rounded-xl border border-border bg-background/95 p-3 text-sm sm:mx-6" data-flame-workshop-handoff={item.state}>
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">Flame · Workshop</span><button type="button" onClick={()=>setFlameConsoleOpen(owner,true)} className="text-xs underline underline-offset-4">Continue with Flame</button></div>
    <p className="mt-1 break-words text-muted-foreground" role="status">{item.state==='running'?'Checking the original workshop…':item.result||item.message}</p>
    {item.state==='ready'&&<p className="mt-1 text-xs text-muted-foreground">Nothing has been submitted. The original workshop verifies access and applicable charges.</p>}
    <div className="mt-2 flex flex-wrap gap-2">
      {item.state==='ready'&&<button type="button" onClick={()=>void run()} className="rounded-lg border border-amber-500/50 px-3 py-2 font-medium">{item.kind==='inspection'?'Inspect records':'Confirm operation'}</button>}
      {item.state!=='running'&&<button type="button" onClick={()=>dismissHandoff(owner,item.id)} className="rounded-lg border border-border px-3 py-2">{item.state==='ready'?'Cancel':'Dismiss'}</button>}
    </div>
  </aside>
}
