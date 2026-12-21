import {visiblePoll} from './visible-poll'

type Snapshot = { balance:number; readAt:string; loan:number|null }
type Listener = (snapshot:Snapshot|null,error:string)=>void

// The header, full wallet and Echo share one poll per signed-in session.
// No wallet data is retained once the last surface disconnects.
function balanceFeed(token:string|null) {
  const listeners=new Set<Listener>()
  let last:Snapshot|null=null
  let error=''
  async function refreshWallet(signal:AbortSignal){
    try {
      const response=await fetch('/api/wallet/balance',{cache:'no-store',signal,
        headers:token?{Authorization:'Bearer '+token}:{}})
      const data=await response.json()
      const raw=data?.trxBalance??data?.flameCoinBalance
      if(!response.ok||!data?.success||raw==null||!Number.isFinite(Number(raw)))throw Error('Balance unavailable')
      if(signal.aborted)return
      const loan=data.entryLoan?.outstandingSystemSwitch
      last={balance:Number(raw),readAt:data.recordedAt||new Date().toISOString(),
        loan:Number.isFinite(loan)&&loan>0?loan:null}
      error=''
    }catch{
      if(signal.aborted&&(!listeners.size||document.hidden))return
      error='Wallet balance unavailable.'
    }
    for(const notify of listeners)notify(last,error)
  }
  let stop=visiblePoll(refreshWallet, 20000)
  const refresh=()=>{stop();stop=visiblePoll(refreshWallet, 20000)}
  window.addEventListener('weave:flame-usage',refresh)
  return {listeners,refresh,subscribe(notify:Listener){
    listeners.add(notify)
    notify(last,error)
  },close(){
    stop()
    window.removeEventListener('weave:flame-usage',refresh)
  }}
}
const feeds=new Map<string,ReturnType<typeof balanceFeed>>()
export function watchBalance(owner:string,token:string|null,notify:Listener){
  const key=JSON.stringify([owner,token])
  const feed=feeds.get(key)??balanceFeed(token)
  feeds.set(key,feed)
  feed.subscribe(notify)
  return ()=>{
    feed.listeners.delete(notify)
    if(!feed.listeners.size){feed.close();feeds.delete(key)}
  }
}
export function refreshBalance(owner:string,token:string|null){
  feeds.get(JSON.stringify([owner,token]))?.refresh()
}
