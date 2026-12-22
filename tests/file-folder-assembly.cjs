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

const {LINE_RATES, DEFAULT_LINE, INFEED, EXIT, projectLine, compareLine}=load('file-folder-line-trial')
assert.equal(projectLine(DEFAULT_LINE,-1).produced,0)
assert.equal(projectLine(DEFAULT_LINE,3).produced,1)
assert.equal(projectLine(DEFAULT_LINE,8.5).packing,0)
assert.equal(projectLine(DEFAULT_LINE,9).packing,1)
assert.equal(projectLine(DEFAULT_LINE,11).press,1)
assert.equal(projectLine(DEFAULT_LINE,13).parcels[0].packed,true)
assert.equal(projectLine(DEFAULT_LINE,16.9).finished,0)
assert.equal(projectLine(DEFAULT_LINE,17).finished,1)
assert.equal(projectLine(DEFAULT_LINE,120).time,60)
assert.equal(projectLine({production:Infinity,packing:0},60).produced,0)
const compare=compareLine(DEFAULT_LINE)
assert.equal(compare.limiting,'packing')
assert.equal(compare.current.finished,9)
assert.equal(compare.proposed.finished,16)
assert.equal(compareLine({production:10,packing:12}).limiting,'production')
assert.equal(compareLine(compare.balanced).limiting,null)
for(const production of LINE_RATES)for(const packing of LINE_RATES){
  const config={production,packing}
  const trial=compareLine(config)
  assert.ok(trial.proposed.finished>=trial.current.finished)
  let previous=projectLine(config,0)
  for(let tick=0;tick<=240;tick++){
    const f=projectLine(config,tick/4)
    assert.equal(f.produced,f.finished+f.moving+f.packing+f.waiting)
    assert.ok(f.finished>=previous.finished&&f.produced>=previous.produced)
    assert.ok(f.upstream<=f.waiting)
    assert.equal(f.parcels.length+f.upstream,f.produced-f.finished)
    assert.ok(f.parcels.length<=INFEED+EXIT)
    assert.ok(f.press>=0&&f.press<=1)
    if(production<=packing)assert.equal(f.waiting,0)
    for(const [i,parcel] of f.parcels.entries()){
      assert.ok(parcel.position>=-INFEED&&parcel.position<EXIT)
      if(i)assert.ok(f.parcels[i-1].position-parcel.position>=1)
      const before=previous.parcels.find(p=>p.id===parcel.id)
      if(before)assert.ok(parcel.position>=before.position&&parcel.position-before.position<=.25)
    }
    previous=f
  }
}
console.log('Line trial timing, queue, spacing, conservation and comparison passed for all rate pairs')

const {readLineSettings,lineTrialReply}=load('file-folder-line-trial')
for(const input of [null,false,[],{}, {production:12,packing:'15'}, {production:0,packing:20}, {production:15,packing:500}]){
  assert.equal(readLineSettings(input),null)
}
assert.equal(JSON.stringify(readLineSettings({...DEFAULT_LINE,finished:100,active:true})),JSON.stringify(DEFAULT_LINE))
assert.match(lineTrialReply('Flame, simulate production 20 and packing 12.'),/9 dispatched and 9 queued.*packing to 20\/min.*16/)
assert.match(lineTrialReply('try production 12\/min packing 30\/min'),/Raising production/)
assert.match(lineTrialReply('simulate production 15 and packing 15'),/rates are balanced/)
assert.match(lineTrialReply('test production 17 and packing 12'),/Choose/)
assert.equal(lineTrialReply('simulate production 20 and packing 15 then start a build'),null)
assert.equal(lineTrialReply('connect Production to Packing'),null)
