'use client'
import {useEffect} from 'react'
import {getClientToken} from '@/lib/client-auth'

/** Refresh only lightweight, read-only availability while the workspace is visible. */
export function useFlameAvailability<T>(endpoint:string,enabled:boolean,onUpdate:(data:T|null)=>void){
 useEffect(()=>{
  if(!enabled)return
  let active=true
  let last=Date.now()
  let pending:AbortController|null=null
  async function refresh(){
   if(!active||document.visibilityState!=='visible'||pending||Date.now()-last<15000)return
   last=Date.now()
   const controller=new AbortController()
   pending=controller
   try{
    const token=getClientToken()
    const response=await fetch(endpoint,{cache:'no-store',signal:controller.signal,headers:token?{Authorization:'Bearer '+token}:{}})
    const data: T|null=response.ok?await response.json():null
    if(active&&!controller.signal.aborted)onUpdate(data)
   }catch{if(active&&!controller.signal.aborted)onUpdate(null)}
   finally{if(pending===controller)pending=null}
  }
  const tick=window.setInterval(()=>void refresh(),120000)
  const visible=()=>{void refresh()}
  document.addEventListener('visibilitychange',visible)
  window.addEventListener('focus',visible)
  return()=>{active=false;pending?.abort();window.clearInterval(tick);document.removeEventListener('visibilitychange',visible);window.removeEventListener('focus',visible)}
 },[endpoint,enabled,onUpdate])
}
