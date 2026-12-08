'use client'
import {useEffect} from 'react'
import {getClientToken} from '@/lib/client-auth'
import {visiblePoll} from '@/lib/visible-poll'
import {runEightBackgroundCheck} from '@/lib/eight-runtime-governor'

/** Low-priority availability refresh. Explicit denials still revoke UI access;
 * transport failures do not erase the current workspace. APIs enforce auth. */
export function useFlameAvailability<T>(endpoint:string,enabled:boolean,onUpdate:(data:T|null)=>void){
 useEffect(()=>{
  if(!enabled)return
  let active=true
  const refresh=async(signal:AbortSignal)=>{
   await runEightBackgroundCheck(signal,async requestSignal=>{
    const token=getClientToken()
    const response=await fetch(endpoint,{cache:'no-store',signal:requestSignal,headers:token?{Authorization:'Bearer '+token}:{}})
    if(!active||requestSignal.aborted)return
    if(response.status===401||response.status===403){onUpdate(null);return}
    if(!response.ok)throw Error('Availability check unavailable')
    const data:T=await response.json()
    if(active&&!requestSignal.aborted)onUpdate(data)
   })
  }
  const stop=visiblePoll(refresh,120000,false,{backoff:true,focusMinMs:15000})
  return ()=>{active=false;stop()}
 },[endpoint,enabled,onUpdate])
}
