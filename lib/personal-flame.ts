/** Native personal functions are deliberately independent of external models. */
export const PERSONAL_FLAME_OWNER = 'WEAVE'
export const PERSONAL_FLAME_DAILY_MODEL_LIMIT = 20
export const PERSONAL_FLAME_MAX_MESSAGE = 4000
import type {FlameMovement} from '@/lib/flame-environment'
import { flameTeachingReply } from './flame-teaching'
import { presenceReflectionReply,presencePracticeReply } from './flame-presence'
import { knownEverydayReply, personalConversationReply, personalSafetyReply, freshNativeTopic } from './flame-personal-conversation'
export type PersonalFlameMessage = { role: 'user' | 'assistant'; content: string; mode: 'native' | 'model'; movement?:FlameMovement; conversationOnly?:boolean }

type FlameIdentity='Echo'|'Eight'|'River'

function ordinaryPrompt(message:string,identity:FlameIdentity){
  const q=message.trim().toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/, ?/g,' ').replace(/\s+/g,' ')
  const name=identity.toLowerCase()
  const addressed=q.startsWith(name+' ')?q.slice(name.length+1):q.endsWith(' '+name)?q.slice(0,-name.length-1):q
  return addressed.replace(/^please /,'').replace(/ please$/,'')
}

/** Only whole conversational turns match. Nothing in this helper issues an operation. */
function flameConversationBoundary(prompt:string,identity:FlameIdentity):string|null{
  if(/^(?:thanks(?: a lot| so much| for (?:your |the )?help)?|thank you(?: so much| for (?:your |the )?help)?|much appreciated|i appreciate (?:it|your help|that))$/.test(prompt))
    return 'You’re welcome.'
  if(/^(?:bye(?: for now)?|goodbye|see you (?:later|soon)|talk (?:later|soon)|that(?:'s| is) all(?: for (?:now|today))?|we can stop here|let(?:'s| us) stop here|i think we(?:'re| are) done(?: for now)?)$/.test(prompt))
    return 'Take care. We can pick this up another time.'
  if(/^(?:are you (?:a (?:real )?(?:person|human(?: being)?|bot|flame)|human|built into weave)|am i (?:speaking|talking) to (?:a |an )?(?:(?:real )?(?:person|human)|(?:weave )?flame)(?: or (?:a )?(?:human|flame|bot|program))?|is this (?:a real person|a human|a bot|a weave flame)|is there a real person (?:here|behind this chat))$/.test(prompt))
    return `I’m ${identity}, a Flame built into Weave, not a human. A person still decides and authorizes work that requires their approval.`
  if(/^(?:(?:can|could|would) you (?:please )?)?(?:slow(?: it)? down(?: a (?:bit|little))?|go (?:a (?:bit|little) )?slower|take (?:it|that) (?:a (?:bit|little) )?slower|explain (?:that|it)(?: again)? (?:more slowly|in (?:simpler|plain) (?:words|language))|give (?:it to me|me that) one step at a time)$/.test(prompt))
    return 'Of course. We can take it one step at a time in plain words. Which part should I start with?'
  return null
}

/** A bounded, side-effect-free conversation layer shared by the three Flame identities. */
export function flameOrdinaryReply(message:string, identity:FlameIdentity):string|null {
  const prompt=ordinaryPrompt(message,identity)
  const boundary=flameConversationBoundary(prompt,identity)
  if(boundary!==null)return boundary
  if(/^(?:hello there|hey there|hi there|hello|hi|hey|good morning|good afternoon|good evening)$/.test(prompt))
    return `Hello. I’m ${identity}. What would you like to talk about?`
  if(/^(?:are you (?:there|online|listening)|can you hear me|how are you(?: doing)?|you there)$/.test(prompt))
    return `I’m here and can respond. What’s on your mind?`
  if(identity==='Eight'&&/^(?:help|what can you do|how can you help)$/.test(prompt))return 'I’m Eight. Ask about a release, a company workshop, or a development task. Any change still goes through the authorized workflow.'
  if(/^(?:who are you|what are you|what(?:'s| is) your name|what should i call you)$/.test(prompt))
    return identity==='Eight'?'I’m Eight, Weave’s Flame for Administrations. I can help you work with the tools your role is authorized to use.':identity==='River'?'I’m River, a Weave Flame. I help people understand Weave and what they can do next.':'I’m Echo, your personal Weave Flame. We can talk or work with supported parts of your workspace.'
  if(/^(?:what is weave|what(?:'s| is) weave about|what does weave do|what is weave of presence)$/.test(prompt))
    return 'Weave of Presence is a company that connects people’s goals with real work, enterprise tools, and opportunities. Its departments have different roles in making that work happen.'
  if(/^(?:can (?:we talk|i ask(?: you)? a question)|may i ask something|i (?:just )?(?:want|need) to talk)$/.test(prompt))
    return 'Yes. You don’t need a work request to start. What’s on your mind?'
  return null
}

export function personalFlameNativeReply(message: string, history: readonly PersonalFlameMessage[], role?:string): string | null {
  const fresh=freshNativeTopic(message)
  const input=(fresh??message).trim()
  if(fresh)history=[]
  const command = input.toLowerCase().replace(/[.!?]+$/, '')
  const presence=presenceReflectionReply(input,history)??presencePracticeReply(input,history)
  if(presence!==null)return presence
  const lastNative=history.filter(m=>m.role==='assistant'&&m.mode==='native').slice(-1)[0]
  const lastInstruction=history.filter(m=>m.role==='user'&&m.mode==='native').slice(-1)[0]
  const roles:Record<string,string>={
    bridger:'Hope: find prospects, communicate respectfully and record genuine responses.',
    agent:'Stability: sell and distribute available company products, deliver approved services, take released physical jobs and carry out other authorized company work. Client employment is separate through an accepted Legion position.',
    client:'Dream Lovely: direct your enterprise, build and connect your File Folder systems.',
    admin:'A Time: maintain continuity, verify records and authorize company development.',
    legion:'Legion: carry out the work assigned within your Client employment.'
  }
  if(/^(hello|hi|hey|good (morning|afternoon|evening))( (?:echo|flame))?$/.test(command))
    return 'Hello. I am here'+(role==='bridger'?' in Hope':role==='agent'?' in Stability':role==='client'?' in Dream Lovely':role==='admin'?' in A Time':'')+'. What would you like to talk about?'
  if(/^(?:(?:i am|i'm) )?(?:just )?(?:testing|checking)(?: you| flame| echo| this)?$/.test(command))return 'Of course. You can ask me about Weave, or try a supported workshop instruction. I can handle those directly; wider conversation is still limited while Weave One is being developed.'
  const boundary=flameConversationBoundary(ordinaryPrompt(input,'Echo'),'Echo')
  if(boundary!==null)return boundary
  if(/^(okay|ok|alright|understood)$/.test(command))return 'Understood. What would you like to continue with?'
  if(/^(how are you|are you there|are you online)$/.test(command))return 'I am available in Weave. I can follow supported directions and check the recorded outcome.'
  if(/^(what (did (i|we) (ask|discuss|say)|were we doing)|remind me what we were doing|where did we stop)$/.test(command))
    return lastInstruction?'Your last native instruction was: '+lastInstruction.content.slice(0,1000)+'. Tell me how you want to continue.':'There is no earlier native instruction in this conversation yet.'
  // A known teaching turn may continue as explanation, not execution.
  if(/^(?:continue|go on|yes|yes please)$/.test(command)){
    const lesson=flameTeachingReply(input,history)
    if(lesson!==null)return lesson
  }
  if(/^(what (should i do|do i do|comes) next|what next|next step|continue|go on)$/.test(command)){
    const d=lastNative?.movement?.directions||[]
    if(d.length)return 'Our last movement was '+lastNative!.movement!.summary+' Next: '+d.map(x=>x.title+' — '+x.detail).join('; ')+'. Tell me which environment to open.'
    return lastInstruction?'We were discussing: '+lastInstruction.content.slice(0,1000)+'. Tell me the next specific direction; I will not repeat a previous action automatically.':role?'Tell me which part of your work or life you want to continue.':null
  }
  if(/^(yes|do it|proceed|go ahead|carry on|repeat that)$/.test(command))return 'Specify the operation you want me to perform. I will not repeat or authorize a previous operation from an ambiguous reply.'
  if(/^(what is my (role|position|work)|what (is|are) my (duties|responsibilities)|what should i be doing)$/.test(command))
    return role&&roles[role]?roles[role]+' Say find my work to explore your registered workshops.':'Your position needs to be established by Weave.'
  if (['help','what can you do','who are you'].includes(command))
    return 'I am Echo, your workspace Flame in WEAVE, available for your own interaction. Ask about presence or interaction in motion, use reflect: followed by an event for guided reflection, or practice for a practical learning exercise, write note: followed by a thought, or type my notes to revisit recent notes. For current public information, say web search: followed by a public topic; only that topic goes to the configured search index. Do not include confidential details. Native conversation is available without a model. Broader Weave-owned generation is not commissioned yet; no outside model is used. Say open followed by the exact workshop name, or find followed by the work you need. I can inspect supported records and perform explicitly requested native operations within your position. You retain decisions and authorization.'
  // These native templates are draft text in the private conversation.
  // They never claim that an outreach message or a social post was sent.
  if(role==='bridger'&&/^draft (?:my |a |the )?first (?:outreach )?message$/.test(command))
    return 'First message draft · Not sent\n\nHi [name], I enjoyed talking with you about your shop. What do customers usually ask before they place an order? If there’s a part of that process you’d like to make easier, I’d be happy to show you an example.\n\nReplace the name and opening with something true about your previous interaction.'
  if(role==='bridger'&&/^(?:draft|prepare) (?:my |a |the )?tiktok (?:post|script)$/.test(command))
    return 'TikTok draft · Not published\n\nOpening: “What do customers ask before they visit your shop?”\nShow one real product and a common customer question. Then show how a Weave File Folder could help customers check what the shop offers. Close with: “What would you put at your Customer Door?”\n\nUse footage you have permission to share. Nothing has been published.'
  if (['presence','what is presence','explain presence'].includes(command))
    return 'In the Weave philosophy, presence is being attentive to oneself, others and the environment in which interaction happens. It is a way of understanding participation, not an ability to read minds or control another person. Consider what you are noticing now, what you know, what remains uncertain and what you choose to do next.'
  if (['interaction in motion','what is interaction in motion'].includes(command))
    return 'Interaction in motion connects understanding with action and continuity. An interaction becomes practical when a person listens, decides, acts, observes the outcome and learns from it. What interaction are you trying to understand?'
  if (['reflect','reflection'].includes(command))
    return 'Choose one event from today. Describe what actually happened, how you felt, what you understood, and what is still uncertain. Then identify one action within your control. You can record the thought with note: followed by your own words.'
  if (/^note:\s*\S/i.test(input)) return 'Your note is recorded in this personal conversation. Use my notes to revisit recent notes; clearing the conversation removes these records.'
  if (command === 'my notes') {
    const notes=history.filter(m=>m.role==='user'&&m.mode==='native'&&/^note:\s*\S/i.test(m.content)).slice(-10)
    return notes.length ? 'Recent personal notes:\n'+notes.map((m,i)=>(i+1)+'. '+m.content.replace(/^note:\s*/i,'')).join('\n') : 'No recent notes are recorded. Write note: followed by a thought to begin.'
  }
  return flameTeachingReply(input, history)??flameOrdinaryReply(input,'Echo')??knownEverydayReply(input)
}
export function personalFlameModelContext(history: readonly PersonalFlameMessage[], message: string, conversationOnly=false) {
  // Only prior explicitly model-enabled turns; native notes and account records stay out.
  return [...history.filter(m=>m.mode==='model'&&Boolean(m.conversationOnly)===conversationOnly).slice(-8).map(({role,content})=>({role,content})),
    {role:'user' as const,content:message}]
}

/** Local clarification is a conversational response, not a provider error or a fabricated answer. */
export function nativeFlameClarification(message:string,role?:string):string{
 void message
 return 'What are you trying to get done? Tell me in your own words, or ask “How can you help?” for examples'+(role?' for your current workspace':'')+'. No action has been taken.'
}

/** Explicit, bounded personal planning: no inferred mode or tool operation.
 * Only the immediately preceding native personal pair can authorize a correction.
 * The existing chat history is the only storage; no extra state or outside model.
 */
const planSyntax='guide plan: goal | target date | available time | first step'
const unsafePlan=/\b(?:password|passcode|pin|secret|credential|seed phrase|private key|otp|account number|wallet address|transfer|withdraw|deposit|payment|purchase|buy|sell|approve|send|publish|deploy|merge|restart|delete|execute|medical|diagnos\w*|medication|prescri\w*)\b/i
function parsePersonalPlan(text:string):string[]|null{
 const match=/^guide (?:plan|revise): ([^\r\n]+)$/i.exec(text.trim())
 if(!match)return null
 const fields=match[1].split('|').map(v=>v.trim())
 if(fields.length!==4||fields.some(v=>v.length<2||v.length>160||/[\x00-\x1F\x7F]/.test(v)||unsafePlan.test(v)))return null
 return fields
}
function personalPlanSummary(fields:string[]){
 const [goal,target,time,step]=fields
 return 'Guided personal plan · your stated details\nGoal: '+goal+'\nTarget date: '+target+'\nAvailable time: '+time+'\nFirst step: '+step+'\nChoose a small observable result and review it yourself. To correct this plan, use guide revise: followed by all four corrected fields. This is a chat outline, not a scheduled task or completed action.'
}
function explicitPersonalPlan(input:string,history:readonly PersonalFlameMessage[]):{text:string;guided:boolean}|null{
 if(/^guide plan[.!?]?$/i.test(input))return {text:'You can choose to organize a personal plan. Enter '+planSyntax+'. A valid outline uses the normal guided native reply allowance; nothing will be scheduled or submitted.',guided:false}
 if(!/^guide (?:plan|revise):/i.test(input))return null
 const fields=parsePersonalPlan(input)
 if(!fields)return {text:'Enter four short personal planning fields separated by |, without account details, action instructions or medical questions. Example: '+planSyntax+'. No guided outline was produced.',guided:false}
 if(/^guide revise:/i.test(input)){
  const [prior,answer]=history.slice(-2)
  const priorFields=prior&&parsePersonalPlan(prior.content)
  if(!priorFields||prior.role!=='user'||answer?.role!=='assistant'||prior.mode!=='native'||answer.mode!=='native'||prior.conversationOnly!==true||answer.conversationOnly!==true||answer.content!==personalPlanSummary(priorFields))
   return {text:'There is no immediately preceding guided plan in this personal conversation to revise. Start a new outline with '+planSyntax+'.',guided:false}
 }
 return {text:personalPlanSummary(fields),guided:true}
}

/** A private listening entry point when the user hasn't opted into a conversation model. */
export function personalFlameListeningReply(message:string,history:readonly PersonalFlameMessage[]):{text:string;guided:boolean} {
 const fresh=freshNativeTopic(message)
 const input=(fresh??message).trim()
 if(fresh)history=[]
 const q=input.toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
 if(/^(?:hello|hi|hey|good (?:morning|afternoon|evening))(?: (?:echo|flame))?$/.test(q))
   return {text:'Hi. We can talk about your day, an idea you’re working through, or something you want to learn. What’s on your mind?',guided:false}
 if(/^(?:i (?:just )?(?:want|need) to talk|can we talk|i need someone to talk to|i don['’]t know where to begin)$/.test(q))
   return {text:'We don’t have to start with a task. What’s been on your mind today?',guided:false}
 const safety=personalSafetyReply(input)
 if(safety!==null)return {text:safety,guided:false}
 const explicit=explicitPersonalPlan(input,history)
 if(explicit!==null)return explicit
 const guided=presenceReflectionReply(input,history)??presencePracticeReply(input,history)
 if(guided!==null)return {text:guided,guided:true}
 const ordinary=flameOrdinaryReply(input,'Echo')
 if(ordinary!==null)return {text:ordinary,guided:false}
 return {text:personalConversationReply(input,history),guided:false}
}
