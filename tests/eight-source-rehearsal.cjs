const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {spawnSync,execFileSync}=require('node:child_process')
const runner=path.resolve(__dirname,'../scripts/eight-source-rehearsal.cjs')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'eight-source-fixture-'))
const repo=path.join(tmp,'repo'),root=path.join(tmp,'disposable')
const git=process.platform==='win32'?execFileSync('where.exe',['git.exe'],{encoding:'utf8'}).split(/\r?\n/)[0].trim():execFileSync('which',['git'],{encoding:'utf8'}).trim()
const invoke=(args,cwd=repo)=>execFileSync(git,args,{cwd,stdio:['ignore','pipe','pipe'],encoding:'utf8'}).trim()
const digest=x=>crypto.createHash('sha256').update(x).digest('hex')
try{
 fs.mkdirSync(repo);fs.mkdirSync(root)
 fs.writeFileSync(path.join(root,'WEAVE_DISPOSABLE_SOURCE_ROOT'),'WEAVE SOURCE REHEARSAL ONLY')
 invoke(['init']);fs.mkdirSync(path.join(repo,'lib'))
 const original='export function value(){return 1}\n'
 fs.writeFileSync(path.join(repo,'lib','value.mjs'),original)
 fs.writeFileSync(path.join(repo,'lib','type.ts'),'export const value:number=1\n')
 fs.writeFileSync(path.join(repo,'lib','duplicate.js'),'const a = 1; const b = 1;\n')
 // Synthetic Git symlink object, even on Windows: no filesystem link needed.
 const blob=execFileSync(git,['hash-object','-w','--stdin'],{cwd:repo,input:'../value.mjs',encoding:'utf8'}).trim()
 invoke(['update-index','--add','--cacheinfo','120000,'+blob+',lib/link.mjs'])
 invoke(['add','lib/value.mjs','lib/type.ts','lib/duplicate.js'])
 invoke(['-c','user.name=Fixture','-c','user.email=fixture@invalid','commit','-m','fixture'])
 const baseline=invoke(['status','--porcelain']),revision=invoke(['rev-parse','HEAD']),plan=path.join(tmp,'plan.json')
 const marker=path.join(tmp,'MUST_NOT_EXECUTE')
 const base={revision,test:'syntax-only',files:[{path:'lib/value.mjs',originalSha256:digest(original),edits:[{before:'return 1',after:'return 2'}]}]}
 function test(spec,approval,output=root){
  const bytes=JSON.stringify(spec);fs.writeFileSync(plan,bytes)
  return spawnSync(process.execPath,[runner,git,repo,output,plan,approval??'REHEARSE '+digest(bytes)],{encoding:'utf8',timeout:20000,env:{...process.env,NODE_OPTIONS:''}})
 }
 const ok=test({...base,files:[{...base.files[0],edits:[{before:'return 1',after:'return 2'},{before:'export function',after:'import fs from "node:fs"; fs.writeFileSync('+JSON.stringify(marker)+',"bad"); export function'}]},{path:'lib/type.ts',originalSha256:digest('export const value:number=1\n'),edits:[{before:'=1',after:'=2'}]}]})
 assert.equal(ok.status,0,ok.stderr)
 const receipt=JSON.parse(ok.stdout)
 assert.equal(receipt.revision,revision);assert.equal(receipt.test,'syntax-only');assert.equal(receipt.passed,true);assert.equal(receipt.files.length,2)
 assert.equal(receipt.files[0].syntaxExit,0)
 assert(!fs.existsSync(marker),'Proposed module must not execute')
 const work=fs.readdirSync(root).find(n=>n.startsWith('weave-source-'))
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,work,'receipt.json'))),receipt)
 assert.equal(digest(fs.readFileSync(path.join(root,work,'lib','value.mjs'))),receipt.files[0].editedSha256)
 assert.equal(invoke(['status','--porcelain']),baseline);assert.equal(invoke(['rev-parse','HEAD']),revision)
 const bad=test({...base,files:[{...base.files[0],edits:[{before:'return 1',after:'return ('}]}]})
 assert.equal(bad.status,1,bad.stderr);assert.equal(JSON.parse(bad.stdout).passed,false)
 assert.equal(JSON.parse(bad.stdout).files[0].syntaxExit,1)
 const count=fs.readdirSync(root).length
 for(const [spec,approval] of [[base,'REHEARSE wrong'],[{...base,revision:'f'.repeat(40)}],[{...base,test:'npm test'}],
  [{...base,files:[{...base.files[0],path:'../escape.mjs'}]}],[{...base,files:[{...base.files[0],path:'lib/link.mjs'}]}],
  [{...base,files:[{...base.files[0],originalSha256:'a'.repeat(64)}]}],
  [{...base,files:[{path:'lib/duplicate.js',originalSha256:digest('const a = 1; const b = 1;\n'),edits:[{before:'= 1',after:'= 2'}]}]}]]){
  const r=test(spec,approval);assert.equal(r.status,2,r.stderr);assert.equal(fs.readdirSync(root).length,count)
 }
 assert.equal(test(base,undefined,repo).status,2)
 assert.equal(invoke(['status','--porcelain']),baseline)
 console.log('Eight source rehearsal: actual Git object pin, file digest, exact anchors, no module execution, syntax pass/fail receipts, symlink/traversal refusal, approval and workspace isolation passed.')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
