/** Preparing an image never implies consent to send anything or spend usage. */
export function echoImageBrief(message:string):string|null {
 const value=message.trim()
 const match=value.match(/^(?:(?:echo|flame)[,:]\s*)?(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:generate|create|make|draw)\s+(?:(?:me|us)\s+)?(?:an?\s+)?(?:image|picture|illustration)(?:(?:\s+(?:of|showing|for)\s+|\s*:\s*)([\s\S]*))?[.?!]?$/i)
 return match?(match[1]??'').trim():null
}

export function validEchoImageBrief(value:unknown):value is string {
 return typeof value==='string'&&value.trim().length>=5&&value.trim().length<=4000&&
  !/(?:-----BEGIN|\bBearer\s+\S+|\b(?:password|api[_ -]?key|secret|token)\s*[:=])/i.test(value)
}
