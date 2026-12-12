export const MAIN_ORIGIN='https://weavingsystem.online'
export const PUBLIC_FALLBACK='https://weave-of-presence-public.pages.dev/'
type Probe='ready'|'reachable'|'blocked'|'unavailable'

export function continuityState(main:Probe,fallback:Probe){
 if(main==='ready')return 'live'
 if(fallback==='reachable')return 'public_only'
 return 'unverified'
}

// Deliberately fixed targets and bounded, uncached reads. Never fetch a URL
// supplied by the browser, follow redirects, or report remote bodies.
export async function hostingContinuityEvidence(fetcher:typeof fetch=fetch){
 const options={cache:'no-store',redirect:'manual'} as const
 const [live,fallback]=await Promise.all([
  (async():Promise<{state:Probe;sha:string|null}>=>{
   try{
    const response=await fetcher(MAIN_ORIGIN+'/api/health/ready',{...options,signal:AbortSignal.timeout(4500)})
    if(!response.ok)return {state:response.status===503?'blocked':'unavailable',sha:null}
    const body=await response.json()
    const sha=typeof body?.releaseSha==='string'&&/^[0-9a-f]{40}$/i.test(body.releaseSha)?body.releaseSha:null
    const ready=Boolean(sha)&&body?.status==='ready'
      &&['database','accounts','media'].every(key=>body?.checks?.[key]===true)
    return {state:ready?'ready':'blocked',sha:ready?sha:null}
   }catch{return {state:'unavailable',sha:null}}
  })(),
  (async():Promise<Probe>=>{
   try{
    const result=await fetcher(PUBLIC_FALLBACK,{...options,method:'GET',signal:AbortSignal.timeout(4500)})
    await result.body?.cancel()
    return result.status===200&&result.headers.get('content-type')?.includes('text/html')?'reachable':'unavailable'
   }catch{return 'unavailable'}
  })(),
 ])
 return {live,fallback,mode:continuityState(live.state,fallback),checkedAt:new Date().toISOString()}
}
