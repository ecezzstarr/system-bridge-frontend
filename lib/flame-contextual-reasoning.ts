/** Native, deterministic user-stated arithmetic. No financial transaction,
 * external rate, account data, tool execution or inferred permissions. */
import {amount,money,statedAmountPattern as amt,type Amount,type Currency} from './flame-contextual-calculation'
type Turn={role:'user'|'assistant';content:string;mode:'native'|'model';conversationOnly?:boolean}
type Tally={currency:Currency;spent:bigint;refund:bigint;additional:bigint}
type Rate={micros:bigint;currency:Currency}
type Conversion={source:Amount;target:Currency|null;rate?:Rate}
const ratePattern='(?:(?:[$₦€£]\\s*)?\\d{1,7}(?:\\.\\d{1,6})(?:\\s*(?:usd|ngn|eur|gbp|dollars?|naira|euros?|pounds?))?|'+amt+')'
type State={kind:'tally';value:Tally}|{kind:'conversion';value:Conversion}|null
const normalize=(s:string)=>s.trim().toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ')
const stop=/^(?:new topic|separate question|different topic|change the subject|unrelated|forget that|stop|bye|goodbye)\b/i
const noActual=/\b(?:weave|wallet|account|deposit|withdraw(?:al)?|trx|usdt|crypto|forensics|admin(?:istrations)?|paystack|private key|password|approve|release funds|send money|verify payment|execute|transfer now|money transfer|make payment)\b/i
const harmless=/^(?:ok|okay|thanks|thank you|i see|that helps|yes|no)[.!?]*$/i
const carry=(a:Amount,c:Currency)=>a.currency===null||a.currency===c
const answerTally=(t:Tally)=>{
 const f=(n:bigint)=>money(n,t.currency)
 return 'From the amounts you gave: '+f(t.spent)+' spent − '+f(t.refund)+' returned'+(t.additional?' + '+f(t.additional)+' additional spending':'')+' = '+f(t.spent-t.refund+t.additional)+' net spending. This is a calculation of your stated amounts, not a verified transaction record.'
}
function target(s:string):Currency|null{
 if(/^(?:naira|ngn)$/.test(s))return 'NGN'
 if(/^(?:dollars?|usd)$/.test(s))return 'USD'
 if(/^(?:euros?|eur)$/.test(s))return 'EUR'
 if(/^(?:pounds?|gbp)$/.test(s))return 'GBP'
 return null
}
function formatNumber(n:bigint,c:Currency){return money(n,c)}
function rateAmount(raw:string):Rate|null{
 const decimal=raw.trim().match(/^([$₦€£])?\s*(\d{1,7})\.(\d{1,6})(?:\s*(usd|ngn|eur|gbp|dollars?|naira|euros?|pounds?))?$/i)
 if(!decimal){const a=amount(raw);return a?{micros:a.cents*BigInt(10000),currency:a.currency}:null}
 const symbol=decimal[1]==='$'?'USD':decimal[1]==='₦'?'NGN':decimal[1]==='€'?'EUR':decimal[1]==='£'?'GBP':null
 const named=target(decimal[4]??'');if(symbol&&named&&symbol!==named)return null
 const currency=symbol??named
 return {micros:BigInt(decimal[2])*BigInt(1000000)+BigInt(decimal[3].padEnd(6,'0')),currency}
}
function roundedCents(a:bigint,b:bigint){const product=a*b;return (product+BigInt(500000))/BigInt(1000000)}
function formatRate(rate:Rate){
 const symbol=rate.currency==='USD'?'$':rate.currency==='NGN'?'₦':rate.currency==='EUR'?'€':rate.currency==='GBP'?'£':''
 return symbol+(rate.micros/BigInt(1000000)).toLocaleString('en-US')+((rate.micros%BigInt(1000000))?'.'+(rate.micros%BigInt(1000000)).toString().padStart(6,'0').replace(/0+$/,''):'')
}
const snapshotConversion=(c:Conversion)=>{
 if(!c.rate)return 'I need a verified current rate, or an explicit rate you want me to use for a calculation. Tell me the target currency if it is not already specified. I cannot establish a live exchange rate from this conversation.'
 const to=c.target??c.rate.currency
 const f=(x:bigint)=>formatNumber(x,to)
 return 'At the rate you supplied ('+formatRate({...c.rate,currency:to})+' per '+(c.source.currency??'source currency unit')+'), '+money(c.source.cents,c.source.currency)+' × '+formatRate({...c.rate,currency:to})+' = '+f(roundedCents(c.source.cents,c.rate.micros))+(to?'':' target currency units')+'. This is an estimate from your stated rate, rounded to two decimal places if needed, not a verified live rate or transfer quote.'
}
function resolve(input:string,prior:State):{state:State;reply:string|null}{
 const q=normalize(input)
 if(!q||q.length>480||stop.test(q))return {state:null,reply:null}
 if(harmless.test(q))return {state:prior,reply:null}
 // Transfer quote followup is educational only; cannot be used to initiate a real transfer.
 if(prior?.kind==='conversion'&&prior.value.rate&&/^(?:can i (?:treat|use|count) (?:this|that|it) as the amount (?:the transfer|i) will (?:deliver|receive)|will (?:the transfer|i) (?:deliver|receive) (?:this|that|exactly that)(?: amount)?)[.!?]*$/.test(q)){
  return {state:prior,reply:'Not necessarily. This calculation uses the rate you provided. The actual provider may quote a different rate or fees. Review the verified quote before any payment or transfer; I have not submitted anything.'}
 }
 if(noActual.test(q))return {state:null,reply:null}
 let m=q.match(new RegExp('^i (?:paid|spent)\\s+('+amt+')\\s+(?:at (?:the |a )?(?:market|shop|store|supermarket)|for (?:groceries|a retail item|food))(?:,?\\s*(?:and|then)\\s*(?:received|got)\\s+('+amt+')\\s+back(?: because [a-z][a-z -]{2,100})?)?[.!?]*$'))
 if(m){
  const a=amount(m[1]),b=m[2]?amount(m[2]):{cents:BigInt(0),currency:null}
  if(!a?.currency||!b||!carry(b,a.currency))return {state:null,reply:'Please state the amount and a single currency for both the spending and the refund.'}
  if(b.cents>a.cents)return {state:null,reply:'The refund you stated exceeds the original spending. Please confirm both amounts before calculating a net expense.'}
  const value={currency:a.currency,spent:a.cents,refund:b.cents,additional:BigInt(0)}
  return {state:{kind:'tally',value},reply:answerTally(value)}
 }
 // Structured followup can only operate on an already stated retail scenario.
 if(prior?.kind==='tally'){
  const t=prior.value
  m=q.match(new RegExp('^i (?:wrote|recorded) down\\s+('+amt+')\\s+by mistake[.!?]*$'))
  if(m){const a=amount(m[1]);if(a&&carry(a,t.currency))return {state:prior,reply:'Use the net amount from the figures you gave, rather than the mistaken note. '+answerTally(t)}}
  m=q.match(new RegExp('^i (?:later|also) (?:bought|paid for) (?:another|a different|an additional) (?:item|product|thing) for\\s+('+amt+')[.!?]*$'))
  if(m){const a=amount(m[1]);if(a&&carry(a,t.currency)){const value={...t,additional:t.additional+a.cents};return {state:{kind:'tally',value},reply:answerTally(value)}}return {state:null,reply:'Please confirm the currency of the additional spending.'}}
  m=q.match(new RegExp('^(?:correction[, :]+|actually[, :]+)(?:the )?refund (?:was|is)\\s+('+amt+')(?:,?\\s+not\\s+('+amt+'))?[.!?]*$'))
  if(m){
   const a=amount(m[1]),old=m[2]?amount(m[2]):null
   if(!a||!carry(a,t.currency)||a.cents>t.spent||old&&(!carry(old,t.currency)||old.cents!==t.refund))return {state:null,reply:'Please confirm the original spending and the corrected refund in the same currency.'}
   const value={...t,refund:a.cents}
   return {state:{kind:'tally',value},reply:'I’ve replaced the earlier refund amount. '+answerTally(value)}
  }
  if(/^(?:what did i spend(?: altogether| in total)?|what is (?:the )?net spending|how much did i spend(?: altogether| in total)?|what is the total spending)[.!?]*$/.test(q))return {state:prior,reply:answerTally(t)}
 }
 // Explicit request for a conversion; never infer today's market rate.
 m=q.match(new RegExp('^(?:how much is|what is|convert)\\s+('+amt+')\\s+(?:in|to)\\s+(local currency|naira|ngn|usd|dollars?|eur|euros?|gbp|pounds?)(?:\\s+(?:today|now))?[.!?]*$'))
 if(m){
  const a=amount(m[1]),to=target(m[2])
  if(!a?.currency)return {state:null,reply:'Please specify the source currency and the amount.'}
  if(a.currency===to)return {state:null,reply:'Both amounts are in the same currency: '+money(a.cents,a.currency)+'. No currency conversion is needed.'}
  const value={source:a,target:to}
  return {state:{kind:'conversion',value},reply:snapshotConversion(value)}
 }
 if(prior?.kind==='conversion'){
  m=q.match(new RegExp('^(?:i only need a calculation at|use|calculate at|use a rate of|at)\\s+('+ratePattern+')\\s+per\\s+(?:one\\s+)?(dollars?|usd|naira|ngn|euros?|eur|pounds?|gbp)[.!?]*$'))
  if(m){
   const a=rateAmount(m[1]),from=target(m[2]),p=prior.value
   if(!a||a.micros===BigInt(0)||from!==p.source.currency||p.target&&a.currency&&p.target!==a.currency||a.currency&&a.currency===p.source.currency)return {state:null,reply:'Please confirm the rate direction and target currency. I will not assume an inverse or a different currency.'}
   const value={...p,rate:a}
   return {state:{kind:'conversion',value},reply:snapshotConversion(value)}
  }
  if(prior.value.rate&&/^(?:show (?:that|the) calculation again|what was the calculation|calculate it again)[.!?]*$/.test(q))return {state:prior,reply:snapshotConversion(prior.value)}
 }
 return {state:null,reply:null}
}
/** Histories must be already scoped to this user and conversation; only native
 * USER content is replayed. Public River may provide only its own user turns
 * with that scope. Never use previous assistant claims as facts. */
export function contextualStatedArithmeticReply(input:string,history:readonly Turn[]):string|null{
 let state:State=null
 for(const turn of history.slice(-16)){
  if(turn.mode!=='native'||turn.conversationOnly!==true){state=null;continue}
  if(turn.role==='user')state=resolve(turn.content,state).state
 }
 return resolve(input,state).reply
}
