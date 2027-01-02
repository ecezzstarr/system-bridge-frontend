'use strict'
// Local preparation only: no network, database access, process launch, or cutover.
// The checked caller establishes owner approval and the existing queued ledger.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const {TextDecoder}=require('node:util')
const sha=/^[a-f0-9]{40}$/, digest=/^[a-fA-F0-9]{64}$/, uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const decoder=new TextDecoder('utf-8',{fatal:true})
const MAX_ARCHIVE=150000000,MAX_FILE=128*1024*1024,MAX_TOTAL=1024*1024*1024,MAX_ENTRIES=60000
const keys=['jobId','targetSha','previousSha','workflowRun','artifactId','archiveBytes','archiveSha256','manifestFiles','nodeSha256','psqlSha256','stagerSha256','expiresAtUnix']
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
function parsePlan(raw,pin,{production=true,now=Date.now()}={}){
 assert.match(pin,digest);assert.ok(raw.length<=4096&&hash(raw)===pin.toLowerCase(),'Local stage plan digest differs')
 const p=JSON.parse(decoder.decode(raw))
 assert.ok(p&&Object.getPrototypeOf(p)===Object.prototype)
 assert.deepEqual(Object.keys(p).sort(),keys.slice().sort())
 assert.match(p.jobId,uuid);assert.match(p.targetSha,sha);assert.match(p.previousSha,sha);assert.notEqual(p.targetSha,p.previousSha)
 for(const k of ['archiveSha256','nodeSha256','psqlSha256','stagerSha256'])assert.match(p[k],digest)
 for(const k of ['workflowRun','artifactId'])assert.ok(integer(p[k],1,Number.MAX_SAFE_INTEGER))
 assert.ok(integer(p.archiveBytes,production?80000000:22,MAX_ARCHIVE)&&integer(p.manifestFiles,production?12000:1,MAX_ENTRIES-1))
 assert.ok(integer(p.expiresAtUnix,1,4102444800)&&p.expiresAtUnix*1000>now&&p.expiresAtUnix*1000<=now+86400000,'Local plan approval is expired or too far in future')
 return p
}
function safePath(name,{manifest=false}={}){
 assert.equal(typeof name,'string');if(manifest)name=name.replaceAll('\\','/')
 assert.ok(name.length>0&&name.length<=240&&name.normalize('NFC')===name&&name[0]!=='/'&&!name.includes('\\'))
 for(const part of name.split('/'))assert.ok(part.length>0&&part.length<=180&&part!=='.'&&part!=='..'
    &&!/[\u0000-\u001f\u007f<>:"|?*]/u.test(part)&&!/[. ]$/.test(part)&&!/^ |~[0-9]/.test(part)&&!/ \./.test(part)
    &&!/^(?:con|conin\$|conout\$|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(part)
    &&!/^\.env/i.test(part)&&part.toLowerCase()!=='.npmrc','Unsafe Windows package path')
 return name
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let b=0;b<8;b++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0})
function crc32(b){let c=0xffffffff;for(let i=0;i<b.length;i++)c=(c>>>8)^crcTable[(c^b[i])&255];return (c^0xffffffff)>>>0}
function pathIndex(names){
 const files=new Map(),dirs=new Map()
 for(const n of names){
  const key=n.toUpperCase();assert.ok(!files.has(key)&&!dirs.has(key),'Duplicate or file-directory alias');files.set(key,n)
  const parts=n.split('/')
  while(parts.length>1){parts.pop();const d=parts.join('/'),k=d.toUpperCase();assert.ok(!files.has(k)&&(!dirs.has(k)||dirs.get(k)===d),'Windows directory alias');dirs.set(k,d)}
 }
}
// Strict single-disk ZIP subset emitted by GitHub Actions: stored/deflate,
// signed descriptors, no encryption/ZIP64, special files, or hidden local data.
function zipEntries(b){
 assert.ok(Buffer.isBuffer(b)&&b.length>=22&&b.length<=MAX_ARCHIVE)
 const u16=i=>b.readUInt16LE(i),u32=i=>b.readUInt32LE(i),eo=b.length-22
 assert.ok(u32(eo)===0x06054b50&&u16(eo+4)===0&&u16(eo+6)===0&&u16(eo+20)===0,'Unsupported ZIP end record')
 const count=u16(eo+10),start=u32(eo+16),length=u32(eo+12)
 assert.ok(count===u16(eo+8)&&integer(count,1,MAX_ENTRIES)&&start+length===eo)
 let p=start,total=0;const entries=[]
 for(let i=0;i<count;i++){
  assert.ok(p+46<=eo&&u32(p)===0x02014b50,'Invalid ZIP directory')
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),size=u32(p+24)
  const nameLength=u16(p+28),extraLength=u16(p+30),commentLength=u16(p+32),attr=u32(p+38),offset=u32(p+42),end=p+46+nameLength+extraLength+commentLength
  assert.ok(end<=eo&&u16(p+34)===0&&(flags&~0x808)===0&&[0,8].includes(method))
  assert.ok(size<=MAX_FILE&&compressed<=MAX_ARCHIVE&&total+size<=MAX_TOTAL);total+=size
  assert.ok([0,0x8000].includes((attr>>>16)&0xf000)&&!(attr&0x10))
  const nameBytes=b.subarray(p+46,p+46+nameLength),name=safePath(decoder.decode(nameBytes))
  assert.ok(offset+30<=start&&u32(offset)===0x04034b50&&u16(offset+6)===flags&&u16(offset+8)===method)
  const localName=u16(offset+26),data=offset+30+localName+u16(offset+28)
  assert.ok(data<=start&&localName===nameLength&&b.subarray(offset+30,offset+30+localName).equals(nameBytes))
  let next=data+compressed;assert.ok(next<=start)
  if(flags&8){
   assert.ok(next+16<=start&&u32(next)===0x08074b50&&u32(next+4)===crc&&u32(next+8)===compressed&&u32(next+12)===size)
   assert.ok(u32(offset+14)===0&&u32(offset+18)===0&&u32(offset+22)===0);next+=16
  }else assert.ok(u32(offset+14)===crc&&u32(offset+18)===compressed&&u32(offset+22)===size)
  if(method===0)assert.equal(compressed,size)
  entries.push({name,method,crc,size,data,compressed,offset,next});p=end
 }
 assert.equal(p,eo);pathIndex(entries.map(e=>e.name))
 let next=0
 for(const e of entries.slice().sort((a,b)=>a.offset-b.offset)){assert.equal(e.offset,next,'Overlapping or hidden local ZIP data');next=e.next}
 assert.equal(next,start);return entries
}
function entryData(b,e){
 const compressed=b.subarray(e.data,e.data+e.compressed)
 const data=e.method===0?compressed:zlib.inflateRawSync(compressed,{maxOutputLength:Math.max(1,e.size)})
 assert.ok(data.length===e.size&&crc32(data)===e.crc,'ZIP entry CRC/size differs');return data
}
function packageInventory(b,plan){
 assert.ok(b.length===plan.archiveBytes&&hash(b)===plan.archiveSha256.toLowerCase(),'Approved archive digest/size differs')
 const entries=zipEntries(b),map=new Map(entries.map(e=>[e.name,e]))
 assert.ok(map.has('candidate-files.json')&&map.has('release-sha.txt')&&entries.length===plan.manifestFiles+1)
 const raw=entryData(b,map.get('candidate-files.json'));assert.ok(raw.length<=16*1024*1024)
 const manifest=JSON.parse(decoder.decode(raw));assert.ok(Array.isArray(manifest)&&manifest.length===plan.manifestFiles)
 const inventory=new Map()
 for(const m of manifest){
  assert.ok(m&&Object.getPrototypeOf(m)===Object.prototype);assert.deepEqual(Object.keys(m).sort(),['path','sha256','size'])
  const n=safePath(m.path,{manifest:true});assert.match(m.sha256,digest)
  assert.ok(n!=='candidate-files.json'&&!inventory.has(n)&&map.get(n)?.size===m.size&&integer(m.size,0,MAX_FILE));inventory.set(n,m.sha256.toLowerCase())
 }
 assert.equal(inventory.size,entries.length-1)
 for(const n of map.keys())assert.ok(n==='candidate-files.json'||inventory.has(n),'Unlisted archive entry')
 assert.ok(inventory.has('node.exe')&&inventory.has('server.js')&&inventory.has('launch-candidate.cjs'))
 assert.equal(decoder.decode(entryData(b,map.get('release-sha.txt'))).trim(),plan.targetSha)
 return {entries,inventory}
}
function regular(file,dir=false){
 const s=fs.lstatSync(file);assert.ok(!s.isSymbolicLink()&&(dir?s.isDirectory():s.isFile()),'Local release input must be regular')
 const actual=fs.realpathSync.native(file),canonical=path.resolve(file)
 assert.equal(process.platform==='win32'?actual.toLowerCase():actual,process.platform==='win32'?canonical.toLowerCase():canonical,'Local input traverses a link')
 return s
}
function present(p){try{fs.lstatSync(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
function exclusive(file,data){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,data);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}
function stagePackage(stage,plan){
 regular(stage,true);assert.equal(path.basename(stage),'release-checkpoint-'+plan.targetSha.slice(0,7))
 const candidate=path.join(stage,'candidate-package'),preparing=path.join(stage,'candidate-package-preparing')
 const receipt=path.join(stage,'verified-package.json'),marker=path.join(stage,'eight-package-stage-started')
 const assertUnused=()=>assert.ok(![candidate,preparing,receipt,marker].some(p=>present(p)),'Existing release preparation requires local inspection')
 assertUnused()
 const archive=path.join(stage,'artifact-'+plan.artifactId+'-connector.zip');assert.equal(regular(archive).size,plan.archiveBytes)
 const b=fs.readFileSync(archive),{entries,inventory}=packageInventory(b,plan)
 assertUnused()
 exclusive(marker,JSON.stringify({jobId:plan.jobId,targetSha:plan.targetSha,archiveSha256:plan.archiveSha256.toLowerCase()}))
 fs.mkdirSync(preparing,{mode:0o700})
 for(const e of entries){
  const data=entryData(b,e)
  if(e.name!=='candidate-files.json')assert.equal(hash(data),inventory.get(e.name),'File inventory digest differs')
  const output=path.join(preparing,...e.name.split('/'));fs.mkdirSync(path.dirname(output),{recursive:true,mode:0o700});exclusive(output,data)
  const persisted=regular(output)
  assert.equal(persisted.size,e.size)
  assert.equal(hash(fs.readFileSync(output)),hash(data),'Persisted package file differs from verified bytes')
 }
 // No final candidate until every entry has passed. An interrupted publication
 // leaves a one-use marker requiring inspection, never automated replay.
 assert.ok(!present(candidate)&&!present(receipt));fs.renameSync(preparing,candidate)
 const evidence={releaseSha:plan.targetSha,previousSha:plan.previousSha,workflowRun:plan.workflowRun,artifactId:plan.artifactId,archiveBytes:plan.archiveBytes,
  archiveSha256:plan.archiveSha256.toLowerCase(),manifestFiles:plan.manifestFiles,jobId:plan.jobId,stageOnly:true}
 exclusive(receipt,JSON.stringify(evidence)+'\n');return evidence
}
function main(){
 assert.equal(process.platform,'win32','Windows preparation only')
 const [stage,pin,approve]=process.argv.slice(2);assert.equal(process.argv.length,5);assert.match(pin,digest)
 assert.equal(approve,'PREPARE PACKAGE '+pin.toLowerCase())
 const planFile=path.join(stage,'approved-package-stage-plan.json');regular(planFile)
 const result=stagePackage(stage,parsePlan(fs.readFileSync(planFile),pin))
 console.log(JSON.stringify({status:'package_staged',releaseSha:result.releaseSha,artifactId:result.artifactId,manifestFiles:result.manifestFiles,stageOnly:true}))
}
if(require.main===module){try{main()}catch{console.error('Package preparation refused or interrupted. Inspect the local stage; no automatic replay.');process.exitCode=1}}
module.exports={parsePlan,safePath,crc32,zipEntries,entryData,packageInventory,stagePackage}
