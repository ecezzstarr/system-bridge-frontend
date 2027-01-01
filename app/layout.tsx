import type { Metadata, Viewport } from 'next'
import './globals.css'
import './weave-company-depth.css'
import { CompanyDepthCamera } from '@/components/world/company-depth-camera'
import './weave-readability.css'
import './weave-theme.css'
import './weave-mobile.css'
import './weave-home-burning-river.css'
import './weave-plus-company-theme.css'
import './weave-plus-company-pages.css'
import './weave-expression.css'
import './weave-home-plus-depth.css'
import './weave-chrome-refinement.css'
import './weave-company-interface.css'
import './weave-industrial-materials.css'
import './weave-machine-standard.css'
import './weave-shared-shell-polish.css'
import { UsdQuoteProvider } from '@/components/usd-value'
import { AuthProvider } from '@/lib/auth-provider'
import { ThemeProvider } from 'next-themes'
import { PWARegister } from '@/components/pwa-register'
import { PublicAppDownloadEntry } from '@/components/public-app-download-entry'
import { DJBroadcastPlayer } from '@/components/dj-broadcast-player'
import { WEAVE_PUBLIC_ORIGIN } from '@/lib/weave-origin'
import { PresenceCameraProvider, PresenceCameraRootViewport } from '@/components/world/presence-camera'
import { WeaveWorldEnvironment } from '@/components/world/weave-world-environment'
import { WeaveGlobalVisualTheme } from '@/components/world/weave-global-visual-theme'
import { InteractionMotionLayer } from '@/components/world/interaction-motion-layer'
import { DivineShieldGate } from '@/components/divine-shield-gate'
import { WeaveEnvironmentTransit } from '@/components/world/weave-environment-transit'
import { WeavePresenceAmbience } from '@/components/world/weave-presence-ambience'
import { FlameHandoffScope } from '@/components/flame-workshop-handoff'

// Every phone navigation must render the currently deployed WEAVE release.
// Keep immutable Next.js assets cached; never retain an old application shell.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  metadataBase: new URL(WEAVE_PUBLIC_ORIGIN),
  applicationName: 'WEAVE of Presence',
  title: 'WEAVE of Presence — System Switch — Bridge of Radiance',
  description: 'Interaction in Motion: a living WEAVE environment for real participation, systems, value and livelihood.',
  manifest: '/manifest.webmanifest',
  alternates: { canonical: '/' },
  icons: {
    icon: [{ url: '/icon.svg?v=4', type: 'image/svg+xml' }],
    shortcut: '/icon.svg?v=4',
    apple: '/weave-app-icons/presence-20261222-180.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: '#fbf8f0',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning className="overflow-x-hidden" data-weave-theme="dark-blue" data-weave-shell-theme="plus-white-gold">
      <body className="bg-background text-foreground overflow-x-hidden antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" forcedTheme="dark" enableSystem={false}>
          <AuthProvider>
            <FlameHandoffScope />
            <PresenceCameraProvider>
              <WeaveGlobalVisualTheme />
              <CompanyDepthCamera />
              <WeaveWorldEnvironment />
              <InteractionMotionLayer />
              <PWARegister />
              <PublicAppDownloadEntry />
              <WeaveEnvironmentTransit>
                <DivineShieldGate>
                  <UsdQuoteProvider><PresenceCameraRootViewport>{children}</PresenceCameraRootViewport></UsdQuoteProvider>
                  <WeavePresenceAmbience />
                  <DJBroadcastPlayer />
                </DivineShieldGate>
              </WeaveEnvironmentTransit>
            </PresenceCameraProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
