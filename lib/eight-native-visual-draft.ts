import {createHash} from 'node:crypto'
export const VISUAL_DRAFT_PATH='lib/weave-visual-profile.ts'
const TESTED_SOURCE_SHA256='c15ee2013f7f158602a992acac7e6487dab8d0354a97440ce9092b2e12f0152d'
const TESTED_BLOB_SHA1='d88eeea43e68509ec81eebc4c86c5025effe6076'
const before='  const n=Number(value)\n  return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback'
const after='  if(value===null)return fallback\n'+before
const digest=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex')
const blob=(value:string)=>createHash('sha1').update('blob '+Buffer.byteLength(value,'utf8')+'\0').update(value,'utf8').digest('hex')
export function isNativeVisualDraftRequest(message:unknown):boolean {
 return typeof message==='string'&&message.length<=160&&!/[\r\n;:"'\x60]/.test(message)&&/^(?:eight,?\s+)?(?:please\s+)?(?:prepare|draft|propose) (?:a |the )?visual null defaults (?:fix|repair|proposal)[.!?]*$/i.test(message.trim())
}
/** Single allowed presentation recipe, independently read server source only. Never execute fetched source. */
export function prepareNativeVisualDraft(source:{branch:string;revision:string;path:string;sha:string;content:string}){
 if(source.branch!=='main'||!/^[a-f0-9]{40}$/.test(source.revision)||source.path!==VISUAL_DRAFT_PATH||typeof source.content!=='string'||Buffer.byteLength(source.content,'utf8')>48*1024||source.sha!==TESTED_BLOB_SHA1||blob(source.content)!==source.sha||digest(source.content)!==TESTED_SOURCE_SHA256)
  throw Error('Current permitted source differs from the independently reproduced recipe. Use manual review; no draft generated.')
 if(source.content.split(before).length!==2)throw Error('Expected source fragment is not unique. Use manual review.')
 const proposedContent=source.content.replace(before,after)
 return {status:'draft' as const,path:VISUAL_DRAFT_PATH,branch:'main',revision:source.revision,beforeBlobSha:source.sha,beforeSha256:TESTED_SOURCE_SHA256,afterSha256:digest(proposedContent),title:'Preserve visual defaults for null numeric fields',explanation:'Null JSON values become zero (or the minimum), suppressing motion and material appearance. Treat only null as omitted; explicit numeric zero, valid ranges and existing defaults stay unchanged.',before,after,proposedContent,currentSourceMatched:true,testsVerifiedForCurrentRevision:false,reviewRequired:true,performed:'Prepared a read-only draft. No code was applied, executed, saved, merged or released.',remainingChecks:['Run visual normalization regression on current revision','Review material and motion presentation','Follow independent Code Workshop draft, review and release approvals if accepted']}
}
export type NativeVisualDraft=ReturnType<typeof prepareNativeVisualDraft>
