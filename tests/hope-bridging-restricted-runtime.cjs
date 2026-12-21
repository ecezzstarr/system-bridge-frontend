const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), ts=require('typescript')
const f='lib/hope-bridging-schema.ts'
const js=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText
const scopes=fs.readFileSync('migrations/20261221_hope_bridging_runtime_privileges.sql','utf8')
function load(role,isReady){
  const exports={};const calls=[]
  const load=new Map([['@/lib/db',{getPool:()=>({query:async(sql)=>{
    calls.push(sql)
    if(role==='production')assert.doesNotMatch(sql,/\b(?:ALTER|CREATE|DROP|GRANT)\s+(?:TABLE|INDEX|CONSTRAINT|SELECT)/i)
    return {rows:[{ready:isReady()}]}
  }})}]])
  vm.runInNewContext(js,{exports,process:{env:{NODE_ENV:role}},require:name=>load.get(name)})
  return {...exports,calls}
}
async function main(){
  let migrated=false
  const p=load('production',()=>migrated)
  await assert.rejects(p.ensureHopeBridgingSchema(),/owner migrations/)
  migrated=true
  await Promise.all([p.ensureHopeBridgingSchema(),p.ensureHopeBridgingSchema()])
  assert.equal(p.calls.length,2,'Failed setup can retry, then successful verification is shared')
  assert.match(p.calls[1],/hope_bridging_jobs_price_range_check/)
  assert.match(p.calls[1],/hope_bridging_jobs_source_check/)
  assert.match(p.calls[1],/hope_bridging_events.*INSERT/)
  assert.match(p.calls[1],/hope_bridging_evidence.*DELETE/)
  assert.doesNotMatch(scopes,/GRANT\s+CREATE\b|ALTER\s+ROLE|OWNER\s+TO/i)
  assert.match(scopes,/GRANT SELECT, INSERT ON TABLE public\.hope_bridging_events TO weave_app/)
  const d=load('development',()=>false)
  await d.ensureHopeBridgingSchema()
  assert.match(d.calls[0],/CREATE TABLE IF NOT EXISTS hope_bridging_jobs/)
  console.log('PASS: production Bridging only checks owner migrations and narrow runtime access; local development bootstrap preserved')
}
main().catch(error=>{console.error(error);process.exitCode=1})
