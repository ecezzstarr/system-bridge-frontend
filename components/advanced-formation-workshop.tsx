'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {useCallback,useEffect,useRef,useState} from 'react'
import {useAuth} from '@/lib/auth-provider'
import {DEFAULT_FORMATION_RECIPE,FORMATION_STATIONS,FORMATION_TARGETS,FORMATION_FINISHES,FORMATION_LIGHTS,FORMATION_ASSEMBLIES,validateFormationRecipe,type FormationRecipe} from '@/lib/advanced-formation'
const Scene=dynamic(()=>import('@/components/advanced-formation-scene'),{ssr:false,loading:()=> <p className="p-6 text-amber-100">Preparing material surfaces and geometry…</p>})
type Draft={id:string;recipe:FormationRecipe;created_at:string}
type Station=typeof FORMATION_STATIONS[number]['id']
const control='mt-1 w-full rounded-lg border border-amber-200/25 bg-[#171c20] p-3 text-sm text-white'
const button='min-h-11 rounded-lg border border-amber-200/30 px-3 py-2 text-sm font-medium disabled:opacity-40'
export function AdvancedFormationWorkshop(){
 const {token,user,isInitialized}=useAuth()
 const [recipe,setRecipe]=useState<FormationRecipe>(DEFAULT_FORMATION_RECIPE)
 const [station,setStation]=useState<Station>('materials')
 const [drafts,setDrafts]=useState<Draft[]>([])
 const [access,setAccess]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 const [sceneEnabled,setSceneEnabled]=useState(true)
 const lock=useRef(false)
 const ownerRef=useRef(token)
 const reload=useCallback(async()=>{
  if(!token)return
  const r=await fetch('/api/admin/advanced-formation',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)})
  const b=await r.json()
  if(ownerRef.current!==token)return
  if(!r.ok||b.success!==true)throw Error(b.error||b.message||'Privileged workshop access required.')
  setDrafts(b.drafts||[]);setAccess(true)
 },[token])
 useEffect(()=>{
  ownerRef.current=token
  setAccess(false);setDrafts([]);setRecipe(DEFAULT_FORMATION_RECIPE);setMessage('');setError('')
  if(user?.role==='admin'&&token)void reload().catch(e=>{if(ownerRef.current===token)setError(e.message||'Unable to open workshop.')})
 },[token,user?.role,reload])
 function patch(p:Partial<FormationRecipe>){setMessage('');setRecipe(old=>({...old,...p,...((p.target??old.target)==='plus'?{finish:'porcelain-gold' as const}:{})}))}
 async function save(){
  if(lock.current||!access||!token)return
  lock.current=true;setBusy(true);setError('');setMessage('')
  try{
   const validated=validateFormationRecipe(recipe)
   const r=await fetch('/api/admin/advanced-formation',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'save_draft',recipe:validated}),signal:AbortSignal.timeout(20000)})
   const b=await r.json()
   if(ownerRef.current!==token)return
   if(!r.ok||b.success!==true||!b.draft?.id)throw Error(b.error||'Draft not confirmed.')
   setDrafts(old=>[b.draft,...old.filter(d=>d.id!==b.draft.id)].slice(0,30));setMessage('Design draft saved. No company environment was published.')
  }catch(e){if(ownerRef.current===token)setError(e instanceof Error?e.message:'Draft not confirmed. Reload before retrying.')}
  finally{lock.current=false;setBusy(false)}
 }
 function download(){
  try{
   const data=validateFormationRecipe(recipe)
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
   const a=document.createElement('a');a.href=url;a.download='weave-formation-recipe.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }catch(e){setError(e instanceof Error?e.message:'Invalid design.')}
 }
 if(!isInitialized)return <main className="p-5">Checking your position…</main>
 if(user?.role!=='admin')return <main className="p-5">Administrations access required.</main>
 return <main className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6" data-advanced-formation-workshop="true">
  <Link href="/admin/flame-training" className="text-sm underline">Return to Flame Lab</Link>
  <section className="overflow-hidden rounded-2xl border border-[#ad8b51]/70 bg-[#11171b] text-[#f5e6ce] shadow-xl">
   <header className="border-b border-amber-200/20 bg-gradient-to-br from-[#352a20] to-[#151a1e] p-5">
    <p className="text-xs font-semibold uppercase tracking-[.2em] text-amber-200">Weave of Presence · A Time</p>
    <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Advanced Formation Workshop</h1>
    <p className="mt-2 text-sm leading-relaxed text-stone-300">Flame Lab · Mechanized Luxury. Form an actual textured 3D design, preserve it for engineering review, and commission through the existing release workshops.</p>
    <p role="status" className="mt-2 text-xs text-amber-100">{access?'Privileged workshop access confirmed':'Workshop access not confirmed'} · Design preview only</p>
   </header>
   {error&&<p role="alert" className="m-4 rounded-lg border border-rose-200/30 p-3 text-sm text-rose-100">{error}</p>}
   {!access?<div className="p-5"><button type="button" className={button} onClick={()=>{setError('');void reload().catch(e=>setError(e.message))}}>Check workshop access</button></div>:<>
   <div className="grid min-w-0 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
    <nav aria-label="Formation stations" className="grid gap-2 border-b border-amber-200/20 p-3 lg:block lg:border-b-0 lg:border-r">
     {FORMATION_STATIONS.map(s=><button type="button" key={s.id} onClick={()=>setStation(s.id)} aria-pressed={station===s.id} className={'mb-1 block w-full rounded-lg border p-3 text-left text-sm '+(station===s.id?'border-amber-200/60 bg-amber-200/10':'border-white/10 hover:bg-white/5')}>{s.name}</button>)}
    </nav>
    <div className="min-w-0">
     <div className="relative h-[340px] overflow-hidden bg-[#161a1c] sm:h-[500px]">
      {sceneEnabled?<Scene recipe={recipe}/>:<p className="p-6 text-sm text-amber-100">Rendering paused. Your design remains editable.</p>}
      <p className="pointer-events-none absolute left-3 top-3 rounded-md border border-white/15 bg-black/60 px-2 py-1 text-xs">Interactive design preview</p>
     </div>
     <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/20 p-3 text-xs"><span>Drag to inspect · pinch or scroll to zoom</span><button type="button" className={button} onClick={()=>setSceneEnabled(v=>!v)}>{sceneEnabled?'Pause 3D':'Resume 3D'}</button></div>
    </div>
    <aside className="space-y-4 border-t border-amber-200/20 p-4 lg:border-l lg:border-t-0">
     <h2 className="text-lg font-semibold">{FORMATION_STATIONS.find(s=>s.id===station)?.name}</h2>
     <p className="text-xs leading-5 text-stone-300">{FORMATION_STATIONS.find(s=>s.id===station)?.detail}</p>
     {station==='materials'&&<>
      <label className="block text-sm">Material finish<select className={control} value={recipe.finish} disabled={recipe.target==='plus'} onChange={e=>patch({finish:e.target.value as FormationRecipe['finish']})}>{FORMATION_FINISHES.map(x=><option key={x} value={x}>{x.replaceAll('-',' ')}</option>)}</select></label>
      <label className="block text-sm">Lighting<select className={control} value={recipe.lighting} onChange={e=>patch({lighting:e.target.value as FormationRecipe['lighting']})}>{FORMATION_LIGHTS.map(x=><option key={x}>{x}</option>)}</select></label>
      <p className="text-xs text-stone-300">Uses installed marble, brushed gold and city surface textures with physical light response. Plus retains its approved finish.</p>
     </>}
     {station==='mechanical'&&<>
      <label className="block text-sm">Assembly<select className={control} value={recipe.assembly} onChange={e=>patch({assembly:e.target.value as FormationRecipe['assembly']})}>{FORMATION_ASSEMBLIES.map(x=><option key={x} value={x}>{x.replaceAll('-',' ')}</option>)}</select></label>
      <label className="block text-sm">Assembly scale · {recipe.scale.toFixed(2)}<input className="mt-3 w-full accent-amber-400" type="range" min={.75} max={1.5} step={.05} value={recipe.scale} onChange={e=>patch({scale:Number(e.target.value)})}/></label>
     </>}
     {station==='environment'&&<>
      <label className="block text-sm">Design target<select className={control} value={recipe.target} onChange={e=>patch({target:e.target.value as FormationRecipe['target']})}>{FORMATION_TARGETS.map(x=><option key={x} value={x}>{x==='a-time'?'A Time':x+' File Folder'}</option>)}</select></label>
      <label className="block text-sm">Station count · {recipe.stationCount}<input className="mt-3 w-full accent-amber-400" type="range" min={1} max={5} step={1} value={recipe.stationCount} onChange={e=>patch({stationCount:Number(e.target.value)})}/></label>
      <p className="text-xs text-stone-300">The target records design intent; it does not replace a live tier environment.</p>
     </>}
     {station==='intelligence'&&<div className="space-y-2">
      <p className="text-xs text-stone-300">This geometry is not live model or production telemetry. Inspect the actual intelligence and source systems separately.</p>
      <Link className={'block '+button} href="/admin/flame-training">Weave One Training Workshop</Link>
      <Link className={'block '+button} href="/admin/code-workshop">Code Workshop</Link>
      <Link className={'block '+button} href="/flame">Personal Flame</Link>
     </div>}
     {station==='commissioning'&&<div className="space-y-2">
      <Link className={'block '+button} href="/admin/file-folder-world-releases">File Folder Update Engine</Link>
      <Link className={'block '+button} href="/admin/release-workshop">Software Release Workshop</Link>
      <p className="text-xs leading-5 text-stone-300">A saved recipe is a review artifact. New executable environments require engineering integration and verified release. No publication occurs here.</p>
     </div>}
     <div className="border-t border-amber-200/20 pt-3">
      <label className="block text-sm">Design name<input className={control} value={recipe.title} maxLength={100} onChange={e=>patch({title:e.target.value})}/></label>
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} className={button+' bg-[#b99355] text-black'} onClick={()=>void save()}>{busy?'Saving…':'Save design draft'}</button><button type="button" className={button} onClick={download}>Export recipe</button></div>
      {message&&<p role="status" className="mt-2 text-xs text-amber-100">{message}</p>}
     </div>
    </aside>
   </div>
   <section className="space-y-3 border-t border-amber-200/20 p-4">
    <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Saved design register</h2><button className={button} type="button" disabled={busy} onClick={()=>void reload().catch(e=>setError(e.message))}>Refresh</button></div>
    {drafts.length===0&&<p className="text-sm text-stone-300">No saved designs in this account.</p>}
    <div className="grid gap-2 md:grid-cols-2">{drafts.map(d=><button key={d.id} type="button" className="rounded-lg border border-white/15 p-3 text-left" onClick={()=>{try{setRecipe(validateFormationRecipe(d.recipe));setMessage('Saved design opened for editing. Save creates a separate draft.')}catch{setError('Stored design is not compatible.')}}}><span className="block font-semibold">{d.recipe.title}</span><span className="block text-xs text-stone-300">{d.recipe.target} · {d.recipe.assembly} · {new Date(d.created_at).toLocaleString()}</span></button>)}</div>
   </section>
   </>}
  </section>
 </main>
}
