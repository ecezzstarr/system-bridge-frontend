'use client'
import dynamic from 'next/dynamic'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {usePathname,useRouter} from 'next/navigation'
import {Flame} from 'lucide-react'
import {useAuth} from '@/lib/auth-provider'
import {flameHandoffOwner,subscribeFlameConsole,getFlameConsoleOpen,emptyFlameConsole,setFlameConsoleOpen,supportsFlameConsole} from '@/lib/flame-workshop-handoff'

const PersonalFlame=dynamic(()=>import('@/components/personal-flame').then(m=>m.PersonalFlame),{ssr:false,loading:()=> <p role="status" className="p-4 text-sm">Opening Flame…</p>})

export function FlameWorkshopConsole(){
 const {user,isAuthenticated}=useAuth()
 const path=usePathname()||'/'
 if(!isAuthenticated||!user?.id||!supportsFlameConsole(path)||!['admin','bridger','agent','client','legion'].includes(user.role||''))return null
 return <ConsoleAccount key={flameHandoffOwner(user.id,user.role||'')} owner={flameHandoffOwner(user.id,user.role||'')}/>
}
function ConsoleAccount({owner}:{owner:string}){
 const opened=useSyncExternalStore(subscribeFlameConsole,()=>getFlameConsoleOpen(owner),emptyFlameConsole)
 const router=useRouter()
 const [mounted,setMounted]=useState(opened)
 const panel=useRef<HTMLElement>(null)
 useEffect(()=>{if(opened){setMounted(true);panel.current?.scrollIntoView({block:'start',behavior:'auto'})}},[opened])
 if(!mounted&&!opened)return null
 return <section ref={panel} hidden={!opened} className="mx-2 my-2 rounded-xl border border-border bg-background text-foreground sm:mx-6" aria-label="Operate with Flame" id="weave-flame-operating-console" data-flame-workshop-console={opened?"open":"closed"} data-flame-interaction="console">
  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
   <div className="flex items-center gap-2"><Flame className="h-5 w-5 text-amber-600"/><span className="text-sm font-semibold">Operate with Flame</span></div>
   <div className="flex gap-2"><button type="button" onClick={()=>setFlameConsoleOpen(owner,false)} className="min-h-11 rounded-lg border border-border px-3 text-sm">Minimize</button><button type="button" onClick={()=>router.push('/flame')} className="min-h-11 px-2 text-sm underline underline-offset-4">Flame building</button></div>
  </div>
  <div className="px-2 pb-2"><PersonalFlame compact/></div>
 </section>
}
