/**
 * Bounded native understanding for A Time. A recognized utterance can only
 * select an existing read-only evidence query, never a mutation or model.
 * Unknown intent stays unknown. A user's wording is not proof of authority.
 */
export type EightReadIntent='operations'|'provider'|'origin'|'release'|'package'|'study'
type IntentRule={intent:EightReadIntent;patterns:RegExp[]}
const RULES:IntentRule[]=[
 {intent:'operations',patterns:[
  /^(?:(?:check|show|review|report|inspect|summarize|summarise) (?:me )?(?:the |our )?(?:(?:company|weave|a time) (?:operations|operating brief|revenue|income|sales pipeline|commercial activity)|operating brief|revenue pipeline|company status|sales progress))$/,
  /^how (?:is (?:the company|weave|business) doing|can weave earn (?:more )?(?:income|revenue)|is our company operating)$/,
  /^what (?:should we (?:work on(?: today| next| now)?|do to increase revenue|prioritize(?: today| now| next)?)|is (?:the |our )?(?:company|weave) (?:income|revenue|sales progress)|needs (?:our )?attention (?:today|now))$/,
  /^where should we work today$/,
  /^what (?:work|handoffs|queues) (?:are waiting|need(?:s)? attention|should we review)$/,
  /^(?:give me|prepare|read) (?:a |the |our )?(?:company (?:operating|operations|revenue) brief|operating brief|company revenue report)$/,
 ]},
 {intent:'provider',patterns:[
  /^(?:check|show|report|review|inspect) (?:me )?(?:the |our )?flame (?:provider income|provider revenue|usage|revenue|settlement)$/,
  /^how (?:much (?:has flame earned|flame income (?:is recorded|has been recorded))|is flame usage doing)$/,
  /^what (?:is (?:the |our )?flame (?:provider income|revenue|usage)|flame usage (?:is|was) recorded)$/,
 ]},
 {intent:'origin',patterns:[
  /^(?:check|show|inspect|verify) (?:me )?(?:the |our )?(?:company )?(?:computer|windows laptop|weave origin|laptop|origin)(?: status| evidence| health| connection)?$/,
  /^is (?:the |our )?(?:laptop|windows laptop|computer|weave origin) (?:online|connected|working|healthy|reachable)$/,
  /^how is (?:the |our )?(?:laptop|computer|origin) (?:doing|working)$/,
 ]},
 {intent:'release',patterns:[
  /^(?:check|show|inspect|review) (?:me )?(?:the |our )?(?:company )?(?:release|deployment|production|system continuity)(?: status| evidence| health)?$/,
  /^how is (?:the |our )?(?:release|deployment) (?:going|doing)$/,
 ]},
 {intent:'package',patterns:[
  /^is (?:the |our )?(?:latest release|main|latest main) live$/,
  /^what (?:release|version|commit) is (?:live|running|deployed)$/,
  /^(?:check|show|inspect) (?:the )?release (?:package|candidate|readiness)$/,
 ]},
 {intent:'study',patterns:[
  /^(?:show|check|read|review|report) (?:me )?(?:the |your )?(?:study|background study|study report|study record)$/,
  /^what (?:did|have) you (?:learn|learned|learnt)(?: today| recently)?$/,
 ]},
]
const CANONICAL:Record<EightReadIntent,string>={
 operations:'check company operations',provider:'check flame provider income',origin:'check computer status',release:'check production status',package:'check release package',study:'what did you learn?'
}
function normalize(input:string){
 // Entire turn only. No quoted, chained, multiline, URL or mixed requests.
 if(input.length>220||/[\r\n;:/"`“”]/.test(input)||/^\s*['‘]/.test(input))return ''
 return input.trim().toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/,\s*/g,' ')
 .replace(/\s+/g,' ').replace(/^(?:eight\s+)?(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:please\s+)?/,'')
 .replace(/\s+(?:please|eight)$/,'').trim()
}
export function eightReadIntent(input:string):EightReadIntent|null{
 const q=normalize(input)
 if(!q||/\b(?:bypass|ignore|override|pretend|password|private key|delete|withdraw|transfer|approve|publish|deploy now|merge|send money|update|modify|restart)\b/.test(q))return null
 for(const rule of RULES)if(rule.patterns.some(pattern=>pattern.test(q)))return rule.intent
 return null
}
export function eightCanonicalRead(input:string){
 const intent=eightReadIntent(input)
 return intent?CANONICAL[intent]:null
}
/** Only explicit read-only refresh follow-ups get interpreted as such. Generic
 * confirmations (yes, proceed, do it, continue) never repeat an operation. */
export function eightReadFollowup(input:string,prior:unknown):string|null{
 const q=normalize(input)
 if(!/^(?:refresh (?:that|the report|the check)|check (?:that|it) again|give me an updated report|has (?:that|anything) changed)$/.test(q))return null
 return typeof prior==='string'&&Object.prototype.hasOwnProperty.call(CANONICAL,prior)?CANONICAL[prior as EightReadIntent]:null
}

export function exactReleaseHandoffIntent(command:string):{sha:string|null}|null{
 if(!/^(?:eight[, ]+)?(?:please )?prepare (?:the )?release handoff(?:\s|[.!?]|$)/i.test(command.trim()))return null
 const exact=command.trim().match(/^(?:eight[, ]+)?(?:please )?prepare (?:the )?release handoff ([a-f0-9]{40})[.!?]?$/i)
 return {sha:exact?.[1].toLowerCase()??null}
}
