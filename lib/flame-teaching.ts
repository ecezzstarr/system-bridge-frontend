/** Native, curated company teaching. Conversation context is not authority. */
import type { PersonalFlameMessage } from './personal-flame'

// Shared public operating documentation. These explanations do not grant access or assert live state.
export const WORKSHOP_DOCUMENTATION = [
  {
    "key": "entry tickets",
    "title": "Department entry",
    "routes": [
      "/register"
    ],
    "purpose": "Entry authorizes registration into Hope or Stability, not guaranteed employment.",
    "steps": [
      "Read the role-specific ticket documentation.",
      "Use the official checkout or approved exception.",
      "Complete registration with the authorized code."
    ],
    "terms": "Standard entry: Bridger $10 USD; Agent $5 USD. Approved loans carry repayment obligations."
  },
  {
    "key": "customer doors",
    "title": "Customer Door",
    "routes": [
      "/client/customer-door",
      "/client/system-switch/customer-door",
      "/admin/customer-door-settlements"
    ],
    "purpose": "A Customer Door is a public business entrance separate from a private File Folder.",
    "steps": [
      "Check construction and publication readiness.",
      "Set accurate offers, prices and delivery terms.",
      "Fulfill orders and verify settlement."
    ],
    "terms": "Opening a door does not guarantee customers or profit."
  },
  {
    "key": "file folder ownership",
    "title": "Dream Lovely · File Folder",
    "routes": [
      "/file-folder-preview",
      "/client/system-switch",
      "/bridger/bridge-ai",
      "/bridger/bridge-radiance"
    ],
    "purpose": "A File Folder gives a Client an operating environment for an enterprise. Access depends on tier and build state.",
    "steps": [
      "Review the tier, included systems and checkout quote.",
      "Complete official purchase and verification.",
      "Inspect construction and operate available workshops."
    ],
    "terms": "Materials and services may cost extra. Ownership does not guarantee customers, profit or returns."
  },
  {
    "key": "flame usage",
    "title": "Personal Flame usage",
    "routes": [
      "/flame"
    ],
    "purpose": "Flame is Weave-owned operational intelligence for understanding and authorized movement.",
    "steps": [
      "Describe what you need.",
      "Review directions, usage and workshop requirements.",
      "Confirm supported operations and inspect results."
    ],
    "terms": "Navigation and previews are free. Prepaid usage has no automatic renewal; Administrations is exempt. Separate workshop costs may apply."
  },
  {
    "key": "wallet records",
    "title": "Wallet and financial records",
    "routes": [
      "/wallet",
      "/client/vault"
    ],
    "purpose": "A payment request, wallet credit, earnings and external payout are different records.",
    "steps": [
      "Choose the relevant record.",
      "Check currency, amount, reference and ledger evidence.",
      "Resolve pending payments before submitting again."
    ],
    "terms": "A quote or approval is not proof of settlement. Review current charges and payout terms."
  },
  {
    "key": "prospect outreach",
    "title": "Hope · Prospect outreach",
    "routes": [
      "/weave/market/prospects",
      "/bridger/my-prospects",
      "/bridger/river-call-outreach",
      "/distribution-studio"
    ],
    "purpose": "A Bridger can work entirely in Hope without Lifestyle. A candidate is not a verified prospect or sale.",
    "steps": [
      "Research an appropriate audience.",
      "Introduce Weave accurately and honor opt-outs.",
      "Record real replies and follow up with permission."
    ],
    "terms": "Earnings depend on qualifying verified work. No fabricated results or guaranteed income."
  },
  {
    "key": "agent distribution",
    "title": "Stability · Physical distribution",
    "routes": [
      "/agent/distribution",
      "/agent/work",
      "/agent/store",
      "/agent/functions"
    ],
    "purpose": "Agents bring products to customers and outlets through recorded physical fulfillment.",
    "steps": [
      "Confirm stock, cost, price and delivery.",
      "Record the order and handover.",
      "Record collections and outstanding amounts separately."
    ],
    "terms": "Product cost, expenses and earnings differ. Sales and margins are not guaranteed."
  },
  {
    "key": "sunshine mechanism",
    "title": "Sunshine · Mechanized Wealth",
    "routes": [
      "/weave/lifestyles/sunshine"
    ],
    "purpose": "Sunshine Mechanized Wealth hosts Loop 1, Burning River, alongside Dream Lovely Siblings Funds and the founding systems of Weave. Start with the issue you want to solve. Explore work that fits your circumstances and plan from actual earnings.",
    "steps": [
      "Plan affordable savings from actual proceeds.",
      "Check your bank's interest and withdrawal rules.",
      "Review eligibility and terms before requesting support."
    ],
    "terms": "Enrollment is free. Interest-backed support depends on verification, approval and funding; no guaranteed loan or return."
  },
  {
    "key": "regional compensation",
    "title": "Regional management",
    "routes": [
      "/weave/lifestyles/distribution-assistant",
      "/weave/lifestyles/regional-manager",
      "/admin/regional-operations"
    ],
    "purpose": "Regional management supports departmental participation and verified distribution records.",
    "steps": [
      "Review appointment and eligibility.",
      "Check qualifying registrations and team allocations.",
      "Verify actual settlement."
    ],
    "terms": "Salary, entry bonuses and commissions are distinct; salary requires independent review."
  },
  {
    "key": "administrations verification",
    "title": "A Time · Verification and continuity",
    "routes": [
      "/admin/control-center",
      "/admin/release-workshop",
      "/admin/infrastructure",
      "/admin/client-deposits"
    ],
    "purpose": "Administrations maintains systems and authorizes decisions on evidence.",
    "steps": [
      "Identify the record or system.",
      "Check permissions and evidence.",
      "Record the decision and verify its outcome."
    ],
    "terms": "A request, approval and completed settlement or deployment are different states."
  },
  {
    "key": "rain and dance",
    "title": "Rain and Dance · Country Event",
    "routes": [
      "/flame-event",
      "/event",
      "/client/event"
    ],
    "purpose": "Burning River is hosted by Sunshine — Mechanized Wealth alongside Dream Lovely Siblings Funds and the systems and beginning of Weave. Rain and Dance hosts Country Formation, Loop 2. Your conversation with Flame can be enough. If you choose to act, you can turn a thought into a private plan and refine it as life changes.",
    "steps": [
      "In Echo, choose Just talk and bring up what matters to you.",
      "Choose Plan from this under your message. Review who might be involved, what would work and your first step before saving.",
      "Return to My plans to record what happened. Choose another step or finish. You decide whether to send any invitation."
    ],
    "terms": "Country Formation runs December 1, 2026 through February 28, 2027 WAT. Burning River remains a distinct era. Participation does not confer governmental authority or guaranteed income."
  }
] as const

