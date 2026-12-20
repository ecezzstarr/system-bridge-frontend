import {isOneNigerianLoopActive,ONE_NIGERIAN_LOOP} from './company-loop-two'

export const BURNING_RIVER_LOOP='flame-event-01' as const
export const WORLD_COLLABORATION_LOOPS=[BURNING_RIVER_LOOP,ONE_NIGERIAN_LOOP.key] as const

export function getCountryFormationCollaborationPeriod(now:Date=new Date()){
  return isOneNigerianLoopActive(now)?{key:ONE_NIGERIAN_LOOP.key,label:ONE_NIGERIAN_LOOP.title}:null
}

export function getWorldCollaborationPeriod(now:Date,burningRiverActive:boolean){
  return getCountryFormationCollaborationPeriod(now)??(burningRiverActive
    ?{key:BURNING_RIVER_LOOP,label:'Company Loop 1 — Flame Event: Burning River'}
    :null)
}
