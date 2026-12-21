import {COMPANY_LOOP_THREE_TITLE,getFlameEventGround,ONE_NIGERIAN_LOOP} from './company-loop-two'
import {resolveEventStatus,type WeaveEvent} from './weave-event'

export function flameEventBanner(legacy:WeaveEvent,now:Date){
  const ground=getFlameEventGround(now)
  if(ground==='country-formation')return {number:ONE_NIGERIAN_LOOP.loopNumber,title:ONE_NIGERIAN_LOOP.name,status:'active' as const}
  if(ground==='self-upliftment')return {number:3,title:COMPANY_LOOP_THREE_TITLE,status:'active' as const}
  return {number:legacy.loopNumber,title:legacy.title,status:legacy.effectiveStatus??resolveEventStatus(legacy,now)}
}
