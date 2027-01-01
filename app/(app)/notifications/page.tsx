'use client'
import { displayFinancialNotice } from '@/lib/flame-coin'
import Link from 'next/link'
import {Suspense,useCallback,useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowUpRight,Bell,CheckCheck,Inbox,RefreshCw} from 'lucide-react'
import {useAuth} from '@/lib/auth-provider'
import {useSearchParams} from 'next/navigation'
import {fetchJsonWithTimeout} from '@/lib/fetch-with-timeout'
import {notificationDestination} from '@/lib/notification-navigation'

type Notice={id:string;type:string;title:string;content:string;from_user_name:string|null;link:string|null;is_read:boolean;created_at:string}
export default function NotificationInbox(){
  return <Suspense fallback={<main className="p-6">Opening notifications…</main>}><NotificationInboxContent/></Suspense>
}
function NotificationInboxContent(){
  const requested=useSearchParams().get('open')||''
  const {user,token,isInitialized}=useAuth()
  const [items,setItems]=useState<Notice[]>([])
  const itemsRef=useRef(items);itemsRef.current=items
  const [selectedId,setSelectedId]=useState('')
  const [loading,setLoading]=useState(true)
  const [nextPage,setNextPage]=useState(1)
  const [hasMore,setHasMore]=useState(false)
  const [error,setError]=useState('')
  const [totalUnread,setTotalUnread]=useState<number|null>(null)
  const [pendingRead,setPendingRead]=useState(false)
  const requestGeneration=useRef(0)
  const accountRef=useRef(token)
  accountRef.current=token
  const messageTitle=useRef<HTMLHeadingElement>(null)
  const load=useCallback(async(page=0)=>{
    if(!token)return
    const generation=++requestGeneration.current
    setLoading(true)
    try{
      const {response,data}=await fetchJsonWithTimeout('/api/notifications?page='+page,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'})
      if(!response.ok||data.success!==true||!Array.isArray(data.notifications)||!Number.isInteger(data.unread)||data.unread<0)throw new Error(data.error||'Unable to load notifications')
      const list:Notice[]=data.notifications||[]
      if(accountRef.current!==token||generation!==requestGeneration.current)return
      setTotalUnread(data.unread)
      setItems(previous=>page===0?list:[...previous,...list.filter(item=>!previous.some(old=>old.id===item.id))])
      setHasMore(Boolean(data.hasMore))
      setNextPage(page+1)
      setError('')
    }catch(e){if(accountRef.current===token&&generation===requestGeneration.current)setError(e instanceof Error?e.message:'Unable to load notifications')}
    finally{if(accountRef.current===token&&generation===requestGeneration.current)setLoading(false)}
  },[token])
  useEffect(()=>{requestGeneration.current++;setItems([]);setTotalUnread(null);setLoading(true);setError('');setHasMore(false);setPendingRead(false);void load()},[load])
  useEffect(()=>{setSelectedId(requested)},[requested,token])
  useEffect(()=>{
    if(!requested||!token||loading||itemsRef.current.some(item=>item.id===requested))return
    const controller=new AbortController()
    void (async()=>{try{
      const {response,data}=await fetchJsonWithTimeout('/api/notifications?id='+encodeURIComponent(requested),{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:controller.signal})
      if(controller.signal.aborted||accountRef.current!==token)return
      if(!response.ok||!data.notification)throw new Error('This notification is no longer available.')
      setItems(previous=>previous.some(i=>i.id===requested)?previous:[data.notification,...previous])
    }catch(e){if(!controller.signal.aborted&&accountRef.current===token)setError(e instanceof Error?e.message:'Unable to open message')}})()
    return ()=>controller.abort()
  },[requested,token,loading])
  const markRead=async(ids:string[],all=false)=>{
    if(!token||pendingRead)return
    setPendingRead(true)
    try{
      const {response,data}=await fetchJsonWithTimeout('/api/notifications',{method:'PATCH',
        headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
        body:JSON.stringify(all?{markAllRead:true}:{notificationIds:ids})})
      if(!response.ok||data.success!==true)throw new Error('Unable to update notification')
      if(accountRef.current!==token)return
      requestGeneration.current++
      setLoading(false)
      setItems(previous=>previous.map(item=>all||ids.includes(item.id)?{...item,is_read:true}:item))
      setError('')
      setTotalUnread(null)
      const {response:countResponse,data:count}=await fetchJsonWithTimeout('/api/notifications?page=0',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'})
      if(accountRef.current!==token)return
      if(!countResponse.ok||count.success!==true||!Number.isInteger(count.unread)||count.unread<0)throw new Error('Read status saved. Refresh to check the unread count.')
      setTotalUnread(count.unread)
    }catch(e){if(accountRef.current===token)setError(e instanceof Error?e.message:'Unable to update notification')}
    finally{if(accountRef.current===token)setPendingRead(false)}
  }
  const select=(item:Notice)=>{
    setSelectedId(item.id)
    window.history.replaceState(null,'',`/notifications?open=${encodeURIComponent(item.id)}`)
    if(!item.is_read)void markRead([item.id])
  }
  const active=items.find(item=>item.id===selectedId)
  const backToMessages=()=>{setSelectedId('');window.history.replaceState(null,'','/notifications')}
  useEffect(()=>{if(active&&window.matchMedia('(max-width:1023px)').matches){messageTitle.current?.focus({preventScroll:true});messageTitle.current?.scrollIntoView({block:'start'})}},[active?.id])
  const [announcementImage,setAnnouncementImage]=useState<{id:string;url:string}|null>(null)
  const [imageError,setImageError]=useState('')
  useEffect(()=>{
    setAnnouncementImage(null);setImageError('')
    if(active?.type!=='company_announcement_image'||!token)return
    const controller=new AbortController()
    let url=''
    void (async()=>{
      try{
        const response=await fetch('/api/notifications/announcement-image?id='+encodeURIComponent(active.id),{
          headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:controller.signal
        })
        if(!response.ok)throw new Error('Image unavailable')
        const blob=await response.blob()
        if(controller.signal.aborted)return
        url=URL.createObjectURL(blob)
        setAnnouncementImage({id:active.id,url})
      }catch{if(!controller.signal.aborted)setImageError('Announcement image unavailable. The full write-up is below.')}
    })()
    return ()=>{controller.abort();if(url)URL.revokeObjectURL(url)}
  },[active?.id,active?.type,token])
  const unread=totalUnread
  if(!isInitialized)return <main className="p-6 text-slate-200">Opening notifications…</main>
  if(!user)return <main className="p-6 text-slate-200">Sign in to view your messages.</main>
  return <main className="weave-operating-environment weave-notice-inbox mx-auto min-h-[75vh] max-w-7xl px-3 py-6 text-white sm:px-6" data-weave-notification-inbox="role-inbox">
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <Link href={user.role==='admin'?'/admin/dashboard':user.role==='client'?'/client/dashboard':user.role==='bridger'?'/bridger/dashboard':'/agent/dashboard'} className="inline-flex items-center gap-2 text-xs font-bold text-cyan-200"><ArrowLeft className="h-4 w-4"/> Back to my dashboard</Link>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[.22em] text-cyan-200">WEAVE · Personal correspondence</p>
        <h1 className="mt-2 text-3xl font-black sm:text-4xl">Notifications & messages</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Read the complete message before opening its company page. Only notifications addressed to your signed-in account appear here.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-cyan-200/20 bg-cyan-200/10 px-3 py-2 text-xs font-bold text-cyan-100">{unread===null?'Checking unread…':`${unread} unread`}</span>
        <button type="button" onClick={()=>void load()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-bold"><RefreshCw className="h-4 w-4"/> Refresh</button>
        {unread!==null&&unread>0&&<button type="button" disabled={pendingRead} onClick={()=>void markRead([],true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-bold"><CheckCheck className="h-4 w-4"/> Mark all read</button>}
      </div>
    </header>
    {error&&<p role="alert" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-300/5 p-4 text-sm text-rose-200">{error}</p>}
    <div className="grid min-h-[32rem] gap-4 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]">
      <section className={`weave-inbox-reading-bay overflow-hidden rounded-2xl border ${active?'hidden lg:block':''}`} aria-label="Your notification messages">
        <div className="flex items-center gap-2 border-b border-white/10 p-4 text-sm font-black"><Inbox className="h-4 w-4 text-cyan-200"/> Inbox · {items.length}</div>
        <div className="max-h-[65vh] overflow-y-auto">
          {items.map(item=><button key={item.id} type="button" onClick={()=>select(item)}
            aria-pressed={active?.id===item.id}
            className={`w-full border-b border-white/10 p-4 text-left transition hover:bg-cyan-100/10 ${selectedId===item.id?'bg-cyan-100/10':'bg-transparent'}`}>
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words text-sm font-bold text-white">{!item.is_read&&<span className="mr-2 inline-block h-2 w-2 rounded-full bg-cyan-300" aria-label="Unread"/>}{displayFinancialNotice(item.type,item.title)}</p>
              <span className="shrink-0 text-[10px] text-slate-400">{new Date(item.created_at).toLocaleDateString('en-NG')}</span>
            </div>
            <p data-allow-truncate="true" className="weave-notice-summary mt-2 line-clamp-2 break-words text-xs leading-5 text-slate-300">{displayFinancialNotice(item.type,item.content||'Open to view this notification.')}</p>
            <p className="mt-2 text-[11px] font-bold text-cyan-200">View message →</p>
          </button>)}
          {!items.length&&<div className="p-10 text-center text-sm text-slate-400"><Bell className="mx-auto mb-3 h-8 w-8"/> {loading?'Loading notifications…':error?'Messages unavailable. Refresh to retry.':'No messages yet'}</div>}
          {hasMore&&<button type="button" onClick={()=>void load(nextPage)} className="w-full border-t border-white/10 px-4 py-4 text-sm font-bold text-cyan-200">Load older company notifications</button>}
        </div>
      </section>
      <section className={`weave-inbox-reading-bay min-w-0 rounded-2xl border p-4 sm:p-7 ${active?'':'hidden lg:block'}`} aria-live="polite" aria-label="Full notification message">
        {active?<>
          <button type="button" onClick={backToMessages} className="weave-notice-control mb-4 lg:hidden"><ArrowLeft className="h-4 w-4"/> Back to messages</button>
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Full message · {active.type.replaceAll('_',' ')}</p>
          <h2 ref={messageTitle} tabIndex={-1} className="mt-4 break-words text-xl font-black sm:text-2xl">{displayFinancialNotice(active.type,active.title)}</h2>
          <p className="mt-3 text-xs text-slate-400">{active.from_user_name||'WEAVE'} · {new Date(active.created_at).toLocaleString('en-NG')}</p>
          <div className="my-6 border-t border-white/10"/>
          {active.type==='company_announcement_image'&&<div className="mb-5" data-company-announcement-image>
            {announcementImage?.id===active.id?<img src={announcementImage.url} alt={active.title+' · Company announcement'} className="max-h-[70vh] w-full rounded-xl object-contain"/>:
              <p className="text-sm text-slate-400">{imageError||'Opening announcement image…'}</p>}
          </div>}
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-100">{displayFinancialNotice(active.type,active.content||'No additional message was provided.')}</p>
          <div className="mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-5">
            {(()=>{const destination=notificationDestination(active,user.role);return <Link href={destination.href} className="weave-notice-control weave-notice-primary"><ArrowUpRight className="h-4 w-4"/>{destination.label}</Link>})()}
            {!active.is_read&&<button type="button" disabled={pendingRead} onClick={()=>void markRead([active.id])} className="min-h-12 rounded-xl border border-white/20 px-4 text-xs font-bold">Mark as read</button>}
          </div>
          {!notificationDestination(active,user.role).exact&&<p className="mt-3 text-xs leading-5 text-slate-400">This message did not include a direct destination. Open the indicated workspace to continue.</p>}
        </>:<div className="flex h-full min-h-64 flex-col items-center justify-center text-center"><Bell className="mb-4 h-9 w-9 text-cyan-200"/><h2 className="text-lg font-black">Select a message</h2><p className="mt-2 text-sm text-slate-400">Its complete contents and related work page will appear here.</p></div>}
      </section>
    </div>
  </main>
}
