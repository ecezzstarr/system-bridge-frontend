'use client'

import {useSyncExternalStore} from 'react'
const key='weave:environment-sound'
const eventName='weave:environment-sound-change'
function get(){try{return localStorage.getItem(key)==='on'}catch{return false}}
function subscribe(fn:()=>void){
  window.addEventListener(eventName,fn)
  window.addEventListener('storage',fn)
  return()=>{window.removeEventListener(eventName,fn);window.removeEventListener('storage',fn)}
}
export function useAmbiencePreference(){return useSyncExternalStore(subscribe,get,()=>false)}
export function AmbiencePreferenceControl(){
  const enabled=useAmbiencePreference()
  return <button type="button" aria-pressed={enabled} onClick={()=>{
    try{localStorage.setItem(key,enabled?'off':'on')}catch{return}
    window.dispatchEvent(new Event(eventName))
  }} className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold">Environment sound: {enabled?'On':'Off'}</button>
}
