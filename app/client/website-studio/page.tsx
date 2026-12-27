'use client'

import Link from 'next/link'
import {useEffect,useMemo,useState} from 'react'
import {ArrowLeft,ArrowUpRight,Copy,Globe,ImagePlus,LockKeyhole,Save,ShieldCheck} from 'lucide-react'
import {getClientToken} from '@/lib/client-auth'
import './website-studio-phone.css'
import {EMPTY_HOSTED_WEBSITE,HOSTED_WEBSITE_THEMES,HOSTED_WEBSITE_URL,renderHostedWebsite,validateHostedWebsite,validateHostedCoverImage,prepareCanvasCoverImage,type HostedWebsiteDraft,type HostedWebsiteTheme} from '@/lib/file-folder-hosted-website'

type Website={slug:string;draft:HostedWebsiteDraft;revision:number;published:boolean;publishedAt:string|null;unpublishedChanges:boolean;membersEnabled:boolean}
const themeLabels:Record<HostedWebsiteTheme,string>={studio:'Business studio',commerce:'Product showcase',portfolio:'Creative portfolio',platform:'Technology launch'}
const initial=():HostedWebsiteDraft=>({...EMPTY_HOSTED_WEBSITE,features:[]})
const field='mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-base text-stone-900 outline-none focus:ring-2 focus:ring-teal-700'

