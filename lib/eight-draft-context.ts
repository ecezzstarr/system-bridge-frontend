import {echoWalletSecretMention} from '@/lib/echo-wallet-intent'

export const EIGHT_DRAFT_CONTEXT_LIMIT=8000
export type EightDraftApproval={command:string;context:string}

export function eightDraftInputs(command:string,rawContext:unknown):{turn:string;error?:never}|{error:string;turn?:never}{
 if(rawContext!==undefined&&(typeof rawContext!=='string'||rawContext.length>EIGHT_DRAFT_CONTEXT_LIMIT))
  return {error:'The selected draft excerpt must be 8,000 characters or fewer.'}
 const context=typeof rawContext==='string'?rawContext.trim():''
 if(echoWalletSecretMention(command)||echoWalletSecretMention(context))
  return {error:'Remove login, payment and secret details from the request and excerpt before sharing.'}
 return {turn:context?JSON.stringify({request:command,approvedReference:context}):command}
}
