import type {FlameMovement} from '@/lib/flame-environment'
import {REGIONAL_WORKSPACE_PATH,regionalAssignmentUrl} from '@/lib/regional-first-work'

const id=/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
const prompts:Record<string,{intro:string;step:string}>={
 returned:{intro:'A regional assignment was returned to you.',step:'Read the review note before resubmitting evidence.'},
 in_progress:{intro:'You have a regional assignment in progress.',step:'Open the assignment to continue or submit evidence.'},
 assigned:{intro:'You have a regional assignment ready to start.',step:'Read the instructions, then record when you begin.'},
 submitted:{intro:'A regional assignment is waiting for your review.',step:'Read the submitted evidence before making a decision.'},
}
export function echoRegionalNextWorkIntent(message:string){
 const input=message.trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
 return /^(?:(?:echo[,:]?|please) )*(?:what(?:'s| is) (?:my|the) (?:next )?regional (?:work|assignment|task)|(?:show|check|find|open) (?:me )?(?:my|the) (?:next )?regional (?:work|assignment|task)|what should i do next (?:for|in) my region|what regional work (?:do i have|needs review))$/i.test(input)
}
export function regionalNextWorkMovement(status:number,result:unknown):FlameMovement {
 if(status===401||status===403)return {kind:'inspection',state:'blocked',summary:'I couldn’t verify an active regional assignment or appointment for this account.',directions:[]}
 if(status!==200||!result||typeof result!=='object'||!('mode' in result)||!('next' in result)||!['manager','member'].includes(String(result.mode)))
  return {kind:'inspection',state:'blocked',summary:'Regional work records are temporarily unavailable. I can’t tell what is next yet.',directions:[]}
 if(result.next===null)return {
  kind:'inspection',state:'verified',
  summary:result.mode==='manager'?'There’s no recent regional work waiting for your review.':'There’s no recent regional assignment for you to start or continue.',
  directions:[{title:'Open Regional work',href:REGIONAL_WORKSPACE_PATH,detail:'Check your workspace for other work or check-ins.',requirements:''}],
 }
 const next=result.next as {id?:unknown;status?:unknown}
 const item=next&&typeof next.status==='string'&&Object.hasOwn(prompts,next.status)?prompts[next.status]:undefined
 if(!item||typeof next.id!=='string'||!id.test(next.id)||(result.mode==='manager')!==(next.status==='submitted'))
  return {kind:'inspection',state:'blocked',summary:'I couldn’t verify the next assignment. Please try again.',directions:[]}
 return {kind:'inspection',state:'verified',summary:item.intro,directions:[
  {title:next.status==='submitted'?'Open work for review':'Open my assignment',href:regionalAssignmentUrl(next.id),detail:item.step,requirements:''},
 ]}
}
