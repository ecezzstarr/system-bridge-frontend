'use client'
import { displayFinancialNotice } from '@/lib/flame-coin'
import { visiblePoll } from '@/lib/visible-poll'
import { fetchJsonWithTimeout } from '@/lib/fetch-with-timeout'
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { checkingPhoneAlerts, claimForegroundAlerts, collectNewUnread, inspectPhoneAlerts, type PhoneAlertStatus } from '@/lib/phone-alerts'
import * as Dialog from '@radix-ui/react-dialog'
import { Bell, X, MessageCircle, Check } from 'lucide-react'
import { useAuth } from '@/lib/auth-provider'
import Link from 'next/link'
import { PhoneNotifications } from '@/components/phone-notifications'

interface Notification {
  id: string
  type: string
  title: string
  content: string
  from_user_name: string
  link: string
  is_read: boolean
  created_at: string
}

export function NotificationBell({position='phone'}:{position?:'phone'|'desktop'}) {
  const { user, token } = useAuth()
  const [deviceVisible,setDeviceVisible]=useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState<number|null>(null)
  const [loadError,setLoadError]=useState('')
  const [actionError,setActionError]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [pending,setPending]=useState(false)
  const pendingRef=useRef(false)
  const generation=useRef(0)
  const accountRef=useRef(user?.id)
  accountRef.current=user?.id
  const knownIds = useRef<Set<string>>(new Set())
  const isFirstLoad = useRef(true)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [phoneStatus,setPhoneStatus]=useState<PhoneAlertStatus>(checkingPhoneAlerts)
  const modeRef=useRef<PhoneAlertStatus['mode']>('checking')
  const [phoneRefresh,setPhoneRefresh]=useState(0)
  const [popup,setPopup]=useState<{id:string;count:number;account:string}|null>(null)
  const openRef=useRef(isOpen)
  openRef.current=isOpen

  useEffect(()=>{
    const desktop=window.matchMedia('(min-width: 768px)')
    const update=()=>{
      const visible=position==='desktop'?desktop.matches:!desktop.matches
      setDeviceVisible(visible)
      if(!visible){setIsOpen(false);setPopup(null)}
    }
    update()
    desktop.addEventListener('change',update)
    return ()=>desktop.removeEventListener('change',update)
  },[position])

  const [soundEnabled, setSoundEnabled] = useState(true)
  const [soundReady, setSoundReady] = useState(false)
  const [soundUnavailable, setSoundUnavailable] = useState(false)
  const [soundBlocked, setSoundBlocked] = useState(false)

  useEffect(() => {
    try{setSoundEnabled(localStorage.getItem('weave_notification_sound') !== 'off')}catch{/* Storage may be unavailable. */}
    if(!deviceVisible)return
    const audio = new Audio('/sounds/weave-river-birds.mp3')
    audio.preload = 'none'
    audio.volume = 0.8
    const onError = () => setSoundUnavailable(true)
    audio.addEventListener('error', onError)
    audioRef.current = audio
    return () => {
      audio.pause()
      audio.removeEventListener('error', onError)
      if (audioRef.current === audio) audioRef.current = null
    }
  }, [deviceVisible])

  const playRiverAlert = async (force = false) => {
    if (!force && (!soundEnabled || modeRef.current!=='foreground' || document.hidden || !document.hasFocus())) return
    const audio = audioRef.current
    if (!audio) return
    try {
      audio.pause()
      audio.currentTime = 0
      await audio.play()
      setSoundReady(true)
      setSoundBlocked(false)
    } catch {
      setSoundBlocked(true)
    }
  }

  const setRiverSound = (enabled: boolean) => {
    setSoundEnabled(enabled)
    try{localStorage.setItem('weave_notification_sound', enabled ? 'on' : 'off')}catch{/* Keep current-session preference. */}
    if (!enabled) {
      audioRef.current?.pause()
      setSoundBlocked(false)
    } else {
      void playRiverAlert(true)
    }
  }

  useEffect(()=>{
    generation.current++
    pendingRef.current=false
    knownIds.current.clear()
    isFirstLoad.current=true
    setNotifications([])
    setUnreadCount(null)
    setIsOpen(false)
    setPending(false)
    setLoadError('')
    setActionError('')
    setPopup(null)
    audioRef.current?.pause()
    modeRef.current='checking'
    setPhoneStatus(checkingPhoneAlerts)
  },[user?.id,token])

  useEffect(()=>{
    if(!user?.id||!token||!deviceVisible)return
    const account=user.id
    let active=true
    const check=async(signal:AbortSignal)=>{
      const status=await inspectPhoneAlerts(token,signal,account)
      if(!active||signal.aborted||accountRef.current!==account)return
      modeRef.current=status.mode
      setPhoneStatus(status)
      if(status.mode!=='foreground'){setPopup(null);audioRef.current?.pause()}
    }
    const stop=visiblePoll(check,60_000)
    return()=>{active=false;stop()}
  },[user?.id,token,deviceVisible,phoneRefresh])

  useEffect(()=>{
    if(!popup)return
    const timer=setTimeout(()=>setPopup(null),15000)
    return()=>clearTimeout(timer)
  },[popup])

  useEffect(() => {
    if (!user?.id||!deviceVisible||!token) return
    const account=user.id
    let pollingActive=true
    const fetchNotifications = async (signal:AbortSignal) => {
      const version=generation.current
      try {
        const res = await fetch('/api/notifications', {
          signal, cache:'no-store', headers:{Authorization:`Bearer ${token}`},
        })
        const data=await res.json()
        if(!res.ok||!data.success||!Array.isArray(data.notifications)||!Number.isInteger(data.unread)||data.unread<0)throw new Error('Notifications could not be refreshed.')
        if(signal.aborted||accountRef.current!==account||version!==generation.current||pendingRef.current)return
        const list: Notification[] = data.notifications
        const unseen=collectNewUnread(knownIds.current,!isFirstLoad.current,list)
        const focused=!document.hidden&&document.hasFocus()
        let freshOnes:Notification[]=[]
        try{freshOnes=claimForegroundAlerts(window.localStorage,account,unseen,modeRef.current,focused)}
        catch{if(modeRef.current==='foreground'&&focused)freshOnes=unseen}
        if (freshOnes.length > 0) {
          if(!openRef.current)setPopup({id:freshOnes[0].id,count:freshOnes.length,account})
          void playRiverAlert()
        }
        isFirstLoad.current=false
        setNotifications(current=>JSON.stringify(current)===JSON.stringify(list)?current:list)
        setUnreadCount(data.unread)
        setLoadError('')
      } catch (error) {
        if(pollingActive&&!document.hidden&&accountRef.current===account&&version===generation.current)setLoadError('Could not refresh notifications. Your last received messages are kept.')
      }
    }
    const interval = visiblePoll(fetchNotifications, 5000)
    return () => {pollingActive=false;interval()}
  }, [user?.id,token,deviceVisible,soundEnabled,refresh])

  const updateRead=async(body:{notificationIds?:string[];markAllRead?:boolean})=>{
    if(!user?.id||!token||pendingRef.current)return
    const account=user.id,version=++generation.current
    pendingRef.current=true
    setPending(true)
    setActionError('')
    try{
      const {response:res,data}=await fetchJsonWithTimeout('/api/notifications',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(body)})
      if(!res.ok||data.success!==true)throw new Error('Read status was not saved. Please try again.')
      if(accountRef.current!==account||version!==generation.current)return
      // Only acknowledge a successful server response. The next poll refreshes the authoritative total.
      setNotifications(prev=>prev.map(n=>body.markAllRead||body.notificationIds?.includes(n.id)?{...n,is_read:true}:n))
      setUnreadCount(null)
    }catch{
      if(accountRef.current===account&&version===generation.current)setActionError('Read status was not saved. Please try again.')
    }finally{
      if(accountRef.current===account&&version===generation.current){pendingRef.current=false;setPending(false);setRefresh(n=>n+1)}
    }
  }
  const markAsRead=(id:string)=>void updateRead({notificationIds:[id]})
  const markAllAsRead=()=>void updateRead({markAllRead:true})
  if (!user||!deviceVisible) return null

  return <><Dialog.Root open={isOpen} onOpenChange={open=>{setIsOpen(open);if(open){setPopup(null);setRefresh(n=>n+1)}}}>
    <Dialog.Trigger asChild>
      <button type="button" aria-label={unreadCount===null?'Notifications, unread count unavailable':`Notifications, ${unreadCount} unread`}
        className="relative grid h-11 w-10 place-items-center text-foreground transition rounded-full hover:bg-muted/50">
        <Bell className="h-5 w-5" aria-hidden="true"/>
        {unreadCount!==null&&unreadCount>0&&<span aria-hidden="true" className="absolute -top-1 -right-1 h-5 min-w-5 px-1 bg-red-600 text-white text-xs rounded-full flex items-center justify-center font-bold">{unreadCount>9?'9+':unreadCount}</span>}
      </button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="weave-notice-overlay"/>
      <Dialog.Content data-weave-notification-panel="true" className="weave-notice-panel">
        <header className="weave-notice-heading">
          <div className="min-w-0"><Dialog.Title className="text-base font-bold">Notifications</Dialog.Title>
            <Dialog.Description className="weave-notice-muted text-xs">{unreadCount===null?'Checking unread messages…':`${unreadCount} unread · Your company messages`}</Dialog.Description></div>
          <Dialog.Close asChild><button type="button" className="weave-notice-control weave-notice-close" aria-label="Close notifications"><X className="h-5 w-5" aria-hidden="true"/></button></Dialog.Close>
        </header>
        <div className="weave-notice-tools">
          <Link href="/notifications" onClick={()=>setIsOpen(false)} className="weave-notice-control weave-notice-primary">View all messages</Link>
          {unreadCount!==null&&unreadCount>0&&<button type="button" disabled={pending} onClick={markAllAsRead} className="weave-notice-control">Mark all read</button>}
          <button type="button" onClick={()=>setRefresh(n=>n+1)} className="weave-notice-control">Refresh</button>
        </div>
        {loadError&&<p role="alert" className="weave-notice-error">{loadError}</p>}
        {actionError&&<p role="alert" className="weave-notice-error">{actionError}</p>}
        <section className="weave-notice-list" aria-label="Recent notifications" aria-busy={pending}>
          {notifications.length===0?<div className="weave-notice-empty"><Bell className="mx-auto mb-2 h-7 w-7" aria-hidden="true"/><p>{loadError?'Messages unavailable. Refresh to retry.':unreadCount===null?'Loading notifications…':'No notifications yet'}</p></div>:
            notifications.map(notification=><article className="weave-notice-record" data-unread={!notification.is_read} key={notification.id}>
              <div className="weave-notice-icon"><MessageCircle className="h-4 w-4" aria-hidden="true"/></div>
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-bold">{displayFinancialNotice(notification.type,notification.title)}{!notification.is_read&&<span className="sr-only"> (unread)</span>}</p>
                <p data-allow-truncate="true" className="weave-notice-summary weave-notice-muted mt-1 line-clamp-2 break-words text-xs leading-5">{displayFinancialNotice(notification.type,notification.content||'')}</p>
                <p className="weave-notice-muted mt-1 text-xs">{new Date(notification.created_at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Link href={`/notifications?open=${encodeURIComponent(notification.id)}`} onClick={()=>setIsOpen(false)} className="weave-notice-control weave-notice-primary">View message</Link>
                  {!notification.is_read&&<button type="button" disabled={pending} onClick={()=>markAsRead(notification.id)} aria-label={`Mark ${displayFinancialNotice(notification.type,notification.title)} as read`} className="weave-notice-control"><Check className="h-4 w-4" aria-hidden="true"/> Read</button>}
                </div>
              </div>
            </article>)}
        </section>
        <section className="weave-notice-settings" data-weave-notification-sound="river-birds">
          <div className="min-w-0"><p className="text-sm font-bold">River &amp; Birds · In-app sound</p>
            <p className="weave-notice-muted text-xs">{soundUnavailable?'Sound file unavailable':!soundEnabled?'Sound muted':soundBlocked?'Tap Test to enable audio on this phone':soundReady?'Sound ready':'Natural WEAVE notification sound'}</p></div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>void playRiverAlert(true)} disabled={soundUnavailable} className="weave-notice-control">Test</button>
          <button type="button" onClick={()=>setRiverSound(!soundEnabled)} aria-pressed={soundEnabled} className="weave-notice-control">{soundEnabled?'Sound On':'Sound Off'}</button></div>
          <p className="weave-notice-muted text-xs leading-5">Applies to the in-app alert only. Your phone’s sound and notification settings apply to system alerts.</p>
        </section>
        {token&&<PhoneNotifications key={user.id} account={user.id} token={token} status={phoneStatus} onBegin={()=>{modeRef.current='checking';setPhoneStatus(checkingPhoneAlerts);setPopup(null);audioRef.current?.pause()}} onUpdate={()=>{modeRef.current='checking';setPhoneStatus(checkingPhoneAlerts);setPhoneRefresh(n=>n+1)}}/>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
  {popup&&popup.account===user.id&&!isOpen&&typeof document!=='undefined'&&createPortal(
    <aside className="weave-notice-popup" data-weave-new-message-popup="true" aria-label="New notification">
      <div role="status" aria-live="polite"><p className="font-bold">New WEAVE notification{popup.count>1?'s':''}</p>
        <p>{popup.count===1?'You have a new message.':`${popup.count} new messages.`} Open your inbox to read.</p></div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link href={'/notifications?open='+encodeURIComponent(popup.id)} onClick={()=>setPopup(null)} className="weave-notice-control weave-notice-primary">Open message</Link>
        <button type="button" onClick={()=>setPopup(null)} className="weave-notice-control" aria-label="Dismiss new notification">Dismiss</button>
      </div>
    </aside>,document.body)}
  </>
}