export default function WebsiteStudio(){
  const [website,setWebsite]=useState<Website|null>(null)
  const [project,setProject]=useState<{title:string;purpose:string}|null>(null)
  const [members,setMembers]=useState<Array<{display_name:string;email:string;created_at:string}>>([])
  const [draft,setDraft]=useState<HostedWebsiteDraft>(initial)
  const [loading,setLoading]=useState(true)
  const [available,setAvailable]=useState(false)
  const [busy,setBusy]=useState(false)
  const [imageBusy,setImageBusy]=useState(false)
  const [message,setMessage]=useState('')
  const checked=useMemo(()=>validateHostedWebsite(draft),[draft])
  const safeCover=useMemo(()=>validateHostedCoverImage(draft.heroImage),[draft.heroImage])
  const preview=useMemo(()=>checked.ok?renderHostedWebsite(checked.draft,true):'', [checked])
  const unsaved=JSON.stringify(draft)!==JSON.stringify(website?.draft||initial())
  const update=<K extends keyof HostedWebsiteDraft>(key:K,value:HostedWebsiteDraft[K])=>setDraft(d=>({...d,[key]:value}))
  async function chooseCover(file:File|null){
    if(!file||imageBusy||busy||loading)return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){
      setMessage('Choose a JPEG, PNG or WebP photo under 8 MB.');return
    }
    setImageBusy(true);setMessage('')
    const url=URL.createObjectURL(file)
    try{
      const image=new Image();image.src=url;await image.decode()
      if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>40_000_000)throw Error('Choose a smaller photograph.')
      const scale=Math.min(1,1280/image.naturalWidth,960/image.naturalHeight)
      const canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
      const ctx=canvas.getContext('2d',{alpha:false})
      if(!ctx)throw Error('Photo preparation is unavailable on this device.')
      // Re-encode pixels without source metadata or external image requests.
      ctx.fillStyle='#f4f3ed';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height)
      let cover:string|null=null
      for(const quality of [.84,.7,.56,.40,.28]){
        cover=prepareCanvasCoverImage(canvas.toDataURL('image/webp',quality))
        if(cover)break
      }
      if(!cover)throw Error('Choose a smaller photo that this device can prepare.')
      setDraft(d=>({...d,heroImage:cover,heroImageAlt:d.heroImageAlt||''}))
      setMessage('Photo prepared privately. Add a short description, save, then publish only when ready.')
    }catch(error){setMessage(error instanceof Error?error.message:'Unable to prepare this photo.')}
    finally{URL.revokeObjectURL(url);setImageBusy(false)}
  }
  async function request(action?:'save'|'publish'|'unpublish'|'membership',enabled?:boolean){
    const token=getClientToken()
    if(!token)throw new Error('Sign in as your File Folder Client to open Website Studio.')
    const projectId=action?null:new URLSearchParams(window.location.search).get('project')
    const controller=new AbortController()
    const timeout=window.setTimeout(()=>controller.abort(),15000)
    try{
    const response=await fetch('/api/client/website-studio'+(projectId?'?project='+encodeURIComponent(projectId):''),{
      method:action?'POST':'GET',cache:'no-store',redirect:'error',signal:controller.signal,
      headers:{Authorization:'Bearer '+token,...(action?{'Content-Type':'application/json'}:{})},
      ...(action?{body:JSON.stringify({action,revision:website?.revision||0,...(action==='save'?{draft}:{confirm:true,...(action==='membership'?{enabled}:{})})})}:{}),
    })
    const data=await response.json().catch(()=>null)
    if(!response.ok||data?.success!==true)throw new Error(data?.error||'Hosting connection unavailable. Reload the saved state before retrying.')
    setMembers(Array.isArray(data.members)?data.members:[])
    if(!action)setProject(data.project&&typeof data.project.title==='string'?data.project:null)
    return data.website as Website|null
    }catch(error){
      if(controller.signal.aborted)throw new Error(action?'The connection timed out. Reload the saved website state before repeating this operation.':'Website Studio connection timed out. Retry the existing File Folder.')
      throw error
    }finally{window.clearTimeout(timeout)}
  }
  async function load(){
    setLoading(true);setMessage('')
    try{
      const current=await request()
      setWebsite(current);setDraft(current?.draft||initial());setAvailable(true)
    }catch(error){setAvailable(false);setMessage(error instanceof Error?error.message:'Unable to reach Website Studio.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{void load()},[])
  async function perform(action:'save'|'publish'|'unpublish'){
    if(busy||imageBusy||loading||!available)return
    if(action==='save'&&!checked.ok){setMessage(checked.error);return}
    if(action==='publish'&&(!website||unsaved)){setMessage('Save the draft before publishing the reviewed version.');return}
    if(action==='publish'&&!window.confirm('Publish the saved website content to the public web? Do not include private information.'))return
    if(action==='unpublish'&&!window.confirm('Take this website offline? Your private draft will be kept.'))return
    setBusy(true);setMessage('')
    try{
      const result=await request(action)
      if(!result)throw new Error('The saved website record was not returned. Reload before retrying.')
      setWebsite(result)
      if(action==='save')setDraft(result.draft)
      setMessage(action==='save'?'Draft saved privately. The public website has not changed.':action==='publish'?'Saved website published. Open its address to verify it.':'Website unpublished. Your draft is still saved.')
    }catch(error){setMessage(error instanceof Error?error.message:'Unable to confirm the action. Reload before retrying.')}
    finally{setBusy(false)}
  }
  async function toggleMembers(){
    if(!website||!website.published||busy||imageBusy||unsaved)return
    const enabled=!website.membersEnabled
    if(!window.confirm(enabled?'Open this website’s own member registration and sign-in? Member details will be available only to you as its owner.':'Close this website’s member portal? Existing accounts will be retained.'))return
    setBusy(true);setMessage('')
    try{const result=await request('membership',enabled);if(!result)throw new Error('Reload your website.');setWebsite(result);setMessage(enabled?'Member registration is open at your website.':'Member portal closed. Existing accounts retained.')}
    catch(error){setMessage(error instanceof Error?error.message:'Unable to confirm member access. Reload before retrying.')}
    finally{setBusy(false)}
  }
  const publicPath=website?HOSTED_WEBSITE_URL+website.slug:''
  return <main className="mx-auto max-w-[1440px] p-4 text-stone-900 sm:p-7" data-standard-website-studio>
    <Link href="/client/system-switch" onClick={event=>{if((unsaved||imageBusy)&&!window.confirm('Return to your File Folder without saving these edits?'))event.preventDefault()}} className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"><ArrowLeft size={16}/> Back to my File Folder</Link>
    <header className="ws-hosting-chassis overflow-hidden rounded-3xl border border-stone-300 bg-[linear-gradient(140deg,#e5e9e6,#f8f6ef_45%,#d7e2db)] p-6 sm:p-9">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-teal-900"><Globe size={17}/> Weave web hosting · Standard File Folder</p>
      <div className="ws-hosting-head"><div><h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl">Website Studio</h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-stone-700">Design privately. Preview your Client-owned platform. Publish only the saved version when you are ready.</p></div><img src="/weave/file-folder/assets/website-hosting-instrument.webp" width={560} height={560} alt="" decoding="async"/></div>
      <div className="mt-5 flex flex-wrap gap-2 text-sm"><span className="rounded-full border border-teal-700/30 bg-white/70 px-3 py-1 text-teal-900"><LockKeyhole className="mr-1 inline" size={14}/> Client-owned draft</span><span className="rounded-full border border-teal-700/30 bg-white/70 px-3 py-1 text-teal-900"><ShieldCheck className="mr-1 inline" size={14}/> Explicit publication</span></div>
    </header>
    {available&&<nav className="ws-operation-rail" aria-label="Website Studio instruments">
      <a href="#website-design" className="ws-instrument"><Save size={17}/><span>Design<small>{unsaved?'Unsaved edits':website?'Saved draft':'New draft'}</small></span></a>
      <a href="#website-publish" className="ws-instrument"><Globe size={17}/><span>Publish<small>{website?.published?'Published':'Not published'}</small></span></a>
      {website?<a href="#website-members" className="ws-instrument"><ShieldCheck size={17}/><span>Members<small>{website.membersEnabled&&website.published?'Open':'Closed'}</small></span></a>:<span className="ws-instrument" aria-disabled="true"><LockKeyhole size={17}/><span>Members<small>Save draft first</small></span></span>}
    </nav>}
    {message&&<p role="status" aria-live="polite" className="mt-4 rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm text-stone-900">{message}</p>}
    {loading&&<p className="mt-5 rounded-xl bg-white p-4 text-stone-700">Loading your private Website Studio…</p>}
    {!loading&&!available&&<button className="mt-4 rounded-lg border border-stone-400 bg-white px-4 py-3" onClick={()=>void load()}>Retry connection</button>}
    {available&&<section className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div id="website-design" className="ws-equipment-panel min-w-0 rounded-3xl border border-stone-300 bg-[#fbfaf7] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2"><h2 className="text-xl font-semibold">01 · Design site</h2><span className="rounded-full bg-stone-200 px-3 py-1 text-xs">{unsaved?'Unsaved draft':website?'Draft saved':'New draft'}</span></div>
        {project&&<div className="mt-4 rounded-xl border border-teal-700/30 bg-white p-3" data-hosting-project-brief><p className="text-sm font-semibold">Private project brief: {project.title}</p><p className="mt-1 text-xs text-stone-600">Bring the name and purpose into this draft. Review before publishing; this does not make project records public.</p><button type="button" disabled={busy} onClick={()=>{if((website||unsaved)&&!window.confirm('Replace the website name and description with this project brief? Other design fields are kept.'))return;setDraft(d=>({...d,name:project.title,description:project.purpose,headline:d.headline||project.title}));setMessage('Project brief copied into your private draft. Review and save before publishing.')}} className="mt-2 min-h-11 rounded-lg border border-teal-800 px-3 py-2 text-sm font-semibold text-teal-900">Use project brief</button></div>}
        <label className="mt-4 block text-sm font-semibold">Website name<input className={field} maxLength={100} value={draft.name} onChange={e=>update('name',e.target.value)} placeholder="Your own brand or platform"/></label>
        <label className="mt-3 block text-sm font-semibold">Website type<select className={field} value={draft.theme} onChange={e=>update('theme',e.target.value as HostedWebsiteTheme)}>{HOSTED_WEBSITE_THEMES.map(t=><option key={t} value={t}>{themeLabels[t]}</option>)}</select></label>
        <label className="mt-3 block text-sm font-semibold">Headline<input className={field} maxLength={180} value={draft.headline} onChange={e=>update('headline',e.target.value)} placeholder="Give visitors a reason to explore"/></label>
        <label className="mt-3 block text-sm font-semibold">About your website<textarea className={field} maxLength={1800} rows={4} value={draft.description} onChange={e=>update('description',e.target.value)} placeholder="What are you building? Who is it for?"/></label>
        <section className="ws-cover-workbench mt-4" aria-label="Client-owned cover photo">
          <h3 className="flex items-center gap-2 font-semibold"><ImagePlus size={18}/> Website cover photo</h3>
          <p className="mt-2 text-xs leading-5 text-stone-700">Use your own photograph or artwork. A prepared image stays in the private draft until you explicitly publish. One compressed image per website.</p>
          {safeCover&&<img className="ws-cover-preview" src={safeCover} alt={draft.heroImageAlt||'Private cover photo preview'}/>}
          <label className="mt-3 block text-sm font-semibold">Choose website cover image<input aria-label="Website cover image" type="file" accept="image/jpeg,image/png,image/webp" disabled={imageBusy||busy} className={field} onChange={e=>{const file=e.target.files?.[0]||null;e.currentTarget.value='';void chooseCover(file)}}/></label>
          {imageBusy&&<p role="status" className="mt-2 text-sm">Preparing photo…</p>}
          {draft.heroImage&&<><label className="mt-3 block text-sm font-semibold">Image description<input className={field} maxLength={140} value={draft.heroImageAlt||''} onChange={e=>update('heroImageAlt',e.target.value)} placeholder="Describe what visitors will see"/></label>
          <button type="button" disabled={busy||imageBusy} className="mt-2 min-h-11 text-sm text-red-800 underline" onClick={()=>setDraft(d=>({...d,heroImage:'',heroImageAlt:''}))}>Remove cover photo</button></>}
        </section>
        <div className="mt-4 border-t border-stone-300 pt-4">
          <h3 className="font-semibold">Feature and service sections</h3>
          {draft.features.map((f,index)=><div key={index} className="mt-3 rounded-xl border border-stone-300 bg-white p-3">
            <label className="block text-sm">Section {index+1} title<input className={field} maxLength={90} value={f.title} onChange={e=>update('features',draft.features.map((x,i)=>i===index?{...x,title:e.target.value}:x))}/></label>
            <label className="mt-2 block text-sm">Description<textarea rows={2} className={field} maxLength={450} value={f.description} onChange={e=>update('features',draft.features.map((x,i)=>i===index?{...x,description:e.target.value}:x))}/></label>
            <button type="button" className="mt-2 min-h-11 text-sm text-red-800 underline" onClick={()=>update('features',draft.features.filter((_,i)=>i!==index))}>Remove section</button>
          </div>)}
          {draft.features.length<3&&<button className="mt-3 min-h-11 rounded-xl border border-teal-800 bg-white px-3 py-2 text-sm text-teal-900" onClick={()=>update('features',[...draft.features,{title:'',description:''}])}>+ Add section</button>}
        </div>
        <label className="mt-4 block text-sm font-semibold">Optional action button<input className={field} maxLength={60} value={draft.ctaLabel} onChange={e=>update('ctaLabel',e.target.value)} placeholder="Explore my store"/></label>
        <label className="mt-3 block text-sm font-semibold">Button destination (HTTPS)<input className={field} maxLength={500} value={draft.ctaUrl} onChange={e=>update('ctaUrl',e.target.value)} placeholder="https://…"/></label>
        {!checked.ok&&<p className="mt-3 text-sm text-stone-600">{checked.error}</p>}
        <button type="button" disabled={!checked.ok||busy||imageBusy||!unsaved} onClick={()=>void perform('save')} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"><Save size={17}/> Save private draft</button>
      </div>
      <div id="website-publish" className="ws-equipment-panel min-w-0 rounded-3xl border border-stone-300 bg-[#fdfcf8] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold">02 · Preview & publish</h2><span className="rounded-full bg-stone-200 px-3 py-1 text-xs">{website?.published?'Published snapshot':'Not published'}</span></div>
        <div className="mt-3 overflow-hidden rounded-xl border border-stone-300 bg-white">{preview?<iframe title="Private website preview" srcDoc={preview} sandbox="" className="block h-[520px] w-full border-0"/>:<p className="p-8 text-center text-stone-500">Complete the website name, headline and description to see your design here.</p>}</div>
        <div className="mt-4 rounded-xl border border-stone-300 bg-white p-4">
          <p className="text-sm font-semibold">Your Weave website address</p>
          {website?.published?<div className="mt-2 flex flex-wrap items-center gap-3">
            <Link href={publicPath} target="_blank" rel="noopener noreferrer" className="break-all text-sm font-bold text-teal-900 underline">{publicPath} <ArrowUpRight size={14} className="inline"/></Link>
            <button className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm" onClick={()=>void navigator.clipboard.writeText(new URL(publicPath,window.location.origin).href).then(()=>setMessage('Website address copied.')).catch(()=>setMessage('Open the website and copy its address from the browser.'))}><Copy size={14}/> Copy</button>
          </div>:<p className="mt-1 text-sm text-stone-600">A public address opens only when you publish your saved content.</p>}
          {website?.published&&(website.unpublishedChanges||unsaved)&&<p className="mt-2 text-sm text-amber-800">The preview contains changes that are not public yet.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button disabled={!website||unsaved||busy||imageBusy||(website.published&&!website.unpublishedChanges)} onClick={()=>void perform('publish')} className="min-h-12 rounded-xl bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{website?.published?'Publish saved update':'Publish website'}</button>
            {website?.published&&<button disabled={busy||imageBusy} onClick={()=>void perform('unpublish')} className="min-h-12 rounded-xl border border-red-900 px-4 py-2 text-sm font-semibold text-red-900 disabled:opacity-40">Unpublish</button>}
            <button disabled={busy||imageBusy} onClick={()=>{if(!unsaved||window.confirm('Discard unsaved edits and reload the saved website?'))void load()}} className="min-h-12 rounded-xl border border-stone-300 px-4 py-2 text-sm">Reload saved state</button>
          </div>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-stone-600">Website Studio publishes one structured, responsive website per active Client File Folder with an optional separate member portal. Custom domains, executable applications and live payments require separate verified connections. Availability depends on Weave's host. Your private workspaces and Customer Door remain separate.</p>
      </div>
    </section>}
    {available&&website&&<section id="website-members" className="ws-equipment-panel mt-5 rounded-2xl border border-stone-300 bg-white p-5" data-website-member-portal>
      <h2 className="text-xl font-semibold">03 · Your own member accounts</h2>
      <p className="mt-2 text-sm leading-6 text-stone-600">Members register and sign in only to your platform, not to Weave. Their separate password is never visible to you. You can close registration and access without removing their records. Emails are not independently verified. Start with up to 250 pilot member accounts; larger platforms need a hosting capacity review.</p>
      <div className="mt-3 flex flex-wrap gap-3"><button disabled={!website.published||busy||imageBusy||unsaved} onClick={()=>void toggleMembers()} className="min-h-12 rounded-xl bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{website.membersEnabled?'Close member portal':'Open member portal'}</button>
      {website.published&&website.membersEnabled&&<Link className="rounded-xl border border-teal-800 px-4 py-3 text-sm font-semibold text-teal-900" href={publicPath+'/members'} target="_blank" rel="noopener noreferrer">Visit member registration ↗</Link>}</div>
      {!website.published&&<p className="mt-2 text-xs text-stone-600">Publish your website before opening member registration.</p>}
      <p className="mt-4 font-semibold">Private member directory · latest {members.length}</p>
      {members.length?<div className="mt-2 divide-y divide-stone-200">{members.map((m,i)=><div key={m.email+i} className="py-2 text-sm"><p className="font-semibold">{m.display_name}</p><p className="break-all text-stone-600">{m.email} · unverified email</p></div>)}</div>:<p className="mt-2 text-sm text-stone-500">No member registrations recorded.</p>}
      <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm"><strong>Payments: not connected</strong><p className="mt-1">Connect the platform owner’s verified payment service before accepting real payments. Registration does not create a deposit, investment account, balance or payment.</p></div>
    </section>}
    <section className="mt-5 rounded-2xl border border-stone-300 bg-white p-5">
      <h2 className="text-xl font-semibold">04 · Build the platform behind your website</h2>
      <p className="mt-2 text-sm leading-6 text-stone-600">When you need member accounts, services, market transactions or more advanced features, return to your File Folder's App & Platform projects and commission the real systems they require.</p>
      <Link className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-teal-900 underline" href="/client/system-switch">Continue to my File Folder <ArrowUpRight size={15}/></Link>
    </section>
  </main>
}
