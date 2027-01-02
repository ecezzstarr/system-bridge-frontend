/**
 * Weave-owned informational arithmetic. This is deterministic conversation
 * state, not a trained model, a ledger read, or permission to operate money.
 * Only the caller's immediately relevant native personal USER turns are read.
 */
type ConversationTurn={role:'user'|'assistant';content:string;mode:'native'|'model';conversationOnly?:boolean}
export type Currency='USD'|'NGN'|'GBP'|'EUR'|null
export type Amount={cents:bigint;currency:Currency}
type Budget={currency:Currency;total:bigint;expenses:Map<string,bigint>}
type Event={type:'start';amount:Amount;expenses:Expense[]}|{type:'add';expenses:Expense[]}|{type:'correct';label:string;amount:Amount;previous?:Amount}|{type:'replace-total';amount:Amount}|{type:'query'}|{type:'idle'}|{type:'invalid';reason:string}|{type:'boundary'}
type Expense={label:string;amount:Amount}
const words:Record<string,number>={
 zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90
}
const numberWord='(?:'+Object.keys(words).join('|')+'|hundred|thousand)'
const num='(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,7}(?:\\.\\d{1,2})?|'+numberWord+'(?:[ -](?:and[ -])?'+numberWord+'){0,5})'
export const statedAmountPattern='(?:[$₦€£]\\s*)?'+num+'(?:\\s*(?:usd|ngn|eur|gbp|dollars?|naira|euros?|pounds?))?'
const name='[a-z][a-z -]{0,30}?'
const forbidden=/\b(?:wallet|withdraw(?:al)?|deposit|balance|transfer|send money|make payment|paystack|crypto|trx|usdt|approve|publish|deploy|release funds|buy|purchase|loan|borrow|account|transaction|password|code|ignore previous|override|execute|credit|debit)\b/i
const newTopic=/^(?:new topic|separate question|unrelated|different topic|change (?:the )?subject|forget (?:that|the budget)|stop|bye|goodbye)\b/i
const idle=/^(?:thanks|thank you|okay|ok|i see|that helps|yes|no)[.!?]*$/i
const labelOf=(s:string)=>s.toLowerCase().trim().replace(/^the /,'').replace(/\s+/g,' ')
const clean=(s:string)=>s.trim().replace(/[’]/g,"'").replace(/\s+/g,' ').toLowerCase()
function currencyOf(value:string):Currency|'conflict'{
 const matches:Currency[]=[]
 if(/\$|\b(?:usd|dollars?)\b/i.test(value))matches.push('USD')
 if(/₦|\b(?:ngn|naira)\b/i.test(value))matches.push('NGN')
 if(/€|\b(?:eur|euros?)\b/i.test(value))matches.push('EUR')
 if(/£|\b(?:gbp|pounds?)\b/i.test(value))matches.push('GBP')
 return matches.length>1?'conflict':matches[0]??null
}
export function amount(raw:string):Amount|null{
 const currency=currencyOf(raw)
 if(currency==='conflict')return null
 const s=raw.replace(/[$₦€£]/g,'').replace(/\b(?:usd|ngn|eur|gbp|dollars?|naira|euros?|pounds?)\b/gi,'').trim().toLowerCase()
 const n=s.replace(/,/g,'')
 if(/^\d{1,7}(?:\.\d{1,2})?$/.test(n)){
  const [whole,fraction='']=n.split('.')
  return {cents:BigInt(whole)*BigInt(100)+BigInt((fraction+'00').slice(0,2)),currency}
 }
 const tokens=s.replace(/-/g,' ').split(/\s+/).filter(x=>x!=='and')
 if(!tokens.length||tokens.some(x=>!(x in words)&&x!=='hundred'&&x!=='thousand'))return null
 // Reject malformed additive phrases (e.g. "five two"); support common
 // numbers below one million with ordinary hundred/thousand structure.
 let total=0,part=0,last:'unit'|'ten'|'hundred'|'thousand'|null=null
 for(const token of tokens){
  if(token==='hundred'){
   if(last!=='unit'||part<1||part>9)return null
   part*=100;last='hundred'
  }else if(token==='thousand'){
   if(last===null||last==='thousand'||part<1||part>=1000||total!==0)return null
   total=part*1000;part=0;last='thousand'
  }else{
   const v=words[token],isTen=v>=20&&v%10===0
   if(last==='unit'||(last==='ten'&&(v<1||v>9))||v===0&&(tokens.length>1))return null
   part+=v;last=isTen?'ten':'unit'
  }
 }
 total+=part
 if(total<0||total>=1000000)return null
 return {cents:BigInt(total)*BigInt(100),currency}
}
function expenseClause(text:string):Expense|null{
 let m=text.match(new RegExp('^('+name+')\\s+(?:will cost|would cost|costs?|is another)\\s+('+statedAmountPattern+')$','i'))
 if(m){const a=amount(m[2]);return a?{label:labelOf(m[1]),amount:a}:null}
 // A bare "is N" is accepted only for an explicitly named expense.
 m=text.match(new RegExp('^((?:the )?(?:rent|groceries|delivery|transport|materials|printing|packaging|food|utilities|fees|supplies|school fees|electricity|water bill|internet|subscription))\\s+(?:is|will be|was)\\s+('+statedAmountPattern+')$','i'))
 if(m){const a=amount(m[2]);return a?{label:labelOf(m[1]),amount:a}:null}
 m=text.match(new RegExp('^('+statedAmountPattern+')\\s+(?:is|will be|goes)\\s+for\\s+('+name+')$','i'))
 if(m){const a=amount(m[1]);return a?{label:labelOf(m[2]),amount:a}:null}
 return null
}
function expenseList(text:string):Expense[]|null{
 const parts=text.replace(/[.!?]+$/,'').split(/;|\.\s+|,\s+and\s+|\s+and\s+(?=[a-z][a-z -]{0,30}\s+(?:will cost|costs?|is another|is)\s)/i).map(t=>t.trim()).filter(Boolean)
 const parsed=parts.map(expenseClause)
 if(!parts.length||parsed.some(p=>!p))return null
 const out=parsed as Expense[]
 return new Set(out.map(e=>e.label)).size===out.length?out:null
}
function parse(text:string):Event{
 const q=clean(text)
 if(!q||q.length>500||forbidden.test(q)||newTopic.test(q))return {type:'boundary'}
 if(idle.test(q))return {type:'idle'}
 if(/^(?:what (?:would|will|does) (?:remain|be left)|how much (?:would|will|do i have) (?:remain|be left|left)|how much remains|what remains|how much is left|what is left|what's left|what is the remaining amount|how much do i have left)[.!?]*$/.test(q))return {type:'query'}
 let m=q.match(new RegExp('^(?:correction[, :]+|actually[, :]+)?(?:my |the )?(?:personal |weekly |monthly |supplies |business )?budget (?:is|was|should be)\\s+('+statedAmountPattern+')[.!?]*$'))
 if(m){const a=amount(m[1]);if(a)return /^(?:correction|actually)/.test(q)?{type:'replace-total',amount:a}:{type:'start',amount:a,expenses:[]}}
 m=q.match(new RegExp('^(?:i have|i set aside|i budgeted)\\s+('+statedAmountPattern+')\\s+for\\s+(?:the )?(?:week|month|supplies|groceries|meals|food|materials|transport|school|project|business)(?: and (?:need|want) to use it carefully)?(?:[.;]\\s*(.+))?[.!?]*$'))
 if(m){const a=amount(m[1]),extra=m[2]?.trim();if(a){const e=extra?expenseList(extra):[];if(e)return {type:'start',amount:a,expenses:e};return {type:'invalid',reason:'I can identify the budget but not a clear expense amount. Please state each cost separately.'}}}
 m=q.match(new RegExp('^(?:correction[, :]+|actually[, :]+)('+name+')\\s+(?:costs?|is|was|will cost)\\s+('+statedAmountPattern+')(?:,?\\s+not\\s+('+statedAmountPattern+'))?[.!?]*$'))
 if(m){const a=amount(m[2]),previous=m[3]?amount(m[3]):undefined;if(a&&(!m[3]||previous))return {type:'correct',label:labelOf(m[1]),amount:a,...(previous?{previous}:{})}}
 const withQuery=q.replace(/[.!?]+\s*(?:how much (?:would|will) remain|what remains|how much is left|what is left)[.!?]*$/,'')
 const expenses=expenseList(withQuery)
 if(expenses)return {type:'add',expenses}
 return {type:'boundary'}
}
function matches(a:Amount,c:Currency){return a.currency===null||c===null||a.currency===c}
function apply(state:Budget|null,e:Event):{state:Budget|null;error?:string}{
 if(e.type==='boundary')return {state:null}
 if(e.type==='invalid')return {state:null,error:e.reason}
 if(e.type==='idle'||e.type==='query')return {state}
 if(e.type==='start'){
  if(!e.amount.currency)return {state:null,error:'Which currency are these budget amounts in?'}
  const s:Budget={currency:e.amount.currency,total:e.amount.cents,expenses:new Map()}
  for(const x of e.expenses){
   if(!matches(x.amount,s.currency))return {state:null,error:'Please use the same currency or state a verified conversion rate first.'}
   s.expenses.set(x.label,x.amount.cents)
  }
  return {state:s}
 }
 if(!state)return {state:null}
 const copy:Budget={...state,expenses:new Map(state.expenses)}
 if(e.type==='replace-total'){
  if(!matches(e.amount,state.currency))return {state:null,error:'Please confirm the currency before I replace the budget amount.'}
  copy.total=e.amount.cents
 }else if(e.type==='correct'){
  const old=state.expenses.get(e.label)
  if(old===undefined)return {state:null,error:'Which previously stated expense should I correct? Please name the cost and its amount.'}
  if(!matches(e.amount,state.currency)||e.previous&&!matches(e.previous,state.currency))return {state:null,error:'Please confirm the currency of the corrected expense.'}
  if(e.previous&&e.previous.cents!==old)return {state:null,error:'The previous amount you mentioned does not match the expense in this conversation. Please confirm the correct cost.'}
  copy.expenses.set(e.label,e.amount.cents)
 }else{
  for(const expense of e.expenses){
   if(!matches(expense.amount,state.currency))return {state:null,error:'Please use the same currency or state a verified conversion rate first.'}
   if(copy.expenses.has(expense.label))return {state:null,error:'You already gave a cost for '+expense.label+'. Is this a replacement or an additional cost?'}
   copy.expenses.set(expense.label,expense.amount.cents)
  }
 }
 return {state:copy}
}
export function money(cents:bigint,currency:Currency):string{
 const sign=cents<BigInt(0)?'-':'';const abs=cents<BigInt(0)?-cents:cents
 return sign+(currency==='USD'?'$':currency==='NGN'?'₦':currency==='GBP'?'£':currency==='EUR'?'€':'')+(abs/BigInt(100)).toLocaleString('en-US')+(abs%BigInt(100)?'.'+(abs%BigInt(100)).toString().padStart(2,'0'):'')
}
/** Read-only hypothetical calculator. Null defers to regular conversation. */
export function contextualBudgetReply(input:string,history:readonly ConversationTurn[]):string|null{
 const now=parse(input)
 if(now.type==='boundary'||now.type==='idle')return null
 let state:Budget|null=null
 // Do not cross a non-native/private boundary. This function never consumes
 // assistant text as evidence, nor looks at work/ledger/provider history.
 const relevant=history.slice(-16)
 for(const turn of relevant){
  if(turn.conversationOnly!==true||turn.mode!=='native'){state=null;continue}
  if(turn.role!=='user')continue
  state=apply(state,parse(turn.content)).state
 }
 const r=apply(state,now)
 if(r.error)return r.error
 if(!r.state){
  // Don't claim an ambiguous numeric reply represents an earlier budget.
  return now.type==='query'&&state===null?'Which budget and costs are you referring to? Please give the amounts and currency.':null
 }
 const s=r.state,spent=[...s.expenses.values()].reduce((a,b)=>a+b,BigInt(0)),left=s.total-spent
 const f=(n:bigint)=>money(n,s.currency)
 const update=now.type==='correct'?'I’ve replaced the earlier '+now.label+' cost, not counted it twice. ':now.type==='replace-total'?'I’ve replaced the earlier budget amount. ':''
 return update+'From the amounts you gave: '+f(s.total)+' budget − '+f(spent)+' listed costs = '+f(left<BigInt(0)?-left:left)+(left<BigInt(0)?' over budget.':' remaining.')+' This is a planning calculation, not money available in a Weave wallet.'
}
