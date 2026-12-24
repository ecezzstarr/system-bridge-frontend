import type {PersonalFlameMessage} from './personal-flame'

/** Presence is a user-directed learning and reflection process, not a claim of
 * machine consciousness. Only explicitly labelled entries become reflections.
 * These commands do not execute tools, infer traits or authorize transactions. */
const REFLECTION=/^reflect:\s*(\S[\s\S]*)$/i
const STEPS=[
 {key:'understanding',label:'Understanding',question:'What do you now understand, and what remains uncertain?'},
 {key:'next movement',label:'Chosen movement',question:'What is one practical action you choose to take?'},
 {key:'outcome',label:'Observed outcome',question:'What did you actually observe after taking that action?'},
 {key:'what i learned',label:'Learning',question:'What did you learn, and what would you change next time?'},
] as const
type Reflection={event:string;entries:{label:string;value:string}[];next:number}
function reflectionFrom(history:readonly PersonalFlameMessage[]):Reflection|null{
 let current:Reflection|null=null
 for(let i=0;i<history.length-1;i++){
  const m=history[i],reply=history[i+1]
  if(m.role!=='user'||m.mode!=='native'||reply.role!=='assistant'||reply.mode!=='native'||reply.movement)continue
  const event=m.content.trim().match(REFLECTION)
  if(event&&reply.content.startsWith('Reflection started.')){
   current={event:event[1],entries:[],next:0}
   continue
  }
  if(!current||current.next>=STEPS.length)continue
  const step=STEPS[current.next]
  const prefix=step.key+':'
  if(m.content.toLowerCase().startsWith(prefix)&&reply.content.startsWith(step.label+' recorded.')){
   const value=m.content.slice(prefix.length).trim()
   if(value){current.entries.push({label:step.label,value});current.next++}
  }
 }
 return current
}
const guide=(next:number)=>next>=STEPS.length?'Your reflection is complete as a self-reported account. Ask "review my reflection" to revisit it, or begin another with reflect: followed by an event.':STEPS[next].question+' Reply with '+STEPS[next].key+': followed by your own words.'
const bounded=(s:string)=>s.length>240?s.slice(0,240)+'…':s
const summary=(r:Reflection)=>['Event you described: '+bounded(r.event),...r.entries.map(e=>e.label+': '+bounded(e.value))].join('\n')
export function presenceReflectionReply(message:string,history:readonly PersonalFlameMessage[]):string|null{
 const input=message.trim()
 const q=input.toLowerCase().replace(/[.!?]+$/,'')
 if(REFLECTION.test(input))return 'Reflection started. '+guide(0)+' Your account of the event is your own; I will distinguish it from verified company records.'
 const current=reflectionFrom(history)
 if(q==='describe me'){
  return current?'From what you have chosen to record, I can reflect your words without defining your identity or assuming your feelings.\n'+summary(current)+'\nThese are your self-reported experiences, not a complete biography. '+guide(current.next):
   'I cannot know you from two words alone. Tell me about an event, a piece of work or something you have learned with reflect: followed by your own words. I can help you examine it and give it clearer expression, without inventing who you are.'
 }
 if(q==='review my reflection'||q==='continue my reflection')return current?(q==='review my reflection'?summary(current)+'\nSelf-reported; no external outcome is verified. ':'')+guide(current.next):'No reflection start is present in the recent retrieved conversation. Begin with reflect: followed by an event.'
 const index=STEPS.findIndex(s=>input.toLowerCase().startsWith(s.key+':'))
 if(index<0)return null
 if(!current)return 'Begin with reflect: followed by an event before adding a reflection step.'
 if(current.next!==index)return 'This is not the next reflection step. '+guide(current.next)
 if(!input.slice(STEPS[index].key.length+1).trim())return guide(index)
 return STEPS[index].label+' recorded. '+guide(index+1)+' No workshop action was submitted.'
}

