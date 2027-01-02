/** Read-only catalogue of independent protected-source engineering proofs.
 * Not an authorization to retrieve protected files, edit, execute or release.
 * Lab evidence is pinned and historical; never imply it describes current main.
 */
export type NativeRecipeReviewId='readiness-four-cjs'|'readiness-four-powershell'|'next-get-required-request'|'next-internal-helper'
const REVISION='f260c79a50bd14c56f1258ef43a8c91c938986bc'
const PROOF_SHA256='e1e6ed1fe154000b353d71623c4b765f40a78e7802a145317b318e42fc343f7b'
const recipes:Record<NativeRecipeReviewId,{title:string;command:string;path:string;proposal:string;observedProof:string;remainingChecks:string[]}>= {
 'readiness-four-cjs':{title:'Four-check Node readiness',command:'Prepare a four-check CJS readiness fix',path:'selfhost/weave-recovery-status.cjs',proposal:'Require the independent File Folder readiness boolean with the existing three; never infer health from missing or mismatched evidence.',observedProof:'Historical fixture: generated bounded Node candidate exercised explicit true/false, missing fields, inconsistent status, timeout, tunnel and malformed receipt cases.',remainingChecks:['Re-read current source and health contract through independent engineering review','Re-run exhaustive synthetic local/public readiness fixtures','Review exact changed source and preserve all host/release gates']},
 'readiness-four-powershell':{title:'Four-check Windows readiness',command:'Prepare a four-check Windows readiness fix',path:'selfhost/windows-network-continuity.ps1',proposal:'Require all four strict readiness booleans without modifying the owner-approved task, retry or power rules.',observedProof:'Historical recipe fixture produced a bounded draft. This laboratory did not certify the generated PowerShell runtime.',remainingChecks:['Re-read current independent protected source','Run PowerShell parser, false/missing/non-boolean fixtures','Verify no change to host task authority, power guard or cooldown']},
 'next-get-required-request':{title:'Next GET signature',command:'Prepare a Next GET request contract fix',path:'app/api/bridge/file-folder/route.ts',proposal:'Align a specific request annotation with the generated framework contract without changing request handling.',observedProof:'Historical generated fixture emitted byte-identical JavaScript before and after the annotation change.',remainingChecks:['Confirm current generated route diagnostic and exact source','Run generated route type validation and JavaScript comparison','Re-run anonymous and authenticated referral metadata fixtures']},
 'next-internal-helper':{title:'Next internal helper export',command:'Prepare a Next internal helper export fix',path:'app/api/image-workshop/business/route.ts',proposal:'Consider removing an unsupported route export only when independent source scanning proves no external importer.',observedProof:'Historical recipe fixture produced a bounded draft, but the generated helper change was not integration-certified.',remainingChecks:['Confirm current generated diagnostic and exact source','Verify zero external callers across current checked repository','Run generated route types and synthetic branding/checkout regressions']},
}
export function recognizeNativeRecipeReview(message:unknown):NativeRecipeReviewId|null {
 if(typeof message!=='string'||message.length>160||/[\r\n;:"'\x60]|(?:\b(?:deploy|merge|publish|restart|execute|delete|approve|withdraw|transfer|force|bypass|ignore)\b)/i.test(message))return null
 const q=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^eight,?\s+/,'').replace(/^please\s+/,'').replace(/\s+/g,' ')
 if(/^(?:prepare|draft|propose) (?:a |the )?(?:four-check|four-flag) (?:cjs|node) readiness (?:fix|repair|proposal)$/.test(q))return 'readiness-four-cjs'
 if(/^(?:prepare|draft|propose) (?:a |the )?(?:four-check|four-flag) (?:windows|powershell) readiness (?:fix|repair|proposal)$/.test(q))return 'readiness-four-powershell'
 if(/^(?:prepare|draft|propose) (?:a |the )?next get request contract (?:fix|repair|proposal)$/.test(q))return 'next-get-required-request'
 if(/^(?:prepare|draft|propose) (?:a |the )?next internal helper export (?:fix|repair|proposal)$/.test(q))return 'next-internal-helper'
 return null
}
export function nativeRecipeReview(message:unknown){
 const id=recognizeNativeRecipeReview(message)
 if(!id)return {status:'clarify' as const,message:'Choose one exact supported review request. No action occurred.'}
 const recipe=recipes[id]
 return {status:'independent_review_required' as const,id,...recipe,evidence:{revision:REVISION,archiveSha256:PROOF_SHA256,scope:'historical isolated lab; 30/30 recipe assertions and 120/120 combined runtime proof assertions',currentSourceVerified:false},performed:'No protected source was read, no proposed code loaded, no repository or host changes made.',reviewRequired:true}
}
export type NativeRecipeReview=ReturnType<typeof nativeRecipeReview>
