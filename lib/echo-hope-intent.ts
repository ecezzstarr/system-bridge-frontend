export type HopeIntent =
  | {kind:'focus'; name:string}
  | {kind:'resume'|'due'|'done'}
  | {kind:'draft'; detail:string}
  | {kind:'followup'; note:string; date:string}
  | {kind:'clarify'; message:string}

/** Bounded native intents. A model never chooses a contact or issues a write. */
export function echoHopeIntent(raw:string):HopeIntent|null {
  const text=raw.trim().replace(/[’‘]/g,"'")
  const q=text.replace(/[.!?]+$/,'')
  const focus=/^(?:work on|focus on|switch to|continue with) (?:my prospect |prospect )?(.+)$/i.exec(q)
  if(focus)return focus[1].length<=120 ? {kind:'focus',name:focus[1].trim()} : {kind:'clarify',message:'Use the name shown in My Prospects.'}
  if(/^(?:resume (?:my )?(?:hope work|outreach|prospect)|(?:what|who) (?:were we|am i) working on|where did we leave off)$/i.test(q))return {kind:'resume'}
  if(/^(?:(?:show |check |list )?(?:my )?(?:due |hope )?follow[- ]?ups|who (?:needs|is due for) a follow[- ]?up)$/i.test(q))return {kind:'due'}
  if(/^(?:mark|close|complete) (?:this |my |the )?follow[- ]?up(?: done| complete)?$/i.test(q))return {kind:'done'}
  const follow=/^([\s\S]{1,650}?)\s*[,;.\n]?\s+(?:and )?(?:please )?(?:remind me|follow up|check back)(?: with (?:her|him|them))?(?: on)? (today|tomorrow|\d{4}-\d{2}-\d{2})$/i.exec(q)
  if(follow&&follow[1].trim())return {kind:'followup',note:follow[1].trim(),date:follow[2].toLowerCase()}
  const simple=/^(?:please )?(?:follow up|remind me to follow up|check back)(?: with (?:her|him|them))?(?: on)? (today|tomorrow|\d{4}-\d{2}-\d{2})$/i.exec(q)
  if(simple)return {kind:'followup',note:'',date:simple[1].toLowerCase()}
  if(/^(?:she|he|they|the prospect)(?:'s| is| are| said| asked| replied| wants?| need(?:s)?)\b/i.test(q)&&/\b(?:interested|follow[- ]?up|after|next week|replied)\b/i.test(q))return {kind:'clarify',message:'What date should I bring this prospect back? Say “She is interested; follow up on YYYY-MM-DD.” I have not saved a follow-up.'}
  const draft=/^(?:(?:please |can you )?(?:draft|write|prepare) (?:(?:my|a|the) )?first (?:outreach )?message|(?:help me |let's )start a conversation)(?:\s*[:;,]\s*([\s\S]{1,500}))?$/i.exec(q)
  if(draft)return {kind:'draft',detail:draft[1]?.trim()||''}
  const contextDraft=/^([\s\S]{1,500}?)[.!?]\s+(?:please )?help me start a conversation$/i.exec(q)
  if(contextDraft)return {kind:'draft',detail:contextDraft[1].trim()}
  return null
}

export function hopeFollowupDay(input:string,today:string,tomorrow:string):string|null {
  const day=input==='today'?today:input==='tomorrow'?tomorrow:input
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<today)return null
  const timestamp=Date.parse(day+'T00:00:00Z')
  if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,10)!==day)return null
  return day
}
