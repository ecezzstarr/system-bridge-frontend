import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {Client} from 'pg'
import {NextRequest} from 'next/server'
import {personalFlameListeningReply,personalFlameModelContext,type PersonalFlameMessage} from '../lib/personal-flame'
import {echoCorpusGuidance} from '../lib/echo-corpus-guidance'
import {draftFromTopic,planChange} from '../lib/rain-and-dance'

const memory='The scent of roasted fish reminded me of how my family used to gather. We hardly see each other anymore.'
const purpose='I want to bring my family together again.'
const draft={...draftFromTopic(purpose),people:'My sisters',circumstances:'One of us works Saturdays.'}

test('a recollection stays personal and a direction can emerge over several turns',()=>{
  const history:PersonalFlameMessage[]=[]
  function talk(content:string){
    const {text,guided}=personalFlameListeningReply(content,history)
    assert.equal(guided,false)
    history.push({role:'user',mode:'native',conversationOnly:true,content},
      {role:'assistant',mode:'native',conversationOnly:true,content:text})
    return text
  }
  assert.match(talk(memory),/memory/)
  assert.equal(draftFromTopic(memory).step,'')
  assert.match(draftFromTopic('I started learning to paint.').step,/exercise/)
  assert.match(talk('The way we sat together.'),/keep from that time/)
  assert.doesNotMatch(talk('Please just listen.'),/plan|task|workshop|job/i)
  assert.match(talk(purpose),/Who.*time or place.*Plan from this/)
  assert.match(draft.step,/Ask who/)
  assert.doesNotMatch(talk('Yes'),/saved|sent|confirmed/i)
  assert.deepEqual(personalFlameModelContext(history,'new',true),[{role:'user',content:'new'}])
  assert.match(talk('What is Rain and Dance?'),/Country Formation.*Loop 2/)
  assert.match(talk('What is Sunshine Mechanized Wealth?'),/Loop 1.*Burning River/)
})

test('ordinary work and single-workshop participation do not require moving into Lifestyle',()=>{
  for(const q of ['Can I stay in Hope for years without Lifestyle?', 'Do I need Lifestyle to work as a Bridger?', 'Is Lifestyle compulsory?']){
    const reference=echoCorpusGuidance(q,'bridger')
    assert.match(reference?.guidance||'',/optional.*Hope.*Stability.*Legion/)
    assert.deepEqual(reference?.directions,[])
  }
  assert.match(echoCorpusGuidance('Explain Weave','client')!.guidance,/single page, workshop/)
  assert.match(echoCorpusGuidance('Explain Loop 2','agent')!.guidance,/Sunshine.*Burning River.*Rain and Dance.*Country Formation.*My plans/)
  assert.equal(echoCorpusGuidance('Can I stay in Hope without Lifestyle? Approve my application','bridger'),null)
})

test('plan fields are bounded and an ordinary chat or workshop command cannot save a plan',()=>{
  for(const value of [null,{},'yes',{message:'Track: walk'}, {action:'start',draft:{...draft,step:' '}},
    {action:'start',draft:{...draft,step:'withdraw'}},{action:'start',draft:{...draft,people:'otp: 123'}},
    {action:'start',draft:{...draft,purpose:'x'.repeat(401)}},
    {action:'continue',id:randomUUID(),result:'ok',step:''},{action:'finish',id:randomUUID(),result:'',step:''}]){
    assert.equal(planChange(value),null)
  }
  assert.deepEqual(planChange({action:'start',userId:'other',draft:{...draft,history:[memory]}}),{action:'start',draft})
})

