const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const crypto=require('node:crypto')
const ts=require('typescript')
const {Pool}=require('pg')
const vm=require('node:vm')
function load(path,bindings={}){
 const exports={}
 vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>{if(!(name in bindings))throw Error('Unexpected import '+name);return bindings[name]},URL,Response,Buffer,process,Headers,TextDecoder})
 return exports
}
const embedded=process.env.WEAVE_TEST_PGLITE_MODULE,url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
if(!embedded&&(!url||new URL(url).pathname!=='/weave_switch_test'||!['localhost','127.0.0.1'].includes(new URL(url).hostname)))throw Error('Disposable loopback database only')
;(async()=>{
 const pool=embedded?null:new Pool({connectionString:url,max:1})
 const pg=embedded?new (require(embedded).PGlite)():null
 const client=pg??await pool.connect()
 const db={query:(q,v)=>client.query(q,v),connect:async()=>({query:(q,v)=>client.query(q,v),release(){}})}
 const ddl=q=>pg?pg.exec(q):client.query(q)
 const name='movies_'+crypto.randomBytes(5).toString('hex')
 const roles=Object.fromEntries(['agent','bridger','admin','client','legion'].map(role=>[role,{id:crypto.randomUUID(),role,username:role+'-fixture'}]))
 let actor=null
 process.env.WEAVE_CARRIER_GUEST_SECRET='test-only-carrier-visitor-secret'
 try{
  await ddl(`CREATE ROLE ${name}; CREATE SCHEMA ${name}; SET search_path=${name},pg_catalog;`)
  await ddl(readFileSync('db/migrations/20261225_carrier_movie_moderation.sql','utf8'))
  await ddl(`GRANT USAGE ON SCHEMA ${name} TO ${name}; GRANT SELECT,INSERT,UPDATE ON carrier_movie_posts,carrier_movie_comments TO ${name}; SET ROLE ${name};`)
  assert.equal((await db.query("SELECT has_schema_privilege(current_schema(),'CREATE') AS allowed")).rows[0].allowed,false)
  const player=load('lib/carrier-public-player.ts')
  const lib=load('lib/carrier-movie-moderation.ts',{'node:crypto':crypto,'./carrier-public-player':player})
  const guest=load('lib/carrier-guest.ts',{'node:crypto':crypto})
  const issued=guest.carrierGuest(new Headers(),process.env.WEAVE_CARRIER_GUEST_SECRET)
  const preserved=guest.carrierGuest(new Headers({cookie:issued.cookie.split(';')[0]}),process.env.WEAVE_CARRIER_GUEST_SECRET)
  assert.equal(preserved.actor.id,issued.actor.id);assert.equal(preserved.cookie,undefined)
  const forged=guest.carrierGuest(new Headers({cookie:issued.cookie.split(';')[0].slice(0,-1)+'z'}),process.env.WEAVE_CARRIER_GUEST_SECRET)
  assert.notEqual(forged.actor.id,issued.actor.id)
  const route=load('app/api/carrier/movies/route.ts',{'next/server':{NextResponse:Response},'@/lib/carrier-guest':guest,'@/lib/auth-api':{getAuthUser:async()=>actor},'@/lib/db':{getPool:()=>db},'@/lib/carrier-movie-moderation':lib,'@/lib/request-origin':{trustedMutationOrigin:r=>r.headers.get('origin')!=='https://evil.test'}})
  const request=(params='',body=null,evil=false)=>{const u='https://fixture.invalid/api/carrier/movies'+params;const r=new Request(u,{method:body?'POST':'GET',headers:evil?{'origin':'https://evil.test'}:{},...(body?{body:JSON.stringify(body)}:{})});r.nextUrl=new URL(u);return r}
  const post=async(body,status=200,evil=false)=>{const r=await route.POST(request('',body,evil));assert.equal(r.status,status,JSON.stringify(await r.clone().json()));return r.json()}
  const get=async(params='',status=200)=>{const r=await route.GET(request(params));assert.equal(r.status,status);return r.json()}
  const suggestion={action:'suggest',sourceUrl:'https://youtu.be/abcdefghijk',title:'Synthetic comedy',creator:'Fixture creator',description:'Synthetic only',category:'comedy',attributionConfirmed:true}
  await post(suggestion,401);await get('',401)
  await post({action:'comment',postId:'11111111-1111-4111-8111-111111111111',body:'x'.repeat(9000)},413)
  const streamed=new Request('https://fixture.invalid/api/carrier/movies',{method:'POST',duplex:'half',body:new ReadableStream({start(c){c.enqueue(new Uint8Array(5000));c.enqueue(new Uint8Array(5000));c.close()}})})
  assert.equal((await route.POST(streamed)).status,413)
  actor=roles.client;await post(suggestion,403)
  actor=roles.legion;await post(suggestion,403)
  actor=roles.agent;await post(suggestion,403,true)
  await post({...suggestion,sourceUrl:'https://evil.test/video.mp4'},400)
  await post({...suggestion,attributionConfirmed:false},400)
  const p=(await post(suggestion)).result;assert.equal(p.state,'pending')
  await post({...suggestion,sourceUrl:'https://www.youtube.com/watch?v=abcdefghijk'},409)
  assert.equal((await lib.listCuratedMoviePosts(db)).length,0)
  actor=roles.bridger;assert.equal((await get()).posts.length,0)
  await post({action:'moderate_post',id:p.id,state:'published',reviewConfirmed:true},403)
  actor=roles.agent;assert.equal((await get()).posts.length,1)
  actor=roles.admin;assert.equal((await get()).posts.length,1)
  await post({action:'moderate_post',id:p.id,state:'published'},400)
  await post({action:'moderate_post',id:p.id,state:'published',reviewConfirmed:true})
  await post({action:'moderate_post',id:p.id,state:'published',reviewConfirmed:true},409)
  const published=await lib.listCuratedMoviePosts(db);assert.equal(published.length,1);assert.equal(published[0].media.key,'youtube:abcdefghijk')
  assert.equal(published[0].submitted_by,undefined)
  actor=null;assert.equal((await get('?postId='+p.id)).comments.length,0)
  const visitor=(await post({action:'comment',postId:p.id,body:'Hello from Carrier'})).result
  assert.equal(visitor.state,'pending')
  await post({action:'moderate_comment',id:visitor.id,state:'published',reviewConfirmed:true},401)
  actor=roles.client;await post({action:'comment',postId:p.id,body:'x'.repeat(501)},400)
  const c=(await post({action:'comment',postId:p.id,body:'Synthetic feedback'})).result;assert.equal(c.state,'pending')
  await post({action:'moderate_comment',id:c.id,state:'published',reviewConfirmed:true},403)
  assert.equal((await get('?postId='+p.id)).comments.length,0)
  for(let n=0;n<4;n++)await post({action:'comment',postId:p.id,body:'Fixture '+n})
  await post({action:'comment',postId:p.id,body:'Rate limited'},429)
  actor=roles.admin;assert.equal((await get()).comments.length,6)
  await post({action:'moderate_comment',id:c.id,state:'published',reviewConfirmed:true})
  await post({action:'moderate_comment',id:visitor.id,state:'published',reviewConfirmed:true})
  actor=null
  const publicComments=(await get('?postId='+p.id)).comments
  assert.equal(publicComments.length,2);const clientComment=publicComments.find(c=>c.public_name==='client-fixture');assert.equal(clientComment.author_id,undefined);assert.equal(clientComment.body,'Synthetic feedback');assert.ok(publicComments.some(c=>c.public_name.startsWith('Carrier visitor')))
  // A visitor cookie cannot confer a company position, and even rotating guest cookies cannot flood moderation.
  for(let n=0;n<99;n++)await db.query("INSERT INTO carrier_movie_comments(id,post_id,author_id,public_name,body,guest) VALUES($1,$2,$3,'Fixture visitor','Synthetic rate fixture',true)",[crypto.randomUUID(),p.id,crypto.randomUUID()])
  actor=null;await post({action:'comment',postId:p.id,body:'Global guest rate gate'},429)
  await post({action:'suggest',sourceUrl:'https://youtu.be/abcdefghijk',title:'Unauthorized suggestion'},401)
  actor=roles.admin;await post({action:'moderate_post',id:p.id,state:'removed'})
  assert.equal((await lib.listCuratedMoviePosts(db)).length,0)
  assert.equal((await lib.listRemovedMovieKeys(db,['youtube:abcdefghijk','youtube:unknown1234']))[0],'youtube:abcdefghijk')
  const replays=[{media:{key:'youtube:abcdefghijk'},title:'Removed duplicate'},{media:{key:'youtube:unknown1234'},title:'Other published replay'}]
  const feed=await lib.combineCarrierMovieFeed(db,replays)
  assert.equal(feed.moderationAvailable,true);assert.equal(feed.posts.map(p=>p.title).join(','),'Other published replay')
  const unavailable=await lib.combineCarrierMovieFeed({query:async()=>{throw Error('Unavailable')}},replays)
  assert.equal(unavailable.moderationAvailable,false);assert.equal(unavailable.posts.length,0,'Unchecked replays cannot bypass removal when moderation is unavailable')
  assert.equal((await get('?postId='+p.id)).comments.length,0)
  actor=roles.bridger;await post({action:'comment',postId:p.id,body:'Not available'},404)
  console.log('PASS Carrier Movie Center: restricted database role, official source, role isolation, deduplication, native moderated comments, bounded requests, rate cap, removal and no public private IDs.')
 }finally{
  await ddl(`RESET ROLE; SET search_path=public; DROP SCHEMA IF EXISTS ${name} CASCADE; DROP ROLE IF EXISTS ${name};`).catch(()=>{})
  if(pg)await pg.close();else{client.release();await pool.end()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
