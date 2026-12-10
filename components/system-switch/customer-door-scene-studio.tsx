'use client'

import { useRef, useState } from 'react'
import { CustomerDoorVisual } from '@/components/public/customer-door-visual'
import { customerDoorStoryImage } from '@/lib/customer-door-story'
import { DEFAULT_SCENE, SCENE_MATERIALS, type SceneArtDirection, type StoryArtDirection } from '@/lib/customer-door-art-direction'

const selectClass='mt-1 min-h-11 w-full rounded-lg border border-white/20 bg-slate-950 p-2 text-sm text-white'
const buttonClass='min-h-11 rounded-lg border border-white/20 px-3 text-xs font-semibold text-slate-100 aria-pressed:border-sky-300 aria-pressed:bg-sky-300/15'

export function CustomerDoorSceneStudio({ opening, detail, art, onChange }:{
  opening:string
  detail:string
  art:StoryArtDirection
  onChange:(value:StoryArtDirection)=>void
}){
  const [selected,setSelected]=useState<'hero'|'detail'>('hero')
  const [compare,setCompare]=useState(false)
  const [history,setHistory]=useState<Partial<Record<'hero'|'detail',{previous:SceneArtDirection;undone:boolean}>>>({})
  const gesture=useRef<{saved:boolean}|null>(null)
  const shot=art[selected]
  const source=customerDoorStoryImage(selected==='hero'?opening:detail)
  const update=(patch:Partial<SceneArtDirection>)=>{
    if(!gesture.current?.saved){
      setHistory(old=>({...old,[selected]:{previous:shot,undone:false}}))
      if(gesture.current)gesture.current.saved=true
    }
    onChange({...art,[selected]:{...shot,...patch}})
  }
  const restore=()=>{
    const record=history[selected]
    if(!record)return
    onChange({...art,[selected]:record.previous})
    setHistory(old=>({...old,[selected]:{previous:shot,undone:!record.undone}}))
  }
  const changeScene=(scene:'hero'|'detail')=>{setSelected(scene);setCompare(false)}
  return <section aria-label="Scene studio" className="min-w-0 space-y-4 rounded-2xl border border-sky-300/25 bg-[#101c26] p-3 sm:p-4">
    <div>
      <h5 className="text-base font-bold text-white">Scene studio</h5>
      <p className="mt-1 text-xs leading-5 text-slate-300">Frame the subject without changing the image. Preview either shot before saving the storefront.</p>
    </div>
    <div role="group" aria-label="Choose shot" className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={selected==='hero'} onClick={()=>changeScene('hero')} className={buttonClass}>Opening shot</button>
      <button type="button" aria-pressed={selected==='detail'} onClick={()=>changeScene('detail')} className={buttonClass}>Detail shot</button>
    </div>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <p className="text-xs font-semibold text-slate-300">{compare?'Source view · whole image':'Customer view · draft'}</p>
        {source
          ? <CustomerDoorVisual url={source} alt="Storefront shot preview" art={compare?{...DEFAULT_SCENE,motion:'still'}:shot} preview/>
          : <p className="grid min-h-28 place-content-center rounded-xl border border-dashed border-white/25 p-4 text-center text-xs leading-5 text-slate-300">Add the {selected==='hero'?'opening':'detail'} image URL above to preview this shot.</p>}
        <button type="button" disabled={!source} aria-pressed={compare} className={buttonClass+' disabled:opacity-40'} onClick={()=>setCompare(value=>!value)}>{compare?'View draft':'Compare source'}</button>
      </div>
      <div className="grid min-w-0 gap-3">
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <label className="min-w-0 text-xs text-slate-300">Material
            <select aria-label="Material" value={shot.material} onChange={e=>update({material:e.target.value as SceneArtDirection['material']})} className={selectClass}>
              {Object.entries(SCENE_MATERIALS).map(([key,name])=><option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs text-slate-300">Frame
            <select aria-label="Frame" value={shot.frame} onChange={e=>update({frame:e.target.value as SceneArtDirection['frame']})} className={selectClass}><option value="landscape">Landscape</option><option value="square">Square</option><option value="portrait">Portrait</option></select>
          </label>
          <label className="min-w-0 text-xs text-slate-300">Image fit
            <select aria-label="Image fit" value={shot.fit} onChange={e=>update({fit:e.target.value as SceneArtDirection['fit']})} className={selectClass}><option value="contain">Whole image</option><option value="cover">Fill frame</option></select>
          </label>
          <label className="min-w-0 text-xs text-slate-300">Scroll movement
            <select aria-label="Scroll movement" value={shot.motion} onChange={e=>update({motion:e.target.value as SceneArtDirection['motion']})} className={selectClass}><option value="rise">Rise</option><option value="push">Move closer</option><option value="still">Still</option></select>
          </label>
        </div>
        {([{key:'zoom',label:'Zoom',min:100,max:160},{key:'focusX',label:'Focus left to right',min:0,max:100},{key:'focusY',label:'Focus top to bottom',min:0,max:100}] as const).map(({key,label,min,max})=>
          <label key={key} className="flex flex-col text-xs text-slate-300">
            <span className="flex justify-between gap-2">{label}<output>{shot[key]}%</output></span>
            <input type="range" aria-label={label} onPointerDown={()=>{gesture.current={saved:false}}} onPointerUp={()=>{gesture.current=null}} onPointerCancel={()=>{gesture.current=null}} onBlur={()=>{gesture.current=null}} min={min} max={max} value={shot[key]} onChange={e=>update({[key]:Number(e.target.value)})} className="h-8 w-full min-w-0 accent-sky-300"/>
          </label>
        )}
        <label className="min-w-0 text-xs text-slate-300">Image description
          <input aria-label="Image description" className={selectClass} value={shot.alt} maxLength={160} placeholder="Describe the subject for screen readers" onChange={e=>update({alt:e.target.value})}/>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!history[selected]} onClick={restore} className={buttonClass+' disabled:opacity-40'}>{history[selected]?.undone?'Redo last edit':'Undo last edit'}</button>
          <button type="button" onClick={()=>update(DEFAULT_SCENE)} className={buttonClass}>Reset shot</button>
        </div>
      </div>
    </div>
  </section>
}
