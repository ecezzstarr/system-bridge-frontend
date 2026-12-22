'use client'

import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Box, ChevronDown, Focus, RotateCcw, RotateCw, Plus, ArrowRight, Pencil } from 'lucide-react'
import { getClientToken } from '@/lib/client-auth'
import { FORMATION_MATERIALS, createPartProposal, type FormationMaterial } from '@/lib/file-folder-generative-formation'
import { deriveFormationDesign, type FormationDesign } from '@/lib/file-folder-formation-engine'
import { SOURCE_SYSTEM_KINDS, createSourceEnginePlan, type SourceEnginePlan } from '@/lib/file-folder-source-engine'
import { assemblyStations, canStartStation, stationStatus, type AssemblyWorld, type Station } from '@/lib/file-folder-assembly'
import type { FileFolderThemeId } from '@/lib/file-folder-world-presets'
import { DEFAULT_LINE, readLineSettings, type LineSettings } from '@/lib/file-folder-line-trial'
import { LineControls, useLineTrial } from './file-folder-trial-controls'
import type { AssemblyView } from './file-folder-assembly-scene'

const Scene=lazy(()=>import('./file-folder-assembly-scene'))
type Specification={
  name:string; purpose:string; materials:FormationMaterial[]; lineTrial?:LineSettings; design?:FormationDesign; sourcePlan?:SourceEnginePlan
}
type Formation={id:string;specification:Specification}
type Props={
  active:boolean
  theme:FileFolderThemeId
  now:number
  world:AssemblyWorld|null
  busy:boolean
  onOpenBuild:(id:string)=>void
  onOpenSystem:(id:string)=>void
  onMaterial:(blueprint:string,item:string)=>void
  onStart:(payload:{action:'start_build';blueprint_key:string;title:string;purpose:string},key:string,report:(message:string)=>void)=>Promise<boolean>
}
const primary='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#94e6de] px-4 py-2 text-sm font-bold text-[#082328] disabled:opacity-45'
const secondary='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-sm font-medium text-slate-100 disabled:opacity-40'
const field='mt-1 block w-full min-w-0 rounded-xl border border-[#345067] bg-[#0a1825] p-3 text-sm text-white'
const fallback=<div role="status" className="p-5 text-sm text-slate-200">3D is unavailable. Select a station below to inspect its materials and operate it.</div>
class SceneBoundary extends Component<{children:ReactNode;onLost:()=>void},{failed:boolean}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onLost()}
  render(){return this.state.failed?fallback:this.props.children}
}

