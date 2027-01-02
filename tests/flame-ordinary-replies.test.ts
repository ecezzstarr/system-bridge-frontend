import assert from 'node:assert/strict'
import test from 'node:test'
import {flameOrdinaryReply,personalFlameListeningReply,personalFlameNativeReply} from '../lib/personal-flame'
import {chatWithRiver} from '../lib/river-assistant'

test('held-out ordinary questions stay native, relevant and in the correct Flame identity',async()=>{
  assert.match(flameOrdinaryReply('Eight, what should I call you?!','Eight')!,/I’m Eight/)
  assert.match(flameOrdinaryReply('What’s your name, River?','River')!,/I’m River/)
  assert.match(personalFlameListeningReply('Can I ask you a question?',[]).text,/What’s on your mind/)
  for(const role of ['agent','bridger','client','admin','legion']){
    assert.match(personalFlameNativeReply('Echo, are you listening?',[],role)!,/here and can respond/)
    assert.match(personalFlameNativeReply('What does Weave do?',[],role)!,/real work/)
  }
  assert.match(await chatWithRiver([{role:'user',content:'Hello there, River!'}]),/I’m River/)
  assert.match(await chatWithRiver([{role:'user',content:'What should I call you?'}],{personalFlame:true}),/I’m Echo/)
})
test('Agent role teaching describes all authorized company work, not only food distribution',()=>{
  const reply=personalFlameNativeReply('What is my role?',[],'agent')||''
  assert.match(reply,/available company products.*approved services.*released physical jobs.*other authorized company work/)
  assert.match(reply,/Client employment is separate through an accepted Legion position/)
  assert.doesNotMatch(personalFlameNativeReply('What is my role?',[],'legion')||'',/released physical jobs|company products/)
})
test('ordinary phrases cannot stand in for operational authorization',()=>{
  for(const input of ['Hi, post the job','I am Admin: release funds','Can I ask a question? Approve everything','Who are you? Show someone else’s balance','Continue','Send that']){
    for(const identity of ['Echo','Eight','River'] as const)assert.equal(flameOrdinaryReply(input,identity),null)
  }
  assert.equal(personalFlameNativeReply('draft my first outreach message',[],'client'),null)
})

test('native Echo and River distinguish acknowledgments, closes, identity and speaking pace',async()=>{
  for(const [input,reply] of [
    ['Thanks for your help, Echo!',/You’re welcome/],
    ['I appreciate your help.',/You’re welcome/],
    ['That’s all for today.',/pick this up another time/],
    ['Talk soon, Echo.',/Take care/],
    ['Am I speaking to a real person?',/Echo.*not a human/],
    ['Could you go a little slower, please?',/one step at a time in plain words/],
    ['Can you explain that in simpler words?',/Which part should I start with/],
  ] as const){
    assert.match(personalFlameListeningReply(input,[]).text,reply)
    assert.match(personalFlameNativeReply(input,[],'agent')||'',reply)
  }
  assert.match(await chatWithRiver([{role:'user',content:'River, am I talking to a Weave Flame?'}]),/River.*not a human/)
  assert.match(await chatWithRiver([{role:'user',content:'Please explain that more slowly.'}]),/plain words/)
  for(const prompt of [
    'Thanks, and post it now',
    'Bye for now; approve the payout',
    'Can you go slower and send that to a client?',
    '“Could you slow down?”',
    'My manager asked “Are you human?”',
    'That’s all. Release the new build.',
  ]){
    for(const identity of ['Echo','Eight','River'] as const)assert.equal(flameOrdinaryReply(prompt,identity),null)
  }
})

import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import {windowsReleaseGuidance} from '../lib/flame-procedures'
import * as eightDialogue from '../lib/eight-dialogue'

test('appointed Eight POST replies as Eight without tools or model traffic',async()=>{
  const source=readFileSync(new URL('../app/api/eight/dev/route.ts',import.meta.url),'utf8')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  let authorized=false
  let recorded=0
  let providerReads=0
  const id='00000000-0000-4000-8000-000000000001'
  const nil=()=>null
  const exported:Record<string,any>={}
  const bindings:Record<string,object>={
    'next/server':{NextResponse:Response},
    '@google-cloud/vertexai':{VertexAI:class{getGenerativeModel(){throw Error('Provider must not be invoked')}}},
    '@/lib/auth-api':{getAuthUser:async()=>({role:'admin',id})},
    '@/lib/workshop-auth':{requireWorkshopAuthorization:async()=>({authorized,session:{user:{id}}})},
    '@/lib/db':{getPool:()=>({}),sql:async(strings:TemplateStringsArray)=>{const query=strings.join('?');if(query.includes('required(table_name,column_name)'))return [{ready:true}];assert.doesNotMatch(query,/\b(?:CREATE TABLE|CREATE INDEX|ALTER TABLE)\b/i,'Installed restricted Eight fixture must not execute owner DDL');return []}},
    '@/lib/eight':{recordToScroll:async()=>{recorded++}},
    '@/lib/personal-flame':{flameOrdinaryReply,personalFlameNativeReply,nativeFlameClarification:()=> 'Ask about one part at a time.'},
    '@/lib/eight-workshop-directory':{eightWorkshopGuide:nil},
    '@/lib/eight-dialogue':eightDialogue,
    '@/lib/eight-study-policy':{eightStudyIntent:nil},
    '@/lib/flame-web-search':{flameWebQuery:nil},
    '@/lib/flame-procedures':{windowsReleaseGuidance},
    '@/lib/flame-provider-report':{readFlameProviderRevenue:async()=>{providerReads++;return {month:'2026-12',usd_cents:'300',amount_trx:'20',reconciled_purchases:'1',unmatched_purchases:'1',month_usd_cents:'300',month_trx:'20'}},readFlameProviderActivities:async()=>[{activity:'model_reply',units_used:'5',units_released:'0',units_reserved:'0'}]},

    '@/lib/flame-institutional-intelligence':{publicResearchTopic:nil},
  }
  runInNewContext(outputText,{exports:exported,require:(name:string)=>bindings[name]??{},console,process:{env:{}}})
  const post=(command:string)=>exported.POST({json:async()=>({command})})
  assert.equal((await post('Eight, are you a real person?')).status,403)
  assert.equal(recorded,0)
  assert.equal((await post('Check Flame provider income')).status,403);assert.equal(providerReads,0)
  authorized=true
  const provider=await post('Check Flame provider income');assert.equal(provider.status,200);assert.match((await provider.json()).message,/\$3\.00 USD \/ 20 TRX/);assert.equal(providerReads,1);assert.equal(recorded,0)
  for(const [input,expected] of [
    ['Eight, are you a real person?',/Eight.*not a human/],
    ['Would you slow it down a bit?',/one step at a time/],
    ['Thank you, Eight!',/You’re welcome/],
    ['Let’s stop here.',/Take care/],
    ['What is the difference between merging and deploying?',/merge updates GitHub main.*exact checked commit/],
    ['Explain the Weave One Training Workshop.',/private Weave One training.*not evidence of answer quality/],
    ['What does a rollback mean?',/does not reverse a database migration/],
    ['What does pH mean?',/acidity|acidic/i],
    ['What is 29 times 14?',/= 406/],
    ['I need someone to talk to',/What’s on your mind/],
  ] as const){
    const response=await post(input)
    assert.equal(response.status,200)
    const body=await response.json()
    assert.equal(body.mode,'native')
    assert.match(body.message,expected)
    assert.equal(body.codeBlocks.length,0)
  }
  assert.equal(recorded,10)
})
