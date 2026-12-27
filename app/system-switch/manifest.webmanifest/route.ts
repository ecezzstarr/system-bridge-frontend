import { ecosystemApp, ecosystemManifest } from '@/lib/weave-ecosystem-apps'
export const dynamic = 'force-dynamic'
export function GET() { return new Response(JSON.stringify(ecosystemManifest(ecosystemApp('system-switch')!)),{headers:{'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'no-store'}}) }