function Assembly({spec,stations,theme,active,selection,select,children,rates,changeRates,draft}:{
  spec:Specification;stations:Station[];theme:FileFolderThemeId;active:boolean;selection:string;select:(id:string)=>void;children:ReactNode
  rates:LineSettings;changeRates:(settings:LineSettings)=>void;draft:boolean
}){
  const [view,setView]=useState<AssemblyView>('Assembly')
  const manufacturing=spec.sourcePlan?.systemKind==='manufacturing'
  const inTrial=view==='Trial'
  const [rotation,turn]=useState(.48)
  const [inspect,setInspect]=useState(false)
  const [lost,setLost]=useState(false)
  const [visible,setVisible]=useState(false)
  const [supported,setSupported]=useState(false)
  const [reduce,setReduce]=useState(true)
  const frame=useRef<HTMLDivElement>(null)
  const trial=useLineTrial(inTrial&&active&&visible,rates,changeRates)
  const onLost=useCallback(()=>{setLost(true);setView(view=>view==='Trial'?view:'Assembly')},[])
  useEffect(()=>{
    if(!active||!visible||supported||lost)return
    try {
      const gl=document.createElement('canvas').getContext('webgl2')
      if(!gl){onLost();return}
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      setSupported(true)
    } catch {onLost();return}
  },[active,visible,supported,lost,onLost])
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const change=()=>setReduce(media.matches)
    change()
    media.addEventListener('change',change)
    return ()=>media.removeEventListener('change',change)
  },[])
  useEffect(()=>{
    if(!active||!frame.current)return
    if(!window.IntersectionObserver){setVisible(true);return}
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'120px'})
    observer.observe(frame.current)
    return ()=>observer.disconnect()
  },[active])
  const nodes=spec.design?.nodes.filter(n=>n.kind!=='foundation')||[]
  const node=nodes.find(n=>n.id===selection)
  return <>
    {(!lost||manufacturing)&&<div className="flex items-center gap-1 border-y border-white/10 px-1" aria-label="Model view" role="group">
      {(['Blueprint','Assembly','Parts','Trial'] as const).filter(tab=>tab==='Trial'?manufacturing:tab==='Assembly'||!lost).map(mode=><button key={mode} type="button"
        aria-pressed={view===mode} onClick={()=>{setView(mode);setInspect(false)}}
        className={'min-h-11 flex-auto whitespace-nowrap border-b-2 px-1 text-xs font-semibold '+(view===mode?'border-teal-200 text-teal-200':'border-transparent text-slate-300')}>{mode}</button>)}
    </div>}
    <div ref={frame} className="relative" data-assembly-view={view}>
      {lost?(inTrial?<p className="px-4 pt-3 text-xs text-slate-300">3D is unavailable. Run the trial using the counters below.</p>:fallback):<SceneBoundary onLost={onLost}><div style={{height:'clamp(226px,34dvh,340px)',background:view==='Blueprint'?'#0c304a':'radial-gradient(ellipse at 50% 32%,#ffffff,#c8d8dd)'}}>
        {supported&&active&&<Suspense fallback={<div className="p-6 text-sm text-slate-500">Preparing 3D model…</div>}>
          <Scene stations={stations} theme={theme} design={spec.design} selection={selection} onSelect={select}
            view={view} trial={inTrial?trial.frame:undefined} rotation={rotation} inspect={inspect} reduceMotion={reduce} onLost={onLost}/>
        </Suspense>}
      </div></SceneBoundary>}
      {!lost&&<div className="flex items-center justify-between gap-1 border-b border-white/10 p-1">
        <button type="button" aria-label="Rotate left" className="grid size-11 place-items-center" onClick={()=>turn(r=>r-Math.PI/4)}><RotateCcw size={17}/></button>
        <button type="button" aria-pressed={inspect} className="inline-flex min-h-11 items-center gap-2 text-sm text-teal-100" onClick={()=>setInspect(!inspect)}>
          <Focus size={17}/>{inspect?'Whole model':inTrial?'Inspect press':'Inspect selection'}
        </button>
        <button type="button" aria-label="Rotate right" className="grid size-11 place-items-center" onClick={()=>turn(r=>r+Math.PI/4)}><RotateCw size={17}/></button>
      </div>}
    </div>
    {inTrial?<LineControls trial={trial} draft={draft}/>:<>
    <div className="px-4 pt-3">
      <label className="block text-xs text-slate-300">{lost?'Choose a station or design part':'Tap a model or choose a station' }
        <select className={field} value={selection} onChange={e=>select(e.target.value)}>
          {stations.length>0&&<optgroup label="File Folder systems">{stations.map(s=>
            <option key={s.blueprintKey} value={s.blueprintKey}>{s.label} · {stationStatus(s)}</option>)}</optgroup>}
          {nodes.length>0&&<optgroup label="Concept design">{nodes.map(n=><option key={n.id} value={n.id}>{n.name} · {n.material}</option>)}</optgroup>}
        </select>
      </label>
      {node&&<div className="mt-3 text-sm text-slate-200">
        <strong>{node.name}</strong> · {node.material} · Concept only
        <p className="mt-1">Supported by {node.dependencies.map(id=>spec.design?.nodes.find(n=>n.id===id)?.name||id).join(', ')}. Select a File Folder system to review construction.</p>
      </div>}
    </div>
    {children}
    </>}
  </>
}

