const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const e={},read=p=>fs.readFileSync(p,'utf8')
const compile=p=>ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const briefs={}
vm.runInNewContext(compile('lib/flame-visual-briefs.ts'),{exports:briefs})
vm.runInNewContext(compile('lib/flame-capabilities.ts'),{exports:e,require:p=>{
 assert.equal(p,'@/lib/flame-visual-briefs')
 return briefs
}})
for(const role of ['admin','bridger','agent','client','legion']){
 const a=e.flameCapabilities(role,false,{image:false,text:false}).actions
 assert.equal(a.find(x=>x.id==='web').available,false)
 assert.equal(a.find(x=>x.id==='creative').available,false)
 assert.equal(a.some(x=>x.id==='claim'),role==='bridger')
 assert.equal(a.some(x=>x.id==='release'),role==='admin')
 assert.equal(a.some(x=>x.id==='folder'),role==='client')
}
assert.equal(e.flameCapabilities('visitor',true,{image:true,text:true}).actions.length,0)
assert.equal(e.flameCapabilities('agent',true,{image:true,text:false}).actions.find(x=>x.id==='creative').available,true)
for(const [role,design] of [['bridger','hope-3d'],['agent','stability-3d'],['client','dream-3d']]){
 const enabled=e.flameCapabilities(role,false,{image:true,text:false}).actions
 const disabled=e.flameCapabilities(role,false,{image:false,text:true}).actions
 assert.equal(enabled.find(x=>x.id===design).command,'generate image '+design+' with provider: ')
 assert.equal(disabled.find(x=>x.id===design).available,false)
 assert.equal(enabled.filter(x=>x.command?.includes(' with provider: ')).length,2)
}
const ui=read('components/personal-flame.tsx')
assert(ui.includes('previewOnly:true')&&ui.includes('Open workshop')&&read('components/flame-workshop-handoff.tsx').includes('Confirm operation')&&read('components/flame-workshop-handoff.tsx').includes('claimHandoff(owner,pathname')&&ui.includes('if(!preview||busy||executionRef.current)return'))
assert(read('app/api/personal-flame/route.ts').includes('flameCapabilities(user.role'))
console.log('Flame capability isolation and operation preview contract passed')
