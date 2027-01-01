const assert=require('node:assert/strict')
const {refreshOwnerSnapshot,refreshFolderInstruments}=require('./helpers/load-ts-module.cjs')('lib/file-folder-owner-refresh.ts')
;(async()=>{
 const data={moduleRuntimeEvents:[{status:'received'}]},received=[];let releaseOptional
 const optional=new Promise(resolve=>{releaseOptional=resolve})
 const owner=()=>refreshOwnerSnapshot({token:'synthetic',stillCurrent:()=>true,apply:value=>received.push(value),request:async(path,init)=>{assert.equal(path,'/api/client/file-folder-world');assert.equal(init.headers.Authorization,'Bearer synthetic');assert.equal(init.cache,'no-store');return Response.json({world:data})}})
 const refresh=refreshFolderInstruments(owner,()=>optional.then(()=>{throw Error('Optional directory unavailable')}))
 await new Promise(resolve=>setTimeout(resolve,20));assert.deepEqual(received,[data],'Owner data applies before optional request settles');releaseOptional();await refresh
 assert.equal(await refreshOwnerSnapshot({token:'synthetic',stillCurrent:()=>true,apply:value=>received.push(value),request:async()=>new Response('unavailable',{status:500})}),false)
 assert.equal(await refreshOwnerSnapshot({token:'synthetic',stillCurrent:()=>false,apply:value=>received.push(value),request:async()=>Response.json({world:{}})}),false)
 const ctl=new AbortController();ctl.abort();assert.equal(await refreshOwnerSnapshot({token:'synthetic',signal:ctl.signal,stillCurrent:()=>true,apply:value=>received.push(value),request:async()=>{throw Error('must not call')}}),false)
 assert.deepEqual(received,[data],'Failed, stale or aborted responses preserve previous data')
 assert.equal(await owner(),true,'Explicit refresh reuses same authenticated owner GET');assert.deepEqual(received,[data,data])
 const source=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../components/system-switch/client-file-folder-operating-environment.tsx'),'utf8')
 assert.match(source,/setTimeout\(\(\)=>manualController.abort\(\),10000\)/,'Manual refresh has bounded timeout')
 assert.match(source,/visiblePoll\(refresh, 15000, false\)/,'Preserve existing data-saving poll cadence')
 console.log('PASS independent optional AI failure, immediate authoritative owner update, scoped explicit refresh, stale/failed/aborted preservation')
})().catch(e=>{console.error(e);process.exitCode=1})