function StationControls({stage,spec,busy,onStart,onMaterial,onOpenBuild,onOpenSystem}:Pick<Props,'busy'|'onStart'|'onMaterial'|'onOpenBuild'|'onOpenSystem'>&{stage:Station;spec:Specification}){
  const [review,setReview]=useState(false)
  const [error,setError]=useState('')
  const lock=useRef(false)
  const {catalog,build,system,quote,state}=stage
  const parts=system?.configuration?.appliedParts||build?.applied_parts||[]
  async function begin(){
    if(lock.current||busy||!canStartStation(stage))return
    lock.current=true
    setError('')
    try {
      await onStart({action:'start_build',blueprint_key:stage.blueprintKey,title:spec.name+' — '+stage.label,purpose:spec.purpose},stage.blueprintKey,setError)
    } finally {lock.current=false; setReview(false)}
  }
  return <div className="space-y-3 px-4 pt-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <strong className="break-words">{system?.title||build?.title||stage.label}</strong>
      <span className="text-xs text-teal-200" role="status">{stationStatus(stage)}</span>
    </div>
    {state==='building'&&stage.progress!==null&&<progress className="block h-1.5 w-full accent-teal-300" aria-label="Build progress" value={stage.progress} max={100}/>}
    {parts.length>0&&<p className="text-slate-300">Installed · {parts.map(p=>p.name).join(', ')}</p>}
    {state==='draft'&&<p className="text-slate-300">Save this plan to check your File Folder for existing systems and material requirements.</p>}
    {state==='planned'&&<div className="space-y-2 text-slate-300">
      <p>{catalog?.description}</p>
      <p>{catalog?.build_hours&&<>Base time · {catalog.build_hours} h<br/></>}
        {quote?.materialRequired?<>{quote.materialName} · {quote.materialOwned} held / {quote.materialRequired} required</>:'No additional materials'}</p>
    </div>}
    {state==='unavailable'&&<p>This blueprint is not currently published in the File Folder build catalog.</p>}
    {(state==='funding_gate'||(stage.fundingLocked&&state==='planned'))&&<a className={secondary} href="/client/deposit">Review funding</a>}
    {state==='planned'&&!stage.fundingLocked&&!!quote?.materialMissing&&catalog?.required_item_key&&(
      quote.purchaseAvailable?<button type="button" className={secondary} onClick={()=>onMaterial(stage.blueprintKey,catalog.required_item_key!)}>Review materials <ArrowRight size={16}/></button>
      :<p>This material is currently unavailable.</p>)}
    {canStartStation(stage)&&(review?<div className="space-y-2">
      <p>Start {stage.label} in this File Folder? {quote?.materialRequired?'This uses '+quote.materialRequired+' × '+quote.materialName+'. ':''}Flame usage applies.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={busy} onClick={begin}>{busy?'Starting…':'Confirm construction'}</button>
        <button type="button" className={secondary} disabled={busy} onClick={()=>setReview(false)}>Cancel</button>
      </div>
    </div>:<button type="button" className={primary} disabled={busy} onClick={()=>setReview(true)}>Review construction</button>)}
    {state==='building'&&build?.id&&<button type="button" className={primary} onClick={()=>onOpenBuild(build.id)}>Enter Formation Yard <ArrowRight size={16}/></button>}
    {system&&<button type="button" className={primary} onClick={()=>onOpenSystem(system.id)}>Open system <ArrowRight size={16}/></button>}
    {error&&<p role="alert" className="text-amber-200">{error}</p>}
  </div>
}

