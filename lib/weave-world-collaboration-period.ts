import {isOneNigerianLoopActive,ONE_NIGERIAN_LOOP,hasCompanyLoopThreeStarted,COMPANY_LOOP_THREE_TITLE} from './company-loop-two'

export const BURNING_RIVER_LOOP='flame-event-01' as const
export const WORLD_COLLABORATION_LOOPS=[BURNING_RIVER_LOOP,ONE_NIGERIAN_LOOP.key] as const

export function getCountryFormationCollaborationPeriod(now:Date=new Date()){
  return isOneNigerianLoopActive(now)?{key:ONE_NIGERIAN_LOOP.key,label:ONE_NIGERIAN_LOOP.title}:null
}

// Event identity is separate from the authority to create new collaboration.
export function getSelfUpliftmentWorldPeriod(now:Date=new Date()){
  return hasCompanyLoopThreeStarted(now)?{key:'flame-event-03' as const,label:'Company Loop 3 — Individual Event: '+COMPANY_LOOP_THREE_TITLE}:null
}

export function getWorldCollaborationPeriod(now:Date,burningRiverActive:boolean){
  if(getSelfUpliftmentWorldPeriod(now))return null
  return getCountryFormationCollaborationPeriod(now)??(burningRiverActive
    ?{key:BURNING_RIVER_LOOP,label:'Company Loop 1 — Flame Event: Burning River'}
    :null)
}
