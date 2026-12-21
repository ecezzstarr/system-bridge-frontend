/** Browser-only invalidation. Cross-tab signals carry neither account details nor balances. */
const usageEvent='weave:flame-usage'
export const FLAME_USAGE_REFRESH_KEY='weave:flame-usage:refresh'

type UsageWindow=Pick<Window,'dispatchEvent'|'addEventListener'|'removeEventListener'|'localStorage'>

export function signalFlameUsage(target:UsageWindow,nonce:string){
 target.dispatchEvent(new Event(usageEvent))
 try{target.localStorage.setItem(FLAME_USAGE_REFRESH_KEY,nonce)}catch{/* Local event still reached this tab. */}
}

export function listenForFlameUsage(target:UsageWindow,refresh:()=>void){
 const storage=(event:Event)=>{if((event as StorageEvent).key===FLAME_USAGE_REFRESH_KEY&&Boolean((event as StorageEvent).newValue))refresh()}
 target.addEventListener(usageEvent,refresh)
 target.addEventListener('storage',storage)
 target.addEventListener('focus',refresh)
 target.addEventListener('online',refresh)
 return ()=>{
  target.removeEventListener(usageEvent,refresh)
  target.removeEventListener('storage',storage)
  target.removeEventListener('focus',refresh)
  target.removeEventListener('online',refresh)
 }
}

/** Older background reads must not replace a newer balance or a newly confirmed receipt. */
export function flameStatusReadFence(){
 let read=0
 return {begin:()=>++read,isCurrent:(ticket:number)=>ticket===read,invalidate:()=>{read++}}
}