export default function GenerativeFormationWorkshop(props:Props){
  const {active,world,now,theme}=props
  const [formations,setFormations]=useState<Formation[]>([])
  const [id,setId]=useState('')
  const [editing,setEditing]=useState(false)
  const [name,setName]=useState('')
  const [description,setDescription]=useState('')
  const [systemKind,setKind]=useState('auto')
  const [materials,setMaterials]=useState<FormationMaterial[]>([])
  const [selected,select]=useState('')
  const [changedRates,setRates]=useState<LineSettings|null>(null)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [preview,setPreview]=useState<Specification|null>(null)
  const [previewReady,setPreviewReady]=useState(false)
  const historyLoaded=useRef(false)
  const root=useRef<HTMLElement>(null)
  const current=formations.find(item=>item.id===id)||formations[0]
  const draft=editing||!current
  const spec=draft?preview:current.specification
  const plan=spec?.sourcePlan
  const rates=useMemo(()=>changedRates??readLineSettings(spec?.lineTrial)??DEFAULT_LINE,[changedRates,spec?.lineTrial])

  useEffect(()=>{
    if(!active||historyLoaded.current)return
    const controller=new AbortController()
    const token=getClientToken()
    async function load(){
      setLoading(true)
      setError('')
      try{
        if(!token)throw new Error('Client login required.')
        const response=await fetch('/api/client/generated-formations',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
        const body=await response.json()
        if(!response.ok||!Array.isArray(body.formations))throw new Error(body.error||'Formation history unavailable.')
        if(!controller.signal.aborted){
          historyLoaded.current=true
          setFormations(body.formations)
        }
      }catch(e){
        if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Unable to load plans.')
      }finally{if(!controller.signal.aborted)setLoading(false)}
    }
    void load()
    return ()=>controller.abort()
  },[active,retry])

  useEffect(()=>{
    setPreviewReady(false)
    if(!draft||!active)return
    if(description.trim().length<15){setPreview(null);return}
    const timer=window.setTimeout(()=>{
      const proposal=createPartProposal({clientId:'preview',fileNumber:'preview',description,name:name.trim()||undefined,materials})
      const sourcePlan=createSourceEnginePlan({name:proposal.name,sourceDescription:proposal.prompt,systemKind})
      setPreview({...proposal,design:deriveFormationDesign(proposal),sourcePlan})
      setPreviewReady(true)
    },320)
    return ()=>clearTimeout(timer)
  },[draft,active,description,name,materials,systemKind])

  async function save(){
    if(saving||!previewReady||!preview)return
    setSaving(true)
    setError('')
    try{
      const token=getClientToken()
      if(!token)throw new Error('Client login required.')
      const response=await fetch('/api/client/generated-formations',{method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({action:'propose',name:name.trim(),description,systemKind,materials,
          lineTrial:plan?.systemKind==='manufacturing'?rates:undefined})})
      const result=await response.json()
      if(!response.ok||!result.formation?.id)throw new Error(result.error||'Unable to save plan.')
      setFormations(previous=>[result.formation,...previous].slice(0,100))
      setRates(null)
      setId(result.formation.id)
      setEditing(false)
      setName('');setDescription('');setMaterials([]);setKind('auto');select('')
      root.current?.scrollIntoView({block:'start'})
    }catch(e){setError(e instanceof Error?e.message:'Unable to save plan.')}
    finally{setSaving(false)}
  }
  const stations=useMemo(()=>assemblyStations(plan?.blueprintStages||[],world,now,draft),[plan,world,now,draft])
  const nodes=spec?.design?.nodes.filter(n=>n.kind!=='foundation')||[]
  const selection=stations.some(s=>s.blueprintKey===selected)||nodes.some(n=>n.id===selected)?selected:
    (stations.find(s=>s.state==='building')||stations.find(s=>s.state!=='active')||stations[0])?.blueprintKey||nodes[0]?.id||''
  const stage=stations.find(s=>s.blueprintKey===selection)
  function edit(source?:Specification){
    setPreviewReady(false)
    setPreview(null)
    setRates(source?.sourcePlan?.systemKind==='manufacturing'?rates:null)
    setDescription(source?.purpose||'')
    setName(source?.name||'')
    setKind(source?.sourcePlan?.systemKind||'auto')
    setMaterials(source?.materials||[])
    setEditing(true);select('');setError('')
  }
  return <section ref={root} aria-label="Formation workshop" data-formation-intelligence="client-generative-workshop" data-source-engine="file-folder-v1"
    className="overflow-hidden border-b border-white/15 bg-[#0c1e2d] pb-4 text-white [overflow-wrap:anywhere]">
    <header className="flex items-center justify-between gap-2 px-4 py-3">
      <div className="flex items-center gap-2"><Box size={19} className="text-teal-200"/><h3 className="text-lg font-semibold">Formation workshop</h3></div>
      {current&&<button type="button" className={secondary+' shrink-0 whitespace-nowrap'} disabled={saving} onClick={()=>{if(draft){setRates(null);setEditing(false);select('');setError('')}else edit()}}>
        {draft?'Back':<><Plus size={16}/>New</>}
      </button>}
    </header>
    {error&&<div className="px-4 text-sm text-amber-200" role="alert">{error}
      {!historyLoaded.current&&<button className={secondary} type="button" onClick={()=>setRetry(r=>r+1)}>Retry</button>}
    </div>}
    {loading?<p className="px-4 text-sm" role="status">Loading your plans…</p>:!historyLoaded.current?null:draft?
      <fieldset disabled={saving} className="min-w-0 space-y-3 px-4 pb-4 text-sm">
        <label className="block">What do you want to build?
          <textarea className={field} aria-label="Construction description" rows={3} maxLength={6000} value={description} onChange={e=>setDescription(e.target.value)}
            placeholder="I want an electrolyte manufacturing company with a lab, packaging and distribution."/>
        </label>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center justify-between text-teal-100">Name, industry and materials <ChevronDown size={16}/></summary>
          <label className="block">Plan name<input className={field} aria-label="Formation name" maxLength={100} placeholder="Use the first sentence" value={name} onChange={e=>setName(e.target.value)}/></label>
          <label className="mt-3 block">Industry<select className={field} aria-label="System kind" value={systemKind} onChange={e=>setKind(e.target.value)}>
            <option value="auto">Choose from description</option>
            {SOURCE_SYSTEM_KINDS.map(kind=><option key={kind} value={kind}>{kind[0].toUpperCase()+kind.slice(1)}</option>)}
          </select></label>
          <div className="mt-3 flex flex-wrap gap-1">{FORMATION_MATERIALS.map(m=><button type="button" key={m} aria-pressed={materials.includes(m)}
            onClick={()=>setMaterials(list=>list.includes(m)?list.filter(x=>x!==m):[...list,m])}
            className={secondary+' aria-pressed:bg-teal-800'}>{m}</button>)}</div>
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <button className={primary} disabled={!previewReady||!preview} type="button" onClick={save}>{saving?'Saving…':'Save plan'}</button>
          <span className="text-xs text-slate-300">{description.trim().length<15?'Enter at least 15 characters':previewReady?'Preview · '+plan?.systemKind:'Updating preview…'}</span>
        </div>
      </fieldset>:<div className="flex items-center gap-2 px-4 pb-3">
        <select className={field+' flex-1'} aria-label="Saved formation" value={current.id} onChange={e=>{setRates(null);setId(e.target.value);select('')}}>
          {formations.map(item=>{
            const line=readLineSettings(item.specification.lineTrial)
            return <option key={item.id} value={item.id}>{item.specification.name}{line?' · '+line.production+' → '+line.packing+'/min':''}</option>
          })}
        </select>
        <button className={secondary} type="button" onClick={()=>edit(current.specification)}><Pencil size={15}/>Revise as copy</button>
      </div>}
    {spec&&<>
      {(stations.length>0||nodes.length>0)&&<Assembly key={draft?'draft-'+plan?.systemKind:current.id} spec={spec} stations={stations} theme={theme} active={active} selection={selection} select={select}
        draft={draft} rates={rates} changeRates={setRates}>
        {stage&&<StationControls {...props} key={[current?.id,selection,stage.state,stage.fundingLocked,stage.quote?.materialRequired,stage.quote?.materialMissing].join(':')} stage={stage} spec={spec}/>}
        <p className="mt-3 px-4 text-xs leading-relaxed text-slate-300">Centre · Concept design. Outer stations · {draft?'Proposed systems.':'Shared systems in your File Folder. Assembly outlines show planned or paused systems.'}</p>
      </Assembly>}
      <div className="mt-3 space-y-2 px-4 text-xs leading-relaxed text-slate-300">
        {!plan&&<p>{spec.purpose}</p>}
        {plan&&<details>
          <summary className="cursor-pointer py-3 text-sm font-medium text-teal-100">Plan and checks · {plan.systemKind}</summary>
          <div className="space-y-3">
            <p>{spec.purpose}</p>
            <p>Materials · {spec.materials.join(', ')}</p>
            <p>Functions · {plan.functions.join(' · ')}</p>
            <p>Participants · {plan.participantRoles.join(' · ')}</p>
            <p>Connections · {plan.connections.join(' · ')}</p>
            <ol className="list-decimal space-y-1 pl-4">{plan.buildSequence.map(s=><li key={s}>{s}</li>)}</ol>
            <ul className="list-disc space-y-1 pl-4">{[...plan.acceptanceChecks,...(spec.design?.risks||[]),...(spec.design?.questions||[])].map(s=><li key={s}>{s}</li>)}</ul>
            <p>{plan.executionBoundary}</p>
          </div>
        </details>}
        {plan&&<p className="text-amber-100">{plan.productionGap}</p>}
      </div>
    </>}
  </section>
}
