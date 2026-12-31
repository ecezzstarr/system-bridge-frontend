'use client'

import Link from 'next/link'
import {useEffect,useState} from 'react'
import {ArrowUpRight,Radio,RefreshCw} from 'lucide-react'
import {getClientToken} from '@/lib/client-auth'
import {continuityHandoff} from '@/lib/eight-continuity-policy'
import {EIGHT_STUDY_PERIOD} from '@/lib/eight-study-policy'
import styles from './flame-primary-workspace.module.css'

type Signal={
 brief:{slot:number;finishedAt:string;observation:string;next:string;companyNext:string;companyHandoff?:string|null;production:string;security:string}|null
 runningSince:string|null
 latestFinishedAt:string|null
}
const timestamp=(value:string)=>new Date(value).toLocaleString('en-NG',{
 dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos',
})+' UTC+01:00'

export function EightOperationsSignal({active,onReview}:{active:boolean;onReview:()=>void}){
 const [data,setData]=useState<Signal|null>(null)
 const [state,setState]=useState<'loading'|'ready'|'unavailable'|'restricted'>('loading')
 const [checkedAt,setCheckedAt]=useState(0)
 const [refresh,setRefresh]=useState(0)
 useEffect(()=>{
  if(!active)return
  let cancelled=false
  let pending:AbortController|null=null
  let lastAttempt=0
  async function read(){
   if(cancelled||pending||document.visibilityState!=='visible'||Date.now()-lastAttempt<4000)return
   lastAttempt=Date.now()
   const controller=new AbortController()
   pending=controller
   try{
    const token=getClientToken()
    const slot=new URLSearchParams(window.location.search).get('eight-study')
    const query=new URLSearchParams({view:'operations'})
    if(slot&&/^\d{1,10}$/.test(slot))query.set('eight-study',slot)
    const r=await fetch('/api/eight/study?'+query,{signal:controller.signal,cache:'no-store',
     headers:token?{Authorization:'Bearer '+token}:{}})
    if(cancelled||controller.signal.aborted)return
    if(r.status===403){setData(null);setState('restricted');return}
    if(!r.ok)throw Error('Study unavailable')
    const value:Signal=await r.json()
    if(!cancelled&&!controller.signal.aborted){setData(value);setCheckedAt(Date.now());setState('ready')}
   }catch{if(!cancelled&&!controller.signal.aborted)setState('unavailable')}
   finally{if(pending===controller)pending=null}
  }
  void read()
  const timer=window.setInterval(()=>void read(),60000)
  const visible=()=>{void read()}
  document.addEventListener('visibilitychange',visible)
  window.addEventListener('focus',visible)
  window.addEventListener('popstate',visible)
  return ()=>{cancelled=true;pending?.abort();window.clearInterval(timer)
   document.removeEventListener('visibilitychange',visible);window.removeEventListener('focus',visible)
   window.removeEventListener('popstate',visible)}
 },[active,refresh])
 if(state==='restricted')return null
 const runningAge=data?.runningSince?checkedAt-Date.parse(data.runningSince):null
 const stale=data?.latestFinishedAt?checkedAt-Date.parse(data.latestFinishedAt)>EIGHT_STUDY_PERIOD+2*60*60*1000:false
 const status=state==='loading'?'Checking the study record':state==='unavailable'?'Study feed unavailable':
  runningAge!==null?(runningAge>600000?'Cycle started; no finish recorded':'Study in progress'):
  stale?'Latest brief is overdue':data?.brief?'Study recorded':'No completed study yet'
 const brief=data?.brief
 const handoff=continuityHandoff(brief?.companyHandoff)
 return <section className={styles.operationsSignal} aria-label="Eight background activity">
  <header className={styles.signalHeader}>
   <Radio aria-hidden="true" size={15}/><strong>Background study</strong>
   <span role="status">{status}</span>
   <button type="button" className={styles.refreshSignal} aria-label="Refresh study record" onClick={()=>setRefresh(n=>n+1)}><RefreshCw aria-hidden="true" size={15}/></button>
  </header>
  {brief&&<article data-eight-proactive aria-label="Message from Eight" className={styles.signalDispatch}>
   <p className={styles.dispatchTime}>Eight · <time dateTime={brief.finishedAt}>{timestamp(brief.finishedAt)}</time></p>
   <p>{brief.observation}</p>
   <p><strong>Next:</strong> {brief.next}</p>
   {brief.companyNext&&<p><strong>Company next:</strong> {brief.companyNext}</p>}
   <p className={styles.secondary}>GitHub checks: Production {brief.production} · Security {brief.security}. This is not a deployment record.</p>
   <div className={styles.signalActions}>
    {handoff&&<Link href={handoff.href}>Open current queue <ArrowUpRight aria-hidden="true" size={14}/></Link>}
    <Link href="/admin/eight-study">Open study evidence <ArrowUpRight aria-hidden="true" size={14}/></Link>
    <button type="button" onClick={onReview}>Discuss with Eight</button>
   </div>
  </article>}
  {!brief&&state==='ready'&&<p className={styles.signalEmpty}>Eight posts here after a scheduled cycle saves evidence. Opening the console doesn’t start a run.</p>}
 </section>
}
