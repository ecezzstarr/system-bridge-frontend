/** Device-scoped push logout. A marker is a SHA-256 fingerprint, never a bearer or raw subscription. */
const markerKey=(account:string)=>'weave_phone_push_fingerprint:'+account
const markerPattern=/^[a-f0-9]{64}$/
let pendingLogout:Promise<void>|undefined

function currentToken():string|null{
  try{return localStorage.getItem('ssb_auth_token')}catch{return null}
}
function readMarker(account:string|undefined):string|null{
  if(!account)return null
  try{const value=localStorage.getItem(markerKey(account));return value&&markerPattern.test(value)?value:null}catch{return null}
}
export function forgetPhoneSubscription(account:string|undefined){
  if(account)try{localStorage.removeItem(markerKey(account))}catch{/* No device marker retained. */}
}
export async function phoneSubscriptionFingerprint(subscription:PushSubscription):Promise<string|null>{
  try{
    const data=subscription.toJSON()
    if(typeof subscription.endpoint!=='string'||!subscription.endpoint||!data.keys?.p256dh||!data.keys?.auth)return null
    const bytes=new TextEncoder().encode([subscription.endpoint,data.keys.p256dh,data.keys.auth].join('\n'))
    const digest=await crypto.subtle.digest('SHA-256',bytes)
    return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')
  }catch{return null}
}
export async function rememberPhoneSubscription(account:string|undefined,token:string,subscription:PushSubscription){
  if(!account)return
  const fingerprint=await phoneSubscriptionFingerprint(subscription)
  if(!fingerprint||currentToken()!==token)return
  try{localStorage.setItem(markerKey(account),fingerprint)}catch{/* Logout can inspect the actual browser subscription instead. */}
}
// Explicit registration always rotates an old browser subscription first. A delayed
// logout fingerprint cannot remove a freshly registered subscription's different identity.
export async function replacePhoneSubscription(registration:ServiceWorkerRegistration,key:BufferSource):Promise<PushSubscription>{
  const existing=await registration.pushManager.getSubscription()
  if(existing){
    await existing.unsubscribe()
    if(await registration.pushManager.getSubscription())throw new Error('Could not disconnect the previous phone alerts on this device.')
  }
  return registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
}
function bounded<T>(promise:Promise<T>,ms:number,fallback:T):Promise<T>{
  let timer:ReturnType<typeof setTimeout>
  return Promise.race([promise.catch(()=>fallback),new Promise<T>(resolve=>{timer=setTimeout(()=>resolve(fallback),ms)})])
    .finally(()=>clearTimeout(timer!))
}
export async function waitForPhoneLogout(){await pendingLogout}
export function startPhoneLogout(token:string|null,account?:string){
  const cached=readMarker(account)
  forgetPhoneSubscription(account)
  // Resolve the exact local subscription independently of the server. Never wait
  // for phone network/remote push provider to permit local sign-out.
  const lookup=(async()=>{
    try{
      const registration='serviceWorker' in navigator?await navigator.serviceWorker.getRegistration('/'):undefined
      const subscription=await registration?.pushManager.getSubscription()
      if(!subscription)return null
      return {subscription,fingerprint:await phoneSubscriptionFingerprint(subscription)}
    }catch{return null}
  })()
  const found=bounded(lookup,500,null)
  const sendLogout=(fingerprint:string|null)=>{
    if(!token)return Promise.resolve()
    return fetch('/api/auth/logout',{method:'POST',keepalive:true,
      headers:{Authorization:`Bearer ${token}`,...(fingerprint?{'X-Weave-Push-Fingerprint':fingerprint}:{})}})
      .then(()=>undefined).catch(()=>{})
  }
  // Cached marker permits the original immediate keepalive path. Legacy devices
  // have at most 500ms for lookup before the exact bearer is still revoked.
  const remote=cached?sendLogout(cached):found.then(value=>sendLogout(value?.fingerprint||null))
  const local=bounded(lookup,1500,null).then(async value=>{
    if(!value)return
    // Never remove a replacement subscription or one reattached by a newer sign-in.
    const current=currentToken()
    if(current&&current!==token)return
    await bounded(value.subscription.unsubscribe(),1500,false)
  }).catch(()=>{})
  const task=Promise.all([local,bounded(remote,2000,undefined)]).then(()=>undefined)
  pendingLogout=task
  void task.finally(()=>{if(pendingLogout===task)pendingLogout=undefined})
}
