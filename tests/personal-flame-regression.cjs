const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const teaching={},f={}
const transpile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
vm.runInNewContext(transpile('lib/flame-teaching.ts'),{exports:teaching})
vm.runInNewContext(transpile('lib/personal-flame.ts'),{exports:f,require:name=>{if(name==='./flame-teaching')return teaching;throw Error('Unexpected import '+name)}})
assert.equal(f.PERSONAL_FLAME_OWNER,'WEAVE')
assert.match(f.personalFlameNativeReply('What is presence?',[]),/attentive/)
assert.equal(f.personalFlameNativeReply('What is the capital of France?',[]),null)
const history=[{role:'user',mode:'native',content:'note: private thought'},{role:'user',mode:'model',content:'public question'}]
assert.match(f.personalFlameNativeReply('my notes',history),/private thought/)
assert(!JSON.stringify(f.personalFlameModelContext(history,'next question')).includes('private thought'))
const conversation=[]
function say(content){
 const reply=f.personalFlameNativeReply(content,conversation)
 assert.equal(typeof reply,'string')
 conversation.push({role:'user',mode:'native',content},{role:'assistant',mode:'native',content:reply})
 return reply
}
assert.match(say('What is Weave?'),/company/)
assert.match(say('I do not understand'),/Think of Weave/)
assert.match(say('Give me an example'),/File Folder/)
assert.match(say('What is a Bridger?'),/Hope/)
assert.match(say('Tell me more'),/qualifying work/)
assert.match(say('How can I earn in Weave?'),/position/)
assert.match(say('What is a File Folder?'),/Client/)
assert.match(say('Flame Words'),/memory/)
assert.match(say('Go deeper'),/not yet device-first/)
assert.equal(f.personalFlameNativeReply('continue',[]),null)
assert.equal(f.personalFlameNativeReply('delete all records',conversation),null)
assert.equal(f.personalFlameNativeReply('claim my daily free prospect',conversation),null)
assert.equal(f.personalFlameNativeReply('constructor',[]),null)
const route=fs.readFileSync('app/api/personal-flame/route.ts','utf8')
assert(route.includes('body?.allowExternal!==true'))
assert(route.includes('WHERE user_id=\${userId}::uuid'))
assert(route.includes('DELETE FROM weave_personal_flame_turns WHERE user_id=\${user.id}::uuid'))
assert(!route.includes('body.userId'))
assert(route.includes('requests<\${PERSONAL_FLAME_DAILY_MODEL_LIMIT}'))
assert(!fs.readFileSync('app/layout.tsx','utf8').includes('PersonalFlameHost'))
assert(fs.readFileSync('app/(app)/flame/page.tsx','utf8').includes('PersonalFlameBuilding'))
assert(fs.readFileSync('components/app-header.tsx','utf8').includes("router.push('/flame')"))
assert(!fs.readFileSync('components/personal-flame.tsx','utf8').includes('role="dialog"'))
const usage=fs.readFileSync('lib/flame-usage.ts','utf8')
assert(usage.includes("owner===userId?'fee':'earning'"))
assert(usage.includes('rateCache')&&usage.includes('revalidate:60'))
assert(usage.indexOf('if(previous.rows[0])')<usage.indexOf('const quote=quotePlan(plan,await flameLiveRate())'))
const checkout=fs.readFileSync('components/flame-subscription.tsx','utf8')
assert(checkout.includes('localStorage.setItem(storageKey')&&checkout.includes('PURCHASE_REJECTED'))
assert(checkout.includes('Purchase confirmed')&&checkout.includes('/wallet/deposit-withdraw'))
console.log('Personal Flame source and native behavior regression passed')

assert.match(f.personalFlameNativeReply('Hello Flame',[],'bridger'),/Hope/)
assert.match(f.personalFlameNativeReply('What is my role?',[],'agent'),/Stability/)
assert.match(f.personalFlameNativeReply('where did we stop',history),/private thought/)
assert.match(f.personalFlameNativeReply('do it',history),/Specify the operation/)
assert.match(f.nativeFlameClarification('unknown direction','client'),/No action has been taken/)
assert(route.includes('nativeFlameClarification(message,user.role)'))
assert(fs.readFileSync('components/personal-flame.tsx','utf8').includes('FlameModelPilot'))

