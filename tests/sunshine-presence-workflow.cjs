// Run against an isolated PostgreSQL test DB, or a disposable in-memory PGlite.
// WEAVE_PGLITE_MODULE may point at a test-only PGlite installation.
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {randomUUID} = require('node:crypto')
const vm = require('node:vm')
const ts = require('typescript')
function load(file,deps={}) {
  const result = ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const module = {exports:{}}
  vm.runInNewContext(result.outputText,{module,exports:module.exports,require: id => {
    if (!(id in deps)) throw Error('Unexpected dependency: '+id)
    return deps[id]
  }})
  return module.exports
}

async function main() {
  const helper = load('lib/sunshine-presence.ts')
  assert.equal(helper.sunshinePresenceIntent("I want to go to university but I have no funds and accommodation."),true)
  assert.equal(helper.sunshinePresenceIntent('Open my Sunshine support case'),true)
  assert.equal(helper.sunshinePresenceIntent('Write a story: I want to go to university but have no money'),false)
  assert.equal(helper.sunshinePresenceIntent('Show my Customer Door'),false)
  const echoSource=readFileSync('app/api/personal-flame/route.ts','utf8')
  const dependencies=Object.fromEntries([...echoSource.matchAll(/from ['"]([^'"]+)['"]/g)].map(match=>[match[1],{}]))
  const capabilities = load('lib/flame-capabilities.ts', {
    '@/lib/flame-visual-briefs': load('lib/flame-visual-briefs.ts'),
  })
  const writes=[]
  Object.assign(dependencies,{
    'next/server':{NextResponse:{json:(body,opts)=>({body,...opts})}},
    '@/lib/auth-api':{getAuthUser:async()=>({id:randomUUID(),role:'bridger'})},
    '@/lib/db':{getPool:()=>{throw Error('Sunshine intake must not read physical jobs')},sql:async(parts,...values)=>{writes.push([parts.join(''),values]);return []}},
    '@/lib/sunshine-presence':helper,
    '@/lib/echo-sunshine-entry':{echoSunshineEntryIntent:()=>false},
    '@/lib/echo-physical-jobs':load('lib/echo-physical-jobs.ts'),
    '@/lib/flame-capabilities':capabilities,
    '@/lib/echo-operation-adapters':{echoOperationAdapter:()=>null},
    '@/lib/personal-flame':{PERSONAL_FLAME_MAX_MESSAGE:4000},
    '@/lib/echo-wallet-intent':{echoWalletSecretMention:()=>false,echoWalletTool:()=>null},
    '@/lib/river-assistant':{chatWithRiver:()=>{throw Error('Private intake must never use the model')}},
  })
  const echo=load('app/api/personal-flame/route.ts',dependencies)
  const disclosed='I want to go to university but I have no funds or accommodation.'
  const say=(previewOnly)=>echo.POST({json:async()=>({message:disclosed,previewOnly,allowExternal:true})})
  const preview = await say(true)
  assert.equal(preview.status,200,JSON.stringify(preview.body))
  assert.equal(preview.body.movement,null)
  assert.equal(writes.length,0)
  const proposed=await say(false)
  assert.equal(proposed.status,200)
  assert.equal(proposed.body.movement.directions[0].href,helper.SUNSHINE_PRESENCE_PATH)
  assert.match(proposed.body.movement.summary,/Nothing has been sent/)
  assert.equal(writes.filter(([query])=>query.includes('INSERT INTO weave_personal_flame_turns')).length,1)
  assert(!JSON.stringify(writes).includes(disclosed),'Raw disclosure must not be persisted')
  assert(!JSON.stringify(writes).includes('weave_sunshine_presence_cases'),'Conversation must not open a cases transaction')

  const client = process.env.WEAVE_PGLITE_MODULE
    ? new (require(process.env.WEAVE_PGLITE_MODULE).PGlite)()
    : new (require('pg').Client)({connectionString:process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL})
  if (!process.env.WEAVE_PGLITE_MODULE) {
    assert(process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL,'Use a dedicated disposable test database.')
    await client.connect()

  }
  let namespace
  try {
    if (!process.env.WEAVE_PGLITE_MODULE) {
      namespace = 'presence_test_'+randomUUID().replaceAll('-','')
      await client.query('CREATE SCHEMA '+namespace)
      await client.query('SET search_path TO '+namespace+',pg_catalog')
    }
    await client.query('CREATE TABLE users(id uuid PRIMARY KEY,role text NOT NULL,is_active boolean NOT NULL DEFAULT true)')
    const actors = ['client','bridger','admin','admin'].map(role=>({id:randomUUID(),role}))
    for (const a of actors) await client.query('INSERT INTO users(id,role) VALUES ($1,$2)',[a.id,a.role])
    const [owner,other,admin,nextAdmin] = actors
    const route = load('app/api/sunshine/presence/route.ts',{
      'next/server':{NextResponse:{json:(body,opts)=>({body,...opts})}},
      '@/lib/auth-api':{getAuthUser:async req=>req.auth},
      '@/lib/db':{sql:async (parts,...args)=>{
        const result = await client.query(parts.reduce((text,part,index)=>text+(index?'$'+index:'')+part,''),args)
        return result.rows
      }},
      '@/lib/sunshine-presence':helper,
    })
    const req = (auth,body,view) => ({auth,json:async()=>body,nextUrl:new URL('https://test.example/api/sunshine/presence'+(view?'?view='+view:''))})
    const cases = async (auth,view) => (await route.GET(req(auth,null,view))).body.cases
    const id = randomUUID(), id2 = randomUUID()
    const summary = 'I need help mapping my university fees and accommodation.'
    const create = {action:'create',id,kind:'education',summary}
    const act = (who,action,revision,extra={})=>route.POST(req(who,{id,action,revision,...extra}))
    assert.equal((await route.GET(req(null))).status,401)
    assert.equal((await route.GET(req(other,null,'queue'))).status,403)
    assert.equal((await route.POST(req(owner,create))).status,201)
    assert.equal((await route.POST(req(owner,create))).status,200)
    assert.equal((await route.POST(req(owner,{...create,summary:'A different summary cannot reuse the same reference.'}))).status,409)
    assert.equal((await cases(owner)).length,1)
    assert.equal((await cases(other)).length,0)
    assert.equal((await cases(admin,'queue')).length,0)
    assert.equal((await act(other,'share',0,{shareWithAdministrations:true})).status,409)
    assert.equal((await act(owner,'share',0)).status,422)
    assert.equal((await act(owner,'reflect',0,{reflection:'Private discovery: I can coordinate a study group.'})).status,200)
    assert.equal((await act(owner,'share',1,{shareWithAdministrations:true})).status,200)
    const [queued] = await cases(admin,'queue')
    assert.equal(queued.summary,summary)
    assert.equal(Object.hasOwn(queued,'private_reflection'),false)
    assert.equal(Object.hasOwn(queued,'owner_id'),false)
    assert.equal((await act(other,'start_review',2)).status,403)
    assert.equal((await act(admin,'start_review',2)).status,200)
    assert.equal((await cases(nextAdmin,'queue')).length,0)
    assert.equal((await act(nextAdmin,'answer',3,{note:'A non-assigned reviewer cannot reply.'})).status,409)
    await client.query('UPDATE users SET is_active=false WHERE id=$1',[admin.id])
    const [available] = await cases(nextAdmin,'queue')
    assert.equal(available.state,'submitted')
    assert.equal((await act(nextAdmin,'start_review',3)).status,200)
    assert.equal((await act(nextAdmin,'answer',4,{note:'Gather your academic dates and accommodation cost estimates.'})).status,200)
    const [saved] = await cases(owner)
    assert.equal(saved.state,'answered')
    assert.match(saved.review_note,/academic dates/)
    assert.match(saved.private_reflection,/study group/)
    assert.equal((await cases(nextAdmin,'queue')).length,0)
    assert.equal((await act(owner,'withdraw',5)).status,200)
    assert.equal((await cases(owner))[0].state,'withdrawn')

    assert.equal((await route.POST(req(owner,{...create,id:id2}))).status,201)
    assert.equal((await act(owner,'share',0,{id:id2,shareWithAdministrations:true})).status,200)
    assert.equal((await act(owner,'withdraw',1,{id:id2})).status,200)
    assert.equal((await act(nextAdmin,'start_review',1,{id:id2})).status,409)
    assert.equal((await cases(nextAdmin,'queue')).length,0)
    assert.equal((await cases(owner)).length,2)
    console.log('PASS: Sunshine intent, private draft, replay, consent, role isolation, reviewer reassignment, response, reload, withdrawal and private reflection.')
  } finally {
    if (namespace) await client.query('DROP SCHEMA '+namespace+' CASCADE')
    if (process.env.WEAVE_PGLITE_MODULE) await client.close()
    else await client.end()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
