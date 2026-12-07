// Server-side control lease for a single already isolated browser tab.
// No session handle, credentials, page data or auth cookie is persisted here.
import { randomUUID } from 'node:crypto'

function refusal(code) {
 return Object.assign(new Error(code),{code})
}

export function createSharedSessions({openTab,allowedOrigins,clock=Date.now,maxAgeMs=10*60_000,maxSessions=4}) {
 const sessions=new Map()
 const owners=new Set()
 function site(value){
  try{
   const target=new URL(value)
   if(target.protocol==='https:'&&!target.port&&!target.username&&!target.password&&allowedOrigins.has(target.origin))return target.origin
  }catch{}
  throw refusal('SITE_NOT_APPROVED')
 }
 async function end(session){
  session.mode='ended'
  sessions.delete(session.id)
  try{await session.tab.close()}finally{owners.delete(session.owner)}
 }
 function lookup(owner,id){
  const session=sessions.get(id)
  if(!session||session.owner!==owner||session.mode==='ended')throw refusal('NOT_FOUND')
  if(clock()>=session.expiresAt){void end(session).catch(()=>{});throw refusal('SESSION_EXPIRED')}
  return session
 }
 const summary=session=>({id:session.id,origin:session.origin,mode:session.mode,expiresAt:session.expiresAt})
 async function exclusive(session,task){
  if(session.busy)throw refusal('SESSION_BUSY')
  session.busy=true
  try{
   const result=await task()
   lookup(session.owner,session.id) // Revocation also suppresses already queued output.
   return result
  }finally{session.busy=false}
 }
 return {
  async start({owner,url,approvedOrigin}){
   const origin=site(url)
   if(typeof owner!=='string'||!owner||approvedOrigin!==origin)throw refusal('APPROVAL_REQUIRED')
   if(owners.has(owner)||owners.size>=maxSessions)throw refusal('SESSION_LIMIT')
   owners.add(owner)
   let tab
   try{
    tab=await openTab(url)
    if(site(await tab.currentUrl())!==origin)throw refusal('SITE_CHANGED')
    const session={id:randomUUID(),owner,origin,mode:'user',epoch:0,expiresAt:clock()+maxAgeMs,tab,busy:false}
    sessions.set(session.id,session)
    return summary(session)
   }catch(error){try{await tab?.close()}finally{owners.delete(owner)}throw error}
  },
  status(owner,id){return summary(lookup(owner,id))},
  // Only the owner can opt back in. Approval for a site's login does not imply
  // permission for Flame to read the resulting signed-in page.
  async resume({owner,id,approvedOrigin}){
   const session=lookup(owner,id)
   if(session.mode!=='user'||session.origin!==approvedOrigin)throw refusal('APPROVAL_REQUIRED')
   const epoch=session.epoch
   return exclusive(session,async()=>{
    if(site(await session.tab.currentUrl())!==session.origin)throw refusal('SITE_CHANGED')
    if(lookup(owner,id).mode!=='user'||session.epoch!==epoch)throw refusal('CONTROL_CHANGED')
    session.mode='flame'
    return summary(session)
   })
  },
  pause(owner,id){
   const session=lookup(owner,id)
   session.mode='user'
   session.epoch++
   return summary(session)
  },
  async userControl({owner,id,input}){
   const session=lookup(owner,id)
   if(session.mode!=='user')throw refusal('TAKE_CONTROL_FIRST')
   return exclusive(session,()=>session.tab.userControl(input))
  },
  async flameRead(owner,id){
   const session=lookup(owner,id)
   if(session.mode!=='flame')throw refusal('USER_HAS_CONTROL')
   return exclusive(session,async()=>{
    if(site(await session.tab.currentUrl())!==session.origin)throw refusal('SITE_CHANGED')
    if(lookup(owner,id).mode!=='flame')throw refusal('CONTROL_CHANGED')
    const result=await session.tab.flameRead()
    if(lookup(owner,id).mode!=='flame'||site(await session.tab.currentUrl())!==session.origin)throw refusal('CONTROL_CHANGED')
    if(lookup(owner,id).mode!=='flame')throw refusal('CONTROL_CHANGED')
    return result
   })
  },
  async stop(owner,id){await end(lookup(owner,id))},
  async sweep(){
   await Promise.allSettled([...sessions.values()].filter(session=>clock()>=session.expiresAt).map(end))
  },
 }
}