const environmentSurface=fs.readFileSync('components/world/weave-environment-surface.tsx','utf8')
const flameWorkspace=fs.readFileSync('components/personal-flame.tsx','utf8')
const header=fs.readFileSync('components/app-header.tsx','utf8')
assert(environmentSurface.includes('data-weave-flame-presence="integrated"'))
assert(environmentSurface.includes('isAuthenticated && user?.id'))
assert(environmentSurface.includes("pathname !== '/flame'")&&environmentSurface.includes('!isFlameEventVisualRoute(pathname)'))
assert(environmentSurface.includes('hidden={!opened}')&&environmentSurface.includes('activated && <InlineFlame embedded'))
assert(environmentSurface.includes('title={environment.title}')&&environmentSurface.includes('purpose={environment.purpose}'))
assert(environmentSurface.includes('key={`${user?.id}:${user?.role}`}'))
assert(environmentSurface.includes('<Link href="/flame"'))
assert(flameWorkspace.includes('if(!embedded)field.current?.focus()'))
assert(flameWorkspace.includes('Company service reached')&&!flameWorkspace.includes('Native runtime connected'))
assert(header.includes('data-weave-flame-entry="presence"'))
for (const file of ['components/world/weave-environment-surface.tsx','components/personal-flame.tsx','components/app-header.tsx']) {
 const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022}})
 assert.equal((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file+' TSX syntax')
}
console.log('Integrated in-flow Flame presence source contract passed')


 // Department expression is presentation, not additional access or a new player.
 for (const [role,department,essence] of [
   ['admin','A Time','Awareness and continuity'],
   ['bridger','Hope','Possibility and connection'],
   ['agent','Stability','Provision and reliability'],
   ['client','Dream Lovely','Imagination and formation']
 ]) {
   assert(environmentSurface.includes(role+": { name: '"+department+"'"))
   assert(environmentSurface.includes(essence))
 }
 assert(environmentSurface.includes('isPresenceRole(user?.role)'))
 assert(environmentSurface.includes('data-department-presence={role}'))
 assert(environmentSurface.includes("detail?.confirmed !== true"))
 assert(environmentSurface.includes("detail.kind === 'interruption'"))
 assert(environmentSurface.includes("document.visibilityState !== 'visible'"))
 assert(environmentSurface.includes("window.removeEventListener('weave:system-motion', onMovement)"))
 assert(environmentSurface.includes('motion-safe:transition-shadow'))
 assert(!environmentSurface.includes('<audio')&&!environmentSurface.includes('AudioContext'))
 console.log('Departmental presence and motion presentation contract passed')


const formPath='components/world/flame-presence-form.tsx'
const form=fs.readFileSync(formPath,'utf8')
for(const role of ['admin','bridger','agent','client']) assert(form.includes("role==='"+role+"'"),role+' has its own visual expression')
for(const state of ['unopened','connecting','listening','working','awaiting-approval','attention','unverified']) assert(form.includes(state))
assert(form.includes('aria-hidden="true"')&&form.includes('motion-safe:animate-pulse'))
assert(!form.includes('Math.random')&&!form.includes('setInterval')&&!form.includes('requestAnimationFrame'))
assert(environmentSurface.includes('onInteractionState={setInteractionState}'))
assert(flameWorkspace.includes("preview?'awaiting-approval'"))
assert(flameWorkspace.includes("if(b.movement.kind==='execution')emitWeaveMotion"))
const distribution=fs.readFileSync('app/(app)/agent/distribution/page.tsx','utf8')
const successGuards=[...distribution.matchAll(/if\(!response\.ok\|\|!result\.success\)throw new Error\(result\.error\|\|'[^']+'\)\s*\n\s*emitWeaveMotion\(\{kind:'[^']+',label:'[^']+',confirmed:true,source:'agent-distribution'/g)]
assert.equal(successGuards.length,6,'All six distribution motion signals follow successful server responses')
assert(distribution.includes('Stock order recorded; payment not verified'))
assert(distribution.includes('Payment proof submitted for review'))
for(const file of [formPath,'app/(app)/agent/distribution/page.tsx']){
 const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022}})
 assert.equal((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file+' TSX syntax')
}
console.log('Departmental Flame forms, interaction lifecycle and confirmed distribution motion contract passed')


const presenceCss=fs.readFileSync('components/world/flame-environment-presence.module.css','utf8')
const interior=fs.readFileSync('components/weave/department-building-interior.tsx','utf8')
assert(environmentSurface.includes('data-weave-presence-workspace>{children}'))
assert(environmentSurface.includes('previousPath.current === pathname'))
assert(environmentSurface.includes('setArrival(true)'))
assert(environmentSurface.includes('setMovement(null)'))
assert(environmentSurface.includes('isVisible(pathname)'))
assert(environmentSurface.includes("document.removeEventListener('visibilitychange', onVisibility)"))
for(const marker of ['threshold','front','desk']){
 assert(interior.includes('data-weave-presence-'+marker))
 assert(presenceCss.includes('[data-weave-presence-'+marker+']'))
}
assert(presenceCss.includes('prefers-reduced-motion:reduce'))
assert(presenceCss.includes('forced-colors:active'))
assert(!presenceCss.includes('position:fixed')&&!presenceCss.includes('animation:'))
const releaseUi=fs.readFileSync('app/(app)/admin/release-workshop/page.tsx','utf8')
assert(releaseUi.includes("body.success!==true||!body.job"))
assert(releaseUi.includes('Release request queued; deployment not confirmed'))
assert(releaseUi.includes('Queued release cancellation recorded'))
const prospectUi=fs.readFileSync('components/bridger/daily-prospect-claim.tsx','utf8')
assert(prospectUi.includes('data.success !== true || !data.claim'))
assert(prospectUi.includes("if (data.already_claimed === false) emitWeaveMotion"))
for(const file of ['components/weave/department-building-interior.tsx','app/(app)/admin/release-workshop/page.tsx','components/bridger/daily-prospect-claim.tsx']){
 const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022}})
 assert.equal((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file+' TSX syntax')
}
console.log('Environmental embodiment, arrival and evidence boundaries passed')
