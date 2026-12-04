'use client'
import {useEffect,useState} from 'react'

type Evidence={
 state:'not_configured'|'unverified'|'verified'
 commit?:string;artifactSha256?:string;checkedAt?:string;rehearsal?:'healthy'|'rolled_back'
}
export default function NativeRehearsalPanel({token}:{token:string|null|undefined}){
 const [reading,setReading]=useState<{token:string;result:Evidence}|null>(null)
 useEffect(()=>{
  if(!token)return
  const controller=new AbortController()
  let sequence=0
  const read=async()=>{
   const n=++sequence
   try{
    const response=await fetch('/api/admin/native-rehearsal',{signal:controller.signal,cache:'no-store',headers:{Authorization:'Bearer '+token}})
    const result:Evidence=response.ok?await response.json():{state:'unverified'}
    if(!controller.signal.aborted&&n===sequence)setReading({token,result})
   }catch{if(!controller.signal.aborted&&n===sequence)setReading({token,result:{state:'unverified'}})}
  }
  void read()
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void read()},30000)
  return ()=>{controller.abort();window.clearInterval(timer)}
 },[token])
 const evidence=token&&reading?.token===token?reading.result:null
 return <section className="mt-5 rounded-2xl border border-sky-300/20 bg-[#0c1824] p-5" aria-label="Weave-owned release rehearsal">
   <h2 className="text-lg font-black">Weave-owned release rehearsal</h2>
   <p className="mt-2 text-sm text-slate-300">Staging evidence only. It cannot promote source or authorize a production release.</p>
   <p className="mt-2 text-sm" role="status">{!evidence?'Checking staging evidence…':evidence.state==='not_configured'?'Staging evidence is not configured.':evidence.state==='unverified'?'No current verified rehearsal.':evidence.rehearsal==='healthy'?'Verified rehearsal: candidate answered its health check.':'Verified rehearsal: the previous staging release was restored.'}</p>
   {evidence?.state==='verified'&&<div className="mt-3 break-all font-mono text-xs text-slate-300">
    <p>Source {evidence.commit}</p><p>Artifact {evidence.artifactSha256}</p><p>Verified at {evidence.checkedAt}</p>
   </div>}
 </section>
}
