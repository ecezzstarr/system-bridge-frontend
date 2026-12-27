'use client'
import { useState } from 'react'
import Link from 'next/link'
import { carrierPublicPlayer } from '@/lib/carrier-public-player'
import { useAuth } from '@/lib/auth-provider'
import { CarrierMovieDesk } from './movie-desk'
type Post = { id: string; title: string; description: string; channel: string; channelUrl: string|null; curated?:boolean; category?:string; media: NonNullable<ReturnType<typeof carrierPublicPlayer>> }
type MovieComment={id:string;public_name:string;body:string;created_at:string}
export function CarrierPublicFeed({ posts, moderationAvailable }: { posts: Post[]; moderationAvailable:boolean }) {
  const {user,token}=useAuth()
  const [playing, setPlaying] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category,setCategory]=useState('all')
  const [discussion,setDiscussion]=useState<string|null>(null)
  const [comments,setComments]=useState<MovieComment[]>([])
  const [draft,setDraft]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [desk,setDesk]=useState(false)
  const staff=Boolean(user&&['admin','agent','bridger'].includes(user.role||''))
  const filtered = posts.filter(p => (category==='all'||p.category===category)&&(p.title+' '+p.description+' '+p.channel+' '+p.media.provider).toLowerCase().includes(search.trim().toLowerCase()))
  async function loadComments(id:string){
    setBusy(true);setNotice('');setComments([]);setDiscussion(id);setDraft('')
    try{
      const response=await fetch('/api/carrier/movies?postId='+encodeURIComponent(id),{cache:'no-store'})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Discussion unavailable.')
      setComments(data.comments||[])
    }catch(e){setNotice(e instanceof Error?e.message:'Discussion unavailable.')}
    finally{setBusy(false)}
  }
  async function submitComment(){
    if(!discussion||!draft.trim()||busy)return
    setBusy(true);setNotice('')
    try{
      const response=await fetch('/api/carrier/movies',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action:'comment',postId:discussion,body:draft})})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Comment unavailable.')
      setDraft('');setNotice('Submitted. Your comment appears after Administrations reviews it.')
    }catch(e){setNotice(e instanceof Error?e.message:'Unable to submit comment.')}
    finally{setBusy(false)}
  }
  return <div className="mt-5">
    {staff&&<><button className="mb-4 rounded-xl border border-slate-400 bg-white px-4 py-3 font-semibold" onClick={()=>setDesk(!desk)}>{desk?'Close':'Open'} {user?.role==='admin'?'Administrations moderation':'staff curation'} desk</button>{desk&&<CarrierMovieDesk/>}</>}
    {!moderationAvailable&&<p role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">Video review and native discussion are temporarily unavailable. Try again when moderation records can be verified.</p>}
    <label className="block text-sm font-medium" htmlFor="movie-search">Find something to watch</label>
    <input id="movie-search" value={search} onChange={e => { setSearch(e.target.value); setPlaying(null);setDiscussion(null) }} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3" placeholder="Comedy, clips, creators…"/>
    <div className="mt-3 flex flex-wrap gap-2" aria-label="Video categories">{['all','comedy','movies','edits','social','other'].map(value=><button key={value} type="button" aria-pressed={category===value} onClick={()=>{setCategory(value);setPlaying(null);setDiscussion(null)}} className={'rounded-full border border-slate-300 px-4 py-2 text-sm capitalize '+(category===value?'bg-slate-900 text-white':'bg-white')}>{value}</button>)}</div>
    {filtered.length === 0 ? <p className="mt-5 rounded-xl border border-slate-200 bg-white p-6">{!moderationAvailable?'The feed is paused until the review records are available.':posts.length?'No matching videos.':'Published videos will appear here.'}</p> :
      <div className="mt-5 space-y-5">{filtered.map(post => <article key={post.id} data-weave-machine-module className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-h-[220px] items-center justify-center bg-slate-950">
          {playing === post.id ? <iframe className={post.media.provider==='TikTok' ? 'h-[540px] max-h-[74vh] w-full max-w-[380px]' : 'aspect-video min-h-[200px] w-full'} title={post.title} src={post.media.player} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> :
            <button className="rounded-full border border-white/40 bg-white px-6 py-3 font-semibold text-slate-950" onClick={() => setPlaying(post.id)}>Play {post.media.provider} video</button>}
        </div>
        <div className="p-4"><h2 className="text-xl font-semibold break-words">{post.title}</h2><p className="mt-1 text-sm text-slate-600 break-words">{post.description}</p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">{post.channelUrl?<Link href={post.channelUrl} className="font-medium">{post.channel}</Link>:<span className="font-medium">Creator: {post.channel}</span>}
          <a href={post.media.source} target="_blank" rel="noopener noreferrer" className="underline">Original video and creator comments</a>
          {post.curated&&<button disabled={busy} className="underline" onClick={()=>discussion===post.id?setDiscussion(null):void loadComments(post.id)}>{discussion===post.id?'Close':'Read'} Carrier comments</button>}
          {playing === post.id && <button onClick={() => setPlaying(null)}>Close player</button>}</div>
          {discussion===post.id&&<section className="mt-4 border-t border-slate-200 pt-4" aria-label="Carrier comments">
            {busy&&<p role="status">Working…</p>}
            {comments.map(c=><div key={c.id} className="mb-3 rounded-lg bg-slate-100 p-3"><p className="font-semibold text-sm break-words">{c.public_name}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.body}</p></div>)}
            {!busy&&!comments.length&&<p className="text-sm text-slate-600">No approved comments yet.</p>}
            {<div className="mt-3"><label className="block text-sm font-semibold" htmlFor={'movie-comment-'+post.id}>{user?'Comment as '+user.username:'Comment as a free Carrier visitor'}</label><textarea id={'movie-comment-'+post.id} maxLength={500} value={draft} onChange={e=>setDraft(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 p-3" placeholder="Join the discussion…"/><button disabled={busy||!draft.trim()} onClick={()=>void submitComment()} className="mt-2 rounded-lg bg-slate-900 px-4 py-3 text-white disabled:opacity-50">Submit for review</button></div>}
            {notice&&<p role="status" className="mt-3 text-sm">{notice}</p>}
          </section>}
        </div>
      </article>)}</div>}
  </div>
}
