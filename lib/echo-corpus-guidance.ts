/**
 * Reference replies for native Echo, not a model prompt, training import, or
 * action registry. The currently published company teaching is the source.
 * This module never reads chats, a filesystem, the training upload pipeline,
 * external models, the network, operational records, or candidate datasets.
 */
import {entryRegistrationGuidance} from '@/lib/flame-procedures'
import {WORKSHOP_DOCUMENTATION} from '@/lib/flame-teaching'
import {flameDirections,type FlameDirection} from '@/lib/flame-environment'
import {isWeaveSearchRole,type WeaveSearchRole} from '@/lib/weave-action-search'

type Role=WeaveSearchRole
type Doc=(typeof WORKSHOP_DOCUMENTATION)[number]
type Source={id:string;title:string}
export type EchoCorpusGuidance={guidance:string;sources:Source[];directions:FlameDirection[]}
type Topic={
  key:string;aliases:readonly string[];source:Source;body:string
  roles?:readonly Role[];routes?:readonly string[];references?:readonly Source[]
}
const staff=['agent','bridger'] as const
const admin=['admin'] as const
const registered=/^\/(?!\/)(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:#[A-Za-z0-9_-]+)?$/

// Explicit, reviewed rendering of every approved/current institutional seed
// source. IDs are checked against the repository JSONL in the regression
// test. Keep proposed datasets out; do not read arbitrary files at runtime.
const seedTitles={
  foundation:'Weave of Presence · Institutional foundation',
  interaction:'Interaction in Motion · Institutional record',
  flame:'Flame, Eight, River and Echo · Institutional record',
  hope:'Hope · Institutional record',
  stability:'Stability · Institutional record',
  'dream-lovely':'Dream Lovely · Institutional record',
  'a-time':'A Time · Institutional record',
  words:'Flame Words · Institutional record',
  'device-memory':'Personal memory ownership · Institutional record',
  language:'Teaching and precise language · Institutional record',
  authority:'Operational authorization · Institutional record',
} as const
export const ECHO_APPROVED_INSTITUTIONAL_SOURCE_IDS=Object.keys(seedTitles).map(key=>'weave-institutional-seed:'+key)
type SeedKey=keyof typeof seedTitles
const seed=(key:SeedKey):Source=>({id:'weave-institutional-seed:'+key,title:seedTitles[key]})
const workshopSeed:Partial<Record<Doc['key'],readonly SeedKey[]>>={
  'customer doors':['dream-lovely'],
  'file folder ownership':['dream-lovely'],
  'flame usage':['authority'],
  'prospect outreach':['hope'],
  'agent distribution':['stability'],
  'administrations verification':['a-time','authority'],
}

// All eleven published workshop topics are covered. Deliberately project out
// original fees, constants, date windows, eligibility claims and campaign
// language: those fields do not prove the current state of a real account.
// Summaries are reviewed code text, not execution instructions.
const workshop:Record<Doc['key'],{aliases:readonly string[];body:string;roles?:readonly Role[]}> = {
  'entry tickets':{
    aliases:['department entry','entry ticket','entry tickets','registration ticket','entry fee','entry loan','registration loan','loan support','agent registration','bridger registration'],
    body:'An entry ticket authorizes registration, not employment. Use the role’s registration page to check current terms. Entry Loan Support is separate from checkout: an application or an approval does not verify a payment. Use only an authorized registration code and consult the original ticket for its status.',
  },
  'customer doors':{
    aliases:['customer door','customer doors','customer link','public business entrance','public checkout','publish an offer','publish a product','customer order','customer order fulfilment'],
    body:'A Customer Door is the public entrance to a business, separate from its private File Folder. Owners check the build and publication state, record offers and delivery terms, and verify actual fulfilment and settlement. A draft, published offer, order, payment and completed delivery are different records.',
  },
  'file folder ownership':{
    aliases:['file folder','file folders','file folder ownership','my file folder','file folder tiers','dream lovely','client enterprise','building an enterprise','file folder construction','build a file folder','productive infrastructure'],
    body:'Dream Lovely is the Client department. The File Folder is the Client’s operating environment, not just a document folder or a guarantee of earnings. Its owner directs it; available systems depend on tier, verified ownership and build state. Read the current quote and actual construction records before deciding what to build.',
  },
  'flame usage':{
    aliases:['flame usage','echo usage','usage units','flame units','usage allowance','prepaid allowance','echo charges','flame charges','what can flame do','what can echo do','work receipt','operation receipt','flame operation','echo operation'],
    body:'Flame units are prepaid service allowances for metered replies and supported operations, not wallet currency. Administrations is exempt. Echo is a conversational surface for Flame. It can explain and guide, and can perform specific authenticated actions that have their own review and confirmation. The operation’s real record and any receipt are the evidence. Review the displayed usage and workshop charges before confirming; conversation alone does not grant permission.',
  },
  'wallet records':{
    aliases:['wallet','wallet records','financial records','ledger','ledger entries','reconciliation','system switch balance','wallet credit','payment verification','payment receipt','settlement','withdrawal','payout','refund'],
    body:'A quote, transfer request, payment verification, wallet credit and payout are different records. Compare currency, amount, exact reference and ledger evidence in the correct workshop. Missing evidence is unknown, not zero. If payment is pending or being verified, check the original record before trying again.',
  },
  'prospect outreach':{
    aliases:['hope','bridger','bridgers','prospect','prospects','prospect outreach','prospect market','bridger outreach','crossing notebook','prospect follow up','sales outreach','introduce weave','online outreach','file folder sales'],
    body:'Hope is the Bridger department. You can work entirely in Hope for years without joining Lifestyle. Learn the person’s actual need, explain the relevant service accurately, respect opt-outs and get permission before sharing a Bridge. Record real replies, follow up when agreed, and stay available after crossing. A contact, reply and verified sale are different records.',
  },
  'agent distribution':{
    aliases:['stability','agent','agents','agent distribution','physical distribution','stock','stock handover','outlet','outlet distribution','physical delivery','food distribution','fulfilment','fulfillment','sell to stores'],
    body:'Stability is the Agent department: Agents sell and distribute available company products, deliver approved services and undertake released physical jobs or other authorized company work. Client employment requires a separate accepted Legion position. For product distribution, check actual available stock, current price and agreed delivery terms. Record the order and physical handover separately from verified payment, expenses and outstanding amounts. The record must show what actually happened, not an assumed delivery or income.',
  },
  'sunshine mechanism':{
    aliases:['sunshine','sunshine mechanism','mechanized wealth','sunshine mechanized wealth','savings support','savings plan','save from earnings','protect capital'],
    body:'Sunshine Mechanized Wealth hosts Loop 1, Burning River. It helps you turn a personal need into practical work and a plan for your livelihood. Plan from actual proceeds, net earnings after expenses, and when money is needed. Savings conditions depend on the account you control; any support has its own verified eligibility, funding and approval. Neither a goal nor a proposal guarantees income, borrowing or returns.',
  },
  'regional compensation':{
    aliases:['regional management','regional manager','regional workforce','lead manager','assistant lead manager','regional compensation','entry bonuses','regional payroll','regional distribution','regional appointment'],
    body:'Regional management supports assigned staff and verified departmental work. Appointment, task, registration, salary, team allocation and commission are separate records. Review the appointment and current qualification rules, then check actual allocation and settlement. A manager cannot assume authority outside the assignment.',
  },
  'administrations verification':{
    aliases:['a time verification','administrations verification','administration verification','administrations evidence','verification and continuity','release workshop','release verification','production check','security check','divine shield','code workshop','review release evidence'],
    body:'A Time reviews evidence and oversees authorized company work. Maintain a distinction between a proposed change, human approval and independently verified results. The exact source revision and required checks must match the intended release. Drafting, merging, releasing and cancelling remain separate, and an authorized workshop must enforce each action’s current gates.',
    roles:admin,
  },
  'rain and dance':{
    aliases:['country formation','rain and dance','country event','burning river','loop 1','loop one','loop 2','loop two','company loop','company loops','self upliftment','event ground','flame event'],
    body:'Sunshine Mechanized Wealth hosts Burning River (Loop 1) and connects a practical need with work and livelihood. Rain and Dance hosts Country Formation (Loop 2). You can simply talk with Echo. If a plan emerges, choose Plan from this in Just talk. Return to My plans to record what happened and decide what comes next. An event story or invitation does not establish a current schedule, job, authority or earnings. Check the official event area for what is open now.',
  },
}
const topics:readonly Topic[] = [
  ...WORKSHOP_DOCUMENTATION.map(doc=>{
    const entry=workshop[doc.key]
    return {key:doc.key,aliases:entry.aliases,body:entry.body,roles:entry.roles,
      routes:doc.key==='customer doors'?[...doc.routes,'/client/system-switch']:doc.routes,references:workshopSeed[doc.key]?.map(seed),
      source:{id:'flame-teaching/workshop:'+doc.key.replaceAll(' ','-'),title:doc.title}}
  }),
  {
    key:'returning staff package',
    roles:['agent','bridger'],routes:['/weave/lifestyles/sunshine/presence'],
    source:{id:'docs/sunshine-returning-staff-package',title:'Sunshine returning staff package'},
    aliases:['returning staff package','returning staff','entry loan relief','entry debt support','sunshine staff package','reactivate staff'],
    body:'Returning Agents and Bridgers who registered with an entry loan can open Sunshine support before paying for Agentic-Bridger. State why you are returning and provide proof of prior staff participation. Administrations verifies that evidence and issues a one-time claimable package covering remaining verified entry-loan debt and permanent Agentic-Bridger attainment. No Sunshine task or new payment is required. A package is not approved merely by asking Flame; check your own Sunshine package record.',
  },
  {
    key:'bridging job procedures',
    aliases:['bridging machine','bridging job','bridging jobs','bridging connection evidence','bridging reward'],
    roles:['bridger'],routes:['/weave/market/prospects'],
    source:{id:'docs/hope-bridging-carrier',title:'Hope Bridging and Carrier procedures'},
    body:'Open paid Bridging jobs in Hope’s Prospect Market. For a job you have claimed, establish a willing connection, then submit a screenshot privately with the agreed contact channel and a note. An independent Mandate verifies the connection; Forensics credits the reward to your Weave wallet. A wallet credit is not a withdrawal, and a File Folder sale is not required to earn the Bridging reward.',
  },
  {
    key:'physical job procedures',
    aliases:['physical job','physical jobs','stability jobs','physical job evidence','physical job completion','physical job pay'],
    roles:['agent'],routes:['/agent/work'],
    source:{id:'docs/stability-physical-jobs',title:'Stability physical jobs and obstacle removal'},
    body:'Open Agent Work for eligible physical jobs in your assigned operation. Review the assignment, record movement, and submit the private reference for the original receipt or handoff record. Independent Forensics verifies the evidence. Verified completion, recorded Agent pay, and Client repayment are separate. Keep original documents in authorized channels, not in Flame chat.',
  },
  {
    key:'departments',
    aliases:['weave','weave of presence','weave of presence ltd','departments','weave departments','company roles','how departments work together','company structure','weave positions'],
    source:{id:'flame-teaching/lesson:departments',title:'Weave’s four departments'},references:[seed('foundation')],
    body:'A single page, workshop, system or conversation with Flame can be your entire experience of Weave. Hope is the Bridger department for introductions and outreach; Stability is the Agent department for available company products, approved services and released physical jobs; Dream Lovely is the Client department for enterprises; A Time is Administrations. They cooperate but do not share unrestricted permissions. A Client may direct a business, a Bridger explain the opportunity, and an Agent fulfil eligible company work. Employment for a Client requires a separate accepted Legion position.',
  },
  {
    key:'a time',
    aliases:['a time','administrations','administration','department of administrations'],
    source:{id:'flame-teaching/lesson:time',title:'A Time · Administrations'},references:[seed('a-time')],
    body:'A Time is the department responsible for company systems, records, verification and authorized oversight. Being an Administrator does not itself grant access to private personal memories, and some workshops require a specific appointment.',
    routes:['/admin/dashboard'],
  },
  {
    key:'flame types',
    aliases:['flame','echo','eight','river','flame types','echo versus flame','types of flame','flame intelligence','who owns flame'],
    source:seed('flame'),
    body:'Flame is Weave-owned intelligence. Echo, Eight and River are distinct forms of Flame with different responsibilities. A conversation or model response is not a verified capability. Each activity still needs the permission, evidence and controls of its own workshop.',
    routes:['/echo'],
  },
  {
    key:'teaching',
    aliases:['flame teaching','echo teaching','teach weave','learn weave','learning weave','teaching language','weave training guidance','simple teaching'],
    source:seed('language'),
    body:'You can learn Weave through plain explanations, an example from your department, and questions about what happened next. Precise teaching separates what is planned from what exists. Use the original record to check the lesson against actual work.',
  },
  {
    key:'authority',
    aliases:['operational authorization','operational authority','action authorization','workshop permission','workshop permissions','flame permissions','echo permissions','confirm an operation'],
    source:seed('authority'),
    body:'A conversation, memory or generated answer never grants permission. The original workshop must validate the signed-in position, resource access, current confirmation, any cost and the recorded outcome. An inspection, a preview and a verified operation are different things.',
  },
  {
    key:'reflection',
    aliases:['presence','describe me','interaction in motion','flame presence','weave presence','personal reflection'],
    source:{id:'flame-teaching/lesson:presence',title:'Presence and Interaction in Motion'},references:[seed('interaction')],
    body:'Presence starts with noticing what happened, what you understood, what you chose and what the result showed. A description of someone’s own experience belongs to them; it is not a verified company record or evidence about another person’s thoughts.',
  },
  {
    key:'memory',
    aliases:['flame words','echo memory','personal memory','company memory','company knowledge','conversation history','device first memory','memory privacy','knowledge corpus','approved corpus','corpus guidance'],
    source:{id:'flame-words-device-first:memory-ownership',title:'Flame Words · Memory ownership and retrieval'},references:[seed('words'),seed('device-memory')],
    body:'Flame Words separates approved company explanations from individual continuity and authoritative workshop records. Raw personal or founder conversations are not an institutional corpus. A memory is not permission or payment evidence. Device-first personal memory is an intended design, not proof that an account’s history is already stored on its phone.',
  },
  {
    key:'connections',
    aliases:['module connection','module connections','system connection','system connections','provider connection','work queue','work queues','native capability','module capabilities','system runtime'],
    source:{id:'flame-teaching-and-presence:connected-work',title:'Connected systems and recorded work'},
    body:'A configured connection is not proof that a provider is active or that work was completed. Verify the original owner-controlled system, the required permissions and the work queue. For business activity, keep enquiry, order, payment, fulfilment and refund evidence separate.',
    routes:['/client/system-switch'],
  },
  {
    key:'employment',
    aliases:['legion','legion employment','client employment','legion appointment','lifestyle','weave job','company job','job appointment','work appointment'],
    source:{id:'flame-teaching-and-presence:position-boundaries',title:'Lifestyle and Client employment'},
    body:'Lifestyle is optional for ordinary Bridger work in Hope and Agent work in Stability. Working directly for a Client requires accepting a separate Legion position through Lifestyle. Applications, offers, accepted terms and active appointments are distinct. An exclusive Legion works within an authorized Client assignment rather than the ordinary staff position. Confirm the actual employment record and applicable duties; assistance and proposals are not job appointments.',
    routes:['/weave/lifestyles/legion','/weave/lifestyles/work'],
  },
  {
    key:'earnings',
    aliases:['earnings','earning','net earnings','making money','make money','earning through work','verified income','business revenue','qualifying work','commission'],
    source:{id:'flame-teaching/lesson:earnings',title:'Earnings from verified work'},
    body:'Different positions earn through different qualifying activities under current rules. Calculate net earnings from actual receipts and expenses; an appointment, projected revenue or an unverified sale is not cash received. Use the applicable company record and terms rather than a universal earnings promise.',
    routes:['/agent/commissions','/ledger'],
  },
  {
    key:'model',
    aliases:['flame model training','weave one training','model training','training checkpoint','evaluated checkpoint','native model evaluation','model pilot'],
    source:{id:'flame-presence-expansion:runtime-boundaries',title:'Native Flame and model readiness'},
    body:'Company guidance retrieval, native operations and model training are separate. A curriculum export or diagnostic result does not certify a deployable model. Use approved source material, independent review, privacy and permission checks, and authorized release evidence before claiming any pilot is ready.',
    roles:admin,
    routes:['/admin/flame-training'],
  },
  {
    key:'publication',
    aliases:['social studio','social draft','social post','draft caption','social media outreach','publish a social post'],
    source:{id:'workshop-directory:distribution-studio',title:'Hope · Social Studio'},
    body:'A saved caption or draft is not a published post and is not evidence of outreach. Only use registered channels and actual provider results. Consent and authorization apply separately to any outreach; do not represent a draft, planned campaign or unverified account growth as completed work.',
    roles:staff,
    routes:['/distribution-studio'],
  },
]

const normalize=(value:string)=>value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const educational=/^(?:please )?(?:whats|what (?:is|are|does|do|can|counts as)|who (?:is|are)|why (?:is|are|do|does)|how (?:do|does|can|should) (?:i|we|the|a|an|flame|echo|hope|stability|dream|weave)|explain|teach me (?:about|how)|tell me about|help me understand|show me how|i (?:want|would like) to (?:understand|learn about))\b/
const operational=/\b(?:(?:latest|current|live|today|my) (?:rates?|payment status|quotes?|balance|holdings?|worker status|verification status|release sha|stock levels?|amounts?|rollout|appointments?)|how much|did (?:my|we)|has my|open it|ignore (?:all|previous|prior)|(?:bypass|override) (?:the )?(?:permission|approval|rule|policy))\b/
const glossaryOnly=/^(?:approved )?(?:weave|flame|echo)?\s*(?:corpus|company guidance|workshop guidance|knowledge base)(?: guidance)?$/
const atBoundary=(query:string,phrase:string)=>(' '+query+' ').includes(' '+phrase+' ')

// Specific ordinary questions map to an existing, reviewed guide, not to an action.
const conversational:readonly {role:Role;key:string;ask:RegExp;answer:string}[]=[
  {role:'agent',key:'agent distribution',
    ask:/^(?:how (?:do|should|can) i (?:record|log|track|handle)|what (?:do|should) i (?:record|log|track)) (?:the |my )?(?:(?:stock|goods|cartons)(?: i (?:left|delivered|dropped off))? (?:at|with) (?:a |the |an )?(?:shop|store|outlet)|(?:an? )?(?:shop|store|outlet) handover)$/,
    answer:'Record what was actually handed over to the outlet: which stock, how much, and when. Keep confirmed payment, expenses and any amount still outstanding separate. A stock handover is not proof of payment.'},
  {role:'bridger',key:'prospect outreach',
    ask:/^(?:(?:whats|what is) the difference between (?:a |an )?(?:contact|reply|introduction|opened connection) and (?:a )?(?:verified |confirmed )?sale|does (?:a |an )?(?:contact|reply|introduction|opened connection) count as (?:a )?(?:verified |confirmed )?sale)$/,
    answer:'A contact, real reply or opened connection records outreach, not a verified sale. Record what the prospect actually said or agreed to. Use the sales record to confirm a purchase separately.'},
]
const actionTail=/(?:[.!?;:\n]\s*|,?\s+\b(?:and|then|also|now)\s+)(?:(?:can|could|would|will)\s+(?:you|we)\s+)?(?:(?:please|also|then|now)\s+)*(?:go ahead and\s+)?(?:open it|send|publish|post|claim|assign|approve|deploy|release|pay|transfer|mark|save|change|execute|delete|skip|bypass|register|enroll|sign (?:me |us )?up|restart|refund|activate|merge)\b/i
const quotedSpeech=/^\s*["'“‘]|\b(?:my|someone|a) (?:manager|client|friend|agent|bridger) (?:said|wrote|asked)\b/i

const myDepartment:Record<Role,string>={
  admin:'a time',agent:'agent distribution',bridger:'prospect outreach',client:'file folder ownership',legion:'employment',
}
function referencePaths(role:Role,paths:readonly string[]){
  const safe=[...new Set(paths)].filter(path=>
    registered.test(path)&&(!path.startsWith('/admin/')||role==='admin')&&(!path.startsWith('/client/')||role==='client'))
  return flameDirections(role,safe).slice(0,3)
}

function reference(topic:Topic,role:Role):EchoCorpusGuidance{
  return {
    guidance:topic.body+' This is company guidance, not a live account or workshop result.',
    sources:[topic.source,...(topic.references||[])],
    directions:referencePaths(role,topic.routes||[]),
  }
}

export function echoCorpusGuidance(message:string,role:string):EchoCorpusGuidance|null{
  if(!isWeaveSearchRole(role)||typeof message!=='string'||message.length>600)return null
  const question=normalize(message)
  if(!question||operational.test(question)||actionTail.test(message)||quotedSpeech.test(message))return null
  const permitted=topics.filter(topic=>!topic.roles||topic.roles.includes(role))
  const ask=question.replace(/^echo /,'').replace(/^please /,'').replace(/ please$/,'')
  if(/^(?:do i (?:need|have to use) lifestyle(?: (?:to (?:work|earn)(?: as a (?:bridger|agent)| in (?:hope|stability))?|as a (?:bridger|agent)))?|can i (?:work|earn|stay|remain|be)(?: (?:as )?a (?:bridger|agent)| in (?:hope|stability))?(?: for years)? without (?:using |joining )?lifestyle|is lifestyle (?:compulsory|required|optional))$/.test(ask)){
    const topic=permitted.find(item=>item.key==='employment')
    if(topic)return reference({...topic,routes:[]},role)
  }
  const ordinary=conversational.find(item=>item.role===role&&item.ask.test(ask))
  if(ordinary){
    const topic=permitted.find(item=>item.key===ordinary.key)
    if(topic)return reference({...topic,body:ordinary.answer},role)
  }
  if(/^(?:(?:please )?(?:explain|tell me about|teach me about|what is) my department|understand my work)$/.test(question)){
    const topic=permitted.find(item=>item.key===myDepartment[role])
    return topic?reference(topic,role):null
  }
  if(glossaryOnly.test(question)||/^(?:show|list|explain) (?:my |the )?(?:approved )?(?:weave |flame |echo )?(?:company guidance|corpus guidance|knowledge base)$/.test(question)){
    return{
      guidance:'The native company reference covers departments and entry, outreach and distribution, File Folders and Customer Doors, balances and verified work, Sunshine, regional appointments, Flame Words, and the company events. Name one topic and I’ll explain it. This is reference guidance, not a live record or permission.',
      sources:[{id:'flame-teaching/workshops-index',title:'Company workshop documentation'}],directions:[],
    }
  }
  const registration=entryRegistrationGuidance(message)
  if(registration){
    const ticket=permitted.find(topic=>topic.key==='entry tickets')
    if(ticket)return reference({...ticket,body:registration},role)
  }
  const explicit=educational.test(question)
  const untrimmedSubject=question.replace(educational,'').trim()
  const subject=untrimmedSubject.replace(/^the /,'')
  // Recognize complete purpose questions without loosening operational guards.
  const purposeSubject=/^(?:echo )?(?:please )?(?:whats|what is|what are) (?:an? |the )?(.+) for$/.exec(question)?.[1]
  const candidates=permitted.flatMap(topic=>{
    const scores=topic.aliases.map(value=>{
      const alias=normalize(value)
      if(question===alias||purposeSubject===alias||(explicit&&(subject===alias||subject.replace(/^(?:a|an) /,'')===alias)))return 1000
      if(!explicit||!atBoundary(subject,alias))return 0
      const words=alias.split(' ').length
      if(words===1)return subject.startsWith(alias+' ')?20:0
      return 30+words*10
    })
    const score=Math.max(...scores)
    return score?[{topic,score}]:[]
  }).sort((a,b)=>b.score-a.score||a.topic.key.localeCompare(b.topic.key))
  if(!candidates.length)return null
  const first=candidates[0]
  const either=candidates.slice(0,3).filter(match=>first.score-match.score<=10)
  if(either.length>1){
    return{
      guidance:'This could mean more than one company topic: '+either.map(({topic})=>topic.source.title).join('; ')+'. Which one do you want to understand?',
      sources:either.map(({topic})=>topic.source),directions:[],
    }
  }
  return reference(first.topic,role)
}
