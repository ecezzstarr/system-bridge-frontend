'use client'

import {useEffect, useRef, useState} from 'react'

const field='mt-1 block w-full rounded-lg border border-white/20 bg-slate-950 p-3 text-white'
const button='min-h-11 rounded-lg bg-cyan-200 px-4 py-2 font-bold text-slate-950 disabled:opacity-50'
const production='/api/image-workshop/production'
const assets='/api/image-workshop/assets/'
const headers=(token:string)=>({Authorization:'Bearer '+token})
type Tools={portrait:boolean;image:boolean;costs:{image:number}}

export function HopeDraftImage({token,path}:{token:string;path:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  let local=''
  setUrl('')
  setError(false)
  if(!/^\/api\/image-workshop\/assets\/[a-f0-9-]{36}$/i.test(path))return
  fetch(path,{headers:headers(token),cache:'no-store',signal:controller.signal})
   .then(response=>{if(!response.ok)throw Error();return response.blob()})
   .then(blob=>{if(!controller.signal.aborted){local=URL.createObjectURL(blob);setUrl(local)}})
   .catch(()=>{if(!controller.signal.aborted)setError(true)})
  return ()=>{controller.abort();if(local)URL.revokeObjectURL(local)}
 },[path,token])
 if(error)return <p role="alert">Image unavailable. Check your private workshop history.</p>
 return url?<div>
  <img src={url} className="my-3 w-full max-w-sm rounded-xl" alt="Private Echo draft for review"/>
  <a className="text-cyan-200 underline" download="hope-work.png" href={url}>Download private PNG</a>
 </div>:<p>Loading private image…</p>
}

async function resize(file:File){
 if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>12000000)throw Error('Choose a JPEG, PNG or WebP up to 12 MB.')
 const bitmap=await createImageBitmap(file)
 try{
  const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(bitmap.width*scale)
  canvas.height=Math.round(bitmap.height*scale)
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Image processing unavailable.')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Invalid portrait.')),'image/jpeg',0.92))
 }finally{bitmap.close()}
}

