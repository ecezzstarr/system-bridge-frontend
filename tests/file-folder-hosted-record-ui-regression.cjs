const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')

// Exercise the actual HostedSystem component's event handlers and state transitions.
// Presentation-only children and the network response are isolated; no real ledger is used.
const root=process.env.WEAVE_HOSTED_RECORD_TEST_ROOT||path.resolve(__dirname,'..')
const componentPath=process.env.WEAVE_HOSTED_RECORD_TEST_COMPONENT||path.join(root,'components/system-switch/client-file-folder-operating-environment.tsx')
const code=fs.readFileSync(componentPath,'utf8')
const source=ts.createSourceFile('environment.tsx',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
const hosted=source.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text==='HostedSystem')
assert.ok(hosted,'HostedSystem must be the source of tested handlers')
const generated=ts.transpileModule(hosted.getText(source),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,jsxFactory:'h'},
}).outputText
const element=(type,props,...children)=>({type,props:props||{},children})
const flatten=(node)=>Array.isArray(node)?node.flatMap(flatten):node&&typeof node==='object'&&'type' in node?[node,...node.children.flatMap(flatten)]:[]
let hooks=[],cursor=0,pending=null,calls=[],worldUpdates=[]
function useState(initial){
 const i=cursor++
 if(!(i in hooks))hooks[i]=initial
 return [hooks[i],value=>hooks[i]=typeof value==='function'?value(hooks[i]):value]
}
const request=(_url,options)=>new Promise((resolve,reject)=>{calls.push(JSON.parse(options.body));pending={resolve,reject}})
const deps={
 useState,fetch:request,h:element,
 systemModules:()=>['Intake','Decision record'],
 systemOperationalEvidence:()=>null,
 institutionalArchetype:()=>null,
 formatDate:()=>null,getClientToken:()=>'isolated-test-token',
 ChevronLeft:'ChevronLeft',Link:'Link',FlameInfrastructureCore:'FlameInfrastructureCore',BuiltSystemRuntime:'BuiltSystemRuntime',ModuleInboxIntake:'ModuleInboxIntake',Plus:'Plus',
}
const HostedSystem=new Function(...Object.keys(deps),generated+'\nreturn HostedSystem')(...Object.values(deps))
const props={system:{id:'synthetic-system',system_type:'operations_board',title:'Operations Board',entries:[]},
 onClose(){},onNavigate(){},onWorldChange(w){worldUpdates.push(w)}}
const render=()=>{cursor=0;return flatten(HostedSystem(props))}
const field=(what)=>render().find(n=>n.type===what)
function type(title,body){field('input').props.onChange({target:{value:title}});field('textarea').props.onChange({target:{value:body}})}
function submit(){
 const button=render().find(n=>n.type==='button'&&n.children.includes('Record in live system'))
 assert.ok(button&&!button.props.disabled);button.props.onClick()
}
const wait=()=>new Promise(resolve=>setImmediate(resolve))
const expectDraft=(title,body)=>{assert.equal(field('input').props.value,title);assert.equal(field('textarea').props.value,body)}
const response=(ok,data)=>({ok,json:async()=>data})
async function run(){
 for(const rejection of [
  p=>p.resolve(response(false,{error:'Forbidden'})),
  p=>p.resolve(response(true,{success:false,error:'Not committed'})),
  p=>p.resolve({ok:false,json:async()=>{throw Error('Non-JSON response')}}),
  p=>p.reject(Error('Connection interrupted')),
 ]){
  type('  Draft title  ','  Retain draft details  ');submit()
  rejection(pending);await wait()
  expectDraft('  Draft title  ','  Retain draft details  ')
  assert.equal(worldUpdates.length,0)
 }
 type('Saved title','Saved body');submit()
 assert.deepEqual(calls.at(-1),{action:'add_system_entry',system_id:'synthetic-system',module_key:'Intake',title:'Saved title',body:'Saved body'})
 const partial={systems:[{id:'synthetic-system',entries:[{title:'Saved title'}]}]}
 pending.resolve(response(true,{success:true,world:partial}));await wait()
 expectDraft('','');assert.deepEqual(worldUpdates,[partial])
 type('Original title','Original body');submit()
 type('Newer draft title','Newer draft body')
 pending.resolve(response(true,{success:true,world:partial}));await wait()
 expectDraft('Newer draft title','Newer draft body')
 // Bind the real parent merge helper, not a replacement implementation.
 const parent=source.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text==='ClientFileFolderOperatingEnvironment')
 const variable=(name)=>parent.body.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations).find(d=>d.name.getText(source)===name)
 const helper=variable('acceptWorkshopWorld').initializer.getText(source)
 const initial={systems:[],moduleConnections:[{id:'c'}],moduleRuntimeEvents:[{id:'e'}]}
 let world=initial;const revision={current:2}
 const compiled=ts.transpileModule('const merge='+helper+';',{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const merge=new Function('worldRevision','setWorld',compiled+'\nreturn merge')(revision,update=>world=update(world))
 assert.match(code,/<HostedSystem[^\n]*onWorldChange=\{acceptWorkshopWorld\}/,'Hosted system uses the merge helper')
 merge(partial);assert.equal(revision.current,3);assert.deepEqual(world,{...initial,...partial})
 const expression=variable('doorState').initializer.getText(source)
 const label=new Function('machineDoor','return '+expression)
 assert.equal(label({enabled:true,formation_status:'ready_for_offer'}),'Open · ready for first offer')
 assert.equal(label({enabled:true,formation_status:'selling'}),'Selling enabled')
 assert.equal(label({enabled:false,formation_status:'ready_for_offer'}),'Disabled')
 assert.equal(label({enabled:true,formation_status:'funding_gate'}),'Funding gate')
 assert.equal(label({enabled:true,formation_status:'forming'}),'Not confirmed open')
 const market=fs.readFileSync(path.join(root,'app/market/[slug]/page.tsx'),'utf8')
 const orders=fs.readFileSync(path.join(root,'app/api/public/store/[slug]/orders/route.ts'),'utf8')
 assert.match(market,/formation_status='selling' OR formation_status='ready_for_offer'/)
 assert.match(orders,/formation_status='selling'/,'Visitor ordering remains gated until selling')
 console.log('HostedSystem UI event regression: 4 failed writes retain input, verified success clears only submitted draft, concurrent newer input retained, actual merge preserves live routing evidence and ready-for-offer label distinguishes public entry from selling.')
}
run().catch(error=>{console.error(error);process.exitCode=1})
