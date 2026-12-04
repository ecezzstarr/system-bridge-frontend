const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {spawnSync}=require('node:child_process')
const read=p=>fs.readFileSync(p,'utf8')
let ts
try{ts=require('typescript')}catch(e){if(process.env.WEAVE_TEST_USE_NODE_TYPE_STRIP!=='1')throw e}
function transpile(code){
 if(ts)return ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const names=[]
 const output=require('node:module').stripTypeScriptTypes(code)
  .replace(/^import \{([^}]+)\} from (.+)$/gm,'const {$1}=require($2)')
  .replace(/^export (const|function) (\w+)/gm,(_,kind,name)=>{names.push(name);return kind+' '+name})
 return output+'\nObject.assign(exports,{'+names.join(',')+'})'
}
const phone={}
vm.runInNewContext(transpile(read('lib/weave-phone-setup.ts')),{exports:phone})
const digest='a'.repeat(64),sha='b'.repeat(40)
assert.equal(phone.phoneStagingRelease('ghcr.io/weave/staging:latest',sha),null)
assert.equal(phone.phoneStagingRelease('ghcr.io/weave/staging@sha256:'+digest+'; echo bad',sha),null)
assert.equal(phone.phoneStagingRelease('ghcr.io/weave/staging@sha256:'+digest+'\n',sha),null)
assert.equal(phone.phoneStagingRelease('ghcr.io/weave/staging@sha256:'+digest,sha+'\n'),null)
assert.equal(phone.phoneStageCommands(null),null)
const pin=phone.phoneStagingRelease('ghcr.io/weave/staging@sha256:'+digest,sha)
const cmd=phone.phoneStageCommands(pin)
assert(cmd.install.includes('pkg install -y proot-distro'))
assert(cmd.install.includes(pin.image))
assert(!cmd.start.includes('pkg install'))
for(const command of [cmd.install,cmd.start]){
 assert.match(command,/uname -m/)
 assert.match(command,/env -i.*HOSTNAME=127\.0\.0\.1 PORT=3100/)
 assert(!/DATABASE_URL|JWT_SECRET|ssh|sudo|rm -rf/.test(command))
 assert.equal(spawnSync('sh',['-n'],{input:command}).status,0)
}
for(const [phrase,step] of [['Set up this phone','prepare'],['Check this phone','check'],['Check the local preview','verify'],['How do I stop it?','stop'],['Pair this phone for training','training']])assert.equal(phone.phoneFlameStep(phrase),step)
assert.equal(phone.phoneFlameStep('go ahead and deploy production'),null)
const environment={}
vm.runInNewContext(transpile(read('lib/flame-environment.ts')),{exports:environment,require:name=>{
 if(name==='@/lib/weave-phone-setup')return phone
 if(name==='@/lib/weave-action-search')return {
  getWeaveSearchDirectory:role=>role==='admin'?[{title:'Phone Setup Workshop',href:phone.PHONE_SETUP_ROUTE}]:[],
  isWeaveSearchRole:role=>['admin','bridger','agent','client','legion'].includes(role),
  searchWeaveActions:()=>[]
 }
 throw Error('Unexpected import '+name)
}})
const intent=environment.flameOperationIntent('Set up this phone')
assert.equal(intent.kind,'navigate')
assert.equal(intent.query,phone.PHONE_SETUP_ROUTE)
assert.equal(environment.flameNavigate('admin',intent.query,intent.auto).navigate,phone.PHONE_SETUP_ROUTE)
assert.equal(environment.flameNavigate('client',intent.query,intent.auto).state,'blocked')
const api=read('app/api/admin/phone-setup/route.ts')
assert(api.indexOf('await requireWorkshopAuthorization')<api.indexOf('process.env.WEAVE_PHONE_STAGING_IMAGE'))
assert(!api.includes('export async function POST'))
const guide=read('app/(app)/admin/phone-setup/page.tsx')
assert(guide.includes('Ask Flame about phone setup')&&guide.includes('phoneFlameStep(value)'))
assert(guide.includes('process check only')&&guide.includes('No staging release is pinned yet.'))
assert(read('lib/weave-action-search.ts').includes("if(role==='admin')entries.push({title:PHONE_SETUP_TITLE"))
console.log('Native Flame phone setup, read-only authority, and loopback launcher verified')
