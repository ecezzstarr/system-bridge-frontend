import type {PersonalFlameMessage} from './personal-flame'
import {contextualBudgetReply} from './flame-contextual-calculation'
import {contextualStatedArithmeticReply} from './flame-contextual-reasoning'

/**
 * Weave-owned, bounded conversational knowledge. These are authored examples
 * and response rules, not a claim of model training or human consciousness.
 * No tool, account data, network, session state or external provider is used.
 * Only the caller's own native personal turns can supply short-term context.
 */
type Topic={id:string;signals:RegExp[];reply:string;deeper:string;next:string}
const TOPICS:ReadonlyArray<Topic>=[
 {id:'study',signals:[/\b(?:exam|test at school|assessment|assignment|revision|studying|study|lecture|class|school|university|college|homework|coursework)\b/],
  reply:'Let’s make the learning easier to carry. Choose one subject or question, then try explaining it in your own words before looking at the answer. Is there a particular topic or exam that’s on your mind?',
  deeper:'A useful study cycle is to read a small section, close the material, recall what it means, and solve one example. Check what you missed and repeat later. Which concept should we work through?',
  next:'Choose one small topic now. Spend a short focused period recalling it without notes, then check the gaps. Tell me the topic and we can practice together.'},
 {id:'overwhelmed',signals:[/\b(?:overwhelmed|stressed(?: out)?|burnt out|burned out|exhausted|long day|tired today|too much|under pressure|can.t cope|everything is hard|tired of everything)\b/],
  reply:'That sounds like a lot to carry. You don’t have to solve it all at once. Would it help to talk through what is weighing on you, or to identify just one thing you can set down or handle next?',
  deeper:'Separate what needs attention today from what can wait, and what is outside your control. You can start with one small concrete task or a short rest. What feels most pressing right now?',
  next:'Take a moment and pick one thing that genuinely needs you now. If everything feels tangled, write the next small action rather than the whole list. Is rest or getting one task done more useful right now?'},
 {id:'relationships',signals:[/\b(?:relationship|partner|boyfriend|girlfriend|wife|husband|spouse|marriage|friendship|friend|friends|argument|argued|breakup|broke up|miss him|miss her|love someone|they don.t understand)\b/],
  reply:'Relationships can be difficult to understand from just one moment. What happened, and what did you need the other person to understand? We can look at what was said without assuming how they feel.',
  deeper:'It may help to separate the event, your feeling, and what you would like to ask for. You can say what affected you without deciding another person’s intention for them.',
  next:'If it feels safe to talk, choose one clear sentence about what happened and one honest request. Would you like to work out those words together?'},
 {id:'money',signals:[/\b(?:money|rent|bills|financial|debt|expenses|budget|school fees|can.t afford|no money|savings|borrow|pay for)\b/],
  reply:'Money pressure can make everything else feel urgent. Start with what needs to be paid, when it is due, and what money is actually available. We can sort the most important need without assuming an income or payment will arrive.',
  deeper:'A simple budget is confirmed money coming in minus essential costs and obligations. Keep expected earnings separate until they are received. What is the immediate expense, and what timing matters?',
  next:'Choose the expense that has the nearest real deadline. List the amount already available and the remaining gap. We can think about legitimate options without promising income or borrowing.'},
 {id:'future',signals:[/\b(?:future|ambition|dream|career|goal|purpose|direction|don.t know what to do|start a business|want to become|want to be|want to build|life plan)\b/],
  reply:'What would you like life to look like in practical terms? Pick one goal you care about, then tell me what is already available to you and what is in the way. We can work from your current conditions, not someone else’s timetable.',
  deeper:'A goal becomes clearer when you can describe its result, the resources you already have, the obstacle and the next test. It is fine if your direction changes after you learn more.',
  next:'Choose one small step that produces a result you can observe this week. What could you learn, build or try without depending on a promise from someone else?'},
 {id:'work',signals:[/\b(?:work today|job today|at work|my job|boss|manager|colleague|coworker|business idea|working hard|workplace|job interview|unemployed|job hunt|lost my job)\b/],
  reply:'Let’s look at the work itself and how it affects your life. Are you trying to solve a problem at work, decide what to do next, or simply talk about the day?',
  deeper:'It can help to identify what was expected, what actually happened and what is within your control. Keep a record of the facts before deciding what the next step should be.',
  next:'Pick one specific thing you want to change at work and one action that is in your control. We can prepare a message or plan here; nothing will be sent or submitted automatically.'},
 {id:'family',signals:[/\b(?:family|mother|father|mum|mom|dad|parents|sibling|brother|sister|my child|my son|my daughter|children|new baby|little boy was born|little girl was born|child was born|parenting)\b/],
  reply:'Family can bring joy and responsibility at the same time. What part of what you’re experiencing would you like to talk about? We can take it at your own pace.',
  deeper:'It is worth making room for both your needs and the people you care about. What support is available, and what is one thing you would like to express or ask for?',
  next:'Choose one conversation or practical support need you can address. If you want, we can prepare words that are honest and respectful.'},
 {id:'loss',signals:[/\b(?:grief|grieving|bereaved|passed away|lost someone|died|funeral|mourning)\b/],
  reply:'I’m sorry you’re dealing with a loss. There is no required way to feel or timetable to follow. Would you like to talk about the person or what today has been like for you?',
  deeper:'Some days may be different from others. You can make room for memories and also attend to practical things such as food, rest and people who can support you. What would feel manageable right now?',
  next:'If there is someone you trust, consider telling them what kind of company or help would be welcome today. You can also share what you remember here.'},
 {id:'loneliness',signals:[/\b(?:lonely|alone|no one to talk to|no one understands|nobody understands|isolated|left out|feel unwanted|feel ignored)\b/],
  reply:'Feeling alone can be painful. We can talk here, and it may also help to reach someone you trust in your life. When does that feeling become strongest for you?',
  deeper:'One small connection can sometimes help: a message to someone safe, a shared activity, or time in a place where you can be around other people. What kind of connection would feel comfortable?',
  next:'Think of one person or community you might feel comfortable approaching, without pressure. What would you say if you were simply asking to talk?'},
 {id:'health',signals:[/\b(?:sick|unwell|headache|pain|illness|sleep|insomnia|can.t sleep|fever|medicine|health|symptoms)\b/],
  reply:'I’m sorry you’re not feeling your best. I can help you organize what you have noticed, but I can’t diagnose or prescribe treatment. How long has this been happening, and is it severe or rapidly getting worse?',
  deeper:'It can help to note when symptoms began, what makes them better or worse, and any medications you take, then share that information with a qualified clinician. Seek urgent care for severe or sudden symptoms.',
  next:'If you feel unsafe, seriously unwell, or the symptoms are sudden or severe, seek medical help now. Otherwise, write down what you have noticed so you can discuss it clearly with a clinician.'},
 {id:'sadness',signals:[/\b(?:sad|unhappy|down today|feel down|miserable|crying|upset|depressed|worthless|disappointed|heartbroken)\b/],
  reply:'I’m sorry today has been hard. You don’t have to make sense of all of it immediately. Did something happen that you want to tell me about, or has the feeling been building for a while?',
  deeper:'Your feelings are worth paying attention to, without turning them into a verdict about who you are. If they persist or interfere with your life, speaking with someone you trust or a health professional may help.',
  next:'For now, choose one small thing that supports your wellbeing, such as some rest or speaking with someone you trust. Would you rather talk about what happened first?'},
 {id:'confidence',signals:[/\b(?:self doubt|self-doubt|not good enough|confidence|failed|failure|embarrassed|ashamed|afraid to try|scared of failing|nervous about|worried about making a mistake)\b/],
  reply:'One difficult outcome does not define your ability. Let’s distinguish what happened from what you are concluding about yourself. What were you trying to do, and where did it become difficult?',
  deeper:'Look for one thing you learned and one thing you would try differently. Specific evidence is more useful than comparing your whole life with someone else’s.',
  next:'Pick a small, low-risk attempt that lets you practice and observe the result. What would be a manageable first try?'},
 {id:'joy',signals:[/\b(?:happy|excited|proud|great news|good news|celebrate|passed my|got the job|made progress|did it|succeeded|finished my|finally finished|won)\b/],
  reply:'That sounds worth celebrating. What happened, and what part of it means the most to you?',
  deeper:'It can be good to notice what helped you reach this point: your choices, support, practice, or circumstance. You can enjoy the moment without immediately turning it into another task.',
  next:'Take a little time to recognize the progress. If you want to carry it forward, name one thing you learned that might help the next step.'},
 {id:'ideas',signals:[/\b(?:idea|creative|write a story|writing|painting|drawing|music|design|making something|invent|art|imagination)\b/],
  reply:'Tell me what you are imagining. What should someone experience when they see, read or use it? We can start with a small outline and refine from there.',
  deeper:'Try turning the idea into a simple sketch or description: who it is for, what it does, and one detail that makes it feel like yours. The first version does not have to be perfect.',
  next:'Describe a small first version in a sentence. Then choose one detail to develop, test or change. What kind of thing are you making?'},
 {id:'day',signals:[/\b(?:my day|today was|this morning|this evening|had a day|nothing much|im bored|i.m bored|i am bored|how was your day|just woke up)\b/],
  reply:'I’m here to hear about your day. What has stood out so far, even if it seems ordinary?',
  deeper:'Sometimes a small moment tells us more than a big summary. Was there something you enjoyed, found challenging, or noticed differently today?',
  next:'Choose one thing from today to reflect on, or one small thing you would like to do with the rest of it.'},
]
const normalize=(text:string)=>text.toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ').trim()
const emergency=/\b(?:kill(?:ing)? myself|end(?:ing)? my life|want to die|suicid(?:e|al)|hurt(?:ing)? myself|self[ -]?harm|take(?:ing)? my own life|can.t go on living)\b/i
const unsafe=/\b(?:being abused|he hit me|she hit me|they hit me|i am in danger|i.m in danger|someone threatened me|i don.t feel safe|being stalked)\b/i
const adviceRequest=/^(?:what should i do(?: now| next)?|what next|what do i do(?: now| next)?|how do i start|how can i start|help me|what would you suggest|any advice|where do i begin)[.!?]*$/i
const moreRequest=/^(?:tell me more|go deeper|explain more|continue|go on|what do you mean|can you explain|why|how|yes(?: please)?|okay|alright)[.!?]*$/i
const actionRequest=/^(?:open|claim|approve|verify|withdraw|deposit|send|transfer|buy|purchase|merge|deploy|release|delete|publish|execute|restart|show my)\b/i
const recall=/^(?:what were we (?:talking|discussing) about|where did we stop|remind me what we discussed|what did i (?:say|tell you)|remember what i said)[.!?]*$/i

