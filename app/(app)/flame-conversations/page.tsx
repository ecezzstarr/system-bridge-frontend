'use client'
import Link from 'next/link'
import {usePathname,useRouter,useSearchParams} from 'next/navigation'
import {Suspense,useEffect,useRef,useState} from 'react'
import {FlameChatComposer,FlameChatIdentity,flameChatStyles as chat} from '@/components/flame-chat-ui'
import {useAuth} from '@/lib/auth-provider'
import {getClientToken} from '@/lib/client-auth'
import {isLiveRole,liveConversationHref,uuid,type LiveState} from '@/lib/flame-live-conversations'

const api='/api/flame-conversations'
const dashboard={admin:'/admin/dashboard',bridger:'/bridger/dashboard',agent:'/agent/dashboard',client:'/client/dashboard'} as const
const stateLabel:Record<LiveState,string>={pending:'Waiting for acceptance',accepted:'Open',declined:'Declined',ended:'Ended',expired:'Expired'}
type Contact={id:string;name:string;role:string;channel:string}
type Summary={id:string;channel:string;state:LiveState;other:{name:string;role:string}}
type Room=Summary&{starter_id:string;recipient_id:string}
type Message={id:string;author_id:string;body:string;created_at:string}
function headers(){
 const token=getClientToken()
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
async function call(path:string,body?:object,signal?:AbortSignal){
 const r=await fetch(api+path,{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:headers(),cache:'no-store',signal})
 const b=await r.json()
 if(!r.ok)throw Error(b.error||'Conversation unavailable.')
 return b
}
const button='min-h-11 rounded-lg border border-white/20 px-3 py-2 text-sm text-slate-100 hover:bg-white/10 disabled:opacity-50'
export default function FlameConversationsPage(){
 return <Suspense fallback={<main className="p-4">Opening live conversations…</main>}><LiveConversationWorkspace/></Suspense>
}
function LiveConversationWorkspace(){
 const {user,isInitialized,isLoading}=useAuth()
 const params=useSearchParams()
 if(!isInitialized||isLoading)return <main className="p-4">Opening live conversations…</main>
 if(!user?.id||!isLiveRole(user.role))return <main className="p-4">An active Weave position is required. <Link href="/login" className="underline">Sign in</Link></main>
 const role=user.role
 const id=params.get('conversation')
 return <main className="mx-auto max-w-4xl space-y-4 px-3 py-5 sm:px-6" data-weave-live-conversations>
  <Link href={dashboard[role]} className="text-sm underline">Back to {role==='admin'?'Eight':'Echo'}</Link>
  <header><p className="text-xs font-semibold text-primary">{role==='admin'?'Eight':'Echo'} · Human connections</p><h1 className="text-2xl font-semibold">Live conversations</h1><p className="text-sm text-muted-foreground">Invite an authorized contact. Nothing from your Flame chats is shared. This is text chat, not a phone call.</p></header>
  {uuid(id)?<Conversation key={user.id+':'+id} id={id} owner={user.id}/>:<Directory key={user.id} admin={role==='admin'}/>}
 </main>
}
function Directory({admin}:{admin:boolean}){
 const router=useRouter()
 const pathname=usePathname()
 const [search,setSearch]=useState('')
 const [contacts,setContacts]=useState<Contact[]>([])
 const [rooms,setRooms]=useState<Summary[]>([])
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 const running=useRef(false)
 const retry=useRef<{contact:string;request:string}|null>(null)
 useEffect(()=>{
  const controller=new AbortController()
  const load=()=>{if(document.visibilityState==='visible')void call('',undefined,controller.signal).then(b=>{if(!controller.signal.aborted)setRooms(b.rooms)}).catch(error=>{if(!controller.signal.aborted)setNotice(error.message)})}
  load()
  const timer=setInterval(load,5000)
  return()=>{controller.abort();clearInterval(timer)}
 },[])
 useEffect(()=>{
  if(admin)return
  const controller=new AbortController()
  call('?people=',undefined,controller.signal).then(b=>{if(!controller.signal.aborted)setContacts(b.contacts)}).catch(error=>{if(!controller.signal.aborted)setNotice(error.message)})
  return()=>controller.abort()
 },[admin])
 async function find(){
  if(!admin||search.trim().length<2||running.current)return
  running.current=true;setNotice('');setBusy(true);setContacts([])
  try{const b=await call('?people='+encodeURIComponent(search.trim()));setContacts(b.contacts);if(!b.contacts.length)setNotice('No active contact matched that name.')}
  catch(error){setNotice(error instanceof Error?error.message:'Search unavailable.')}
  finally{running.current=false;setBusy(false)}
 }
 async function invite(contact:Contact){
  if(running.current)return
  const request=retry.current?.contact===contact.id?retry.current.request:crypto.randomUUID()
  retry.current={contact:contact.id,request};running.current=true;setBusy(true);setNotice('')
  try{
   const b=await call('',{action:'invite',recipientId:contact.id,requestId:request})
   if(!uuid(b.id))throw Error('Invitation not confirmed.')
   router.push(pathname+'?conversation='+b.id)
  }catch(error){setNotice(error instanceof Error?error.message:'Invitation not confirmed.')}
  finally{running.current=false;setBusy(false)}
 }
 return <div className="grid gap-3 sm:grid-cols-2">
  <section className="space-y-2 rounded-xl border border-slate-600 bg-slate-900 p-3 text-slate-100"><h2 className="font-semibold">Start a conversation</h2>
   {admin&&<form onSubmit={e=>{e.preventDefault();void find()}} className="flex flex-wrap gap-2"><input aria-label="Find a Weave contact" value={search} maxLength={80} onChange={e=>setSearch(e.target.value)} placeholder="Search a name" className="min-h-11 min-w-0 flex-1 rounded border border-white/20 bg-slate-950 px-2 text-base" /><button className={button} disabled={busy||search.trim().length<2}>Find</button></form>}
   {contacts.map(person=><div key={person.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 py-2"><span><strong>{person.name||person.role}</strong><small className="block text-slate-300">{person.channel} · {person.role}</small></span><button className={button} type="button" disabled={busy} onClick={()=>void invite(person)}>Invite {person.name||person.role}</button></div>)}
   {!admin&&!contacts.length&&<p className="text-sm text-slate-300">No available contact is listed for this position.</p>}
   <p role="status" className="text-sm text-slate-200">{notice}</p>
  </section>
  <section className="rounded-xl border border-slate-600 bg-slate-900 p-3 text-slate-100"><h2 className="font-semibold">Conversation requests and history</h2>
   {!rooms.length&&<p className="mt-2 text-sm text-slate-300">No live conversation requests yet.</p>}
   {rooms.map(room=><Link key={room.id} href={liveConversationHref+'?conversation='+room.id} className="mt-2 block min-h-11 rounded-lg border border-white/15 p-2"><strong>{room.other.name||room.other.role}</strong><small className="block text-slate-300">{stateLabel[room.state]} · {room.channel}</small></Link>)}
  </section>
 </div>
}
function Conversation({id,owner}:{id:string;owner:string}){
 const [room,setRoom]=useState<Room|null>(null)
 const [messages,setMessages]=useState<Message[]>([])
 const [draft,setDraft]=useState('')
 const [notice,setNotice]=useState('Opening private conversation…')
 const [busy,setBusy]=useState(false)
 const running=useRef(false)
 const retry=useRef<{content:string;requestId:string}|null>(null)
 const transcript=useRef<HTMLDivElement>(null)
 const field=useRef<HTMLTextAreaElement>(null)
 const scope='?conversation='+encodeURIComponent(id)
 async function refresh(signal?:AbortSignal){
  const b=await call(scope,undefined,signal)
  if(signal?.aborted)return
  setRoom(b.room);setMessages(b.messages)
  setNotice(old=>old==='Opening private conversation…'?'':old)
 }
 useEffect(()=>{
  const controller=new AbortController()
  let reading=false
  const poll=async()=>{
   if(reading||running.current||document.visibilityState!=='visible')return
   reading=true
   try{await refresh(controller.signal)}
   catch(error){if(!controller.signal.aborted){setRoom(null);setMessages([]);setNotice(error instanceof Error?error.message:'Conversation unavailable.')}}
   finally{reading=false}
  }
  void poll()
  const timer=setInterval(()=>void poll(),3000)
  return()=>{controller.abort();clearInterval(timer)}
 },[id])
 const last=messages.at(-1)?.id
 useEffect(()=>{if(transcript.current)transcript.current.scrollTop=transcript.current.scrollHeight},[last])
 async function act(action:'accept'|'decline'|'end'|'message'){
  if(running.current)return
  const content=draft.trim()
  if(action==='message'&&!content)return
  const requestId=retry.current?.content===content?retry.current.requestId:crypto.randomUUID()
  if(action==='message')retry.current={content,requestId}
  running.current=true;setBusy(true);setNotice('')
  try{
   await call('',{action,conversationId:id,...(action==='message'?{content,requestId}:{})})
   if(action==='message'){retry.current=null;setDraft('')}
   await refresh()
  }catch(error){setNotice(error instanceof Error?error.message:'Action could not be confirmed.')}
  finally{running.current=false;setBusy(false)}
 }
 return <section className={chat.chat+' flex min-h-0 flex-col gap-2 overflow-hidden rounded-xl border border-slate-600'}>
  <div className="px-3 pt-3"><Link href={liveConversationHref} className="text-sm underline">All live conversations</Link></div>
  {room&&<>
   <FlameChatIdentity human name={room.other.name||room.other.role} detail={stateLabel[room.state]+' · '+room.channel}/>
   {room.state==='pending'&&<div className="px-3">{room.recipient_id===owner?<div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>void act('accept')}>Accept and join</button><button className={button} disabled={busy} onClick={()=>void act('decline')}>Decline</button></div>:<button className={button} disabled={busy} onClick={()=>void act('end')}>Cancel request</button>}</div>}
   <div ref={transcript} aria-label="Private live messages" aria-live="polite" className={chat.scroll+' '+(room.state==='accepted'?chat.live:'')}>
    <div className={chat.log}>
     {!messages.length&&room.state==='accepted'&&<div className={chat.empty}><h3>You're connected.</h3><p>These are messages between people. Your Flame chat stays separate.</p></div>}
     {messages.map(m=><article key={m.id} className={m.author_id===owner?chat.bubble:chat.reply}><p className={chat.speaker}>{m.author_id===owner?'You':room.other.name||room.other.role}</p><p className="whitespace-pre-wrap break-words text-sm">{m.body}</p></article>)}
    </div>
   </div>
   {room.state==='accepted'&&<>
    <FlameChatComposer label="Message your contact" field={field} draft={draft} onChange={setDraft} onSend={()=>void act('message')} busy={busy}/>
    <div className="px-3 pb-1"><button className="min-h-11 text-xs text-slate-300 underline" disabled={busy} onClick={()=>void act('end')}>End live conversation</button></div>
   </>}
  </>}
  {notice&&<p role="status" className="px-3 pb-2 text-sm text-slate-200">{notice}</p>}
 </section>
}
