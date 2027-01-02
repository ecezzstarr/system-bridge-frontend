import {riverProcedure} from './flame-procedures'
import {flameOrdinaryReply} from './personal-flame'
import {knownEverydayReply,freshNativeTopic} from './flame-personal-conversation'

type Turn={role:'user'|'assistant';content:string}
type Topic='file-folder'|'door'|'permission'|'payment'|'continuity'|'usage'
/** Bounded public concepts only. No account assertions, user-submitted commands
 * or assistant-generated text may supply evidence. */
function topic(message:string):Topic|null{
 const q=message.toLowerCase()
 if(/\b(?:password|secret|private key|account number)\b/.test(q))return null
 const hits:Topic[]=[]
 if(/\b(?:file folder|dream lovely|private workspace)\b/.test(q))hits.push('file-folder')
 if(/\b(?:customer|company) doors?\b/.test(q))hits.push('door')
 if(/\b(?:permission|access authority|role permissions?)\b/.test(q))hits.push('permission')
 if(/\b(?:payment|checkout|transaction|charge|debit)\b/.test(q))hits.push('payment')
 if(/\b(?:maintenance|public brochure|origin|laptop|fallback)\b/.test(q))hits.push('continuity')
 if(/\b(?:flame units?|usage allowance|usage units?)\b/.test(q))hits.push('usage')
 return hits.length===1?hits[0]:null
}
const followup=/^(?:why(?: is that| does that matter)?|how(?: does that work| would that work)?|what (?:about (?:that|it)|happens next|does that mean|is the next step)|(?:tell me|explain) (?:a bit )?more|can you explain (?:that|it)(?: again)?|what can (?:i|they|someone|customers) do (?:there|with it)|who can (?:use|open|access) (?:it|that)|does that (?:give|grant) (?:me|them) access)[.!?]*$/i
const explanations:Record<Topic,string>={
 'file-folder':'A File Folder is the owner’s enterprise workspace. Build parts and connected systems there; customers use its separately commissioned Customer Door. Ownership does not automatically publish a business or grant another person access.',
 door:'The Customer Door is the public entrance to a Client’s commissioned business. A visitor may see the published offers and use available public actions. A public entrance does not grant owner permissions or access to private File Folder records.',
 permission:'Access belongs to the authenticated role and the relevant account or commissioned system. An explanation, a public page, or someone else’s permission does not authorize an operation. Use the appropriate protected workflow.',
 payment:'Keep the original transaction reference private. Payment initiation, provider confirmation and Weave posting are distinct. If the result is uncertain, do not pay again; reconcile the original record through authorized Administrations. No payment has been checked here.',
 continuity:'The public brochure is not proof that private services are available. Sign-in, records and payments rely on the live application. The operator can compare local and public readiness and verify database, account and media health.',
 usage:'Flame units are prepaid usage allowances for supported activities, not money to withdraw. Review the current displayed units and cost before confirming work. I cannot see your remaining balance from this guidance.',
}
function isBoundary(message:string){return /^(?:bye|goodbye|stop here|that.s all|new topic|change the subject|let.s talk about something else)\b/i.test(message.trim())}
/** Same pure guidance classifier in browser and server. For a short reference,
 * only the latest relevant caller statement is considered; a fresh subject,
 * closure, command, or conflicting topics stops inheritance. */
export function riverNativeReply(message:string,history:readonly Turn[]=[]):string|null{
 const fresh=freshNativeTopic(message)
 message=(fresh??message).trim()
 if(fresh)history=[]
 if(/^(?:do (?:it|that)(?: now)?|proceed(?: with (?:it|that))?|go ahead(?: and do it)?|make it work|carry on)[.!?]*$/i.test(message))
  return 'What specifically would you like to understand? River explains procedures; this phrase does not authorize any operation. Nothing has been done.'
 const direct=riverProcedure(message)??flameOrdinaryReply(message,'River')
 if(direct)return direct
 if(followup.test(message)){
  for(const turn of history.slice(-12).reverse()){
   if(turn.role!=='user')continue
   const previous=turn.content.trim()
   const explicit=freshNativeTopic(previous)
   const prior=explicit??previous
   if((!explicit&&isBoundary(prior))||/^(?:please )?(?:open|approve|send|deploy|publish|claim|withdraw|deposit|do it|proceed)\b/i.test(prior))break
   if(followup.test(prior))continue
   const subject=topic(prior)
   if(subject&&(riverProcedure(prior)||/^(?:i (?:want|would like|am trying) to (?:learn|understand|ask) about|i am interested in|my question is about|let.s discuss)\b/i.test(prior)))return explanations[subject]+' This is general guidance, not a claim about your account.'
   break
  }
  return 'Which subject do you mean? Please name the Weave feature or question you want to discuss. I do not have enough reliable recent context to assume.'
 }
 return knownEverydayReply(message)
}
