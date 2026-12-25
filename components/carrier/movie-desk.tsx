'use client'
import { useState,useEffect } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { carrierPublicPlayer } from '@/lib/carrier-public-player'
type DeskPost={id:string;title:string;creator:string;description:string;source_url:string;category:string;state:string}
type DeskComment={id:string;public_name:string;body:string;post_title:string;state:string}
const categories=['comedy','movies','edits','social','other']
export function CarrierMovieDesk(){
 const {token}=useAuth()
 const [posts,setPosts]=useState<DeskPost[]>([]),[comments,setComments]=useState<DeskComment[]>([])
 const [canModerate,setCanModerate]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const [sourceUrl,setSource]=useState(''),[title,setTitle]=useState(''),[creator,setCreator]=useState(''),[description,setDescription]=useState(''),[category,setCategory]=useState('comedy'),[confirmed,setConfirmed]=useState(false)
 const headers={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
 async function refresh(){
   const response=await fetch('/api/carrier/movies',{headers,cache:'no-store'})
   const body=await response.json()
   if(!response.ok)throw Error(body.error||'Desk unavailable.')
   setPosts(body.posts||[]);setComments(body.comments||[]);setCanModerate(body.canModerate===true)
 }
 useEffect(()=>{void refresh().catch(e=>setNotice(e.message))},[token])
 async function send(body:object,message:string){
   setBusy(true);setNotice('')
   try{
     const res=await fetch('/api/carrier/movies',{method:'POST',headers,body:JSON.stringify(body)})
     const data=await res.json()
     if(!res.ok)throw Error(data.error||'Unable to save.')
     setNotice(message)
     await refresh()
     return true
   }catch(e){setNotice(e instanceof Error?e.message:'Desk unavailable.');return false}
   finally{setBusy(false)}
 }
 async function suggest(){
   if(await send({action:'suggest',sourceUrl,title,creator,description,category,attributionConfirmed:confirmed},'Suggestion queued for Administrations. It is not public yet.')){setSource('');setCreator('');setTitle('');setDescription('');setConfirmed(false)}
 }
 function moderate(action:string,id:string,state:string){
   const confirmReview=state!=='published'||window.confirm('Confirm you reviewed the original source or comment for suitability, attribution and public publication.')
   if(confirmReview)void send({action,id,state,reviewConfirmed:confirmReview},'Decision recorded. Refresh the Movie Center to see the public change.')
 }
 return <section className="mb-5 rounded-2xl border border-slate-300 bg-white p-4" aria-label="Movie Center curation desk">
   <h2 className="text-lg font-bold">Staff curation · Administrations review</h2>
   <p className="mt-2 text-sm text-slate-600">Suggest the original creator’s official public YouTube or TikTok player link. No copied files or third-party downloads. Free browsing and ordinary comments do not consume Flame usage.</p>
   <form className="mt-4 grid gap-3" onSubmit={e=>{e.preventDefault();void suggest()}}>
    <label className="text-sm font-semibold">Original source URL<input className="mt-1 w-full rounded-lg border border-slate-300 p-3" type="url" value={sourceUrl} onChange={e=>setSource(e.target.value)} required maxLength={2048}/></label>
    <label className="text-sm font-semibold">Title<input className="mt-1 w-full rounded-lg border border-slate-300 p-3" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={120}/></label>
    <label className="text-sm font-semibold">Original creator<input className="mt-1 w-full rounded-lg border border-slate-300 p-3" value={creator} onChange={e=>setCreator(e.target.value)} required maxLength={100}/></label>
    <label className="text-sm font-semibold">Category<select value={category} onChange={e=>setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3">{categories.map(c=><option key={c}>{c}</option>)}</select></label>
    <label className="text-sm font-semibold">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3" maxLength={600}/></label>
    <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required className="mt-1"/>This is the original published source, with creator attribution and permitted official embedding.</label>
    <button disabled={busy||!confirmed} className="rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-50">Submit suggestion</button>
   </form>
   {notice&&<p role="status" className="mt-3 rounded-lg bg-slate-100 p-3 text-sm">{notice}</p>}
   <h3 className="mt-5 font-bold">{canModerate?'Publication queue':'Your submissions'}</h3>
   {posts.map(p=><div key={p.id} className="mt-3 rounded-lg border border-slate-200 p-3"><p className="font-semibold break-words">{p.title} · {p.state}</p><p className="text-sm break-words">{p.creator} · {p.category}</p>{carrierPublicPlayer(p.source_url)?<a className="text-sm underline" href={carrierPublicPlayer(p.source_url)!.source} target="_blank" rel="noopener noreferrer">Review original source</a>:<p className="text-sm text-red-700">Source URL is no longer valid.</p>}<p className="text-sm break-words">{p.description}</p>{canModerate&&<div className="mt-2 flex flex-wrap gap-3">{p.state==='pending'&&<><button disabled={busy} className="underline" onClick={()=>moderate('moderate_post',p.id,'published')}>Approve publication</button><button disabled={busy} className="underline" onClick={()=>moderate('moderate_post',p.id,'rejected')}>Reject</button></>}{p.state==='published'&&<button disabled={busy} className="underline" onClick={()=>moderate('moderate_post',p.id,'removed')}>Remove from feed</button>}</div>}</div>)}
   {canModerate&&<><h3 className="mt-5 font-bold">Native comment review</h3>{comments.map(c=><div key={c.id} className="mt-3 rounded-lg border border-slate-200 p-3"><p className="text-sm font-semibold break-words">{c.post_title} · {c.public_name} · {c.state}</p><p className="whitespace-pre-wrap break-words">{c.body}</p><div className="mt-2 flex gap-3">{c.state==='pending'&&<><button disabled={busy} className="underline" onClick={()=>moderate('moderate_comment',c.id,'published')}>Approve</button><button disabled={busy} className="underline" onClick={()=>moderate('moderate_comment',c.id,'rejected')}>Reject</button></>}{c.state==='published'&&<button disabled={busy} className="underline" onClick={()=>moderate('moderate_comment',c.id,'removed')}>Remove</button>}</div></div>)}</>}
 </section>
}
