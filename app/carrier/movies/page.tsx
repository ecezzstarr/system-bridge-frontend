import type { Metadata } from 'next'
import Link from 'next/link'
import { getClientGrowthDb } from '@/lib/client-growth-world'
import { carrierPublicPlayer } from '@/lib/carrier-public-player'
import { getPool } from '@/lib/db'
import { listCuratedMoviePosts,listRemovedMovieKeys } from '@/lib/carrier-movie-moderation'
import { CarrierPublicFeed } from '@/components/carrier/public-feed'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Movie Center · WEAVE Carrier', description: 'Watch publicly published videos and discover Weave.' }

export default async function CarrierMovies() {
  let unavailable = false
  let curatedUnavailable = false
  const posts: { id: string; title: string; description: string; channel: string; channelUrl: string|null; curated?:boolean; category?:string; media: NonNullable<ReturnType<typeof carrierPublicPlayer>> }[] = []
  try {
    const sql = getClientGrowthDb()
    // Read-only: never create schemas or read private drafts from a public visit.
    const rows = await sql`SELECT p.id,p.title,p.description,p.media_url,c.name,c.public_slug
      FROM client_stream_programs p JOIN client_stream_channels c ON c.id=p.channel_id AND c.client_id=p.client_id
      WHERE p.status='replay' AND c.enabled=true AND p.media_url IS NOT NULL
      AND EXISTS (SELECT 1 FROM client_built_systems s WHERE s.client_id=c.client_id AND s.file_number=c.file_number AND s.system_type='streaming_gate' AND s.status='active')
      ORDER BY p.updated_at DESC,p.id DESC LIMIT 100`
    const seen = new Set<string>()
    for (const row of rows) {
      const media = carrierPublicPlayer(String(row.media_url))
      if (!media || seen.has(media.key)) continue
      seen.add(media.key)
      posts.push({ id: String(row.id), title: String(row.title), description: String(row.description || ''), channel: String(row.name), channelUrl: '/stream/' + encodeURIComponent(String(row.public_slug)), media })
    }
  } catch { unavailable = true }
  try {
    const [curated,removedKeys]=await Promise.all([listCuratedMoviePosts(getPool()),listRemovedMovieKeys(getPool(),posts.map(post=>post.media.key))])
    const claimed=new Set([...removedKeys,...curated.map(post=>post.media.key)])
    const clientPosts=posts.filter(post=>!claimed.has(post.media.key))
    posts.splice(0,posts.length,...curated,...clientPosts)
  } catch { curatedUnavailable = true }
  return <main className="min-h-screen bg-[#f4f5f7] text-slate-900">
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur"><div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
      <Link className="font-bold tracking-wide" href="/carrier">Carrier</Link>
      <nav className="flex items-center gap-4 text-sm"><Link href="/food-store">Food</Link><Link href="/file-folder" className="font-semibold underline">Buy a File Folder</Link><Link href="/register" className="rounded-full bg-slate-900 px-4 py-2 text-white">Join Weave</Link></nav>
    </div></header>
    <section className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="text-3xl font-bold">Movie Center</h1>
      <p className="mt-1 text-sm text-slate-600">Watch, relax and discover. Free to browse without a Weave account.</p>
      {unavailable&&curatedUnavailable&&<div role="status" className="mt-8 rounded-xl bg-white p-6">Movie Center is temporarily unavailable. <Link className="underline" href="/carrier/movies">Try again</Link>.</div>}
      <CarrierPublicFeed posts={posts} moderationAvailable={!curatedUnavailable}/>
    </section>
  </main>
}
