import { getWeaveOfficialApp } from '@/lib/weave-official-apps'
import { officialWeaveAppCsp, officialWeaveAppManifest, officialWeaveAppWorker, renderOfficialWeaveApp } from '@/lib/weave-official-app-assets'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string, asset: string }> }) {
  const { slug, asset } = await params
  const app = getWeaveOfficialApp(slug)
  if (!app) return new Response(null, { status: 404 })
  const common = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=0, must-revalidate' }
  if (asset === 'index.html') {
    return new Response(renderOfficialWeaveApp(app), { headers: {
      ...common, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': officialWeaveAppCsp(), 'Referrer-Policy': 'no-referrer',
    } })
  }
  if (asset === 'manifest.webmanifest') {
    return new Response(JSON.stringify(officialWeaveAppManifest(app)), { headers: { ...common, 'Content-Type': 'application/manifest+json; charset=utf-8' } })
  }
  if (asset === 'sw.js') {
    return new Response(officialWeaveAppWorker(app), { headers: { ...common, 'Content-Type': 'text/javascript; charset=utf-8' } })
  }
  return new Response(null, { status: 404 })
}
