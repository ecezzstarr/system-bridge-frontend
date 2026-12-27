'use client'

import {useCallback,useMemo} from 'react'
import {OperatingSceneView} from '@/components/world/operating-bay'
import {FLAME_MACHINE_COLORS,type OperatingStation} from '@/lib/operating-machine'
import {FLAME_MODEL_BOARD,type FlameModel} from '@/lib/flame-model-board'
import styles from './flame-primary-workspace.module.css'

/** No additional intelligence or API is created. All hardware selection is
 * a projection of the user's actual, permission-filtered model choices. */
export function FlameMachineRack({allowed,selected,busy,onSelect}:{allowed:readonly FlameModel[];selected:FlameModel;busy:boolean;onSelect:(model:FlameModel)=>void}){
 const stations=useMemo<OperatingStation[]>(()=>allowed.map(model=>({
  id:model,name:FLAME_MODEL_BOARD[model].name,description:FLAME_MODEL_BOARD[model].purpose,form:'flame',color:FLAME_MACHINE_COLORS[model]
 })),[allowed])
 const pick=useCallback((id:string)=>{if(!busy&&allowed.includes(id as FlameModel))onSelect(id as FlameModel)},[allowed,busy,onSelect])
 return <section className={styles.spatialRack} data-flame-spatial-rack data-rack-selected={selected} aria-label="Flame operating instruments">
  <div className={styles.rackTitle}><span>FLAME CHAMBER</span><small role="status">{busy?'Request processing':'Select an instrument'}</small></div>
  <OperatingSceneView compact stations={stations} selected={selected} onPick={pick} angle={0} disabled={busy} busy={busy}/>
  <div className={styles.rackSelectors} aria-label="Flame instrument selector">
   {allowed.map(model=><button key={model} type="button" aria-pressed={selected===model} disabled={busy} data-flame-core-select={model} onClick={()=>pick(model)}>
    <span aria-hidden="true" style={{background:FLAME_MACHINE_COLORS[model]}}/>{FLAME_MODEL_BOARD[model].name}
   </button>)}
  </div>
 </section>
}
