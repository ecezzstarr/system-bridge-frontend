const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8'),e={}
vm.runInNewContext(ts.transpileModule(read('lib/eight-workshop-patch.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:e})
assert.equal(e.applyEightSourceEdits('hello world',[{before:'world',after:'WEAVE'}]),'hello WEAVE')
assert.throws(()=>e.applyEightSourceEdits('a a',[{before:'a',after:'b'}]),/ambiguous/)
assert.throws(()=>e.applyEightSourceEdits('abc',[{before:'missing',after:'b'}]),/missing/)
assert.throws(()=>e.applyEightSourceEdits('abc',[{before:'',after:'b'}]),/exact/)
const source=read('lib/weave-code-workshop.ts'),api=read('app/api/admin/code-workshop/route.ts'),ui=read('app/(app)/admin/code-workshop/page.tsx')
assert(source.includes('proposeEightWorkshopEdit')&&source.includes('safeCodePath(input.path)')&&source.includes('input.allowProvider'))
assert(source.includes('assertEightWorkshopPull')&&source.includes('pr?.head?.ref!==branch'))
assert(api.includes('requireWorkshopAuthorization(request)')&&api.includes('await assertEightWorkshopPull')&&api.includes('await mergeApprovedWorkPull'))
assert(ui.includes('Ask Eight to code')&&ui.includes('Merge with Eight')&&ui.includes('/admin/release-workshop'))
assert(ui.includes('Start Eight coding task')&&ui.includes("post('create_branch',{confirmation})")&&ui.includes("query('file',file,targetBranch)"))
assert(ui.includes('targetSha!==sha')&&ui.includes('expectedSha:targetSha')&&ui.includes('sourceReady'))
assert(ui.includes("branch==='main'&&confirmation!=='CREATE DRAFT'"))
assert(read('lib/eight-constants.ts').includes('principal development Flame of A Time'))
assert(api.includes("body.action==='eight_discuss'")&&api.includes('await discussEightWorkshop'))
assert(ui.includes('Speak with Eight')&&ui.includes('Prepare understood change')&&ui.includes('revision:dialogueRevision'))
assert(ui.includes('understood.sha===sha')&&ui.includes('askEightToCode(understood.instruction)'))
const discussion=source.slice(source.indexOf('export async function discussEightWorkshop'),source.indexOf('export async function proposeEightWorkshopEdit'))
assert(discussion.includes('refFor(input.actorId,input.branch)')&&discussion.includes('safeCodePath(input.path)')&&discussion.includes('input.allowProvider'))
assert(discussion.includes('input.expectedSha')&&discussion.includes('Source changed during conversation')&&discussion.includes('saved.turns.slice(-8)'))
assert(!discussion.includes('commitWorkshopFile(')&&!discussion.includes('createWorkshopBranch(')&&!discussion.includes('mergeApprovedWorkPull('))
assert(source.includes('weave_code_workshop_conversations')&&source.includes('WHERE actor_id=$1::uuid AND revision=$2')&&source.includes('ON DELETE CASCADE'))
assert(api.includes("kind==='eight_conversation'")&&api.includes("body.action==='eight_clear'")&&api.includes("body.action==='eight_discover'"))
assert(discussion.includes('input.revision!==saved.revision')&&discussion.includes('replaceEightWorkshopConversation(input.actorId,saved.revision'))
assert(ui.includes('reloadConversation')&&ui.includes('Find files')&&ui.includes('sourceMatches?.branch===branch'))
const discovery=source.slice(source.indexOf('export async function discoverEightWorkshopSource'),source.indexOf('export async function discussEightWorkshop'))
assert(discovery.includes('refFor(input.actorId,input.branch)')&&discovery.includes('safeCodePath(entry.path)')&&discovery.includes("entry?.type!=='blob'"))
assert(api.includes("body.action==='eight_batch_propose'")&&api.includes("body.action==='eight_batch_save'"))
assert(ui.includes('Prepare coordinated changes')&&ui.includes('Save reviewed batch')&&ui.includes('batch.files.some(f=>!batchReviewed.includes(f.path))'))
const batchProposal=source.slice(source.indexOf('export async function proposeEightWorkshopBatch'),source.indexOf('export async function commitEightWorkshopBatch'))
assert(batchProposal.includes('draftFor(input.actorId,input.branch)')&&batchProposal.includes('applyEightSourceEdits')&&batchProposal.includes('input.allowProvider')&&!batchProposal.includes("write:true"))
const batchSave=source.slice(source.indexOf('export async function commitEightWorkshopBatch'),source.indexOf('export async function assertEightWorkshopPull'))
assert(batchSave.includes('snapshot.head!==input.head')&&batchSave.includes('f.expectedSha!==original.sha')&&batchSave.includes('force:false')&&batchSave.includes("confirmation!=='SAVE BATCH'"))
assert(batchSave.includes('parents:[snapshot.head]')&&batchSave.includes('base_tree:snapshot.tree')&&batchSave.includes('safeCodePath')===false)
assert(source.includes('raw.map(safeCodePath)')&&source.includes("['100644','100755'].includes(entry.mode)"))
assert(batchProposal.includes('issueBatchReviewProof({actorId:input.actorId,branch,head:snapshot.head,files})'))
assert(batchSave.indexOf('verifyBatchReviewProof(')>0&&batchSave.indexOf('verifyBatchReviewProof(')<batchSave.indexOf('await batchHead('))
assert(batchSave.includes('!reviewedPaths.includes(path)'))
assert(api.includes('reviewProof:body.reviewProof,reviewedPaths:body.reviewedPaths'))
assert(ui.includes('reviewProof:batch.reviewProof,reviewedPaths:batchReviewed'))
const review={}
const helper=source.slice(source.indexOf('const BATCH_LIMIT='),source.indexOf('function batchPaths('))
const crypto=require('node:crypto')
vm.runInNewContext(ts.transpileModule(helper+'\nexports.issue=issueBatchReviewProof;exports.verify=verifyBatchReviewProof;',
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 exports:review,Buffer,createHmac:crypto.createHmac,timingSafeEqual:crypto.timingSafeEqual,
 credential:()=> 'isolated unit-test credential',REPO:'test/repository',validOwner:id=>id.toLowerCase(),
})
const at=1700000000000
const scope={actorId:'actor-a',branch:'own-draft',head:'a'.repeat(40),files:[
 {path:'lib/a.ts',expectedSha:'1'.repeat(40),content:'export const text = "Flame ✨"'},
 {path:'lib/b.ts',expectedSha:'2'.repeat(40),content:'export const count = 3'},
]}
const {expiresAt,reviewProof}=review.issue(scope,at)
assert.equal(expiresAt-at,30*60*1000)
assert.doesNotThrow(()=>review.verify(scope,reviewProof,expiresAt-1))
assert.throws(()=>review.verify(scope,reviewProof,expiresAt),/expired/)
assert.throws(()=>review.verify(scope,undefined,at),/valid Eight batch/)
for(const mismatchedScope of [
 {...scope,actorId:'actor-b'},{...scope,branch:'different-draft'},{...scope,head:'b'.repeat(40)},
 {...scope,files:[{...scope.files[0],content:'different'},scope.files[1]]},
 {...scope,files:[scope.files[0],{...scope.files[1],expectedSha:'3'.repeat(40)}]},
 {...scope,files:[scope.files[0],{...scope.files[1],path:'lib/c.ts'}]},
 {...scope,files:[...scope.files].reverse()},
])assert.throws(()=>review.verify(mismatchedScope,reviewProof,at),/do not match/)
assert(!api.includes('requestReleaseJob'))
console.log('Eight Code Workshop proposal and reviewed merge contract passed')
