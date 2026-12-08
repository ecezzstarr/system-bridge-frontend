/** Serial polling: no overlap or catch-up bursts, and no hidden-tab work. */
export function visiblePoll(task:(signal:AbortSignal)=>Promise<unknown>|unknown, delay:number, immediate=true, options:{backoff?:boolean;focusMinMs?:number}={}){
  let stopped=false
  let timer:ReturnType<typeof setTimeout>|undefined
  let running=false
  let resumeRequested=false
  let failures=0
  let lastAttempt=Date.now()
  let retryAt=0
  let controller:AbortController|undefined
  const run=async()=>{
    clearTimeout(timer)
    if(stopped||document.hidden)return
    if(running){resumeRequested=true;return}
    resumeRequested=false
    running=true
    lastAttempt=Date.now()
    controller=new AbortController()
    const timeout=setTimeout(()=>controller?.abort(),10000)
    try{await task(controller.signal);if(!controller.signal.aborted)failures=0}
    catch{if(!controller.signal.aborted||!document.hidden)failures=Math.min(4,failures+1)}
    finally{
      clearTimeout(timeout)
      running=false
      const wait=resumeRequested&&!options.backoff?0:options.backoff?Math.min(Math.max(delay,300000),delay*2**failures):delay
      retryAt=failures&&options.backoff?Date.now()+wait:0
      if(!stopped&&!document.hidden)timer=setTimeout(run,wait)
    }
  }
  const visibility=()=>{
    clearTimeout(timer)
    if(document.hidden)controller?.abort()
    else if(retryAt>Date.now())timer=setTimeout(run,retryAt-Date.now())
    else void run()
  }
  const focus=()=>{
    if(stopped||document.hidden||running||Date.now()<retryAt||Date.now()-lastAttempt<(options.focusMinMs??0))return
    void run()
  }
  document.addEventListener('visibilitychange',visibility)
  if(options.focusMinMs!==undefined)window.addEventListener('focus',focus)
  if(immediate)void run()
  else if(!document.hidden)timer=setTimeout(run,delay)
  return ()=>{
    stopped=true
    clearTimeout(timer)
    controller?.abort()
    document.removeEventListener('visibilitychange',visibility)
    if(options.focusMinMs!==undefined)window.removeEventListener('focus',focus)
  }
}
