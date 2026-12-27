import type {EchoWorkReceipt} from '@/lib/echo-work-receipt'
import {PHONE_SETUP_ROUTE,phoneFlameStep} from '@/lib/weave-phone-setup'
import {getWeaveSearchDirectory,isWeaveSearchRole,searchWeaveActions} from '@/lib/weave-action-search'

export type FlameDirection={title:string;href:string;detail:string;requirements:string}
export type FlameMovement={kind:'navigation'|'inspection'|'execution';state:'ready'|'verified'|'blocked';summary:string;directions:FlameDirection[];navigate?:string;receipt?:EchoWorkReceipt;creativeImage?:{assetId:string};guidanceSources?:{id:string;title:string}[]}
const normalize=(v:string)=>v.trim().toLowerCase().replace(/[.!?]+$/,'')
export function flameOperationIntent(message:string){
 const q=normalize(message).replace(/^(?:flame[, ]+)?(?:please\s+|could you\s+|can you\s+|would you\s+|i want you to\s+|i need you to\s+)*/,'').replace(/\s+please$/,'').trim()
 // A question opens an inspection, never a mutation. Actual draft fields
 // preserve the owner's original case and must be explicitly supplied.
 const draftCommand=/^(?:echo[, ]+)?(?:please\s+)?save (?:my |a )?(?:private )?website draft(?:\s*:\s*([\s\S]+))?$/i.exec(message.trim())
 if(draftCommand){
  const fields=(draftCommand[1]||'').split('|').map(v=>v.trim())
  const [name,headline,description,theme]=fields
  const valid=fields.length===4&&name.length>=2&&name.length<=100&&headline.length>0&&headline.length<=180&&description.length>0&&description.length<=1800&&['studio','commerce','portfolio','platform'].includes(theme.toLowerCase())&&!fields.some(v=>/[\x00-\x1f\x7f]/.test(v))
  return {kind:'save_website_draft',draft:valid?{name,headline,description,theme:theme.toLowerCase(),features:[],ctaLabel:'',ctaUrl:''}:null} as const
 }
 const websiteQuestion=q.replace(/^echo[, ]+/,'')
 if(/^(?:(?:help(?: me)?|guide me(?: through)?|how (?:do|can|should) i) (?:to )?(?:set up|setup|create|build|start|host|publish) (?:my own |my |a |the )?(?:website|web site|business website|platform)|(?:website|hosting) setup|help me with (?:my )?(?:website hosting|website setup)|i want to (?:host|build|start|create) (?:my own |my |a )?(?:website|business website|platform))$/.test(websiteQuestion))
  return {kind:'website_setup'} as const

 // Natural questions remain bounded inspections; time-specific/individual
 // order questions use a separate verified evidence adapter.
 const readQuestion=q.replace(/^echo[, ]+/,'').replace(/^(?:please\s+|could you\s+|can you\s+|would you\s+)*/,'')
 if(/^(?:help me (?:to )?(?:build|create|start|host) (?:a|my own|my) (?:business )?website(?: for my customers)?|how (?:do|can) i (?:make|create|build) (?:a|my) (?:business )?website|i want to create a platform where (?:my customers|people) can register)$/.test(readQuestion))
  return {kind:'website_setup'} as const
 if(/^(?:(?:see|check|tell me) (?:whether|if) my website is (?:live|published)|is my website live|has my website been published|what is my website(?: hosting)? status)$/.test(readQuestion))
  return {kind:'check_website_hosting'} as const
 const orderDay=/^(?:what orders have my customers placed|how many (?:customer door|customer) orders (?:were placed|are recorded)|(?:show|check|list) (?:my )?(?:customer door|customer) orders) (?:on )?(today|yesterday|\d{4}-\d{2}-\d{2})$/.exec(readQuestion)
 if(orderDay)return {kind:'check_customer_orders_day',day:orderDay[1]} as const
 if(/^(?:which|what) parts (?:are installed|have been installed) in my (?:business system|systems?|file folder)$/.test(readQuestion)||/^(?:show|check|list) (?:my )?installed (?:build )?parts$/.test(readQuestion))
  return {kind:'check_installed_parts'} as const
 if(/^(?:how many (?:customer door|customer) orders (?:are recorded|do i have)|what is my customer door status|what is the status of my customer door)$/.test(readQuestion))
  return {kind:'check_customer_door'} as const
 if(/^(?:which (?:modules|systems) are connected|how many (?:system|module) connections are active|what are my system connections)$/.test(readQuestion))
  return {kind:'check_module_connections'} as const
 if(/^(?:(?:tell me|check|see) (?:if|whether) i (?:already )?(?:collected|claimed) my (?:daily )?free prospect|have i (?:already )?(?:collected|claimed) my (?:daily )?free prospect)$/.test(readQuestion))
  return {kind:'check_daily_prospect'} as const

 if(phoneFlameStep(q)==='prepare'&&/\b(?:phone|setup)\b/.test(q))return {kind:'navigate',query:PHONE_SETUP_ROUTE,auto:true} as const
 // Imperative, bounded grammar. Questions about how to perform a task
 // must not be treated as authorization to execute it.
 if(/^(?:claim|get|collect) (?:me )?(?:my |today's |the |a )?(?:daily )?free prospect(?: for me| for today| today)?$/.test(q))return {kind:'claim_daily_prospect'} as const
 if(/^(?:check|show|review|inspect|tell me) (?:me )?(?:my |today's |the )?(?:daily |free |daily free )?prospect(?: status| claim| for today| today)?$/.test(q)||/^(?:have i|did i) claim(?:ed)? (?:my |the )?(?:daily )?free prospect(?: today)?$/.test(q))return {kind:'check_daily_prospect'} as const
 if(/^(?:check|show|review|inspect|tell me about) (?:me )?(?:my )?(?:distribution|stock|outlet)(?: status| records)?$/.test(q))return {kind:'check_distribution'} as const
 // Narrow inspections use the existing owner-authenticated File Folder endpoint.
 if(/^(?:check|show|review|inspect) (?:me )?(?:my )?(?:website(?: hosting)?|hosting|member portal|member registration)(?: status| records)?$/.test(q)||/^is my (?:website published|member portal open)$/.test(q))return {kind:'check_website_hosting'} as const
 if(/^(?:check|show|review|inspect) (?:me )?(?:my )?customer door(?: status| offers| orders| records)?$/.test(q))return {kind:'check_customer_door'} as const
 if(/^(?:check|show|review|inspect) (?:me )?(?:my )?(?:system|module) connections(?: status| records)?$/.test(q))return {kind:'check_module_connections'} as const
 if(/^(?:check|show|review|inspect) (?:me )?(?:my )?(?:system work queues|work queues|system capabilities|runtime inbox)(?: status| records)?$/.test(q))return {kind:'check_system_work'} as const
 if(/^(?:check|show|review|inspect|tell me about) (?:me )?(?:my )?(?:file folder|builds?|construction)(?: status| records| progress)?$/.test(q)||/^how (?:is my file folder|are my builds) (?:doing|progressing)$/.test(q))return {kind:'check_file_folder'} as const
 if(/^(?:check|show|review|inspect) (?:me )?(?:the |our |company )?(?:release|deployment|production|system continuity)(?: status| evidence| health)?$/.test(q))return {kind:'check_release'} as const
 const nav=q.match(/^(?:open|go to|take me to|navigate to|bring me to|find|show me where to find)\s+(.+)$/)
 if(nav)return {kind:'navigate',query:nav[1].slice(0,160),auto:!/^(?:find|show me where to find) /.test(q)} as const
 const guide=q.match(/^(?:how (?:do|can|should) i|where (?:do|can) i|i want to|i need to)\s+(.+)$/)
 if(guide)return {kind:'navigate',query:guide[1].slice(0,160),auto:false} as const
 return null
}
export function flameDirections(role:string,paths:string[]):FlameDirection[]{
 if(!isWeaveSearchRole(role))return []
 const entries=getWeaveSearchDirectory(role)
 return paths.flatMap(href=>{
  const item=entries.find(e=>e.href===href)
  return item?[{title:item.title,href:item.href,detail:item.nextStep,requirements:item.requirements}]:[]
 })
}
export function flameNavigate(role:string,query:string,auto:boolean):FlameMovement{
 if(!isWeaveSearchRole(role))return {kind:'navigation',state:'blocked',summary:'This account has no registered operational directory.',directions:[]}
 if(query===PHONE_SETUP_ROUTE&&role!=='admin')return {kind:'navigation',state:'blocked',summary:'Phone setup is available only to appointed Administrations.',directions:[]}
 const entries=getWeaveSearchDirectory(role)
 const q=normalize(query)
 const exact=entries.filter(e=>normalize(e.title)===q||e.href===q)
 const ranked=exact.length?exact:searchWeaveActions(role,query,4)
 const directions=ranked.map(e=>({title:e.title,href:e.href,detail:e.nextStep,requirements:e.requirements}))
 const navigate=auto&&exact.length===1?exact[0].href:undefined
 return {kind:'navigation',state:directions.length?'ready':'blocked',summary:directions.length?(navigate?'Opening the registered environment. Its own access gates remain active.':'Choose the matching registered environment. Flame will guide you from there.'):'No matching authorized environment was found.',directions,...(navigate?{navigate}:{})}
}

/** Resolve a conversational reference only to navigation, never to a mutation.
 * The last recorded assistant movement is server-owned and its destination must
 * still be present in the current role's directory. */
export function flameFollowupDirection(role:string,message:string,previous?:FlameMovement):string|null{
 const q=normalize(message)
 if(!/^(?:open it|open that|take me there|go there|open the first one|open the second one|open the third one)$/.test(q))return null
 if(!previous||previous.state==='blocked')return null
 const index=q.includes('second')?1:q.includes('third')?2:q.includes('first')?0:previous.directions.length===1?0:-1
 const href=previous.directions[index]?.href
 return href&&flameDirections(role,[href]).length===1?'open '+href:null
}
