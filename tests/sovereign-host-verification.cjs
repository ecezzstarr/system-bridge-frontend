const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {stripTypeScriptTypes}=require('node:module')
const root=path.resolve(__dirname,'..')
const sha='a'.repeat(40)
const plan={node_id:'weave-owned-01',target_ipv4:'8.8.4.4',release_sha:sha}
const source=fs.readFileSync(path.join(root,'app/api/admin/sovereign-host-transition/route.ts'),'utf8')
const compiled=stripTypeScriptTypes(source.replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'})

async function verify({ipv4=[plan.target_ipv4],ipv6=[],body,fetchFails=false,dnsFails=false}={}){
 let fetched=false
 const check=new Function('resolve4','resolve6','fetch','isIP',compiled+'\nreturn verifyPublicDestination')(
  async()=>ipv4,
  async()=>{if(dnsFails)throw Object.assign(Error('DNS timed out'),{code:'ETIMEOUT'});return ipv6},
  async()=>{fetched=true;if(fetchFails)throw Error('Unreachable');return {
   ok:true,json:async()=>body??{status:'ready',releaseSha:sha,
    checks:{database:true,accounts:true,media:true,fileFolders:true},host:{provider:'weave-owned',nodeId:plan.node_id}},
  }},require('node:net').isIP,
 )
 await check(plan)
 return fetched
}

;(async()=>{
 assert.equal(await verify(),true)
 await assert.rejects(verify({ipv4:[]}),/Every public IPv4/)
 await assert.rejects(verify({ipv4:[plan.target_ipv4,'8.8.8.8']}),/mixed Oracle\/candidate/)
 await assert.rejects(verify({ipv6:['2606:4700::1111']}),/IPv6/)
 await assert.rejects(verify({dnsFails:true}),/DNS timed out/)
 await assert.rejects(verify({fetchFails:true}),/Unreachable/)
 const ready={status:'ready',releaseSha:sha,checks:{database:true,accounts:true,media:true,fileFolders:true}}
 await assert.rejects(verify({body:ready}),/approved host identity/)
 await assert.rejects(verify({body:{...ready,host:{provider:'oracle',nodeId:plan.node_id}}}),/approved host identity/)
 await assert.rejects(verify({body:{...ready,host:{provider:'weave-owned',nodeId:'another-host'}}}),/approved host identity/)
 await assert.rejects(verify({body:{...ready,releaseSha:'b'.repeat(40),host:{provider:'weave-owned',nodeId:plan.node_id}}}),/exact release/)
 await assert.rejects(verify({body:{...ready,checks:{database:true,accounts:true,media:false,fileFolders:true},host:{provider:'weave-owned',nodeId:plan.node_id}}}),/media/)
 for(const checks of [{database:true,accounts:true,media:true},{database:true,accounts:true,media:true,fileFolders:false}])
  await assert.rejects(verify({body:{...ready,checks,host:{provider:'weave-owned',nodeId:plan.node_id}}}),/File Folder entrance/)
 const fullProbeChecks=Object.fromEntries(['independent_host','hardware','docker','compose','persistent_media','database_and_media','https_preview','release_identity','restore_rehearsal','file_folder_entrance'].map(key=>[key,true]))

 const probeSource=fs.readFileSync(path.join(root,'app/api/infrastructure/sovereign-probe/route.ts'),'utf8')
 const probeCode=stripTypeScriptTypes(probeSource.replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'})
 const rows=[
  {node_id:'weave-owned-01',release_sha:sha,ready:true,database_fingerprint:'current-db',checks:fullProbeChecks,received_at:new Date()},
  {node_id:'weave-old-02',release_sha:'b'.repeat(40),ready:true,database_fingerprint:'current-db',checks:fullProbeChecks,received_at:new Date()},
  {node_id:'weave-staging-03',release_sha:sha,ready:true,database_fingerprint:'staging-db',checks:fullProbeChecks,received_at:new Date()},
  {node_id:'weave-stale-04',release_sha:sha,ready:true,database_fingerprint:'current-db',checks:fullProbeChecks,received_at:new Date(Date.now()-16*60*1000)},
  {node_id:'weave-legacy-05',release_sha:sha,ready:true,database_fingerprint:'current-db',checks:Object.fromEntries(Object.entries(fullProbeChecks).filter(([key])=>key!=='file_folder_entrance')),received_at:new Date()},
  {node_id:'weave-blocked-06',release_sha:sha,ready:true,database_fingerprint:'current-db',checks:{...fullProbeChecks,file_folder_entrance:false},received_at:new Date()},

 ]
 const get=new Function('getPool','requireWorkshopAuthorization','currentDatabaseEndpointFingerprint','NextResponse','process',probeCode+'\nreturn GET')(
  ()=>({query:async sql=>({rows:sql.includes('SELECT DISTINCT')?rows:[]})}),
  async()=>({authorized:true}),()=> 'current-db', {json:body=>body},
  {env:{WEAVE_RELEASE_SHA:sha,WEAVE_SOVEREIGN_PROBE_TOKEN:'private-probe-value'.repeat(3)}},
 )
 const state=await get({})
 assert.deepEqual(state.nodes.map(n=>n.ready),[true,false,false,false,false,false])
 assert.equal(state.setup.reportingConfigured,true)
 assert.equal(state.setup.productionDatabaseIdentified,true)
 assert.equal(state.setup.productionReleaseSha,sha)
 assert.ok(!JSON.stringify(state).includes('private-probe-value'))
 // Legacy and false-fourth reports remain admissible evidence but not ready.
 const stored=[]
 const expectedToken='x'.repeat(32)
 const db={query:async()=>({rows:[]}),connect:async()=>({query:async(sql,params)=>{if(sql.includes('INSERT INTO weave_sovereign_server_reports'))stored.push(params);return {rows:[]}},release(){}})}
 const post=new Function('getPool','createHash','timingSafeEqual','NextResponse','process',probeCode+'\nreturn POST')(
  ()=>db,require('node:crypto').createHash,require('node:crypto').timingSafeEqual,{json:(body,opts={})=>({body,status:opts.status??200})},{env:{WEAVE_SOVEREIGN_PROBE_TOKEN:expectedToken}}
 )
 const baseReport={nodeId:plan.node_id,provider:'weave-owned',releaseSha:sha,databaseFingerprint:null,observedAt:new Date().toISOString()}
 const submit=(checks,token=expectedToken)=>post(new Request('https://fixture.invalid/api/infrastructure/sovereign-probe',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({...baseReport,checks})}))
 assert.equal((await submit(fullProbeChecks,'incorrect')).status,401)
 const oldChecks=Object.fromEntries(Object.entries(fullProbeChecks).filter(([key])=>key!=='file_folder_entrance'))
 assert.deepEqual((await submit(oldChecks)).body,{success:true,recorded:true,ready:false})
 assert.equal(stored.at(-1)[5],false)
 assert.equal((await submit({...fullProbeChecks,file_folder_entrance:false})).body.ready,false)
 assert.equal((await submit({...fullProbeChecks,file_folder_entrance:'true'})).status,400)
 assert.equal((await submit(fullProbeChecks)).body.ready,true)
 assert.equal(stored.at(-1)[5],true)
 let candidate={node_id:plan.node_id,provider:'weave-owned',ready:true,release_sha:sha,database_fingerprint:'current-db',received_at:new Date(),checks:oldChecks}
 const suitable=new Function('getPool','currentDatabaseEndpointFingerprint','process',compiled+'\nreturn suitableCandidate')(
  ()=>({query:async()=>({rows:[candidate]})}),()=> 'current-db',{env:{WEAVE_RELEASE_SHA:sha}}
 )
 await assert.rejects(suitable(plan.node_id),/ready Weave-owned candidate/)
 candidate={...candidate,checks:{...fullProbeChecks,file_folder_entrance:false}}
 await assert.rejects(suitable(plan.node_id),/ready Weave-owned candidate/)
 candidate={...candidate,checks:fullProbeChecks}
 assert.equal((await suitable(plan.node_id)).sha,sha)

 console.log('Sovereign host verification: approved identity, exclusive routing, IPv6, network failures, media and pinned release passed')
})().catch(error=>{console.error(error);process.exitCode=1})
