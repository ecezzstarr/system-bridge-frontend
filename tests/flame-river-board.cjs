const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const filename='app/api/flame/river-board/route.ts'
let owner=null,callCount=0,bills=0
const rows=new Map([['a',[{message:'Earlier River question',response:'Earlier River reply'}]],['b',[]]])
const route={exports:{}}
const env={OPENAI_API_KEY:'fixture-present'}
const mocks={
 'next/server':{NextResponse:Response},
 '@/lib/auth-api':{getAuthUser:async()=>owner?{id:owner,role:'client'}:null},
 '@/lib/echo-wallet-intent':{echoWalletTool:()=>null,echoWalletSecretMention:text=>text.startsWith('password:')},
 '@/lib/flame-usage-policy':{flameUsageCost:()=>5},
 '@/lib/flame-usage':{withFlameUsage:async(id,role,kind,fn)=>{assert.equal(id,owner);assert.equal(kind,'model_reply');bills++;return fn()}},
 '@/lib/river-assistant':{chatWithRiver:async(messages,context)=>{
  callCount++;assert.equal(context.userId,undefined)
  if(owner==='a')assert.deepEqual(messages.slice(0,2),[{role:'user',content:'Earlier River question'},{role:'assistant',content:'Earlier River reply'}])
  else assert.equal(messages.length,1)
  assert(!JSON.stringify(messages).includes('Private Echo notes'))
  return 'A useful River answer'
 }},
 '@/lib/db':{sql:async(parts,...args)=>{
  const query=parts.join('?')
  if(query.includes('SELECT message,response'))return [...rows.get(args[0])].reverse()
  if(query.includes('INSERT INTO'))rows.get(args[0]).push({message:args[1],response:args[2]})
  return []
 }},
}
const js=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
new Function('module','exports','require','process',js)(route,route.exports,id=>mocks[id],{env})
const req=body=>({json:async()=>({message:'Explain Company Grounds',...body,history:'Private Echo notes'})})
;(async()=>{
 assert.equal((await route.exports.GET({})).status,401)
 assert.equal((await route.exports.POST(req({allowProvider:true,units:5}))).status,401)
 owner='a'
 assert.equal((await route.exports.POST(req({}))).status,409)
 assert.equal((await route.exports.POST(req({allowProvider:true,units:0}))).status,409)
 assert.equal((await route.exports.POST(req({message:'password: test',allowProvider:true,units:5}))).status,400)
 assert.equal(callCount,0)
 const first=await route.exports.POST(req({allowProvider:true,units:5}))
 assert.equal(first.status,200)
 assert.equal((await first.json()).messages.at(-1).content,'A useful River answer')
 owner='b'
 assert.deepEqual((await (await route.exports.GET({})).json()).messages,[])
 await route.exports.POST(req({allowProvider:true,units:5}))
 assert.equal(callCount,2);assert.equal(bills,2);assert.equal(rows.get('a').length,2);assert.equal(rows.get('b').length,1)
 delete env.OPENAI_API_KEY
 assert.equal((await route.exports.POST(req({allowProvider:true,units:5}))).status,503)
 assert.equal(bills,2)
 console.log('PASS: River model consent, usage, owner-only history and separate model context')
})().catch(e=>{console.error(e);process.exitCode=1})
