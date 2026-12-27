'use client'
import { useEffect, useState } from 'react'
type Saved = { label: string; url: string }
const storage = 'weave-carrier-web-bookmarks-v1'
function webUrl(value:string) {
  try {
    const u=new URL(value.trim())
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||value.length>2048)return null
    return u.href
  } catch { return null }
}
export function CarrierWebExplore(){
  const [input,setInput]=useState('')
  const [saved,setSaved]=useState<Saved[]>([])
  const [notice,setNotice]=useState('')
  useEffect(()=>{try{const a=JSON.parse(localStorage.getItem(storage)||'[]');if(Array.isArray(a))setSaved(a.filter(x=>x&&typeof x.label==='string'&&typeof x.url==='string'&&webUrl(x.url)).slice(0,50))}catch{}},[])
  function update(next:Saved[]){setSaved(next);try{localStorage.setItem(storage,JSON.stringify(next));setNotice('')}catch{setNotice('Bookmarks are only available until you close this page.')}}
  const url=webUrl(input)
  const search=input.trim().slice(0,500)
  return <section aria-label="Explore the web" data-weave-machine-section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
    <h2 className="text-xl font-bold">Explore the web</h2><p className="mt-1 text-sm text-slate-600">Open a website or search the web. External sites open in a new tab in your browser.</p>
    <form className="mt-4 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(search)window.open(url||'https://www.google.com/search?q='+encodeURIComponent(search),'_blank','noopener,noreferrer')}}>
      <label htmlFor="carrier-web-search" className="sr-only">Website or search words</label>
      <input className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-3" id="carrier-web-search" placeholder="Enter a URL or search words" value={input} maxLength={2048} onChange={e=>setInput(e.target.value)}/>
      <button disabled={!search} className="rounded-xl bg-slate-900 px-4 py-3 font-bold text-white disabled:opacity-50">{url?'Open website':'Search web'}</button>
      <button type="button" disabled={!url||saved.length>=50||saved.some(s=>s.url===url)} onClick={()=>{if(url)update([...saved,{label:new URL(url).hostname,url}])}} className="rounded-xl border border-slate-400 px-4 py-3 font-semibold disabled:opacity-50">Save website</button>
    </form>
    <h3 className="mt-5 text-sm font-bold">Your saved websites</h3>
    <p className="mt-1 text-xs text-slate-600">Saved on this device and free to use.</p>
    {saved.length===0?<p className="mt-2 text-sm text-slate-500">No saved websites yet.</p>:<ul className="mt-2 space-y-2">{saved.map(item=><li key={item.url} className="flex items-center justify-between gap-3 rounded-lg bg-slate-100 p-3"><a className="min-w-0 break-all font-medium underline" href={item.url} target="_blank" rel="noopener noreferrer">{item.label}</a><button className="shrink-0 underline text-sm" onClick={()=>update(saved.filter(x=>x.url!==item.url))}>Remove</button></li>)}</ul>}
    {notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
  </section>
}
