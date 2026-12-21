const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const vm=require('node:vm')
function load(name,imports={}){
 const exports={}
 const code=ts.transpileModule(fs.readFileSync('lib/'+name+'.ts','utf8'),{compilerOptions:{module:1,target:9}}).outputText
 vm.runInNewContext(code,{exports,require:key=>{assert.ok(key in imports,key);return imports[key]}})
 return exports
}
const {assemblyStations,canStartStation,stationStatus}=load('file-folder-assembly',{
 './file-folder-build-quote':load('file-folder-build-quote'),
 './file-folder-world-runtime':load('file-folder-world-runtime')
})
const key='research_room',stage={blueprintKey:key},spec={blueprint_key:key,published:true,required_item_key:'kit',required_item_quantity:2}
const base={blueprints:[spec],builds:[],systems:[],inventory:[{item_key:'kit',quantity:'2'}]}
const project=(snapshot,preview=false)=>assemblyStations([stage],snapshot,1500,preview)[0]
const resolve=changes=>project({...base,...changes})
assert.equal(project(null).state,'unknown')
assert.equal(resolve({inventory:undefined}).state,'unknown')
assert.equal(project(base,true).state,'draft')
assert.ok(!canStartStation(project(base,true)))
assert.equal(resolve({blueprints:[{...spec,published:false}]}).state,'unavailable')
assert.ok(canStartStation(project(base)))
assert.ok(!canStartStation(resolve({inventory:[]})))
assert.equal(resolve({inventory:[]}).quote.materialMissing,2)
assert.ok(!canStartStation(resolve({buildFunding:{publicDoorUnlocked:false},customerDoor:{formation_status:'funding_gate'}})))
const build={id:'b1',blueprint_key:key,status:'building',started_at:1000,completes_at:2000}
const active={id:'s1',status:'active',system_type:key}
const one=resolve({builds:[build]})
assert.equal(one.build.id,'b1')
assert.equal(one.progress,50)
assert.ok(!canStartStation(one))
assert.equal(resolve({builds:[{...build,completes_at:undefined}]}).progress,null)
assert.equal(stationStatus(resolve({builds:[{...build,completes_at:1400}]})),'Awaiting confirmation')
assert.equal(resolve({builds:[{...build,status:'funding_gate'}]}).state,'funding_gate')
assert.equal(resolve({builds:[{...build,status:'complete'}]}).state,'awaiting_activation')
assert.equal(resolve({systems:[{...active,status:'disabled'}]}).state,'planned')
assert.equal(resolve({systems:[{...active,configuration:{blueprintKey:'other'}}]}).state,'planned')
assert.equal(resolve({systems:[active],builds:[build]}).system.id,'s1')
assert.equal(resolve({systems:[{...active,configuration:{blueprintKey:key},system_type:'legacy'}]}).state,'active')
assert.equal(project({...base,systems:[active]},true).state,'draft')
const {createPartProposal}=load('file-folder-generative-formation')
const {deriveFormationDesign}=load('file-folder-formation-engine')
const input=createPartProposal({clientId:'c',fileNumber:'f',description:'An electrolyte manufacturing company with packaging and distribution.'})
const design=deriveFormationDesign(input)
assert.equal(design.readiness,'conceptual')
assert.deepEqual(Array.from(design.nodes,n=>n.name),['Foundation','Laboratory','Production line','Packaging and dispatch'])
const textures=deriveFormationDesign({...input,materials:['stone','metal']})
assert.deepEqual(Array.from(textures.nodes.slice(1),n=>n.material),['stone','metal','stone'])
assert.equal(deriveFormationDesign({...input,name:'Research',prompt:'Research for my production line'}).nodes.some(n=>n.name==='Water circulation'),false)
console.log('Assembly projections, material checks, funding, timestamps, activation and manufacturing design passed')
