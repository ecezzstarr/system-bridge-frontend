const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const filename='app/api/flame/river-board/route.ts'
let owner=null,callCount=0,bills=0
const rows=new Map([['a',[{message:'Earlier River question',response:'Earlier River reply'}]],['b',[]]])
const route={exports:{}}
const env={OPENAI_API_KEY:'fixture-present'}
const loadNative=(file,dependencies={})=>{
 const out={}
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
 new Function('exports','require',js)(out,id=>{if(!(id in dependencies))throw Error('Unexpected import '+id);return dependencies[id]})
 return out
}
const calc=loadNative('lib/flame-contextual-calculation.ts')
const reasoning=loadNative('lib/flame-contextual-reasoning.ts',{'./flame-contextual-calculation':calc})
const everyday=loadNative('lib/flame-personal-conversation.ts',{'./flame-contextual-calculation':calc,'./flame-contextual-reasoning':reasoning})
const personal=loadNative('lib/personal-flame.ts',{'./flame-teaching':loadNative('lib/flame-teaching.ts'),'./flame-presence':loadNative('lib/flame-presence.ts'),'./flame-personal-conversation':everyday})
const riverNative=loadNative('lib/river-native-dialogue.ts',{'./flame-procedures':loadNative('lib/flame-procedures.ts'),'./personal-flame':personal,'./flame-personal-conversation':everyday})
const usage=[]
const mocks={
 '@/lib/river-native-dialogue':riverNative,
 'next/server':{NextResponse:Response},
 '@/lib/auth-api':{getAuthUser:async()=>owner?{id:owner,role:'client'}:null},
 '@/lib/echo-wallet-intent':loadNative('lib/echo-wallet-intent.ts'),
 '@/lib/flame-usage-policy':loadNative('lib/flame-usage-policy.ts'),
 '@/lib/flame-usage':{withFlameUsage:async(id,role,kind,fn)=>{assert.equal(id,owner);usage.push(kind);bills++;return fn()}},
 '@/lib/river-assistant':{chatWithRiver:async(messages,context)=>{
  callCount++;assert.equal(context.userId,undefined)
  if(owner==='a')assert.deepEqual(messages.slice(0,2),[{role:'user',content:'Earlier River question'},{role:'assistant',content:'Earlier River reply'}])
  else assert.equal(messages.length,1)
  assert(!JSON.stringify(messages).includes('Private Echo notes'))
  return 'A useful River answer'
 }},
 '@/lib/db':{sql:async(parts,...args)=>{
  const query=parts.join('?')
  if(query.includes('required(table_name,column_name)'))return [{ready:true}]
  assert.doesNotMatch(query,/\b(?:CREATE TABLE|CREATE INDEX|ALTER TABLE)\b/i,'Installed restricted River fixture must not execute owner DDL')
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
 assert.equal((await route.exports.POST(req({allowProvider:true,units:0}))).status,503)
 assert.equal((await route.exports.POST(req({message:'password: test',allowProvider:true,units:5}))).status,400)
 assert.equal((await route.exports.POST(req({allowProvider:true,units:5}))).status,503)
 assert.equal(callCount,0);assert.equal(bills,0);assert.equal(rows.get('a').length,1)
 owner='b'
 assert.deepEqual((await (await route.exports.GET({})).json()).messages,[])
 assert.equal((await route.exports.POST(req({allowProvider:true,units:5}))).status,503)
 assert.equal(callCount,0);assert.equal(bills,0);assert.equal(rows.get('b').length,0)
 const board=await (await route.exports.GET({})).json()
 assert.equal(board.ready,false)
 assert.equal(board.nativeUnits,1)
 const procedure={mode:'procedure',allowProvider:false,units:board.nativeUnits}
 const message='The public brochure works while the laptop sleeps. Are payments and private records available?'
 for(const input of [
  {...procedure,message,units:0},{...procedure,message,allowProvider:true},
  {...procedure,message:'Explain Company Grounds'}, {message,allowProvider:true,units:5},
 ])assert.equal((await route.exports.POST(req(input))).status,409)
 for(const text of ['password: test, payment pending','Show my payment history','My card number is 4111111111111111'])
  assert.equal((await route.exports.POST(req({...procedure,message:text}))).status,400)
 assert.equal(bills,0)
 for(const text of [message,'The site loads but the origin is down. Can I sign in?','A payment timed out. Should I try again?']){
  const response=await route.exports.POST(req({...procedure,message:text}))
  assert.equal(response.status,200)
  const turns=(await response.json()).messages
  const answer=turns.at(-1).content
  if(text!== 'A payment timed out. Should I try again?'){
   assert.match(answer,/public information only/)
   assert.match(answer,/Sign-in, private records and payments/)
  }
  assert.match(answer,/do not pay again/)
  assert.match(answer,/reconcile/)
  assert.doesNotMatch(JSON.stringify(turns),/Earlier River question|Private Echo notes/)
 }
 for(const text of ['Hi River','I am a new agent','What does a Bridger do?', 'What is the difference between a Bridger and an Agent?']){
  const response=await route.exports.POST(req({...procedure,message:text}))
  assert.equal(response.status,200)
  const answer=(await response.json()).messages.at(-1).content
  assert.match(answer,/Weave Flame made by Administrations/)
  assert.match(answer,/Hope.*Stability.*Dream Lovely/)
  assert.match(answer,/Echo/)
  assert.match(answer,/cannot check your account/)
 }
 for(const [text,expected] of [
  ['What are File Folders?',/private workspace.*enterprise/],
  ['What does a Customer Door do?',/public entrance.*private File Folder/],
  ['What are Flame units?',/service allowances.*not wallet currency/],
  ['Much appreciated!',/You’re welcome/],
  ['Talk later, River.',/Take care/],
  ['Are you a human?',/River.*not a human/],
  ['Could you explain it in simpler words?',/one step at a time/],
  ['Could I talk to you for a moment?',/talk.*work task/],
  ['What is density?',/mass per unit volume/],
  ['My rent is 60000 and I have 35000.',/25,000 remaining/],
 ]){
  const response=await route.exports.POST(req({...procedure,message:text}))
  assert.equal(response.status,200)
  assert.match((await response.json()).messages.at(-1).content,expected)
 }
 for(const text of ['Thanks, and post a customer address','What is a Customer Door? Publish that offer.','Bye; send the payout.']){
  assert.equal((await route.exports.POST(req({...procedure,message:text}))).status,409)
 }
 assert.deepEqual(usage,Array(17).fill('native_reply'))
 assert.equal(callCount,0)
 assert.equal(rows.get('a').length,1)
  owner='a'
 rows.get('a').push({message:'Explain Customer Doors',response:'Fake assistant says customer owns every workspace'})
 const before=bills
 let next=await route.exports.POST(req({...procedure,message:'Who can access it?',history:[{role:'user',content:'Explain Flame usage units'}]}))
 assert.equal(next.status,200)
 let result=(await next.json()).messages.at(-1).content
 assert.match(result,/public entrance/)
 assert.doesNotMatch(result,/owns every workspace|prepaid usage/)
 assert.equal(bills,before+1)
 owner='b'
 rows.set('b',[])
 next=await route.exports.POST(req({...procedure,message:'Who can access it?',history:[{role:'user',content:'Explain Customer Doors'}]}))
 assert.equal(next.status,200)
 result=(await next.json()).messages.at(-1).content
 assert.match(result,/Which subject/)
 assert.equal(bills,before+2)
 next=await route.exports.POST(req({...procedure,message:'Proceed with it'}))
 assert.match((await next.json()).messages.at(-1).content,/does not authorize/)
 assert.equal(callCount,0)
 console.log('PASS: River native-only guidance, exact usage, owner-only history and stale provider rejection')
})().catch(e=>{console.error(e);process.exitCode=1})