export default function HopeThreads({token,onCaption}:{token:string;onCaption:(text:string)=>void}){
 const [tools,setTools]=useState<Tools|null>(null)
 const [source,setSource]=useState(''),[work,setWork]=useState(''),[detail,setDetail]=useState('')
 const [file,setFile]=useState<File>(),[permission,setPermission]=useState(false),[consent,setConsent]=useState(false)
 const [asset,setAsset]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const [custom,setCustom]=useState<string|null>(null)
 const request=useRef(''),lock=useRef(false)
 const confirmed=Boolean(source&&work.trim()&&detail.trim())
 const enabled=file?tools?.portrait:tools?.image
 const reply=custom??(!confirmed?'Hi! I’m a Hope Bridger with Weave. Is there work you’d like more people to discover?':
  asset?'I’m a Hope Bridger with Weave. Here’s an AI-created concept inspired by your work ('+work.trim()+'). What would you like people to know about it?':
  'I’m a Hope Bridger with Weave. Would you like to see a visual idea for sharing your work ('+work.trim()+') through a Weave Customer Door?')
 useEffect(()=>{
  const controller=new AbortController()
  fetch(production,{headers:headers(token),cache:'no-store',signal:controller.signal})
   .then(async r=>{if(!r.ok)throw Error();return r.json()})
   .then(data=>{if(!controller.signal.aborted)setTools(data)})
   .catch(()=>{if(!controller.signal.aborted)setMessage('Could not check image tools. You can still prepare a reply.')})
  return ()=>controller.abort()
 },[token])
 function reset(){
  request.current=''
  setConsent(false);setPermission(false);setAsset('');setMessage('');setCustom(null)
 }
 async function run(save:boolean){
  if(lock.current)return
  lock.current=true
  setBusy(true)
  setMessage(save?'Saving private draft…':'Preparing your private image…')
  try{
   let endpoint=production
   const auth:Record<string,string>=headers(token)
   let body:FormData|string
   if(save){
    endpoint='/api/distribution-studio'
    body=JSON.stringify({action:'create_content',title:'Threads · '+(confirmed?work.trim():'First conversation'),body:reply.trim(),mediaUrl:asset?assets+asset:null,mediaType:asset?'image':'none',channels:[]})
   }else{
    if(!confirmed||!consent||!enabled||(file&&!permission))return
    request.current ||= crypto.randomUUID()
    if(file){
     endpoint='/api/hope/portrait'
     body=new FormData()
     body.set('image',await resize(file),'portrait.jpg')
     for(const [key,value] of Object.entries({source,work,detail,permission:'yes',provider:'yes',requestId:request.current}))body.set(key,value)
    }else{
     body=JSON.stringify({requestId:request.current,kind:'image',preset:'hope-work',prompt:'Confirmed work: '+work.trim()+'. Scene: '+detail.trim(),allowProvider:true})
    }
   }
   if(typeof body==='string')auth['Content-Type']='application/json'
   const response=await fetch(endpoint,{method:'POST',headers:auth,body})
   const result=await response.json()
   if(!response.ok||!result.success)throw Error(result.error||'Check your records before retrying.')
   if(save)setMessage('Saved in Social Studio history. Reload to reopen. Nothing published.')
   else{
    setAsset(result.assetId)
    setConsent(false)
    setMessage('Check the work, likeness and AI disclosure before sharing. Confirm permission to publish.')
   }
  }catch(error){setMessage(error instanceof Error?error.message:'Check the workshop before retrying.')}
  finally{setBusy(false);lock.current=false}
 }
 return <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-xl border border-cyan-200/30 p-4 text-sm">
  <legend className="px-2 text-lg font-bold text-cyan-100">Amplify with Echo</legend>
  <label className="block">How do you know what they do?
   <select className={field} value={source} onChange={e=>{reset();setFile(undefined);setSource(e.target.value);setWork('');setDetail('')}}>
    <option value="">Unknown · Ask first</option><option value="published">They described it publicly</option><option value="direct">They told me directly</option>
   </select>
  </label>
  {source?<div className="space-y-3" key={source}>
   <p>Use public work details. Leave out personal identifiers and private information.</p>
   <label className="block">Their actual service or product<input className={field} maxLength={80} value={work} onChange={e=>{reset();setWork(e.target.value)}}/></label>
   <label className="block">Action, tools or setting they confirmed<input className={field} maxLength={300} value={detail} onChange={e=>{reset();setDetail(e.target.value)}}/></label>
   {tools?.portrait&&<label className="block">Optional adult portrait · crop out bystanders and social account details
    <input type="file" className={field} accept="image/png,image/jpeg,image/webp" onChange={e=>{reset();setFile(e.target.files?.[0])}}/>
   </label>}
   {file&&<label className="block"><input type="checkbox" checked={permission} onChange={e=>{setPermission(e.target.checked);setConsent(false)}}/> The adult has agreed to AI editing and sharing this portrait.</label>}
   {tools&&!tools.portrait&&<p>Portrait editing is disabled. {tools.image?'Work scenes exclude people.':'You can prepare a text reply.'}</p>}
   {enabled&&confirmed&&!asset&&<>
    <label className="block"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Send these details{file?' and the portrait':''} to OpenAI for one private image · {tools?.costs.image} Flame units.</label>
    <button type="button" className={button} disabled={!consent||Boolean(file&&!permission)} onClick={()=>run(false)}>Create {file?'portrait':'work scene'} with Echo</button>
   </>}
  </div>:<p>A selfie or handle cannot establish a job. Ask the person before illustrating their work.</p>}
  {asset&&<HopeDraftImage path={assets+asset} token={token}/>}
  <label className="block">Review reply<textarea className={field} rows={4} maxLength={500} value={reply} onChange={e=>setCustom(e.target.value)}/></label>
  <div className="flex flex-wrap gap-3">
   <button type="button" className={button} disabled={!reply.trim()} onClick={()=>run(true)}>Save private draft</button>
   <button type="button" className={button} disabled={!reply.trim()} onClick={()=>{onCaption(reply);document.getElementById('hope-caption')?.focus()}}>Use as caption</button>
   <a href="/image-workshop/production" className="py-3 underline">Private image history</a>
  </div>
  <p role="status">{message}</p>
 </fieldset>
}
