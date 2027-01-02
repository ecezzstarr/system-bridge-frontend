'use client'
import { useEffect, useRef, useState } from 'react'
import { fetchJsonWithTimeout } from '@/lib/fetch-with-timeout'
import type { PhoneAlertStatus } from '@/lib/phone-alerts'
import { forgetPhoneSubscription, rememberPhoneSubscription, replacePhoneSubscription, waitForPhoneLogout } from '@/lib/phone-alert-device'

export function PhoneNotifications({ account,token,status,onBegin,onUpdate }: { account:string; token:string; status:PhoneAlertStatus; onBegin:()=>void; onUpdate:()=>void }) {
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  const checkActive=()=>{if(!alive.current)throw new Error('Notification settings closed.')}
  const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'}
  const enable=async()=>{
    setBusy(true);setMessage('');onBegin()
    try{
      // Permission is requested only from this explicit button.
      if(Notification.permission==='default')await Notification.requestPermission()
      checkActive()
      if(Notification.permission!=='granted')throw new Error('Phone notifications are not allowed. Check your device settings.')
      await waitForPhoneLogout()
      checkActive()
      const {response,data}=await fetchJsonWithTimeout('/api/notifications/push',{headers,cache:'no-store'})
      if(!response.ok)throw new Error(data?.error==='Phone notifications are not enabled on this host'?'Background alerts are not enabled on this host. Your inbox still works.':'Phone notifications unavailable. Try again.')
      checkActive()
      const registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'})
      await navigator.serviceWorker.ready
      checkActive()
      const key=Uint8Array.from(atob(data.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
      checkActive()
      const subscription=await replacePhoneSubscription(registration,key)
      checkActive()
      const saved=await fetchJsonWithTimeout('/api/notifications/push',{method:'POST',headers,body:JSON.stringify(subscription.toJSON())})
      if(!saved.response.ok||saved.data?.success!==true)throw new Error('Could not save phone notifications. Try again.')
      await rememberPhoneSubscription(account,token,subscription)
      setMessage('Phone alerts saved. Checking this account’s device registration.')
    }catch(error){setMessage(error instanceof Error?error.message:'Could not enable phone notifications. Try again.')}
    finally{if(alive.current){setBusy(false);onUpdate()}}
  }
  const disable=async()=>{
    setBusy(true);setMessage('');onBegin()
    try{
      await waitForPhoneLogout()
      checkActive()
      const registration=await navigator.serviceWorker.getRegistration('/')
      const subscription=await registration?.pushManager.getSubscription()
      if(subscription){
        checkActive()
        const saved=await fetchJsonWithTimeout('/api/notifications/push',{method:'DELETE',headers,body:JSON.stringify({endpoint:subscription.endpoint})})
        if(!saved.response.ok||saved.data?.success!==true)throw new Error('Could not remove account registration. Try again.')
        checkActive()
        await subscription.unsubscribe()
        if(await registration?.pushManager.getSubscription())throw new Error('Could not turn off this browser subscription. Check your device settings.')
      }
      forgetPhoneSubscription(account)
      setMessage('Phone alerts turned off on this device. In-app alerts still work.')
    }catch(error){setMessage(error instanceof Error?error.message:'Could not turn off phone alerts. Try again.')}
    finally{if(alive.current){setBusy(false);onUpdate()}}
  }
  return <section className="weave-notice-phone" aria-label="Background phone alerts">
    <p className="text-sm font-bold">Phone alerts</p>
    <p role="status" className="weave-notice-muted mt-1 mb-2 text-sm leading-5">{status.message}</p>
    <p className="weave-notice-muted text-xs leading-5 mb-2">For a ringing pop-up when Weave is closed or open, enable phone alerts and allow sound and pop on screen in your phone’s app/browser notification settings. Silent mode and Do Not Disturb are respected.</p>
    <p className="weave-notice-muted text-xs leading-5 mb-2">Without verified phone alerts, new messages use an in-app pop-up and the River &amp; Birds sound while Weave is open. An unverified connection keeps the inbox available without a second alert.</p>
    {!!message&&<p aria-live="polite" className="weave-notice-muted mb-2 text-sm">{message}</p>}
    <div className="flex flex-wrap gap-2">
      {status.canEnable&&<button type="button" disabled={busy} onClick={()=>void enable()} className="weave-notice-control">{busy?'Please wait…':'Enable phone notifications'}</button>}
      {status.canDisable&&<button type="button" disabled={busy} onClick={()=>void disable()} className="weave-notice-control">Turn off phone alerts</button>}
      <button type="button" disabled={busy} onClick={()=>{setMessage('');onUpdate()}} className="weave-notice-control">Check phone alerts</button>
    </div>
  </section>
}
