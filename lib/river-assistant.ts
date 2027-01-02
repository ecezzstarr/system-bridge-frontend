'use server'

// River's native company/ordinary guidance. No external model or third-party
// pretrained fallback; no account record or private context is inferred.
import {riverNativeReply} from '@/lib/river-native-dialogue'
import {flameOrdinaryReply,personalFlameListeningReply} from '@/lib/personal-flame'

export interface RiverMessage {role:'user'|'assistant';content:string}
export interface RiverContext {
 systemName?:string;systemArea?:string;userId?:string;userName?:string;userRole?:string;outreachPurpose?:string;personalFlame?:boolean
}
export async function chatWithRiver(messages:RiverMessage[],userContext?:RiverContext):Promise<string>{
 const latest=messages.at(-1)
 if(!latest||latest.role!=='user'||typeof latest.content!=='string'||!latest.content.trim())return 'I’m River. What would you like to understand?'
 const message=latest.content.slice(0,12000)
 if(userContext?.personalFlame)return personalFlameListeningReply(message,[]).text
 const known=flameOrdinaryReply(message,'River')??riverNativeReply(message,messages.slice(-13,-1))
 if(known)return known
 return 'I’m River. I can explain known Weave guidance and everyday topics, but broader generation is not commissioned yet. Tell me which part you want to understand, or ask for a person. No action was performed.'
}
export async function askRiver(question:string,context?:RiverContext):Promise<string>{return chatWithRiver([{role:'user',content:question}],context)}
export async function getPageHelp(page:string,context?:Omit<RiverContext,'systemArea'>):Promise<string>{
 const area=String(page).toLowerCase()
 if(area==='wallet')return 'The wallet shows recorded internal balances and transaction history. Use its protected forms for deposit, withdrawal and prepaid Flame usage; I cannot verify payments in this conversation.'
 if(area==='marketplace')return 'The marketplace shows published available opportunities. Review the original terms, permissions and verified records before taking action.'
 if(area==='arena')return 'Arena hosts the experiences available to your account. Review the actual terms and participation requirements before choosing to join.'
 if(area==='lounge')return 'The Lounge is a place to access the interactions available to your account. You decide which to open.'
 return chatWithRiver([{role:'user',content:'What is Weave?'}],{...context,systemArea:page})
}
