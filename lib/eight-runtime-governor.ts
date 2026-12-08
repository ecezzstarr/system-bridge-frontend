/** Eight's low-priority diagnostic lane. Never queues missed background work.
 * User commands and security controls do not go through this lane. */
let foreground=0
let pending:AbortController|null=null
let pressureUntil=0
export function beginEightForeground(){
  foreground++
  pending?.abort()
  let released=false
  return ()=>{if(!released){released=true;foreground=Math.max(0,foreground-1)}}
}
export function reportEightRuntimePressure(){
  pressureUntil=Math.max(pressureUntil,Date.now()+30000)
  pending?.abort()
}
export async function runEightBackgroundCheck(signal:AbortSignal,task:(signal:AbortSignal)=>Promise<unknown>){
  if(signal.aborted||document.hidden||foreground||pending||Date.now()<pressureUntil)return false
  const controller=new AbortController()
  pending=controller
  const abort=()=>controller.abort()
  signal.addEventListener('abort',abort,{once:true})
  try{await task(controller.signal);return !controller.signal.aborted}
  finally{signal.removeEventListener('abort',abort);if(pending===controller)pending=null}
}
