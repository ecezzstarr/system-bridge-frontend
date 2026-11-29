import type { FlameMovement } from './flame-environment'

// Volatile browser-tab continuity only. No private instruction in a URL,
// browser storage, analytics or a cross-account cache.
export type Handoff = {
  owner:string; href:string; message:string; kind:'inspection'|'execution';
  expiresAt:number; id:string; state:'ready'|'running'|'finished'|'uncertain';
  result?:string;
}
let current:Handoff|null=null
// Volatile, account-scoped unsent text; never persist private drafts in browser storage.
let draftOwner:string|null=null
let draftText=''
let consoleOpen=false
const consoleListeners=new Set<()=>void>()
export const subscribeFlameConsole=(fn:()=>void)=>{consoleListeners.add(fn);return()=>{consoleListeners.delete(fn)}}
export const getFlameConsoleOpen=(owner:string)=>Boolean(owner&&draftOwner===owner&&consoleOpen)
export const emptyFlameConsole=()=>false
export function setFlameConsoleOpen(owner:string,open:boolean){
 if(!owner||draftOwner!==owner||consoleOpen===open)return
 consoleOpen=open;consoleListeners.forEach(fn=>fn())
}
export function supportsFlameConsole(path:string){return path!=='/flame'&&!['/client','/client/login','/client/register','/client/pro-verification','/client/pro-activation'].includes(path)}
export function getFlameDraft(owner:string){return owner&&draftOwner===owner?draftText:''}
export function setFlameDraft(owner:string,text:string){if(owner&&draftOwner===owner)draftText=text.slice(0,4000)}
const listeners=new Set<()=>void>()
const publish=(value:Handoff|null)=>{current=value;listeners.forEach(fn=>fn())}
export const subscribeHandoff=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}}
export const getHandoff=()=>current
export const emptyHandoff=()=>null
export const flameHandoffOwner=(id:string,role:string)=>id+':'+role
export function scopeHandoff(owner:string|null){
  if(current&&current.owner!==owner)publish(null)
  if(draftOwner!==owner){draftOwner=owner;draftText='';consoleOpen=false;consoleListeners.forEach(fn=>fn())}
}
export function prepareHandoff(owner:string,message:string,movement:FlameMovement){
  if(current?.state==='running')return null
  const href=movement.navigate
  if(!owner||!message.trim()||movement.state!=='ready'||!href||
    !/^\/[a-zA-Z0-9_/-]+$/.test(href)||!movement.directions.some(d=>d.href===href)||
    (movement.kind!=='inspection'&&movement.kind!=='execution'))return null
  const next:Handoff={owner,href,message,kind:movement.kind,id:crypto.randomUUID(),expiresAt:Date.now()+300000,state:'ready'}
  publish(next)
  return next
}
export function claimHandoff(owner:string,href:string,id:string,now=Date.now()){
  const item=current
  if(!item||item.owner!==owner||item.href!==href||item.id!==id||item.state!=='ready')return null
  if(item.expiresAt<=now){publish(null);return null}
  const next:Handoff={...item,state:'running'}
  publish(next)
  return next
}
export function finishHandoff(id:string,result:string,uncertain=false){
  if(current?.id===id&&current.state==='running')publish({...current,message:'',state:uncertain?'uncertain':'finished',result})
}
export function dismissHandoff(owner:string,id:string){
  if(current?.owner===owner&&current.id===id&&current.state!=='running')publish(null)
}