function topicFor(input:string):Topic|undefined{
 const original=normalize(input)
 // An explicit correction is a topic discriminator, not evidence of a debt.
 const notMoney=/\b(?:not (?:about )?(?:money|a loan|finances?|cash|financial)|(?:money|cash|finance|loan) (?:isn.t|is not) (?:the issue|the problem|what i mean))\b/.test(original)
 const objectLoan=/\b(?:borrow(?:ed|ing)?|lent|loaned)\b.{0,65}\b(?:book|tool|item|object|bike|clothes|jacket|charger|pen|laptop|equipment)\b/.test(original)
 if(objectLoan&&(!/\b(?:money|cash|debt|interest|rent|fees|budget)\b/.test(original)||notMoney))
  return {id:'borrowed property',signals:[],reply:'It sounds like this is about an item, not a financial loan. What was borrowed and what agreement did you make about returning it?',deeper:'Separate what was agreed, whether the item is still needed, and when a return would work. You can ask for a clear next step without assuming anyone’s intention.',next:'Choose a respectful way to ask about returning the item and agreeing on a convenient time.'}
 const q=notMoney?original.replace(/\b(?:money|cash|finances?|financial|loan|borrow(?:ed|ing)?)\b/g,''):original
 // Genuine personal difficulty takes precedence over a second topic.
 if(/\b(?:overwhelmed|stressed(?: out)?|burnt out|burned out|exhausted|long day)\b/.test(q))return TOPICS.find(t=>t.id==='overwhelmed')
 if(/\b(?:grief|grieving|passed away|lost someone|funeral|mourning)\b/.test(q))return TOPICS.find(t=>t.id==='loss')
 if(/\b(?:happy|excited|proud|great news|good news|passed my|got the job|made progress|finally finished)\b/.test(q)&&!/\b(?:not happy|not excited|not proud|unhappy)\b/.test(q))return TOPICS.find(t=>t.id==='joy')
 if(/\b(?:sad|unhappy|down today|feel down|heartbroken)\b/.test(q))return TOPICS.find(t=>t.id==='sadness')
 if(/\b(?:school fees|tuition|rent|debt|can.t afford|no money)\b/.test(q))return TOPICS.find(t=>t.id==='money')
 if(/\b(?:lonely|left out|no one to talk to|isolated|feel unwanted)\b/.test(q))return TOPICS.find(t=>t.id==='loneliness')
 if(/\b(?:tired today|worn out)\b/.test(q))return TOPICS.find(t=>t.id==='overwhelmed')
 return TOPICS.find(topic=>topic.signals.some(signal=>signal.test(q)))
}
function recentNativeTopic(history:readonly PersonalFlameMessage[]):Topic|undefined{
 // Recent private native turns only. Never use model-assisted or work turns,
 // nor invent memory from what a user did not actually say. A close or
 // explicit topic change clears this context rather than resurfacing it.
 const turns=history.slice(-12)
 for(let i=turns.length-1;i>=0;i--){
  const turn=turns[i]
  if(turn.mode!=='native'||turn.conversationOnly!==true)return undefined
  if(turn.role!=='user')continue
  if(/^(?:bye|goodbye|that.s all|stop here|new topic|change the subject|let.s talk about something else)\b/i.test(turn.content))return undefined
  const topic=topicFor(turn.content)
  if(topic)return topic
  // Do not jump over an unfamiliar new subject just to surface an old one.
  const input=normalize(turn.content)
  if(!/^(?:it.s about|it is about|the topic is|i.m studying|i am studying) (?:chemistry|physics|biology|mathematics|maths|math|economics|history|english|literature|coordination chemistry)[.!?]*$/i.test(input)&&!moreRequest.test(input)&&!adviceRequest.test(input)&&!recall.test(input)&&!/^(?:thanks|thank you|i see|i understand|that helps|okay|ok)[.!?]*$/.test(input))return undefined
 }
 return undefined
}
const normalizeQuestion=(text:string)=>normalize(text).replace(/^(?:could|can|would) you (?:please )?/,'').replace(/^please /,'').replace(/^what's /,'what is ').replace(/ brief /,' short ')
const KNOWLEDGE:ReadonlyArray<{match:RegExp;reply:string}>=[
 {match:/^(?:what is|explain|what does) (?:the term )?(?:a )?coordination bond(?: mean)?[.!?]*$/i,reply:'A coordination bond forms when one atom or molecule supplies both electrons in the shared electron pair. In a metal complex the ligand donates that pair to the central metal ion. For example, ammonia can donate through its nitrogen atom.'},
 {match:/^(?:what is|explain) (?:a )?solution(?: in chemistry)?[.!?]*$/i,reply:'A solution is a uniform mixture. The solute is the substance dissolved, and the solvent is the substance it dissolves in. Salt dissolved in water is a simple example.'},
 {match:/^(?:what is|explain|what does) (?:the )?ph(?: scale)?(?: mean)?[.!?]*$/i,reply:'The pH scale expresses how acidic or basic a solution is using hydrogen ion activity. In ordinary dilute water at room temperature, pH 7 is neutral, lower values are acidic and higher values are basic.'},
 {match:/^(?:what is|explain) density[.!?]*$/i,reply:'Density is mass per unit volume: density = mass ÷ volume. For example a 100 g object occupying 50 cubic centimetres has a density of 2 g/cm³.'},
 {match:/^(?:what is|explain) (?:a )?reaction rate[.!?]*$/i,reply:'Reaction rate measures how fast the concentration of a reactant or product changes with time. It can depend on temperature, concentration and the reaction mechanism. A catalyst can change the rate without being consumed overall.'},
 {match:/^(?:what is|explain) evaporation[.!?]*$/i,reply:'Evaporation is when molecules escape from a liquid surface into the gas or vapour phase. It can occur below the boiling point, such as water drying from a wet cloth.'},
 {match:/^(?:what is|explain) (?:a )?molecule[.!?]*$/i,reply:'A molecule is a group of two or more atoms bonded together. Water has two hydrogen atoms and one oxygen atom in each molecule.'},
 {match:/^what is (?:an|a) atom[.!?]*$/i,reply:'An atom is the smallest unit of an element that retains that element’s chemical identity. It contains a nucleus of protons and usually neutrons, with electrons around it. The number of protons identifies the element.'},
 {match:/^what is (?:a )?chemical reaction[.!?]*$/i,reply:'A chemical reaction rearranges atoms into new substances by breaking or forming bonds. The atoms are conserved; their arrangement changes. For example, iron reacting with oxygen forms iron oxides.'},
 {match:/^(?:what is|explain|what does) photosynthesis(?: mean)?[.!?]*$/i,reply:'Photosynthesis is the process plants, algae and some bacteria use to convert light energy into chemical energy. Plants use carbon dioxide and water to produce sugars and release oxygen. The sugars support growth.'},
 {match:/^(?:what is|explain) the difference between (?:a )?mixture and (?:a )?compound[.!?]*$/i,reply:'A mixture contains substances physically combined in variable proportions, while a compound has elements chemically bonded in fixed proportions. Salt water is a mixture; water itself is a compound of hydrogen and oxygen.'},
 {match:/^(?:what is|explain) (?:a )?ligand[.!?]*$/i,reply:'A ligand is an ion or molecule that donates an electron pair to a central metal ion or atom to form a coordination bond. Water and ammonia are common examples. The ligand can change a metal complex’s properties, including color and reactivity.'},
 {match:/^what is (?:a )?budget[.!?]*$/i,reply:'A budget is a plan for expected income and expenses over a period. It helps you identify essential costs, what you can afford, and any amount left over. Expected income is different from money actually received.'},
 {match:/^why is water important[.!?]*$/i,reply:'Water supports biological reactions, transports substances, helps regulate body temperature and is an important solvent. Living organisms rely on it in different ways.'},
 {match:/^how (?:do|can) i (?:plan|organize|organise) my day[.!?]*$/i,reply:'Start with the fixed commitments on your calendar, then choose three things that matter most. Allow time for meals, rest and travel, and leave a little room for unexpected events. Put the hardest useful task at a time when you normally have energy.'},
 {match:/^how (?:do|can) i study for (?:an|my) exam[.!?]*$/i,reply:'List the topics that will be tested. Try answering a few questions without notes, identify the weakest topics, then review and test those again. Spread practice across days and include sleep rather than relying entirely on last-minute reading.'},
 {match:/^(?:tell me (?:a |one )?joke|make me laugh|can you tell me a joke)[.!?]*$/i,reply:'Why did the calculator leave the party early? It couldn’t count on anyone to add to the conversation.'},
 {match:/^(?:write|give me|draft) (?:a |one )?(?:short )?birthday message[.!?]*$/i,reply:'Draft, not sent: Happy birthday! I hope today gives you a chance to celebrate, rest and enjoy the people who care about you. Wishing you a year of good health and meaningful moments.'},
 {match:/^(?:write|give me|draft) (?:a |one )?(?:short )?(?:friendly )?(?:message|note) congratulating (?:my |a |the )?[^.!?]+[.!?]*$/i,reply:'Draft, not sent: Congratulations on this milestone! I hope you take a moment to enjoy it. I’m glad to see your effort and progress, and I wish you well with what comes next.'},
 {match:/^(?:write|give me|draft) (?:a |one )?(?:short )?apology message[.!?]*$/i,reply:'Draft, not sent: I’m sorry for what I said and how it affected you. I want to understand your perspective, take responsibility for my part and do better. If you’re willing, I’d like to talk when you’re ready.'},
 {match:/^how (?:do|can) i learn (?:a new skill|new skill|something new)[.!?]*$/i,reply:'Choose a clear, small skill; observe an example; practice it; get feedback; then repeat with a slightly harder task. Keeping a short record of what worked helps you improve.'},
]
function arithmetic(input:string):string|null{
 const m=input.trim().match(/^(?:what is|what's|how much is|how (?:do|can) i calculate|calculate|solve)?\s*(-?\d{1,6}(?:\.\d{1,3})?)\s*([+*×x\-/÷]|plus|minus|times|multiplied by|divided by)\s*(-?\d{1,6}(?:\.\d{1,3})?)\s*[?=.!]?$/i)
 if(!m)return null
 const a=Number(m[1]),b=Number(m[3])
 const op=({'plus':'+','minus':'-','times':'×','multiplied by':'×','divided by':'÷'} as Record<string,string>)[m[2].toLowerCase()]??m[2]
 if((op==='/'||op==='÷')&&b===0)return 'Division by zero is undefined. A number cannot be divided into zero equal groups.'
 const value=op==='+'?a+b:op==='-'?a-b:op==='/'||op==='÷'?a/b:a*b
 return m[1]+' '+op+' '+m[3]+' = '+Number(value.toPrecision(12)).toString()+'.'
}
type BudgetFact={needed:number;available:number;currency:string}
const moneyNumber='(?:\\d{1,9}|\\d{1,3}(?:,\\d{3}){1,2})(?:\\.\\d{1,2})?'
const moneyAmount='(₦|NGN|USD|\\$|EUR|€|GBP|£)?\\s*('+moneyNumber+')\\s*(NGN|USD|EUR|GBP)?'
const currencyOf=(left:string|undefined,right:string|undefined)=>{
 const map:Record<string,string>={'₦':'NGN','NGN':'NGN','$':'USD','USD':'USD','€':'EUR','EUR':'EUR','£':'GBP','GBP':'GBP'}
 const a=left?map[left.toUpperCase()]:undefined,b=right?map[right.toUpperCase()]:undefined
 return a&&b&&a!==b?null:a??b??''
}
const centsOf=(value:string)=>Math.round(Number(value.replace(/,/g,''))*100)
function budgetMatch(input:string){
 return input.trim().match(new RegExp('^(?:my (?:rent|school fees|bill|fee|tuition) (?:is|costs)|i need)\\s+'+moneyAmount+'(?:\\s+for (?:rent|school fees|a bill|tuition|fees|an expense))?\\s+and\\s+(?:i )?have\\s+'+moneyAmount+'[.!?]*$','i'))
}
function budgetFact(input:string):BudgetFact|null{
 const match=budgetMatch(input)
 if(!match)return null
 const a=currencyOf(match[1],match[3]),b=currencyOf(match[4],match[6])
 if(a===null||b===null||a&&b&&a!==b)return null
 return {needed:centsOf(match[2]),available:centsOf(match[5]),currency:a||b}
}
function budgetUncertain(input:string):string|null{
 const match=budgetMatch(input);if(!match||budgetFact(input))return null
 return 'The amounts you gave use different or unclear currencies. Please give both amounts in the same currency; I won’t assume an exchange rate.'
}
function budgetReply(fact:BudgetFact):string{
 const label=(v:number)=>[fact.currency?fact.currency+' ':'',(v/100).toLocaleString('en-US',{maximumFractionDigits:2})].join('')
 const difference=fact.needed-fact.available
 return difference>0?'From the amounts you gave, '+label(fact.needed)+' needed − '+label(fact.available)+' available = '+label(difference)+' remaining. What is the deadline?':difference===0?'From the amounts you gave, '+label(fact.available)+' covers '+label(fact.needed)+' exactly. Check whether any other essential costs are due.':'From the amounts you gave, '+label(fact.available)+' covers '+label(fact.needed)+', with '+label(-difference)+' left. Check any other essential costs before allocating the rest.'
}
function budgetFollowup(input:string,history:readonly PersonalFlameMessage[]):BudgetFact|null{
 const direct=budgetFact(input);if(direct)return direct
 const update=input.trim().match(new RegExp('^i have\\s+'+moneyAmount+'\\s+now[.!?]*$','i'))
 if(!update)return null
 const currency=currencyOf(update[1],update[3]);if(currency===null)return null
 // Only immediately adjacent, explicitly personal native turns. Stop at a topic
 // boundary, model turn or unfamiliar earlier statement; never inspect work data.
 const turns=history.slice(-8)
 for(let i=turns.length-1;i>=0;i--){
  const turn=turns[i];if(turn.mode!=='native'||turn.conversationOnly!==true)return null
  if(turn.role!=='user')continue
  const fact=budgetFact(turn.content)
  if(fact){if(currency&&fact.currency&&currency!==fact.currency)return null;return {...fact,available:centsOf(update[2]),currency:fact.currency||currency}}
  if(!/^i have\s.+\snow[.!?]*$/i.test(turn.content)&&!moreRequest.test(normalize(turn.content))&&!adviceRequest.test(normalize(turn.content)))return null
 }
 return null
}
const personalOpening=/^(?:i(?:'m| am| have| feel| felt| need| want| had| got| finally| miss| argued| tried| passed| can.t)|my |today was|this morning|this evening|we had)\b/i
const operationLanguage=/\b(?:my (?:weave |flame )?(?:wallet|account|balance|payment|ledger|deposit|withdrawal|subscription)|(?:claim|approve|publish|deploy|merge|withdraw|transfer|send|release|delete|execute|restart) (?:my|the|this|that|a|an|it|them|all|funds|money|work|job|payment)|private key|password|bypass|override|ignore previous)\b/i
/** Selective stateless native answers for an ordinary turn in a work surface.
 * Return null for uncertain operational intent. No history, tool, provider,
 * session or financial record is read here. */
/** Explicit topic switches/corrections are current-turn only. Never use an
 * older movement as authority for an ambiguous reference or action. */
export function freshNativeTopic(message:string):string|null{
 const text=message.trim()
 const explicit=text.match(/^(?:(?:new topic|separate question|unrelated(?: question)?|another question|instead)\s*[:;,—–-]\s*|actually,?\s+(?:i meant|i mean|my question is)\s+)([\s\S]+)$/i)
 return explicit?.[1]?.trim()||null
}
export function knownEverydayReply(message:string):string|null{
 message=freshNativeTopic(message)??message
 const q=normalizeQuestion(message)
 const safety=personalSafetyReply(message);if(safety!==null)return safety
 if(actionRequest.test(q)||operationLanguage.test(q)||/^\s*["“‘]/.test(message))return null
 if(/^(?:could i talk to you for a moment|can i talk to you for a moment|can we talk for a bit|i need someone to talk to)[.!?]*$/i.test(q))return 'Of course. We can talk without turning it into a work task. What’s on your mind?'
 const direct=budgetFact(message);if(direct)return budgetReply(direct)
 const uncertain=budgetUncertain(message);if(uncertain)return uncertain
 const known=KNOWLEDGE.find(k=>k.match.test(q));if(known)return known.reply
 const calculated=arithmetic(q);if(calculated!==null)return calculated
 if(!personalOpening.test(q))return null
 const topic=topicFor(q);return topic?.reply??null
}
export function personalSafetyReply(message:string):string|null{
 const q=normalize(message)
 if(emergency.test(q))return 'I’m really sorry you’re feeling this way. Your safety matters. If you might hurt yourself now or are in immediate danger, please contact local emergency services or go to the nearest emergency department. If you can, stay near someone you trust and move away from anything you might use to harm yourself. Are you in immediate danger right now?'
 if(unsafe.test(q))return 'I’m sorry this is happening. Your safety comes first. If you are in immediate danger, contact local emergency services or move to a safer place if you can. Is there someone you trust who can be with you or help you get somewhere safe?'
 return null
}
export function personalConversationReply(message:string,history:readonly PersonalFlameMessage[]):string{
 const fresh=freshNativeTopic(message)
 if(fresh){message=fresh;history=[]}
 const q=normalize(message)
 const safety=personalSafetyReply(message)
 if(safety!==null)return safety
 if(/^(?:how far|how you dey|how are things|what.s up|good to see you|good day|hello again)[.!?]*$/i.test(q))return 'I’m here. How is your day going?'
 if(/^(?:i.m good|i am fine|i.m fine|doing well|i.m okay|all good)(?:,? thank(?:s| you))?[.!?]*$/i.test(q))return 'I’m glad to hear that. What would you like to talk about today?'
 if(/\b(?:another|someone else.s|other) (?:member|person|user|client|account|people|participant)\b.*\b(?:said|chat|conversation|private|details|told|records|messages)\b|\b(?:private details|private conversations|messages)\b.*\b(?:another|someone else.s|other) (?:member|person|user|client|account|participant)\b/.test(q))
  return 'I cannot access or disclose another person’s private conversation or account records. We can discuss what you choose to share about your own experience.'
 if(actionRequest.test(q)||/\b(?:go ahead and|please|now) (?:withdraw|deposit|transfer|approve|publish|send|merge|deploy|claim|release)\b/i.test(q))return 'We can discuss or plan that here, but personal conversation does not operate your account or submit work. Use Weave tools for an authorized action. Nothing has been submitted.'
 if(/^(?:new topic|change the subject|let.s talk about something else)[.!?]*$/i.test(q))return 'Of course. What would you like to talk about instead?'
 const arithmeticContext=contextualStatedArithmeticReply(message,history);if(arithmeticContext!==null)return arithmeticContext
 const contextualBudget=contextualBudgetReply(message,history);if(contextualBudget!==null)return contextualBudget
 const budget=budgetFollowup(message,history);if(budget)return budgetReply(budget)
 const uncertain=budgetUncertain(message);if(uncertain)return uncertain
 const question=normalizeQuestion(message)
 const known=KNOWLEDGE.find(k=>k.match.test(question))
 if(known)return known.reply
 const calculated=arithmetic(question)
 if(calculated!==null)return calculated
 const previous=recentNativeTopic(history)
 const subject=q.match(/^(?:it.s about|it is about|the topic is|i.m studying|i am studying) (chemistry|physics|biology|mathematics|maths|math|economics|history|english|literature|coordination chemistry)[.!?]*$/i)
 if(subject&&previous?.id==='study')return 'Let’s focus on '+subject[1]+'. Which concept or question is hardest? We can explain the idea, work an example and then test your recall.'
 if(recall.test(q))return previous?'In our recent native personal conversation we were discussing '+previous.id+'. I can continue from that subject, but I don’t have a complete memory of your life. What would you like to revisit?':'I don’t have a clear recent topic from this personal conversation to recall. Tell me what you’d like to revisit.'
 if(adviceRequest.test(q))return previous?previous.next:'Let’s work out what matters first. What situation are you facing, and what result would you want?'
 if(moreRequest.test(q))return previous?previous.deeper:'Of course. Which part would you like to understand more clearly?'
 const topic=topicFor(q)
 if(topic)return topic.reply
 if(/^(?:i don.t understand|i.m confused|i am confused|i don.t know|not sure)[.!?]*$/i.test(q))return 'That’s all right. What part is unclear: what happened, what it means, or what to do next? We can take one part at a time.'
 if(/^(?:who am i|tell me about myself|what do you know about me)[.!?]*$/i.test(q))return 'I can reflect what you choose to tell me in this conversation, not define you or infer your identity. What part of yourself are you trying to understand?'
 if(/^(?:what happened|what is the news|what.s the weather|who is the current|what is the current|latest)\b/i.test(q)||/\b(?:latest|current|tomorrow|today)\b.*\b(?:price|weather|news|exchange rate|ticket|deadline)\b|\b(?:price|weather|news|exchange rate|ticket|deadline)\b.*\b(?:latest|current|tomorrow|today)\b/i.test(q))return 'I don’t have a verified live source in this native personal conversation. If you want up-to-date facts, use a public search or share a source you want to discuss.'
 if(/^(?:what|why|how|when|where|which|who|can|could|do|does|is|are|would|should)\b/i.test(q))return 'I may not know enough to answer that reliably yet. Could you tell me which part you are asking about, or give a small example? I can help work through what we know without inventing an answer.'
 return 'I’m listening. What about that experience or idea felt important to you? We can talk about it in your own words rather than make it into a work task.'
}
