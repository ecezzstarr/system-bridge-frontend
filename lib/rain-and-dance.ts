import {echoWalletSecretMention,echoWalletTool} from './echo-wallet-intent'

export type PlanDraft = {purpose:string; people:string; circumstances:string; step:string}
export type PersonalPlan = PlanDraft & {
  id:string
  outcomes:{step:string; result:string}[]
}
export type PlanChange =
  | {action:'start'; draft:PlanDraft}
  | {action:'continue'|'finish'; id:string; result:string; step:string}
  | {action:'remove'; id:string}

export const planLimits = {purpose:400,people:200,circumstances:500,step:400,result:800}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function valid(value:unknown,field:keyof typeof planLimits,optional=false):value is string {
  return typeof value==='string' && value.length<=planLimits[field] && (optional||!!value.trim()) &&
    !value.includes('\0') && !echoWalletSecretMention(value) && !echoWalletTool(value)
}

// Only named, reviewed fields may leave the editor. No chat transcript, model
// output or caller-supplied owner is attached automatically.
export function planChange(input:unknown):PlanChange|null {
  if(!input||typeof input!=='object')return null
  const {action,id,draft,result,step}=input as Record<string,unknown>
  if(action==='start'&&draft&&typeof draft==='object'){
    const d=draft as Record<string,unknown>
    if(!valid(d.purpose,'purpose')||!valid(d.people,'people',true)||
      !valid(d.circumstances,'circumstances',true)||!valid(d.step,'step'))return null
    return {action,draft:{purpose:d.purpose.trim(),people:d.people.trim(),circumstances:d.circumstances.trim(),step:d.step.trim()}}
  }
  if(typeof id!=='string'||!uuid.test(id))return null
  if(action==='remove')return {action,id}
  if((action==='continue'||action==='finish')&&valid(result,'result')&&
    valid(step,'step',action==='finish')&&(action!=='finish'||step==='')){
    return {action,id,result:result.trim(),step:step.trim()}
  }
  return null
}

// Start with the person's own words. The suggestion is editable and is never
// executed. A recollection alone is not evidence that a reunion is wanted.
export function draftFromTopic(topic:string):PlanDraft {
  const purpose=topic.trim().replace(/\s+/g,' ')
  const gathering=/\b(?:get together|bring .{1,60} together|meet up|gathering|reunion|reconnect|family (?:meal|dinner|lunch))\b/i.test(purpose)
  const learning=/\b(?:learn(?:ing)? (?:to |how to )?|practi[cs](?:e|ing) |study(?:ing)? )\w/i.test(purpose)
  return {
    purpose:purpose.length<=planLimits.purpose?purpose:'',
    people:'',
    circumstances:'',
    step:gathering?'Ask who would like to join and what time and place would work for them.':
      learning?'Try one short exercise and note which part I want to practise again.':'',
  }
}
