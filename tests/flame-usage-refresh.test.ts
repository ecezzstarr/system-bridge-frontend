import assert from 'node:assert/strict'
import test from 'node:test'
import {FLAME_USAGE_REFRESH_KEY,flameStatusReadFence,listenForFlameUsage,signalFlameUsage} from '../lib/flame-usage-refresh'

function tab(onWrite:(k:string,v:string)=>void){
 const t=new EventTarget()
 return Object.assign(t,{localStorage:{setItem:onWrite} as Storage})
}
const event=(key:string,newValue:string|null)=>Object.assign(new Event('storage'),{key,newValue})

test('local usage events, another tab, focus and online refresh without sharing account data',()=>{
 const writes:Array<[string,string]>=[]
 const a=tab((k,v)=>{writes.push([k,v]);b.dispatchEvent(event(k,v))})
 const b=tab(()=>{})
 let local=0,cross=0
 const unA=listenForFlameUsage(a,()=>{local++})
 const unB=listenForFlameUsage(b,()=>{cross++})
 signalFlameUsage(a,'n1')
 b.dispatchEvent(event('other-account-event','irrelevant'))
 b.dispatchEvent(event(FLAME_USAGE_REFRESH_KEY,null))
 assert.deepEqual(writes,[[FLAME_USAGE_REFRESH_KEY,'n1']])
 assert.deepEqual([local,cross],[1,1])
 b.dispatchEvent(new Event('focus'))
 b.dispatchEvent(new Event('online'))
 assert.deepEqual([local,cross],[1,3])
 unA();unB()
 signalFlameUsage(a,'n2')
 assert.deepEqual([local,cross],[1,3])
})
test('browser storage failure leaves same-tab metering refresh intact',()=>{
 const a=tab(()=>{throw Error('storage disabled')})
 let reads=0
 const stop=listenForFlameUsage(a,()=>{reads++})
 signalFlameUsage(a,'n')
 assert.equal(reads,1)
 stop()
})
test('out-of-order reads or reads predating a settlement cannot replace the confirmed balance',()=>{
 const gate=flameStatusReadFence(),older=gate.begin(),latest=gate.begin()
 assert.equal(gate.isCurrent(older),false)
 assert.equal(gate.isCurrent(latest),true)
 gate.invalidate()
 assert.equal(gate.isCurrent(latest),false)
 assert.equal(gate.isCurrent(gate.begin()),true)
})

import {readFileSync} from 'node:fs'
import {FLAME_PREPAID_DISCLOSURE} from '../lib/flame-usage-policy'
test('membership screens distinguish free identity from prepaid usage',()=>{
 assert.match(FLAME_PREPAID_DISCLOSURE,/no fee to activate Echo/)
 assert.match(FLAME_PREPAID_DISCLOSURE,/Metered Flame replies and operations use prepaid units/)
 for(const path of [
  'app/(app)/admin/subscriptions/page.tsx','app/(app)/bridger/subscription/page.tsx',
  'app/(app)/weave/lifestyles/page.tsx','app/(auth)/register/page.tsx',
  'app/api/bridger/subscription/all/route.ts','components/admin/administration-control-terminal.tsx','lib/weave-terms.ts'
 ]){
  const text=readFileSync(new URL('../'+path,import.meta.url),'utf8')
  assert.match(text,/\{FLAME_PREPAID_DISCLOSURE\}/,path)
  assert.doesNotMatch(text,/Echo is free/,path)
 }
})