export function workshopDocumentationForPath(path:string) {
  const route=path.split(/[?#]/)[0].replace(/\/+$/,'')||'/'
  return WORKSHOP_DOCUMENTATION.find(doc=>doc.routes.some(prefix=>route===prefix||route.startsWith(prefix+'/')))
}
export function workshopDocumentationForTopic(topic:string) {
  return WORKSHOP_DOCUMENTATION.find(doc=>doc.key===topic)
}
function workshopDocumentationReply(doc: (typeof WORKSHOP_DOCUMENTATION)[number]) {
  return doc.title+'\n\n'+doc.purpose+'\n\nNext movement:\n'+doc.steps.map((step,index)=>(index+1)+'. '+step).join('\n')+'\n\n'+doc.terms+'\n\nAsk me to open the specific workshop when you are ready. No action has been taken.'
}

const lessons = {
  weave: {
    introduction: 'Weave of Presence is a company that connects people, work and enterprise within one environment. One page, workshop or conversation with your Flame can be your whole experience of Weave. Would you like to understand the departments, earning through work, or building your own enterprise?',
    simple: 'Think of Weave as a company with different places to work and build. Some people introduce opportunities, others handle sales and physical delivery, Clients build enterprises, and Administrations maintains the company. Which part would you like to explore?',
    deeper: 'The departments are connected through participation. Hope introduces opportunities, Stability handles physical commerce, Dream Lovely is where Clients develop enterprises, and A Time maintains the systems and records that support them. Would you like an example of how they work together?',
    example: 'Consider a Client developing a business in a File Folder. A Bridger may introduce the opportunity to a prospect, an Agent may distribute eligible physical products, and Administrations maintains the supporting systems. Each person has a different responsibility. Which position interests you?'
  },
  departments: {
    introduction: 'Weave has four departments. Hope is the department of Bridgers; Stability is the department of Agents; Dream Lovely is the department of Clients; A Time is the department of Administrations. Which one would you like to understand?',
    simple: 'Hope introduces opportunities. Stability handles physical commerce. Dream Lovely develops Client enterprises. A Time maintains the company. Where would you like to participate?',
    deeper: 'Each department has its own responsibilities, workshops and permissions. They cooperate without sharing unrestricted authority. Would you like to understand the work of a Bridger, Agent, Client or Administrations?',
    example: 'A Bridger can introduce a File Folder opportunity. The Client can then develop an enterprise, while Administrations maintains the operating systems. Agents handle eligible physical commerce and delivery. Which role should we explore?'
  },
  hope: {
    introduction: 'Hope is the department of Bridgers. You can stay in Hope for years without joining Lifestyle. A Bridger introduces Weave and its opportunities to people, develops prospects and follows up responsibly. Would you like to understand the daily work or how earnings are determined?',
    simple: 'A Bridger helps a person discover and understand an opportunity. The work involves research, outreach and follow-up, not simply collecting contacts. Would you like an example?',
    deeper: 'Hope connects awareness to informed participation. Bridgers use authorized prospect and outreach workshops, explain opportunities accurately and record progress. Earnings depend on qualifying work and current company rules, not on a promise that every prospect will respond. Would you like to discuss earning or finding your work?',
    example: 'A Bridger can research a prospect, prepare an appropriate introduction and follow up if the person is interested. If the prospect wants to learn more, the Bridger explains the next official step. A response or sale is not guaranteed. Would you like to understand earnings?'
  },
  stability: {
    introduction: 'Stability is the department of Agents. Agents sell and distribute available company products, deliver approved services, complete released physical jobs and other authorized company work. Client employment requires a separate accepted Legion position. Would you like to understand the work or earnings?',
    simple: 'An Agent helps company products and services reach people and completes released in-person tasks. Food distribution is one example, not the whole role. Would you like an example?',
    deeper: 'Stability requires accurate product, service and job records, realistic delivery arrangements and compliance with the applicable terms and verification. Product sales, verified job completion and Client employment are separate movements. Would you like to explore distribution or earning?',
    example: 'An Agent receives an eligible order, checks stock and delivery requirements, and records the completed transaction through the correct workshop. Actual earnings depend on the applicable product and company rules. Would you like to understand distribution?'
  },
  dream: {
    introduction: 'Dream Lovely is the department of Clients. A Client uses a File Folder as an environment to develop and operate an enterprise. What would you like to build or understand about a File Folder?',
    simple: 'A File Folder is a digital environment for a Client to develop an enterprise using available Weave systems. It is more than a document folder. Would you like an example?',
    deeper: 'A File Folder provides access to the systems and workshops available to its tier and construction state. Flame can help explain and inspect supported operations, while the Client directs the enterprise. Costs, readiness and business results depend on actual conditions. Would you like an example?',
    example: 'A Client developing a store can work toward the required store and customer-facing systems in their File Folder. Flame can guide the Client to supported workshops and explain what remains unfinished. Would you like to understand File Folder development?'
  },
  time: {
    introduction: 'A Time is the department of Administrations. It maintains the company systems, official records and authorized operational oversight. Would you like to understand its responsibility in Weave?',
    simple: 'Administrations keeps the company functioning through authorized maintenance, verification and oversight. It does not mean unrestricted access to private personal memories. Would you like an example?',
    deeper: 'Administrative responsibilities include infrastructure, verification and release management according to assigned permissions. A verified change is different from a proposal. Would you like an example?',
    example: 'When a workshop has a technical problem, authorized Administrations can inspect records, review a correction and manage a release using the proper tools. Flame may assist only through supported, authorized capabilities.'
  },
  flame: {
    introduction: 'I am Flame, Weave-owned intelligence. I can explain the company, help you locate authorized workshops and assist with supported operations. My native abilities have limits. Would you like to understand Flame Words or how I help you work?',
    simple: 'Flame helps you understand and operate Weave through conversation. Flame Words is the memory behind that interaction. Would you like to understand memory or the departments?',
    deeper: 'Flame connects relevant knowledge with current company state and authorized functions. Device-first personal memory is the intended architecture, but the current release still uses account history. Would you like to understand Flame Words?',
    example: 'You can ask me to explain a Bridger, then ask how that work relates to your interests. For supported operations, I can direct you to the correct workshop and distinguish a confirmed outcome from a suggestion.'
  },
  presence: {
    introduction: 'Presence in Weave means being attentive to yourself, others and the environment in which you participate. Interaction in Motion connects that understanding with action and continuity. Would you like a practical example?',
    simple: 'Notice what is happening, understand what it means, decide what you can do, and learn from the result. That is a practical way to understand presence. Would you like an example?',
    deeper: 'Presence does not mean controlling another person or knowing their thoughts. It means taking responsibility for the interaction you can actually observe and influence. Would you like an example?',
    example: 'A Bridger listens to a prospect, understands their question, explains the appropriate opportunity, and observes the response before deciding what to do next. That is interaction in motion.'
  },
  earnings: {
    introduction: 'Earnings in Weave depend on your position and qualifying activities. Bridgers and Agents have different work and compensation mechanisms, and Clients develop their own enterprise. Which position are you asking about?',
    simple: 'There is no single earning promise for everyone. Your role, actual work and current terms determine the applicable compensation. Are you asking about a Bridger, Agent or Client?',
    deeper: 'Use the current official terms and workshop records for fees, commissions, targets and settlement. Historical examples may no longer apply. Which position or activity should we discuss?',
    example: 'A Bridger may receive a qualifying sales commission under current rules; an Agent may receive applicable compensation for eligible product sales. Neither example guarantees income. Which role interests you?'
  },
  words: {
    introduction: 'Flame Words is the memory architecture of Flame: approved company knowledge and each individual’s separate personal continuity. It is intended to help Flame retrieve relevant understanding before replying. Would you like to understand personal memory or company knowledge?',
    simple: 'Company knowledge explains Weave. Your personal memories explain your own previous interactions. They must stay separate and protected. Would you like to understand the storage design?',
    deeper: 'The intended design stores individual conversation memories primarily on their device. Official company transactions and permissions remain on the company system. The current implementation is not yet device-first. Would you like an example?',
    example: 'A Client may recall a prior business decision from personal memory while Flame checks current construction records on Weave. The memory helps explain the intention; the official records confirm what actually exists.'
  },
} as const

type Topic = keyof typeof lessons
type Stage = keyof typeof lessons.weave
const entries = Object.entries(lessons) as [Topic, (typeof lessons)[Topic]][]
const normalize = (value:string) => value.toLowerCase().replace(/[’]/g,"'").trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
const aliases: Record<string,Topic> = {
  weave:'weave','weave of presence':'weave',departments:'departments','the departments':'departments',
  hope:'hope',bridger:'hope',bridgers:'hope','a bridger':'hope',
  stability:'stability',agent:'stability',agents:'stability','an agent':'stability',distribution:'stability',
  'dream lovely':'dream',client:'dream',clients:'dream','a client':'dream','file folder':'dream','a file folder':'dream','file folders':'dream','enterprise':'dream','my own enterprise':'dream','building my own enterprise':'dream',
  'a time':'time',administrations:'time',administration:'time',
  flame:'flame','flame intelligence':'flame',presence:'presence','interaction in motion':'presence',
  earnings:'earnings',earning:'earnings','earning through work':'earnings','how to earn':'earnings','making money':'earnings',
  'flame words':'words','personal memory':'words','company knowledge':'words','storage design':'words',
}
function priorLesson(history:readonly PersonalFlameMessage[]):{topic:Topic;stage:Stage}|null {
  const last=history[history.length-1]
  if(last?.role!=='assistant'||last.mode!=='native')return null
  for(const [topic,lesson] of entries){
    for(const stage of ['introduction','simple','deeper','example'] as const)
      if(last.content===lesson[stage])return {topic,stage}
  }
  return null
}
export function flameTeachingReply(message:string,history:readonly PersonalFlameMessage[]):string|null {
  const q=normalize(message)
  const docTopic=q.replace(/^(?:explain|teach me about|what is|what are|help me understand|tell me about)\s+/,'')
  const mappedTopic=['country formation','country event','burning river','loop 2','loop two'].includes(docTopic)?'rain and dance':
    ['sunshine','sunshine mechanized wealth','loop 1','loop one'].includes(docTopic)?'sunshine mechanism':docTopic
  const doc=workshopDocumentationForTopic(mappedTopic)
  if(doc)return workshopDocumentationReply(doc)
  const prior=priorLesson(history)
  const subject=q.replace(/^(?:please )?(?:tell me about|teach me about|explain|what is|what are|who is|who are|i want to understand|i want to learn about|i would like to understand|help me understand|how does)\s+/,'').replace(/\s+work$/,'').replace(/^the /,'')
  let topic=aliases[subject]
  if(!topic&&/^(?:how (?:can|do) i (?:earn|make money)(?: (?:in|with|through) weave)?|how do earnings work)$/.test(q))topic='earnings'
  if(!topic&&/^(?:teach me weave|introduce me to weave|i don't understand weave|i am new to weave|i'm new to weave)$/.test(q))topic='weave'
  // Bare topic names are safe to explain; arbitrary requests remain outside this engine.
  if(topic&&Object.prototype.hasOwnProperty.call(lessons,topic))return lessons[topic].introduction
  if(!prior)return null
  if(/^(?:i (?:still )?(?:don't|do not) understand|i am confused|i'm confused|not clear|make it simple|simpler|explain it again|what do you mean|i don't get it)$/.test(q))return lessons[prior.topic].simple
  if(/^(?:example|an example|give me an example|show me an example|a practical example|for example)$/.test(q))return lessons[prior.topic].example
  if(/^(?:yes|yes please|go on|continue|tell me more|more|go deeper|explain further|why|how)$/.test(q)){
    if(prior.stage==='deeper')return lessons[prior.topic].example
    if(prior.stage==='example')return 'Which part of that example would you like me to explain further? You can name the department, the work, or the opportunity you want to understand.'
    return lessons[prior.topic].deeper
  }
  if(/^(?:daily work|the work|my work|how does the work happen|responsibility|its responsibility|development|file folder development)$/.test(q))return lessons[prior.topic].deeper
  if(/^(?:i understand|i understand now|got it|that makes sense|thank you|thanks|okay|ok)$/.test(q))return 'Understood. We can continue with another part of Weave whenever you are ready. Tell me what you would like to understand or work on next.'
  return null
}
