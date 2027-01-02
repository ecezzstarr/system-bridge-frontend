const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {stripTypeScriptTypes}=require('node:module')
const crypto=require('node:crypto')
const root=path.resolve(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
function load(pool,trainingExchange){
 const source=stripTypeScriptTypes(read('lib/weave-laptop-worker.ts').replace(/\r\n/g,'\n').replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'})
 return new Function('getPool','createHash','randomBytes','trainingExchange',source+'\nreturn {eightReadOriginEvidence,cleanOrigin,cleanLaptopSnapshot,readLaptopJson,queueLaptopJob,createLaptopPairing,pairLaptop,laptopExchange,revokeLaptop,laptopState,operatorIds}')(
  ()=>pool,crypto.createHash,crypto.randomBytes,trainingExchange)
}
module.exports={load}
if(require.main===module)(async()=>{
 const lib=load({query:()=>{throw Error('Unexpected DB access')}})
 assert.deepEqual(lib.cleanLaptopSnapshot({windows:true,wslInstalled:false,memoryGiB:7.94,logicalProcessors:4,
  token:'never-transmit',hostname:'private-device',address:'private-ip',freeDiskGiB:Infinity,administrator:'true'}),
  {windows:true,wslInstalled:false,logicalProcessors:4,memoryGiB:7.9})
 assert.equal(lib.cleanLaptopSnapshot({windows:true,residentWorker:true,setupAllowed:false,administrator:false,originProbeAllowed:true}).residentWorker,true)
 assert.equal(lib.cleanLaptopSnapshot({windows:true,residentWorker:true,setupAllowed:true,administrator:false,originProbeAllowed:true}).residentWorker,undefined)
 assert.equal(lib.cleanLaptopSnapshot({residentWorker:true,setupAllowed:false,administrator:false,originProbeAllowed:true,sourceRehearsalAllowed:true}).residentWorker,undefined)
 const resident={residentWorker:true,setupAllowed:false,administrator:false,originProbeAllowed:true}
 const telemetry={networkRoutesChecked:true,ipv4DefaultRoutePresent:true,ipv6DefaultRoutePresent:false,defaultRouteTableChanged:true,powerRecoverySafe:false}
 assert.deepEqual(lib.cleanLaptopSnapshot({...resident,...telemetry,routeHash:'private',nextHop:'private-address',carrier:'private',edgeAddress:'private'}),{setupAllowed:false,administrator:false,originProbeAllowed:true,residentWorker:true,...telemetry})
 assert.deepEqual(lib.cleanLaptopSnapshot({...telemetry,windows:true}),{windows:true})
 assert.deepEqual(lib.cleanLaptopSnapshot({...resident,...telemetry,networkRoutesChecked:false}),{...resident,networkRoutesChecked:false,powerRecoverySafe:false})
 assert.equal(lib.cleanLaptopSnapshot({...resident,...telemetry,setupAllowed:true}).defaultRouteTableChanged,undefined)
 const absent={status:'unverified',release:null,checks:null}
 const tunnel={status:'tunnel_1033',release:null,checks:null}
 assert.deepEqual(lib.cleanOrigin({loopback:absent,canonical:tunnel}),{loopback:absent,canonical:tunnel})
 assert.throws(()=>lib.cleanOrigin({loopback:tunnel,canonical:absent}),/Invalid origin observation/)
 assert.throws(()=>lib.cleanOrigin({loopback:absent,canonical:{...tunnel,release:'a'.repeat(40)}}),/cannot assert readiness/)
 const legacy={status:'ready',release:'a'.repeat(40),checks:{database:true,accounts:true,media:true}}
 const full={...legacy,checks:{...legacy.checks,fileFolders:true}}
 const blocked={...full,status:'blocked',checks:{...full.checks,fileFolders:false}}
 assert.deepEqual(lib.cleanOrigin({loopback:legacy,canonical:full}),{loopback:absent,canonical:full})
 assert.deepEqual(lib.cleanOrigin({loopback:full,canonical:legacy}),{loopback:full,canonical:absent})
 assert.deepEqual(lib.cleanOrigin({loopback:blocked,canonical:full}),{loopback:blocked,canonical:full})
 assert.throws(()=>lib.cleanOrigin({loopback:{...blocked,status:'ready'},canonical:full}),/Inconsistent/)
 assert.throws(()=>lib.cleanOrigin({loopback:{...full,checks:{...full.checks,fileFolders:'true'}},canonical:full}),/Invalid origin observation/)

 assert.throws(()=>lib.cleanLaptopSnapshot([]),/status report/)
 assert.deepEqual(await lib.readLaptopJson(new Request('https://local.test',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"poll"}'})),{action:'poll'})
 await assert.rejects(lib.readLaptopJson(new Request('https://local.test',{method:'POST',body:'{}'})),e=>e.status===415)
 await assert.rejects(lib.readLaptopJson(new Request('https://local.test',{method:'POST',headers:{'Content-Type':'application/json'},body:'[]'})),e=>e.status===400)
 await assert.rejects(lib.readLaptopJson(new Request('https://local.test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'x'.repeat(9000)})})),e=>e.status===413)
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
 await assert.rejects(lib.queueLaptopJob(id,id,'run_command','RUN'),/supported operation/)
 await assert.rejects(lib.queueLaptopJob(id,id,'__proto__','RUN'),/supported operation/)
 await assert.rejects(lib.queueLaptopJob(id,id,'install_linux','CHECK LAPTOP'),/exact operation/)
 await assert.rejects(lib.createLaptopPairing(id,'Laptop','YES'),/CONNECT LAPTOP/)
 await assert.rejects(lib.pairLaptop('guess'),e=>e.status===401)
 await assert.rejects(lib.laptopExchange('a'.repeat(64),{action:'exec',command:'anything'}),/Unsupported worker/)
 const saved=process.env.WEAVE_WORKSHOP_ADMIN_IDS
 try{
  process.env.WEAVE_WORKSHOP_ADMIN_IDS='not-a-uuid';assert.deepEqual(lib.operatorIds(),[])
  process.env.WEAVE_WORKSHOP_ADMIN_IDS=id;assert.deepEqual(lib.operatorIds(),[id])
 }finally{if(saved===undefined)delete process.env.WEAVE_WORKSHOP_ADMIN_IDS;else process.env.WEAVE_WORKSHOP_ADMIN_IDS=saved}
 // Actual owner-scoped native Eight receipt interpretation. No host or DB action.
 const originalHost=process.env.WEAVE_HOST_PROVIDER,originalDevice=process.env.WEAVE_ORIGIN_LAPTOP_DEVICE_ID,originalSha=process.env.WEAVE_RELEASE_SHA
 try{
  process.env.WEAVE_HOST_PROVIDER='windows';process.env.WEAVE_ORIGIN_LAPTOP_DEVICE_ID=id;process.env.WEAVE_RELEASE_SHA='a'.repeat(40)
  const verified={status:'ready',release:'a'.repeat(40),checks:{database:true,accounts:true,media:true,fileFolders:true}}
  const row={last_seen_at:new Date(),snapshot:{...resident,...telemetry},status:'succeeded',expected_release:'a'.repeat(40),finished_at:new Date(),origin_evidence:{loopback:verified,canonical:tunnel}}
  const eight=load({query:async(statement,args)=>statement.includes('pg_catalog.pg_constraint')?{rows:[{ready:true}]}:(assert.deepEqual(args.slice(0,2),[id,id]),assert.match(statement,/d.created_by=\$2::uuid/),{rows:[row]})})
  let answer=await eight.eightReadOriginEvidence(id)
  assert.match(answer,/Cloudflare Tunnel error 1033/)
  assert.match(answer,/IPv4 present, IPv6 absent/)
  assert.match(answer,/AC\/battery guard blocks recovery/)
  assert.doesNotMatch(answer,/Both paths report matching readiness/)
  row.origin_evidence={loopback:verified,canonical:verified}
  answer=await eight.eightReadOriginEvidence(id)
  assert.match(answer,/fileFolders ready/)
  assert.match(answer,/Both paths report matching readiness/)
  row.origin_evidence={loopback:blocked,canonical:verified}
  answer=await eight.eightReadOriginEvidence(id)
  assert.match(answer,/fileFolders blocked/)
  assert.doesNotMatch(answer,/Both paths report matching readiness/)
  row.origin_evidence={loopback:legacy,canonical:verified}
  assert.match(await eight.eightReadOriginEvidence(id),/Local application readiness is unverified/)
  row.origin_evidence.loopback=absent
  answer=await eight.eightReadOriginEvidence(id)
  assert.match(answer,/Local application readiness is unverified/)
  row.last_seen_at=new Date(Date.now()-1000000)
  answer=await eight.eightReadOriginEvidence(id)
  assert.equal(answer,'No fresh worker heartbeat. I cannot verify the computer.')
 }finally{
  for(const [key,v] of [['WEAVE_HOST_PROVIDER',originalHost],['WEAVE_ORIGIN_LAPTOP_DEVICE_ID',originalDevice],['WEAVE_RELEASE_SHA',originalSha]]){if(v===undefined)delete process.env[key];else process.env[key]=v}
 }
 const worker=read('public/host/weave-laptop-worker.ps1')
 const wiring=read('tests/wiring.cjs')
 const normalizeSource=wiring.slice(wiring.indexOf('function normalizeLocal('),wiring.indexOf('\nfunction matches('))
 const normalize=new Function('fs','path','root',normalizeSource+'\nreturn normalizeLocal')(fs,path,root)
 assert.equal(normalize('/host/weave-laptop-worker.ps1'),null,'Existing worker download is a public asset')
 assert.equal(normalize('/host/weave-laptop-worker.ps1?v=1'),null)
 assert.equal(normalize('/host/definitely-missing-worker.ps1'),'/host/definitely-missing-worker.ps1','Missing downloads must still fail wiring')
 const denied={status:401}
 const adminSource=stripTypeScriptTypes(read('app/api/admin/laptop-worker/route.ts').replace(/\r\n/g,'\n').replace(/^import .*\n/gm,'').replace(/^export /gm,''),{mode:'transform'})
 const admin=new Function('requireWorkshopAuthorization',adminSource+'\nreturn {GET,POST}')(
  async()=>({authorized:false,response:denied}))
 const malicious={get body(){throw Error('An unauthorized request body must not be consumed')}}
 assert.equal(await admin.GET(malicious),denied)
 assert.equal(await admin.POST(malicious),denied)
 assert.doesNotMatch(worker,/Invoke-Expression|Invoke-Command|ScriptBlock::Create|DownloadString|Set-ExecutionPolicy|Restart-Computer|\$job\.(command|script|arguments|url)/i)
 assert.match(worker,/-MaximumRedirection 0/)
 assert.match(worker,/function Invoke-ResidentStep/)
 assert.match(worker,/if\(\$null -ne \$State.pending\)/)
 assert.match(worker,/residentWorker=\$true/)
 const installer=read('public/host/install-eight-resident.ps1')
 assert.match(installer,/-RunLevel Limited/)
 assert.match(installer,/-LogonType Interactive/)
 assert.match(installer,/INSTALL EIGHT RESIDENT/)
 assert.match(installer,/Resolve-ResidentInterpreter \$PSHOME \$PSVersionTable\.PSEdition/)
 assert.match(installer,/Get-AuthenticodeSignature -LiteralPath \$candidate/)
 assert.match(installer,/ExpectedPowerShellSha256/)
 assert.match(installer,/Resident interpreter digest changed/)
 assert.match(installer,/-Execute \$runtime\.path/)
 assert.doesNotMatch(installer,/System32\\WindowsPowerShell\\v1\.0/)
 assert.doesNotMatch(installer,/ExecutionPolicy Bypass|Invoke-Expression|Restart-Computer|New-NetFirewallRule/i)
 assert.match(worker,/Export-Clixml/)
 assert.match(worker,/SetAccessRuleProtection\(\$true,\$false\)/)
 assert.match(worker,/param\(\[switch\]\$Pair,\[switch\]\$AllowSetup/)
 if(process.platform!=='win32'){
  const normalized=worker.replace(/\r\n/g,'\n')
  const dockerSetup=normalized.split("$DockerSetup=@'\n")[1]?.split("\n'@")[0]
  assert.ok(dockerSetup,'Fixed Docker installation script is present')
  require('node:child_process').execFileSync('bash',['-n'],{input:dockerSetup,timeout:10000})
 }
 for(const route of ['app/api/admin/laptop-worker/route.ts','app/api/system/laptop-worker/route.ts']){
  assert.doesNotMatch(read(route),/execSync|spawn\(|child_process/)
 }
 assert.match(read('app/api/admin/laptop-worker/route.ts'),/requireWorkshopAuthorization/)
 assert.match(read('proxy.ts'),/pathname==='\/api\/system\/laptop-worker'/)
 assert.match(read('lib/weave-code-workshop.ts'),/weave-laptop-worker/)
 console.log('Laptop worker: bounded input, private telemetry, strict operations, authorization and credential boundaries passed')
})().catch(error=>{console.error(error);process.exitCode=1})