type Practice={label:string;prompt:string;correct:(answer:string)=>boolean;explanation:string}
const PRACTICE:Record<string,Practice>={
 reading:{label:'Reading for work',prompt:'Read this notice: "Delivery is on Friday. Bring the receipt." Which day is delivery?',correct:a=>/^friday[.!]?$/i.test(a),explanation:'Friday is the stated delivery day. The receipt is a separate instruction.'},
 arithmetic:{label:'Arithmetic for commerce',prompt:'A product costs 400 and transport costs 100. What is the total cost, before any other expenses?',correct:a=>/^(?:₦\s*)?500(?:\.0{1,2})?[.!]?$/i.test(a),explanation:'400 + 100 = 500. This is a cost calculation, not profit.'},
 evidence:{label:'Reading operational records',prompt:'A Customer Door has one order record but no verified payment. Is that order proof of settled payment? Answer yes or no.',correct:a=>/^no[.!]?$/i.test(a),explanation:'No. An order and a verified payment are separate records.'},
}
const practicePrompt=(p:Practice)=>p.label+' · Practice\n'+p.prompt+'\nReply with answer: followed by your answer. This is a practice example, not a real transaction.'
export function presencePracticeReply(message:string,history:readonly PersonalFlameMessage[]):string|null{
 const input=message.trim(),q=input.toLowerCase().replace(/[.!?]+$/,'')
 if(q==='practice'||q==='help me learn')return 'Choose a short exercise connected to ordinary work: practice: reading, practice: arithmetic, or practice: evidence. You can try again at your own pace.'
 const request=q.match(/^practice:\s*(reading|arithmetic|evidence)$/)
 if(request)return practicePrompt(PRACTICE[request[1]])
 const answer=input.match(/^answer:\s*(\S[\s\S]*)$/i)
 if(!answer)return null
 const previous=history[history.length-1]
 const selected=previous?.role==='assistant'&&previous.mode==='native'&&!previous.movement?Object.values(PRACTICE).find(p=>previous.content===practicePrompt(p)||previous.content==='Not quite. Read the question once more.\n'+practicePrompt(p)):undefined
 if(!selected)return 'Start a practice exercise before submitting an answer: practice: reading, practice: arithmetic, or practice: evidence.'
 return selected.correct(answer[1])?'Correct. '+selected.explanation+' You can repeat the exercise or choose another. This checks one answer, not a formal qualification.':'Not quite. Read the question once more.\n'+practicePrompt(selected)
}

// The native listener asks about meaning before suggesting a direction. Only
// the plan editor can save a step. No reply here implies agreement or consent.
export function listenWithFlame(input:string,history:readonly PersonalFlameMessage[]):string {
 const q=input.toLowerCase().replace(/[’]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ')
 const last=history.at(-1)
 const previous=last?.role==='assistant'&&last.mode==='native'&&last.conversationOnly?last.content:''
 const memory='What part of that memory stays with you most now?'
 const focus='What feels most important to you about that?'
 const meaning='What would you like to keep from that time in your life now?'
 const possibility='Would you like to stay with that thought, or think together about what could happen next?'
 const direction='What would a good outcome look like for you, and what might someone else involved need?'
 const step='What is one small thing you could do under the circumstances? If you choose to carry it forward, use “Plan from this” under your own words. You can change the draft before saving.'
 if(/\b(?:just listen|only listen|no (?:advice|plan|action)|(?:don't|do not) want (?:advice|a plan|to plan|to act)|just (?:want to )?(?:talk|share|remember)|stay with (?:that|the) (?:thought|memory))\b/.test(q))
   return 'We can leave it here or keep talking. What else would you like me to hear?'
 if(/^(?:my plans|(?:show|open) my (?:personal )?plans|how (?:do|can) i (?:make|start|save) a plan)$/.test(q))
   return 'Choose My plans to return to a step or start a new plan. You can also choose “Plan from this” under a message to work from your words.'
 if(/^(?:yes|okay|ok|do it|go ahead|continue)$/.test(q))
   return previous===possibility?'Which would you prefer, talking it through or choosing a step?':'What would you like to continue with?'
 if(/\b(?:i(?: would|'d)? (?:want|like|hope|plan|wish) to|let's|help me|can we)\b.*\b(?:reconnect|meet up|gather(?:ing)?|get together|bring .{1,60} together|see .{1,50} again|reunion|family (?:meal|dinner|lunch))\b/.test(q))
   return 'Who would you like to bring together? What time or place might suit them? If you want to organise it, choose “Plan from this” to prepare a first step and draft an invitation.'
 if(/\b(?:reminds? me of|reminded me|takes me back|i remember|we used to|i miss)\b/.test(q)&&previous!==memory)
   return memory
 if(previous===memory)return meaning
 if(previous===meaning||previous===direction||/^(?:let's |help me )?(?:make a plan|choose a step|take action|think about what comes next)$/.test(q))return step
 if(previous===possibility||/^(?:i want to|i hope to|i'd like to|i need to)\b/.test(q))return direction
 if(previous===step)return 'You can come back to this in My plans if you saved a step. What would you like to talk through now?'
 if(previous===focus)return possibility
 return focus
}
