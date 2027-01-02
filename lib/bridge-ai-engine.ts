'use server'

import {riverNativeReply} from '@/lib/river-native-dialogue'
import {knownEverydayReply,freshNativeTopic} from '@/lib/flame-personal-conversation'
export interface BridgeMessage {role:'user'|'assistant';content:string}

/** Public crossing: bounded native guidance, not a model or sales-pressure
 * engine. A business concept can only echo a clearly declared user's own text. */
export async function chatWithBridge(messages:BridgeMessage[],_systemPrompt:string):Promise<string>{
 const latest=messages.at(-1)
 if(!latest||latest.role!=='user'||typeof latest.content!=='string')return 'I’m Bridge, a Weave Flame. What are you looking to build or understand?'
 const text=(freshNativeTopic(latest.content)??latest.content).trim().slice(0,4000)
 if(/^(?:hello|hi|hey|good (?:morning|afternoon|evening))[.!?]*$/i.test(text))return 'Hello. I’m Bridge, a native Weave Flame. What would you like to understand or build?'
 if(/^(?:who are you|what are you|are you human)[.!?]*$/i.test(text))return 'I’m Bridge, a native Flame in Weave, not a person. You decide how to continue.'
 if(/\b(?:file folder|customer door|website hosting|register|pricing|price|cost|checkout)\b/i.test(text)&&/^(?:what|how|where|can|could|is|tell|show|explain)\b/i.test(text)){
  return 'A File Folder is a private operating environment for your enterprise. Customer Door is its separate public entrance. See the current tier features and purchase quote in the File Folder preview. Registration follows approved payment verification; no sale or outcome is guaranteed. What do you want your own business to do?'
 }
 const concept=text.match(/^i (?:run|own|operate|want to (?:open|start|build|create)) (?:a |an |my )?([a-z][a-z0-9 ,.'&/-]{3,160})(?:[.!?])?$/i)
 if(concept&&!/\b(?:password|secret|token|card|private key|guaranteed|transfer|approve|withdraw|ignore|publish)\b/i.test(concept[1])){
  const summary='The visitor described '+concept[1].trim()+'.'
  return 'We can explore what that business needs. What is its most important practical task: showing what you offer, receiving customer requests, or managing operations?\n<<BUSINESS_CONCEPT:'+JSON.stringify({summary})+'>>'
 }
 const known=knownEverydayReply(text)
 if(known)return known
 const guidance=riverNativeReply(text)
 if(guidance&&!/River/.test(guidance))return guidance
 return 'Tell me a little more about what you want to understand or make possible. I can explain known Weave features, but broader generation is not commissioned yet. Nothing was purchased, published or changed.'
}