const url=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
test('real Echo routes keep private plans outside message context, enforce ownership and allow only one next revision',{skip:!url},async()=>{
  const parsed=new URL(url!)
  assert(['127.0.0.1','localhost'].includes(parsed.hostname))
  const db=new Client({connectionString:url})
  await db.connect()
  const schema='rain_test_'+randomUUID().replaceAll('-','')
  await db.query('CREATE SCHEMA '+schema)
  parsed.searchParams.set('options','-c search_path='+schema)
  process.env.DATABASE_URL=parsed.toString()
  const {sql,getPool}=await import('../lib/db')
  const a=randomUUID(),b=randomUUID(),alice=randomUUID(),bob=randomUUID()
  try{
    await sql`CREATE TABLE users(id uuid PRIMARY KEY, name text,username text,email text,role text,file_number text,is_active boolean default true)`
    await sql`CREATE TABLE sessions(user_id uuid,token text,expires_at timestamptz)`
    await sql`INSERT INTO users(id,role) VALUES(${a},'member'),(${b},'client')`
    await sql`INSERT INTO sessions VALUES(${a},${alice},now()+interval '1 hour'),(${b},${bob},now()+interval '1 hour')`
    const chat=await import('../app/api/personal-flame/route')
    const plans=await import('../app/api/personal-flame/plans/route')
    const req=(token:string,body?:object)=>new NextRequest('http://localhost/api/personal-flame?view=conversation',{
      headers:{authorization:'Bearer '+token},...(body?{method:'POST',body:JSON.stringify(body)}:{}),
    })
    const read=async(token=alice)=>(await plans.GET(req(token))).json()
    const save=(token:string,body:object)=>plans.POST(req(token,body))
    assert.equal((await plans.GET(req('absent'))).status,401)
    assert.equal((await chat.GET(req(alice))).status,200)
    assert.equal((await chat.POST(req(alice,{message:memory,conversationOnly:true}))).status,200)
    assert.deepEqual((await read()).plans,[])
    assert.equal((await save(alice,{action:'start',draft:{...draft,step:' '}})).status,400)
    const created=await save(alice,{action:'start',draft,userId:b})
    assert.equal(created.status,201)
    const {id}=await created.json()
    assert.deepEqual((await read()).plans,[{id,...draft,outcomes:[]}])
    assert.deepEqual((await read(bob)).plans,[])
    const chatHistory=await (await chat.GET(req(alice))).json()
    assert.equal(chatHistory.messages.length,2)
    assert.equal(chatHistory.messages[0].content,memory)
    assert.doesNotMatch(JSON.stringify(chatHistory),/my sisters|Saturdays/i)
    const change={action:'continue',id,result:'Sunday suits everyone',step:'Check where we can meet'}
    assert.equal((await save(bob,change)).status,409)
    assert.equal((await save(bob,{action:'remove',id})).status,409)
    const [one,two]=await Promise.all([save(alice,change),save(alice,change)])
    assert.deepEqual([one.status,two.status].sort(),[200,409])
    const [updated]=(await read()).plans
    assert.equal(updated.step,change.step)
    assert.deepEqual(updated.outcomes,[{step:draft.step,result:change.result}])
    const finish={action:'finish',id:updated.id,result:'We met at home',step:''}
    assert.equal((await save(alice,finish)).status,200)
    const [closed]=(await read()).plans
    assert.equal(closed.step,'')
    assert.equal(closed.outcomes.length,2)
    assert.equal((await save(alice,{...change,id:closed.id})).status,409)
    const [turn]=await sql`SELECT id FROM weave_personal_flame_turns WHERE movement IS NULL`
    assert.equal((await save(alice,{action:'remove',id:turn.id})).status,409)
    assert.equal((await save(alice,{action:'remove',id:closed.id})).status,200)
    assert.equal((await read()).plans.length,0)
    for(const token of [alice,bob])assert.equal((await save(token,{action:'start',draft})).status,201)
    assert.equal((await chat.DELETE(req(alice))).status,200)
    assert.deepEqual((await read()).plans,[])
    assert.equal((await read(bob)).plans.length,1)
  }finally{
    await getPool().end()
    await db.query('DROP SCHEMA '+schema+' CASCADE')
    await db.end()
  }
})
