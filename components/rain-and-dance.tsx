'use client'

import {useEffect,useId,useRef,useState} from 'react'
import {getClientToken} from '@/lib/client-auth'
import {draftFromTopic,planLimits,type PersonalPlan,type PlanDraft,type PlanChange} from '@/lib/rain-and-dance'
import {flameChatStyles as chat} from './flame-chat-ui'

const endpoint='/api/personal-flame/plans'
const primary='min-h-11 rounded-xl bg-[#78521f] px-4 py-2 text-sm font-semibold text-[#fffefa] disabled:opacity-50'
const box='mt-1 block w-full rounded-xl border border-[#d6c39d] bg-white p-2 text-base font-normal'
const labels={
  purpose:'What would you like to happen?',
  people:'Who might be involved? (optional)',
  circumstances:'What would work for everyone? (optional)',
  step:'What will you do first?',
}

function Invitation({purpose}:{purpose:string}){
  const [text,setText]=useState(purpose.replace(/^I want to /i,'I’d love to ').replace(/\bmy family\b/i,'the family').replace(/([^.!?])$/,'$1.')+'\nWould you like to join? What day and place would suit you?')
  const [status,setStatus]=useState('')
  return <details>
    <summary className="cursor-pointer py-2 font-semibold">Draft an invitation</summary>
    <label>Review before copying. Only you can send it.
      <textarea className={box} value={text} rows={4} onChange={e=>{setText(e.target.value);setStatus('')}}/>
    </label>
    <button type="button" className={chat.chip} disabled={!text.trim()} onClick={async()=>{
      try{await navigator.clipboard.writeText(text);setStatus('Copied. Nothing was sent.')}
      catch{setStatus('Select the text to copy it manually.')}
    }}>Copy invitation</button> <span role="status">{status}</span>
  </details>
}

