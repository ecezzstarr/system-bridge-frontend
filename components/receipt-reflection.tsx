'use client'

import {useRef,useState} from 'react'
import {getClientToken} from '@/lib/client-auth'

type Saved={text:string;version:number}

export function ReceiptReflection({id}:{id:string}){
  const [open,setOpen]=useState(false)
  const [saved,setSaved]=useState<Saved|null>(null)
  const [draft,setDraft]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const pending=useRef(false)

  async function request(action:'read'|'save'){
    if(pending.current || (action==='save'&&!saved))return
    pending.current=true
    setBusy(true)
    setNotice('')
    try{
      const token=getClientToken()
      const response=await fetch('/api/personal-flame',{
        method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        body:JSON.stringify({workReflection:{id,action,...(action==='save'?{text:draft,version:saved?.version}:{})}}),
      })
      const data=await response.json()
      if(!response.ok && response.status!==409)throw Error(data.error||'Your reflection could not be retrieved.')
      if(typeof data.text!=='string'||!Number.isSafeInteger(data.version))throw Error('Unable to verify your saved reflection.')
      setSaved({text:data.text,version:data.version})
      if(response.status===409){
        setNotice('Your saved reflection changed elsewhere. Compare it with your draft before saving again.')
      }else{
        setDraft(data.text)
        if(action==='save')setNotice(data.text?'Reflection saved.':'Reflection removed.')
      }
    }catch(error){setNotice(error instanceof Error?error.message:'Please retry.')}
    finally{pending.current=false;setBusy(false)}
  }

  return <div className="mt-2 border-t border-border pt-2">
    <button type="button" aria-expanded={open} className="min-h-11 underline underline-offset-4"
      onClick={()=>{setOpen(!open);if(!open&&!saved)void request('read')}}>My reflection</button>
    {open&&<div className="space-y-2">
      {saved&&<>
        <label className="block">What did taking part mean to you? What would you carry forward?
          <textarea value={draft} maxLength={2000} disabled={busy} onChange={e=>setDraft(e.target.value)}
            className="mt-1 block w-full rounded border border-border bg-background p-2" rows={3}/>
        </label>
        <p className="text-xs text-muted-foreground">Private to your account. Clear the text and save to remove it.</p>
        {saved.text!==draft&&saved.text&&<p className="whitespace-pre-wrap break-words text-xs">Currently saved: {saved.text}</p>}
        <button type="button" disabled={busy||draft.trim()===saved.text} onClick={()=>void request('save')}
          className="min-h-11 rounded border border-border px-3 disabled:opacity-50">Save reflection</button>
      </>}
      {!saved&&!busy&&<button type="button" onClick={()=>void request('read')} className="min-h-11 underline">Retry loading</button>}
      <p role="status" className="text-xs">{busy?'Working…':notice}</p>
    </div>}
  </div>
}
