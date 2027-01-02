'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib')
const {parsePlan,safePath,crc32,zipEntries,entryData,packageInventory,stagePackage}=require('../selfhost/windows-release-stager.cjs')
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
const target='a'.repeat(40),prior='b'.repeat(40),digest='1'.repeat(64)
function zip(files,{descriptor=false,deflate=false}={}){
 const local=[],central=[];let offset=0
 for(const {name,data:input,attr=0x81a40020} of files){
  const nameBytes=Buffer.from(name),data=Buffer.from(input),compressed=deflate?zlib.deflateRawSync(data):data
  const h=Buffer.alloc(30),c=Buffer.alloc(46),d=descriptor?Buffer.alloc(16):Buffer.alloc(0)
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(descriptor?8:0,6);h.writeUInt16LE(deflate?8:0,8);h.writeUInt16LE(nameBytes.length,26)
  if(descriptor){d.writeUInt32LE(0x08074b50);d.writeUInt32LE(crc32(data),4);d.writeUInt32LE(compressed.length,8);d.writeUInt32LE(data.length,12)}
  else{h.writeUInt32LE(crc32(data),14);h.writeUInt32LE(compressed.length,18);h.writeUInt32LE(data.length,22)}
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(0x0314,4);c.writeUInt16LE(20,6);c.writeUInt16LE(descriptor?8:0,8);c.writeUInt16LE(deflate?8:0,10)
  c.writeUInt32LE(crc32(data),16);c.writeUInt32LE(compressed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(nameBytes.length,28);c.writeUInt32LE(attr,38);c.writeUInt32LE(offset,42)
  local.push(h,nameBytes,compressed,d);central.push(c,nameBytes);offset+=h.length+nameBytes.length+compressed.length+d.length
 }
 const cd=Buffer.concat(central),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(cd.length,12);e.writeUInt32LE(offset,16)
 return Buffer.concat([...local,cd,e])
}
function fixture({alterManifest,extra=[],targetSha=target,options}={}){
 const files=[{name:'release-sha.txt',data:targetSha+'\n'},{name:'node.exe',data:'fixture, not executable'},{name:'server.js',data:'fixture'},{name:'launch-candidate.cjs',data:'fixture'},{name:'lib/nested.txt',data:'hello'}]
 const inventory=files.map(f=>({path:f.name.replaceAll('/','\\'),sha256:sha(f.data),size:Buffer.byteLength(f.data)}))
 if(alterManifest)alterManifest(inventory)
 const all=[...files,{name:'candidate-files.json',data:JSON.stringify(inventory)},...extra],b=zip(all,options)
 return {b,plan:{jobId:'10000000-0000-4000-8000-000000000001',targetSha:target,previousSha:prior,workflowRun:1,artifactId:2,archiveBytes:b.length,archiveSha256:sha(b),manifestFiles:all.length-1,nodeSha256:digest,psqlSha256:digest,stagerSha256:digest,expiresAtUnix:Math.floor(Date.now()/1000)+600}}
}
function temp(t,plan,b){
 const tmp=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(path.join(tmp,'weave-stage-test-')),stage=path.join(root,'release-checkpoint-'+plan.targetSha.slice(0,7))
 fs.mkdirSync(stage);fs.writeFileSync(path.join(stage,'artifact-'+plan.artifactId+'-connector.zip'),b)
 t.after(()=>{const real=fs.realpathSync.native(root);assert.equal(path.dirname(real),tmp);assert.match(path.basename(real),/^weave-stage-test-/);fs.rmSync(real,{recursive:true,force:true})})
 return stage
}
test('exact local approval pin, strict shape and expiry',()=>{
 const {plan}=fixture(),raw=Buffer.from(JSON.stringify(plan))
 assert.deepEqual(parsePlan(raw,sha(raw),{production:false}),plan)
 assert.throws(()=>parsePlan(raw,'0'.repeat(64),{production:false}));assert.throws(()=>parsePlan(raw,sha(raw)))
 for(const altered of [{...plan,unexpected:'exec'},{...plan,expiresAtUnix:0},{...plan,expiresAtUnix:Math.floor(Date.now()/1000)+90000},{...plan,artifactId:'2'},{...plan,previousSha:target},{...plan,targetSha:target+';DROP'}]){
  const bytes=Buffer.from(JSON.stringify(altered));assert.throws(()=>parsePlan(bytes,sha(bytes),{production:false}))
 }
})
test('stored and deflated signed-descriptor ZIPs verify exact files',()=>{
 for(const options of [{},{descriptor:true,deflate:true}]){
  const {b,plan}=fixture({options}),{entries,inventory}=packageInventory(b,plan)
  assert.equal(entries.length,6)
  for(const e of entries)if(e.name!=='candidate-files.json')assert.equal(sha(entryData(b,e)),inventory.get(e.name))
 }
})
test('rejects traversal, streams, aliases, secrets, special files, duplicates',()=>{
 for(const n of ['../a','/a','C:/a','dir\\a','dir//a','dir/a.','dir/a ','dir/CON.txt','dir/CONIN$','dir/COM¹','dir/.env.production','dir/.npmrc','dir/a:stream','dir/FOO~1.txt'])assert.throws(()=>safePath(n))
 for(const names of [['A','a'],['Foo/a','foo/b'],['foo','FOO/bar'],['../tmp'],['dir/.env']])assert.throws(()=>zipEntries(zip(names.map(name=>({name,data:'x'})))))
 assert.throws(()=>zipEntries(zip([{name:'link',data:'x',attr:0xa1ff0000}])))
})
test('wrong identity, digest/size, inventory and malformed ZIP fail closed',()=>{
 const {b,plan}=fixture()
 assert.throws(()=>packageInventory(b,{...plan,archiveSha256:'2'.repeat(64)}));assert.throws(()=>packageInventory(b,{...plan,archiveBytes:b.length+1}))
 for(const f of [fixture({extra:[{name:'undeclared',data:'x'}]}),fixture({alterManifest:m=>m[0].path='..\\wrong'}),fixture({alterManifest:m=>m[1].size=1}),fixture({targetSha:'c'.repeat(40)})])assert.throws(()=>packageInventory(f.b,f.plan))
 const malformed=Buffer.from(b);malformed[0]=0xff;assert.throws(()=>zipEntries(malformed))
 const crcMismatch=Buffer.from(b),first=zipEntries(b)[0];crcMismatch[first.data]^=1;assert.throws(()=>entryData(crcMismatch,zipEntries(crcMismatch)[0]))
 const overlap=Buffer.from(b),cd=overlap.readUInt32LE(overlap.length-6),second=cd+46+overlap.readUInt16LE(cd+28);overlap.writeUInt32LE(0,second+42);assert.throws(()=>zipEntries(overlap))
})
test('stage writes exact receipt once, never replays',t=>{
 const {b,plan}=fixture({options:{descriptor:true,deflate:true}}),stage=temp(t,plan,b),result=stagePackage(stage,plan)
 assert.equal(result.stageOnly,true);assert.equal(result.manifestFiles,5)
 assert.equal(fs.readFileSync(path.join(stage,'candidate-package','lib','nested.txt'),'utf8'),'hello')
 const file=path.join(stage,'verified-package.json'),receipt=JSON.parse(fs.readFileSync(file,'utf8'))
 for(const k of ['releaseSha','workflowRun','artifactId','archiveBytes','archiveSha256','manifestFiles'])assert.equal(receipt[k],result[k])
 fs.writeFileSync(path.join(stage,'artifact-'+plan.artifactId+'-connector.zip'),'corrupted test archive');assert.throws(()=>stagePackage(stage,plan),/Existing release preparation/);assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),receipt)
})
test('bad inventory after start leaves marker but no candidate or receipt',t=>{
 const {b,plan}=fixture({alterManifest:m=>m.find(x=>x.path==='server.js').sha256='0'.repeat(64)}),stage=temp(t,plan,b)
 assert.throws(()=>stagePackage(stage,plan));assert.ok(fs.existsSync(path.join(stage,'eight-package-stage-started')))
 assert.ok(!fs.existsSync(path.join(stage,'verified-package.json'))&&!fs.existsSync(path.join(stage,'candidate-package')))
 assert.throws(()=>stagePackage(stage,plan),/Existing release preparation/)
})
test('existing candidate never overwritten',t=>{
 const {b,plan}=fixture(),stage=temp(t,plan,b)
 fs.mkdirSync(path.join(stage,'candidate-package'));fs.writeFileSync(path.join(stage,'candidate-package','sentinel'),'unchanged')
 assert.throws(()=>stagePackage(stage,plan),/Existing release preparation/)
 assert.equal(fs.readFileSync(path.join(stage,'candidate-package','sentinel'),'utf8'),'unchanged')
})
test('exact #666 archive full staging and repeat refusal',{skip:!process.env.WEAVE_STAGE_TEST_ARCHIVE},t=>{
 const b=fs.readFileSync(process.env.WEAVE_STAGE_TEST_ARCHIVE),plan={...fixture().plan,targetSha:'0909f534b35890bc5cbbfb3445bd4b3746060106',previousSha:'2b6cb0e75db1eb0d89d7e46081767bd490a40ead',workflowRun:53326911878,artifactId:18476179292,archiveBytes:94480360,archiveSha256:'90519e1338bc352b9a0cd76ce84375a592b787bcc50986a8afb3679efd5fea07',manifestFiles:12802}
 const stage=temp(t,plan,b),receipt=stagePackage(stage,plan)
 assert.equal(receipt.manifestFiles,12802);assert.equal(receipt.releaseSha,plan.targetSha)
 assert.throws(()=>stagePackage(stage,plan),/Existing release preparation/)
})
