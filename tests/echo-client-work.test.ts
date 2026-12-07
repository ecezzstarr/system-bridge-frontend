import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import ts from 'typescript'
import type {NextRequest} from 'next/server'
import type * as Work from '../lib/echo-client-work'
const user='11111111-1111-4111-8111-111111111111'
const other='22222222-2222-4222-8222-222222222222'
const build='33333333-3333-4333-8333-333333333333'
const secondBuild='44444444-4444-4444-8444-444444444444'
const focus='client-build:'+build
const request={headers:new Headers({authorization:'Bearer fixture'})} as NextRequest
const source=ts.transpileModule(readFileSync('lib/echo-client-work.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText

function setup(){
  const env={session:user,folder:'FF-OWNER' as string|null,activation:null as {status:string}|null,tier:'standard',focus:null as string|null,switchBeforeWrite:null as string|null,notes:new Map<string,string>(),last:'',builds:[
    {id:build,title:'Bakery Customer Door',status:'building',completes_at:'2026-12-10T15:00:00Z'},
  ]}
  const queries:string[]=[]
  const sql=async(strings:TemplateStringsArray,...values:unknown[])=>{
    const q=strings.join('?');queries.push(q)
    if(q.includes('CREATE TABLE'))return []
    if(q.includes('FROM echo_client_build_focus x'))return env.focus&&env.folder?[{build_id:env.focus,file_number:env.folder}]:[]
    if(q.includes('SELECT f.file_number'))return env.folder?[{file_number:env.folder}]:[]
    if(q.includes('INSERT INTO echo_client_build_focus')){
      assert.deepEqual(values.slice(0,2),[user,env.folder]);env.focus=String(values[2]);return []
    }
    if(q.includes('INSERT INTO echo_client_build_steps')){
      assert.match(q,/WITH selected AS MATERIALIZED/)
      assert.match(q,/FOR UPDATE/)
      assert.match(q,/FROM selected x/)
      const [clientId,fileNumber,buildId,requestId,note]=values as string[]
      assert.deepEqual([clientId,fileNumber],[user,env.folder])
      if(env.switchBeforeWrite){env.focus=env.switchBeforeWrite;env.switchBeforeWrite=null}
      if(env.focus!==buildId||env.notes.has(requestId)||env.last===note)return []
      env.notes.set(requestId,note);env.last=note;return [{id:env.notes.size}]
    }
    if(q.includes('SELECT next_step'))return env.last?[{next_step:env.last}]:[]
    if(q.includes('SELECT id,title,status,completes_at')){
      assert.deepEqual(values.slice(0,2),[user,env.folder])
      if(values.length===2)return env.builds
      return env.builds.filter(row=>values[2]?row.id===values[3]:row.title.toLowerCase()===String(values[4]).toLowerCase())
    }
    throw Error('Unexpected SQL')
  }
  const imports:Record<string,object>={
    '@/lib/client-file-folder':{getFileFolderDb:()=>sql},
    '@/lib/client-vault':{resolveClientToken:async()=>env.session},
    '@/lib/pro-file-folder-activation':{getProActivationState:async()=>env.activation},
    '@/lib/client-file-folder-tier':{resolveVerifiedClientFileFolderTier:async()=>env.tier},
  }
  const mod={} as typeof Work
  new Function('exports','require',source)(mod,(key:string)=>imports[key])
  const run=(message:string,requestId='request-1',focusValue:string|null=null)=>{
    const intent=mod.echoClientIntent(message);assert.ok(intent)
    return mod.runEchoClient(request,user,intent,{requestId,focus:focusValue})
  }
  return {env,queries,mod,run}
}

test('recognizes Client build commands and never interprets payment/publishing as a note',()=>{
  const {mod}=setup()
  assert.deepEqual(mod.echoClientIntent('Review my File Folder builds'),{kind:'list'})
  assert.deepEqual(mod.echoClientIntent('Resume my File Folder work'),{kind:'resume'})
  assert.deepEqual(mod.echoClientIntent('Inspect build “Bakery Customer Door”'),{kind:'select',target:'Bakery Customer Door'})
  assert.equal(mod.echoClientIntent('publish the door and pay the supplier'),null)
  assert.equal(mod.echoClientIntent('save build next step: '+'a'.repeat(501)),null)
})

test('locks reads and durable notes to Client session and owned active File Folder',async()=>{
  const {env,run,queries,mod}=setup()
  env.session=other
  assert.match((await run('show my builds')).text,/Sign in as the File Folder owner/)
  assert.equal(queries.length,0)
  env.session=user
  env.folder=null
  assert.match((await run('show my builds')).text,/active File Folder/)
  env.folder='FF-OWNER'
  env.activation={status:'pending'}
  assert.match((await run('show my builds')).text,/Finish Pro activation/)
  env.tier='premium'
  assert.match((await run('show my builds')).text,/Bakery Customer Door/)
  assert.equal((await run('inspect build Bakery Customer Door')).focus,focus)
  assert.deepEqual(await mod.echoClientSnapshot(user,request),{focus})
  assert.match((await run('Resume my File Folder work')).text,/recorded status: building/)
  const saved=await run('save build next step: Review its stock copy.','request-note1',focus)
  assert.equal(saved.performed,true)
  assert.match(saved.text,/build status was not changed/)
  assert.equal((await run('save build next step: Review its stock copy.','request-note1',focus)).performed,false)
  assert.equal((await run('save build next step: Review its stock copy.','request-note2',focus)).performed,false)
  assert.equal((await run('save build next step: Review the delivery text.','request-note3',focus)).performed,true)
  assert.equal((await run('save build next step: Review its stock copy.','request-note1',focus)).performed,false)
  assert.equal(env.notes.size,2)
  assert.match((await run('resume build')).text,/Review the delivery text/)
  assert.ok(queries.some(q=>q.includes('ON CONFLICT(client_id,request_id) DO NOTHING')))
  assert.ok(queries.every(q=>!q.includes('UPDATE client_file_folder_builds')))
})

test('a missing or foreign build focus cannot write a note',async()=>{
  const {env,run}=setup()
  const result=await run('save build next step: Should not save.','request-note4','client-build:'+other)
  assert.match(result.text,/No matching build/)
  assert.equal(result.performed,false)
  assert.equal(env.notes.size,0)
})

test('a note needs explicit focus and cannot target a stale owned build in another tab',async()=>{
  const {env,run,queries}=setup()
  env.builds.push({id:secondBuild,title:'Workshop',status:'building',completes_at:'2026-12-12T15:00:00Z'})
  await run('inspect build Bakery Customer Door')
  assert.match((await run('save build next step: No implicit writes.','request-0001')).text,/Select one/)
  assert.equal(queries.filter(q=>q.includes('INSERT INTO echo_client_build_steps')).length,0)
  env.switchBeforeWrite=secondBuild
  const raced=await run('save build next step: Must not be saved.','request-0002',focus)
  assert.equal(raced.performed,false)
  assert.match(raced.text,/selected build changed/)
  assert.equal(env.notes.size,0)
  assert.equal((await run('resume my build','request-resume',focus)).focus,'client-build:'+secondBuild)
  const forged=await run('save build next step: Old focus should fail.','request-0003',focus)
  assert.equal(forged.performed,false)
  const active=await run('save build next step: Correct current build.','request-0004','client-build:'+secondBuild)
  assert.equal(active.performed,true)
  assert.equal(env.notes.size,1)
})
