'use client'
import {useState} from 'react'
import type {NativeVisualDraft} from '@/lib/eight-native-visual-draft'
import type {NativeRecipeReview} from '@/lib/eight-native-recipe-review'
const choices=['Prepare a four-check CJS readiness fix','Prepare a four-check Windows readiness fix','Prepare a Next GET request contract fix','Prepare a Next internal helper export fix','Prepare a visual null defaults fix'] as const
export default function NativeRecipeReviewDesk({token}:{token:string}){
 const [message,setMessage]=useState<string>(choices[0]),[result,setResult]=useState<NativeRecipeReview|NativeVisualDraft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function review(){
  if(!token||busy)return
  setBusy(true);setResult(null);setError('')
  try{
   const response=await fetch('/api/admin/code-workshop',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:message===choices[4]?'eight_native_visual_draft':'eight_native_recipe_review',message})})
   const body=await response.json()
   if(!response.ok||!body.success)throw Error('The appointed source operator must be available to review this recipe.')
   setResult(body.result)
  }catch{setError('Native recipe review unavailable; no source action occurred.')}
  finally{setBusy(false)}
 }
 return <section data-eight-native-recipe-review="preview" className="space-y-3 rounded-xl border border-sky-300/30 bg-[#061524] p-3">
  <h4 className="text-sm font-bold text-sky-100">Native repair review</h4>
  <p className="text-xs leading-5 text-slate-300">Review a bounded Weave-owned laboratory recipe. These protected source paths require independent engineering; Protected recipes never retrieve protected files. One permitted visual repair can draft exact matching source for review only; nothing is applied or released.</p>
  <label className="block text-xs font-semibold">Choose native review request<select value={message} disabled={busy} onChange={e=>{setMessage(e.target.value);setResult(null);setError('')}} className="mt-2 w-full min-w-0 rounded-lg border border-white/20 bg-[#081929] p-2 text-sm">{choices.map(c=><option key={c}>{c}</option>)}</select></label>
  <button type="button" onClick={()=>void review()} disabled={!token||busy} className="min-h-11 rounded-lg border border-sky-300/40 px-3 text-sm font-semibold text-sky-100 disabled:opacity-40">{busy?'Reviewing…':'Review native recipe'}</button>
  {error&&<p role="alert" className="text-xs text-amber-200">{error}</p>}
  {result&&<div role="status" className="space-y-2 break-words rounded-lg border border-amber-300/25 p-3 text-xs leading-5">
   {result.status==='clarify'?<p>{result.message}</p>:result.status==='draft'?<><p className="font-bold text-sky-100">Native source draft · review required</p><p>{result.title}</p><p>{result.explanation}</p><p className="break-all font-mono">{result.path}</p><p>Main snapshot <code className="break-all">{result.revision}</code> matches the reviewed source bytes. Current revision tests not run.</p><p className="font-bold">Before</p><pre className="overflow-auto whitespace-pre-wrap break-all">{result.before}</pre><p className="font-bold">After</p><pre className="overflow-auto whitespace-pre-wrap break-all">{result.after}</pre><p>Proposed SHA256: <code className="break-all">{result.afterSha256}</code></p><details><summary>Review complete draft source</summary><pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all">{result.proposedContent}</pre></details><ul className="list-disc space-y-1 pl-4">{result.remainingChecks.map(c=><li key={c}>{c}</li>)}</ul><p>{result.performed}</p></>:<><p className="font-bold text-amber-100">Independent engineering review required</p><p>{result.title}</p><p className="break-all font-mono">{result.path}</p><p>{result.proposal}</p><p>{result.observedProof}</p><p>Historical fixture revision: <code className="break-all">{result.evidence.revision}</code>. Current source not verified.</p><p className="text-slate-300">Remaining checks:</p><ul className="list-disc space-y-1 pl-4">{result.remainingChecks.map(c=><li key={c}>{c}</li>)}</ul><p>{result.performed}</p></>}
  </div>}
 </section>
}
