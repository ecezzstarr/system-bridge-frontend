import type { Metadata } from 'next'
import { ecosystemApp } from '@/lib/weave-ecosystem-apps'
const app = ecosystemApp('system-switch')!
export const metadata: Metadata = { applicationName: app.name, title: app.name + ' · Weave of Presence', description: app.description, manifest: app.manifestUrl, alternates: { canonical: app.startUrl } }
export default function EcosystemAppLayout({children}:{children:React.ReactNode}) { return children }
