import { forgetPhoneSubscription, rememberPhoneSubscription, waitForPhoneLogout } from '@/lib/phone-alert-device'
/** Phone alert channels are mutually exclusive: confirmed native push or foreground popups. */
export type PhoneAlertStatus = {
  mode: 'foreground' | 'system' | 'checking'
  message: string
  canEnable: boolean
  canDisable: boolean
}
type Notice = {id:string; is_read:boolean}
export const checkingPhoneAlerts: PhoneAlertStatus = {
  mode: 'checking', message: 'Checking this device. New messages stay in your inbox; in-app pop-ups and sound are paused until phone registration is verified.', canEnable:false, canDisable:false
}
const foreground=(message:string,canEnable=true,canDisable=false):PhoneAlertStatus=>({mode:'foreground',message,canEnable,canDisable})
const native:PhoneAlertStatus={
  mode:'system',message:'Phone alerts are registered for this account. Your phone controls notification sound, vibration, and pop-up display.',canEnable:false,canDisable:true
}
export async function inspectPhoneAlerts(token:string,signal?:AbortSignal,account?:string):Promise<PhoneAlertStatus>{
  await waitForPhoneLogout()
  if(signal?.aborted)return checkingPhoneAlerts
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))
    return foreground('Background alerts require a supported browser; on iPhone use the Home Screen app.',false)
  if(Notification.permission!=='granted')
    return foreground(Notification.permission==='denied'?'Phone permission blocked. Allow Weave notifications in your browser or phone settings.':'Enable phone alerts for background notifications.',Notification.permission!=='denied')
  try{
    const registration=await navigator.serviceWorker.getRegistration('/')
    const subscription=await registration?.pushManager.getSubscription()
    if(!subscription){forgetPhoneSubscription(account);return foreground('Phone alerts are not registered. In-app alerts remain available.')}
    // An existing browser subscription is not proof that the signed-in account owns it.
    const controller=new AbortController()
    const abort=()=>controller.abort()
    if(signal?.aborted)controller.abort()
    else signal?.addEventListener('abort',abort,{once:true})
    const timeout=setTimeout(abort,8000)
    try{
      const res=await fetch('/api/notifications/push',{signal:controller.signal,cache:'no-store',headers:{Authorization:`Bearer ${token}`,'X-Weave-Push-Endpoint':subscription.endpoint}})
      const data=await res.json()
      if(res.status===503&&data?.error==='Phone notifications are not enabled on this host')
        return foreground('Background alerts are not enabled on this host. In-app alerts remain available.',false,true)
      if(!res.ok||typeof data.registered!=='boolean')return {...checkingPhoneAlerts,message:'Could not verify phone alerts. Your inbox remains available; in-app pop-ups and sound are paused to prevent duplicate alerts.',canDisable:true}
      if(data.registered&&!signal?.aborted)await rememberPhoneSubscription(account,token,subscription)
      return data.registered?native:foreground('This account is not registered on this device. Enable phone alerts to connect it.',true,true)
    }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
  }catch{return {...checkingPhoneAlerts,message:'Could not verify phone alerts. Your inbox remains available; in-app pop-ups and sound are paused to prevent duplicate alerts.'}}
}
export function collectNewUnread<T extends Notice>(known:Set<string>, initialized:boolean, items:T[]):T[]{
  const fresh=initialized?items.filter(n=>!n.is_read&&!known.has(n.id)):[]
  for(const n of [...items].reverse())if(!known.has(n.id))known.add(n.id)
  while(known.size>500){const first=known.values().next().value;if(first===undefined)break;known.delete(first)}
  return fresh
}
// Share opaque recent alert IDs across tabs on the same signed-in account; never store notification contents.
const prefix='weave_foreground_notice_ids:'
export function claimForegroundAlerts<T extends Notice>(storage:Pick<Storage,'getItem'|'setItem'>,account:string,fresh:T[],mode:PhoneAlertStatus['mode'],focused:boolean,now=Date.now()):T[]{
  if(mode!=='foreground'||!focused||!fresh.length)return []
  try{
    const raw=JSON.parse(storage.getItem(prefix+account)||'[]')
    const prior:Array<[string,number]>=Array.isArray(raw)?raw.filter((r:unknown)=>Array.isArray(r)&&typeof r[0]==='string'&&typeof r[1]==='number'&&r[1]>now-30*60_000&&r[1]<=now):[]
    const seen=new Set(prior.map(([id])=>id))
    const selected=fresh.filter(n=>!seen.has(n.id))
    if(selected.length)storage.setItem(prefix+account,JSON.stringify([...prior,...selected.map(n=>[n.id,now])].slice(-200)))
    return selected
  }catch{return fresh} // The single focused bell still keeps per-page IDs if storage is unavailable.
}
