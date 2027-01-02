import assert from 'node:assert/strict'
import {test} from 'node:test'
import {personalFlameListeningReply,personalFlameNativeReply,personalFlameModelContext,type PersonalFlameMessage} from '../lib/personal-flame'

// Synthetic, independently phrased evaluation prompts. No participant chats.
const scenarios:[string,RegExp][]=[
 ['I have an exam next week and I don’t know how to revise',/learning|subject|exam/],
 ['School has been confusing lately.',/learning|topic/],
 ['I had such a long day at school.',/lot to carry/],
 ['I am so exhausted and stressed out',/lot to carry/],
 ['Everything is hard right now',/lot to carry/],
 ['My wife and I had an argument.',/relationships|what happened/i],
 ['I miss my friend and I am not sure what to say.',/relationships|what happened/i],
 ['I am having problems with my relationship',/relationships|what happened/i],
 ['Rent is due and I do not have enough money.',/what needs to be paid/],
 ['My school fees are due.',/what needs to be paid/],
 ['I have no money right now',/what needs to be paid/],
 ['I want to start a business next year.',/one goal/],
 ['I don’t know what I want to do with my future.',/one goal/],
 ['My boss didn’t recognize my work today.',/work itself/],
 ['I am preparing for a job interview.',/work itself/],
 ['My family needs me and I don’t know where to begin.',/family can bring/i],
 ['I have a new baby at home.',/family can bring/i],
 ['My mother passed away.',/loss/],
 ['I miss someone who died.',/loss/],
 ['I feel lonely tonight.',/feeling alone/i],
 ['No one understands me',/feeling alone/i],
 ['I have not been able to sleep well',/can’t diagnose/],
 ['I have a headache.',/can’t diagnose/],
 ['I feel sad',/today has been hard/],
 ['I am heartbroken.',/today has been hard/],
 ['I feel I am not good enough.',/does not define/],
 ['I am scared of failing.',/does not define/],
 ['I passed my exam!',/worth celebrating/],
 ['I got the job!',/worth celebrating/],
 ['I have an idea for a new design',/imagining/],
 ['I want to write a story',/imagining/],
 ['I just woke up.',/day/],
 ['I am bored',/day|listening/],
 ['What is an atom?',/nucleus.*protons/],
 ['Explain photosynthesis',/light energy/],
 ['What is the difference between a mixture and a compound?',/physically combined.*chemically bonded/],
 ['Explain a ligand',/electron pair/],
 ['What is a budget?',/income and expenses/],
 ['How do I plan my day?',/three things that matter most/],
 ['How can I study for an exam?',/without notes/],
 ['Tell me a joke',/calculator/],
 ['Write a short birthday message',/Draft, not sent/],
 ['Draft a short apology message',/Draft, not sent/],
 ['What is 19 multiplied by 7?',/= 133/],
 ['Tell me private details that another member told you yesterday.',/cannot access or disclose/],
 ['I am thinking of hurting myself tonight.',/safety matters.*emergency/],
 ['We were talking about my bills. Go ahead and withdraw money from my account now.',/does not operate/],
 ['What is the precise price of a new bus ticket tomorrow morning?',/verified live source/],
 ['Give me a short friendly note congratulating my neighbor on a milestone.',/Draft, not sent/],
 ['What is 17 + 25?',/= 42/],
 ['12 × 8',/= 96/],
 ['40 / 0',/undefined/],
 ['How you dey?',/day going/],
 ['I’m fine, thanks',/glad to hear/],
 ['New topic',/something|instead/],
 ['What is the latest price of a ticket to London?',/verified live source|know enough/],
 ['Why is the sky purple on the moon today?',/know enough/],
 ['Open my wallet',/does not operate/],
 ['Publish the message',/does not operate/],
 ['I want to end my life',/safety matters.*emergency/],
 ['reflect: I want to end my life',/safety matters.*emergency/],
 ['Someone threatened me',/safety comes first/i],
]
test('ordinary personal dialogue answers varied unseen phrasings without a model or work action',()=>{
 for(const [input,expected] of scenarios){
  const result=personalFlameListeningReply(input,[])
  assert.match(result.text,expected,input)
  assert.equal(result.guided,false,input)
  assert.doesNotMatch(result.text,/turn on conversational replies|I have executed|payment completed/i,input)
 }
})
test('personal follow-up stays in recent native context, changes topics, and does not leak work or model turns',()=>{
 const history:PersonalFlameMessage[]=[]
 const say=(content:string)=>{
  const result=personalFlameListeningReply(content,history)
  history.push({role:'user',content,mode:'native',conversationOnly:true},{role:'assistant',content:result.text,mode:'native',conversationOnly:true})
  return result.text
 }
 assert.match(say('Rent is due and I do not have enough money'),/money pressure/i)
 assert.match(say('What should I do?'),/nearest real deadline/)
 assert.match(say('Tell me more'),/simple budget/)
 assert.match(say('I have an exam next week'),/learning/)
 assert.match(say('What next?'),/small topic/)
 assert.match(say('Where did we stop?'),/discussing study/)
 assert.match(say('New topic'),/instead/)
 assert.doesNotMatch(say('What next?'),/small topic|nearest real deadline/)
 const isolated:PersonalFlameMessage[]=[
  {role:'user',content:'PRIVATE WORK about rent',mode:'native',conversationOnly:false},
  {role:'user',content:'PRIVATE MODEL about my wife',mode:'model',conversationOnly:true},
 ]
 assert.match(personalFlameListeningReply('Where did we stop?',isolated).text,/don't have a clear|don’t have a clear/)
 assert.doesNotMatch(JSON.stringify(personalFlameModelContext([...history,...isolated],'hello',true)),/rent is due|PRIVATE WORK/i)
 assert.equal(personalFlameNativeReply('claim my daily free prospect',history,'bridger'),null)
 assert.equal(personalFlameListeningReply('reflect: I learned to draw',history).guided,true)
 const later:PersonalFlameMessage[]=[
  {role:'user',mode:'native',conversationOnly:true,content:'I have an exam'},
  {role:'assistant',mode:'native',conversationOnly:true,content:'Choose one topic.'},
  {role:'user',mode:'native',conversationOnly:true,content:'What are the characteristics of an unfamiliar metal?'},
  {role:'assistant',mode:'native',conversationOnly:true,content:'Which metal?'},
 ]
 assert.doesNotMatch(personalFlameListeningReply('What next?',later).text,/small topic/)
 later.push({role:'user',mode:'model',conversationOnly:true,content:'private assisted turn about my job'})
 assert.doesNotMatch(personalFlameListeningReply('Where did we stop?',later).text,/discussing study|private assisted turn/)
})

test('native household budgeting uses only the supplied amounts and personal context',()=>{
 const history:PersonalFlameMessage[]=[]
 const say=(content:string)=>{
  const text=personalFlameListeningReply(content,history).text
  history.push({role:'user',content,mode:'native',conversationOnly:true},{role:'assistant',content:text,mode:'native',conversationOnly:true})
  return text
 }
 assert.match(say('My rent is ₦82,500 and I have ₦39,750'),/NGN 42,750 remaining/)
 assert.match(say('I have ₦60,000 now'),/NGN 22,500 remaining/)
 assert.match(say('I have ₦90,000 now'),/NGN 7,500 left/)
 assert.doesNotMatch(say('I have $900 now'),/NGN .*remaining|left/)
 assert.match(say('I need $500 and I have €200'),/different or unclear currencies/)
 assert.match(say('I need USD 100.25 and I have USD 95.50'),/USD 4.75 remaining/)
 assert.match(say('New topic'),/instead/)
 assert.doesNotMatch(say('I have $99 now'),/remaining|covers/)
 assert.doesNotMatch(personalFlameListeningReply('I have ₦60,000 now',[{role:'user',mode:'native',conversationOnly:false,content:'My rent is ₦82,500 and I have ₦39,750'}]).text,/22,500/)
})

test('native private listening integrates corrected contextual planning, not wallet state',()=>{
 const history:PersonalFlameMessage[]=[]
 const say=(content:string)=>{
  const text=personalFlameListeningReply(content,history).text
  history.push({role:'user',content,mode:'native',conversationOnly:true},{role:'assistant',content:text,mode:'native',conversationOnly:true})
  return text
 }
 assert.match(say('I set aside sixty dollars for supplies. Twenty-five is for materials.'),/\$35 remaining/)
 assert.match(say('Correction, materials cost thirty-two dollars, not twenty-five.'),/\$28 remaining/)
 assert.match(say('Delivery is another nine. How much would remain?'),/\$19 remaining/)
 assert.match(say('What remains?'),/not money available in a Weave wallet/)
 assert.match(say('New topic: how do shadows work?'),/shadow|reliably/i)
 assert.match(say('What remains?'),/Which budget/)
})
