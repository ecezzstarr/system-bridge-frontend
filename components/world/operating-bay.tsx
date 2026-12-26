'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight, RotateCcw, MousePointer2, ScanLine } from 'lucide-react'
import {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react'
import {useOnscreen} from './use-adaptive-runtime'
import type {OperatingStation} from '@/lib/operating-machine'
import styles from './operating-bay.module.css'

const Scene=dynamic(()=>import('./operating-bay-scene'),{ssr:false})
type ViewProps={stations:readonly OperatingStation[];selected:string;onPick:(id:string)=>void;compact?:boolean;busy?:boolean;disabled?:boolean;angle:0|1;focus?:boolean}

/** The 3D instrument is optional on constrained phones, but the same real
 * controls remain fully operable. Prefer one canvas at a time per workspace. */
export function OperatingSceneView(props:ViewProps){
 const host=useRef<HTMLDivElement>(null)
 const onscreen=useOnscreen(host)
 const [mounted,setMounted]=useState(false)
 const [ready,setReady]=useState(false)
 const [failed,setFailed]=useState(false)
 const onReady=useCallback(()=>setReady(true),[])
 const onFailure=useCallback(()=>{setFailed(true);setReady(false)},[])
 useEffect(()=>{if(onscreen)setMounted(true)},[onscreen])
 useEffect(()=>{if(!mounted||ready||failed)return;const timer=window.setTimeout(onFailure,18000);return ()=>window.clearTimeout(timer)},[mounted,ready,failed,onFailure])
 return <div ref={host} data-operating-scene={failed?'fallback':ready?'ready':'preparing'} className={props.compact?styles.compactViewport:styles.viewport} aria-label="Interactive 3D operating equipment">
  {!ready&&<div className={styles.sceneFallback} role="status">{failed?'3D unavailable. Use the same controls below.':'Preparing the operating equipment…'}</div>}
  {mounted&&!failed&&<Scene {...props} onReady={onReady} onFailure={onFailure}/>}
 </div>
}

/** One selection maps to one authorized action, no transaction side effects
 * from selecting the 3D model. The route or callback is the existing one. */
export function OperatingBay({stations,label,onOpen,scope='department'}:{stations:readonly OperatingStation[];label:string;onOpen?:(id:string)=>void;scope?:'department'|'file-folder'|'company-loop'}){
 const [chosen,setChosen]=useState('')
 const [angle,setAngle]=useState<0|1>(0)
 const [focus,setFocus]=useState(false)
 const pageSize=4
 const selected=stations.find(s=>s.id===chosen)??stations[0]
 const index=selected?stations.findIndex(s=>s.id===selected.id):0
 const page=Math.floor(Math.max(index,0)/pageSize)
 const count=Math.ceil(stations.length/pageSize)
 const group=useMemo(()=>stations.slice(page*pageSize,(page+1)*pageSize),[stations,page])
 const detailId=useId()
 const pick=useCallback((id:string)=>{if(stations.some(s=>s.id===id))setChosen(id)},[stations])
 if(!selected)return null
 return <section data-operating-bay={scope} data-selected-machine={selected.id} className={styles.bay} aria-label={label}>
  <div className={styles.bar}>
   <div><small>WEAVE · OPERATING ENVIRONMENT</small><h2>{label}</h2></div>
   <div className={styles.viewControls}><button type="button" aria-pressed={focus} aria-label={focus?'Return to room overview':'Inspect selected instrument'} className={styles.rotate} onClick={()=>setFocus(v=>!v)}><ScanLine size={17}/><span>{focus?'Overview':'Inspect'}</span></button>
   <button type="button" aria-label="Rotate operating room view" className={styles.rotate} onClick={()=>setAngle(v=>v===0?1:0)}><RotateCcw size={17}/><span>Turn view</span></button></div>
  </div>
  <div className={styles.scenewell}>
   <OperatingSceneView stations={group} selected={selected.id} onPick={pick} angle={angle} focus={focus}/>
   <span className={styles.sceneLabel}><MousePointer2 size={13}/> Select an instrument</span>
  </div>
  <div className={styles.rail} aria-label="Machine selection">
   {count>1&&<button type="button" aria-label="Previous operating bay" disabled={page===0} onClick={()=>pick(stations[(page-1)*pageSize].id)}><ChevronLeft size={20}/></button>}
   {group.map(s=><button type="button" key={s.id} data-operating-select={s.id} aria-pressed={selected.id===s.id} aria-controls={detailId} onClick={()=>pick(s.id)}><span>{String(stations.indexOf(s)+1).padStart(2,'0')}</span>{s.name}</button>)}
   {count>1&&<button type="button" aria-label="Next operating bay" disabled={page+1>=count} onClick={()=>pick(stations[(page+1)*pageSize].id)}><ChevronRight size={20}/></button>}
  </div>
  {count>1&&<p className={styles.pageCount}>Bay {page+1} of {count} · {stations.length} instruments</p>}
  <div id={detailId} className={styles.command} data-machine-selected-detail>
   <div className={styles.commandText}><small>SELECTED INSTRUMENT</small><h3>{selected.name}</h3><p>{selected.description}</p>{selected.note&&<p className={styles.access}>{selected.note}</p>}</div>
   {selected.href?<Link href={selected.href} prefetch={false} data-operating-enter className={styles.enter}>Open {selected.name}<ArrowRight size={17}/></Link>:
    <button type="button" data-operating-enter className={styles.enter} onClick={()=>onOpen?.(selected.id)} disabled={!onOpen}>Open {selected.name}<ArrowRight size={17}/></button>}
  </div>
 </section>
}
