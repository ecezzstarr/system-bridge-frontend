'use client'
import Link from 'next/link'
import PhoneRuntimeApproval from '@/components/admin/phone-runtime-approval'
import {useEffect,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {PHONE_PREVIEW_HEALTH,phoneFlameStep,phoneStageCommands,
 type PhoneFlameStep,type PhoneStagingRelease} from '@/lib/weave-phone-setup'

type Setup={state:'configured'|'invalid'|'waiting';release:PhoneStagingRelease|null}
const button='inline-flex min-h-11 items-center rounded-xl border border-cyan-200/30 px-4 py-2 text-sm font-semibold text-cyan-100 disabled:opacity-45'
const prompts:Record<PhoneFlameStep,string>={check:'Check this phone',prepare:'Show my install step',verify:'Check the local preview',stop:'How do I stop it?',training:'Pair this phone for training'}
export default function PhoneSetupWorkshop(){
 const {user,token,isInitialized}=useAuth()
 const [result,setResult]=useState<{token:string;setup:Setup|null}|null>(null)
 const [step,setStep]=useState<PhoneFlameStep>('check')
 const [input,setInput]=useState('')
 const [notice,setNotice]=useState('')
 const [started,setStarted]=useState(false)
 const [refresh,setRefresh]=useState(0)
 const [android,setAndroid]=useState<boolean|null>(null)
 useEffect(()=>{setAndroid(/android/i.test(navigator.userAgent))},[])
 useEffect(()=>{
  if(!token||user?.role!=='admin')return
  const controller=new AbortController()
  fetch('/api/admin/phone-setup',{signal:controller.signal,cache:'no-store',headers:{Authorization:'Bearer '+token}})
   .then(async response=>{const body=await response.json();return response.ok?body as Setup:null})
   .then(setup=>{if(!controller.signal.aborted)setResult({token,setup})})
   .catch(()=>{if(!controller.signal.aborted)setResult({token,setup:null})})
  return ()=>controller.abort()
 },[token,user?.role,refresh])

 if(!isInitialized)return <main className="p-6 text-white">Opening Phone Setup Workshop…</main>
 if(user?.role!=='admin')return <main className="p-6 text-white">Administrations required.</main>
 const current=token&&result?.token===token?result:null
 const setup=current?.setup
 const commands=phoneStageCommands(setup?.release||null)
 const move=(next:PhoneFlameStep)=>{setStep(next);setNotice('')}
 const submit=(value:string)=>{
  setInput('')
  const q=value.trim().toLowerCase().replace(/[.!?]+$/,'')
  const next=/^(?:next|next step|what next|what do i do next|continue)$/.test(q)?(step==='check'?'prepare':step==='prepare'&&commands?'verify':step):phoneFlameStep(value)
  if(next)move(next)
  else setNotice('Try one of the suggested instructions. Do not enter passwords, tokens or pairing codes here.')
 }
 const command=commands?(started?commands.start:commands.install):null
 const copy=async()=>{
  if(!command)return
  try{await navigator.clipboard.writeText(command);setNotice('Copied. Paste it once in Termux and leave Termux open while testing.')}
  catch{setNotice('The browser did not copy it. Select the line below and copy it manually.')}
 }
 return <main className="min-h-dvh bg-[#081725] px-4 py-7 text-white" data-weave-phone-setup="staging-only">
  <div className="mx-auto max-w-3xl space-y-5">
   <Link href="/admin/sovereign-server" className="text-sm text-cyan-200">← Server Formation</Link>
   <header className="rounded-3xl border border-[#e1c184]/30 bg-[#0e263a] p-5 sm:p-8">
    <p className="text-xs font-bold uppercase tracking-widest text-[#f2d5a4]">A Time · Administrations</p>
    <h1 className="mt-3 text-3xl font-black">Phone Setup Workshop</h1>
    <p className="mt-3 text-sm leading-6 text-slate-200">Ask Flame for the next step. This prepares a private preview on the phone. It does not switch the public site away from Oracle.</p>
   </header>
   <PhoneRuntimeApproval token={token}/>
   <section className="space-y-4 rounded-3xl border border-white/15 bg-[#0c2032] p-5" aria-label="Native Flame phone guide">
    <h2 className="text-lg font-bold text-[#f2d5a4]">Flame · {prompts[step]}</h2>
    <div className="space-y-3 text-sm leading-6" aria-live="polite">
     {step==='check'&&<>
      <p>{android===null?'Checking the browser…':android?'This browser identifies itself as Android. The launcher will separately check ARM64 on the phone.':'This browser does not report Android. Open this workshop from the Android phone you want to test.'}</p>
      <p>A website cannot install Android apps or read whether Termux is installed. You only need to open Termux locally for the launch.</p>
      <button type="button" className={button} onClick={()=>move('prepare')}>Show my setup step</button>
     </>}
     {step==='prepare'&&<>
      {!setup?<p>{current?'I couldn’t verify your workshop access or read its settings. Sign in as an appointed administrator and refresh.':'Reading the staging release…'}</p>:
       !commands?<p>{setup.state==='invalid'?'The staging release settings are incomplete or invalid.':'The company has not pinned an ARM64 staging image yet.'} I won’t generate a launch command until the exact image and release are configured.</p>:<>
        <p>Open <a className="underline" href="https://github.com/termux/termux-app#installation" target="_blank" rel="noreferrer">official Termux</a>. On the first run, the line installs the needed runtime and opens the pinned build. It starts a local preview only; no company database credentials are passed.</p>
        <p className="break-all font-mono text-xs">Pinned source: {setup.release?.releaseSha}</p>
        <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={!started} className={button} onClick={()=>{setStarted(false);setNotice('')}}>First setup</button><button type="button" aria-pressed={started} className={button} onClick={()=>{setStarted(true);setNotice('')}}>Already installed</button></div>
        <pre className="max-w-full overflow-x-auto rounded-xl bg-black/30 p-3 text-xs"><code>{command}</code></pre>
        <button type="button" className={button} onClick={()=>void copy()}>Copy {started?'restart':'one-step setup'}</button>
        <button type="button" className={button+' ml-2'} onClick={()=>move('verify')}>Check the preview</button>
       </>}
      <button type="button" className={button} onClick={()=>{setResult(null);setRefresh(n=>n+1)}}>Refresh release</button>
     </>}
     {step==='verify'&&<>
      <p>Open the local result on this same phone. It must say <strong>healthy</strong> and show the expected release below. This is a process check only; it does not prove database, login or production readiness.</p>
      {commands?<><p className="break-all font-mono text-xs">Expected release: {setup?.release?.releaseSha}</p><a className={button} href={PHONE_PREVIEW_HEALTH} target="_blank" rel="noreferrer">Open local health result</a></>:<p>No staging release is pinned yet.</p>}
      <p>After it works, test again with the screen off and after closing and reopening Termux before considering the phone for longer-running work.</p>
     </>}
     {step==='stop'&&<p>Return to Termux and stop the foreground preview with Ctrl+C. That stops only this phone’s process and does not change Oracle or public traffic.</p>}
     {step==='training'&&<>
      <p>The native Android runtime can verify setup and local health. It cannot train Weave One or host the full platform. To train privately now, use a paired laptop with the training worker installed. Enter the one-time code only into that local worker.</p>
      <div className="flex flex-wrap gap-2"><Link className={button} href="/admin/sovereign-server">Open worker pairing</Link><Link className={button} href="/admin/flame-training">Open Flame Training</Link></div>
     </>}
    </div>
    <div className="flex flex-wrap gap-2">{(Object.keys(prompts) as PhoneFlameStep[]).map(key=><button type="button" key={key} className={button} aria-pressed={step===key} onClick={()=>move(key)}>{prompts[key]}</button>)}</div>
    <form className="flex flex-wrap gap-2" onSubmit={event=>{event.preventDefault();submit(input)}}>
     <input aria-label="Ask Flame about phone setup" className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/25 px-3 text-sm" value={input} onChange={event=>setInput(event.target.value)} maxLength={140} autoComplete="off" placeholder="Ask Flame what to do next"/>
     <button className={button} disabled={!input.trim()}>Ask Flame</button>
    </form>
    {notice&&<p role="status" className="text-sm text-cyan-100">{notice}</p>}
   </section>
  </div>
 </main>
}
