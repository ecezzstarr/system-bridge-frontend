const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{randomUUID}=require('node:crypto')
const root=path.resolve(__dirname,'..')
const load=require('./helpers/load-ts-module.cjs')
const registry=load('lib/weave-environment-registry.ts')
const runtime=load('lib/weave-environment-runtime-profile.ts')
const source=ts.transpileModule(fs.readFileSync(path.join(root,'lib/weave-environment-organizer.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
async function main(){
 let db,cleanup
 const embedded=process.env.WEAVE_DOOR_PGLITE_MODULE
 if(embedded){const {PGlite}=require(embedded);db=new PGlite();cleanup=()=>db.close()}
 else{
  const uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
  const url=uri?new URL(uri):null
  if(!url||url.hostname!=='127.0.0.1'||url.pathname!=='/weave_switch_test')throw Error('Disposable loopback PostgreSQL required')
  const {Pool}=require('pg'),admin=new Pool({connectionString:uri,max:1}),name='weave_env_order_'+randomUUID().replaceAll('-','')
  await admin.query('CREATE DATABASE '+name);url.pathname='/'+name
  const pool=new Pool({connectionString:url.toString(),max:1});db=pool
  cleanup=async()=>{await pool.end();await admin.query('DROP DATABASE '+name);await admin.end()}
 }
 try{
  const sql=async(strings,...values)=>{const q=strings.reduce((s,v,i)=>s+(i?'$'+i:'')+v,'');return (await db.query(q,values)).rows}
  const instantiate=()=>{
   const exported={}
   const deps={'@/lib/db':{sql},'@/lib/weave-environment-registry':registry,'@/lib/weave-environment-runtime-profile':runtime}
   new Function('exports','require',source)(exported,n=>{if(!Object.hasOwn(deps,n))throw Error(n);return deps[n]});return exported
  }
  // Real seed writes through exact organizer functions and integer schema.
  let organizer=instantiate()
  const state=await organizer.getEnvironmentOrganizerState()
  assert.equal(state.items.length,registry.WEAVE_ENVIRONMENT_REGISTRY.length)
  assert(registry.WEAVE_ENVIRONMENT_REGISTRY.every(x=>Number.isInteger(x.defaultOrder)))
  assert(state.items.every(x=>Number.isInteger(x.sort_order)))
  const order=(items,key)=>items.find(i=>i.surface_key===key).sort_order
  const checkOrder=items=>{
   assert(order(items,'shared-creative-studio')<order(items,'shared-image-house'))
   assert(order(items,'shared-image-house')<order(items,'shared-video-ad-studio'))
   assert(order(items,'shared-video-ad-studio')<order(items,'shared-distribution-studio'))
   assert(order(items,'admin-loader-workshop')<order(items,'admin-flame-training'))
   assert(order(items,'admin-flame-training')<order(items,'admin-release-workshop'))
  }
  checkOrder(state.items)
  const id=randomUUID()
  await organizer.setEnvironmentSurfaceOrder('shared-video-ad-studio',723,id)
  organizer=instantiate()
  const restarted=await organizer.getEnvironmentOrganizerState()
  assert.equal(order(restarted.items,'shared-video-ad-studio'),723,'seeding preserves Administrations order customization')
  await assert.rejects(()=>organizer.setEnvironmentSurfaceVisibility('shared-image-house',false,id),/protected/)
  const defaults=await organizer.restoreEnvironmentDefaults(id)
  checkOrder(defaults.items);assert.equal(defaults.runtime.version,1)
  console.log('Environment Organizer actual PostgreSQL regression: all registry defaults persist, ordering remains correct, restart preserves custom order, protected visibility and explicit restore pass.')
 }finally{await cleanup()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