export function RainAndDance({topic,close}:{topic:string|null;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const title=useId()
  const [draft,setDraft]=useState<PlanDraft|null>(()=>topic===null?null:draftFromTopic(topic))
  const [page,setPage]=useState({offset:0,focus:''})
  const [plans,setPlans]=useState<PersonalPlan[]>([])
  const [more,setMore]=useState(false)
  const [selected,setSelected]=useState<PersonalPlan|null>(null)
  const [result,setResult]=useState('')
  const [next,setNext]=useState('')
  const [busy,setBusy]=useState(topic===null)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const [token]=useState(getClientToken)
  const editing=draft!==null
  useEffect(()=>{
    const element=dialog.current!
    element.showModal()
    return ()=>element.close()
  },[])
  useEffect(()=>{if(dialog.current)dialog.current.scrollTop=0},[editing,selected,page])

  async function request(path:string,change?:PlanChange,signal?:AbortSignal){
    if(token!==getClientToken())throw Error('Your account has changed. Reopen Echo.')
    const response=await fetch(path,{cache:'no-store',signal,
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      ...(change?{method:'POST',body:JSON.stringify(change)}:{}),
    })
    const body=await response.json()
    if(token!==getClientToken())throw Error('Your account has changed. Reopen Echo.')
    if(!response.ok)throw Error(body.error||'Reopen My plans to check your saved steps.')
    return body
  }

  useEffect(()=>{
    if(editing)return
    const controller=new AbortController()
    setBusy(true)
    request(endpoint+'?offset='+page.offset,undefined,controller.signal).then(body=>{
      if(controller.signal.aborted)return
      if(!Array.isArray(body.plans))throw Error('Invalid plan list')
      setPlans(body.plans);setMore(body.more)
      setSelected(body.plans.find((plan:PersonalPlan)=>plan.id===page.focus)??null)
    }).catch(()=>{if(!controller.signal.aborted)setError('Couldn’t load your plans. Reopen My plans to retry.')})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false)})
    return ()=>controller.abort()
  },[editing,page])

  async function save(change:PlanChange){
    if(busy)return
    setBusy(true);setError('');setNotice('')
    try{
      const body=await request(endpoint,change)
      setNotice(change.action==='remove'?'Plan removed.':change.action==='finish'?'':'Your private plan is saved.')
      setSelected(null);setPlans([]);setDraft(null);setNext('');setResult('')
      setPage({offset:0,focus:body.id||''})
    }catch(e){
      setBusy(false);setError(e instanceof Error?e.message:'Reopen My plans to check what was saved.')
    }
  }
  function back(){
    setNotice('');setError('');setResult('');setNext('');setDraft(null);setSelected(null)
  }
  return <dialog ref={dialog} aria-labelledby={title} onCancel={e=>{e.preventDefault();if(!busy)close()}}
    className="m-auto max-h-[88dvh] w-[min(94vw,30rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[#d6c39d] bg-[#fffdf8] px-4 pb-4 text-sm leading-relaxed text-[#382e23] shadow-xl backdrop:bg-[rgba(16,34,48,0.52)]">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#ded0b5] bg-[#fffdf8] py-2">
      <div><p className="text-xs font-medium text-[#78521f]">Loop 2 · Rain and Dance</p>
        <h2 id={title} className="text-lg font-semibold">{draft?'Make a plan':selected?'Your plan':'My plans'}</h2>
      </div>
      <button type="button" className={chat.chip} onClick={close}>Back to chat</button>
    </header>
    <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 [overflow-wrap:anywhere]">
      {notice&&<p role="status">{notice}</p>}
      {draft&&topic&&topic.length>planLimits.purpose&&!draft.purpose&&<p>Summarise your message in up to {planLimits.purpose} characters.</p>}
      {draft?<form className="grid gap-3" onSubmit={e=>{e.preventDefault();void save({action:'start',draft})}}>
        <p>Review your first step. This plan stays with your personal chat. Nobody will be contacted.</p>
        {(Object.keys(labels) as (keyof PlanDraft)[]).map(key=><label key={key} className="font-medium">{labels[key]}
          <textarea rows={key==='people'?1:2} className={box} required={key==='step'||key==='purpose'}
            maxLength={planLimits[key]} disabled={busy} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>
        </label>)}
        <button className={primary} disabled={busy||!draft.step.trim()||!draft.purpose.trim()}>Save private plan</button>
      </form>:selected?<>
        <h3 className="text-base font-semibold">{selected.purpose}</h3>
        {selected.people&&<p><strong>People</strong><br/>{selected.people}</p>}
        {selected.circumstances&&<p><strong>What matters</strong><br/>{selected.circumstances}</p>}
        {selected.outcomes.length>0&&<ol className="list-inside list-decimal space-y-2">
          {selected.outcomes.map((entry,i)=><li key={i}>{entry.step}<p className="border-l-2 border-[#d6c39d] pl-2">{entry.result}</p></li>)}
        </ol>}
        {selected.step?<div className="grid gap-3">
          <p className="rounded-xl bg-[#f3ead7] p-3"><strong>Your next step</strong><br/>{selected.step}</p>
          {selected.people&&<Invitation purpose={selected.purpose}/>}
          <label>What happened?
            <textarea className={box} maxLength={planLimits.result} disabled={busy} value={result} onChange={e=>setResult(e.target.value)}/>
          </label>
          <label>What will you change or do next?
            <textarea className={box} maxLength={planLimits.step} disabled={busy} value={next} onChange={e=>setNext(e.target.value)}/>
          </label>
          <button className={primary} disabled={busy||!result.trim()} onClick={()=>void save({
            action:next.trim()?'continue':'finish',id:selected.id,result,step:next.trim(),
          })}>{next.trim()?'Save outcome and next step':'Save outcome and finish'}</button>
        </div>:<p>Finished</p>}
        <button className="min-h-11 text-left text-sm text-[#833428] underline" disabled={busy} onClick={()=>{
          if(window.confirm('Delete this plan and its outcomes? Your original conversation will stay.'))void save({action:'remove',id:selected.id})
        }}>Delete plan</button>
      </>:busy?<p role="status">Opening your plans…</p>:<>
        <p>Bring a thought from your conversation or start here. You can come back to see what happened and choose another step.</p>
        <button className={primary} onClick={()=>{setNotice('');setDraft(draftFromTopic(''))}}>New plan</button>
        {plans.map(plan=><button key={plan.id} className="rounded-xl border border-[#ded0b5] p-3 text-left" onClick={()=>{setSelected(plan);setNotice('')}}>
          <strong>{plan.purpose}</strong><span className="mt-1 block text-[#526a7b]">{plan.step||'Finished'}</span>
        </button>)}
        <div className="flex gap-2">
          {page.offset>0&&<button className={chat.chip} onClick={()=>setPage({offset:page.offset-10,focus:''})}>Newer plans</button>}
          {more&&<button className={chat.chip} onClick={()=>setPage({offset:page.offset+10,focus:''})}>Older plans</button>}
        </div>
      </>}
      {error&&<p role="alert" className="text-red-800">{error}</p>}
      {(draft||selected)&&<button disabled={busy} className={chat.chip+' justify-center'} onClick={back}>All plans</button>}
    </div>
  </dialog>
}
