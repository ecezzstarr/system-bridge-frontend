'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Download, BookOpen } from 'lucide-react'
import { REGIONAL_STANDARD_KIT } from '@/lib/regional-standard-kit'

type Resource = typeof REGIONAL_STANDARD_KIT[number]

export function RegionalStandardKitLibrary({ token }: { token: string }) {
  const [busy, setBusy] = useState('')
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null)
  async function download(item: Resource) {
    if (busy) return
    setBusy(item.id)
    setFeedback(null)
    try {
      const response = await fetch('/api/regional-manager/workspace?libraryItem=' + encodeURIComponent(item.id), {
        headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
      })
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403
        ? 'Your session or regional assignment does not currently allow this download.'
        : 'The download is unavailable. Try again in a moment.')
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = 'weave-' + item.file
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setFeedback({ error: false, text: 'Download requested: ' + item.title })
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : 'The download could not be opened.' })
    } finally {
      setBusy('')
    }
  }
  return (
    <section id="regional-panel-library" aria-labelledby="regional-library-title" className="scroll-mt-4 rounded-2xl border border-[#c7d7ea] bg-[#fbfaf5] p-4 text-[#163c31] sm:p-6" data-regional-standard-kit-library>
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest"><BookOpen className="size-4" aria-hidden="true" /> Regional Manager Workspace</p>
      <h2 id="regional-library-title" className="mt-2 text-2xl font-bold tracking-tight">Library · Standard File Folder</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6">Share the Client collection to explain Standard. Use the separate team tools to agree who owns each step, what they need to verify, and when to hand it off.</p>
      <Link className="mt-2 inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4" href="/file-folder-preview">Open the public File Folder preview</Link>
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className={`mt-2 text-sm font-semibold ${feedback.error ? 'text-red-800' : 'text-emerald-900'}`}>{feedback.text}</p>}
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        {(['client', 'team'] as const).map(audience => (
          <div key={audience} className="min-w-0 rounded-xl border border-[#c9d4c9] bg-white p-3 sm:p-4">
            <h3 className="text-lg font-bold">{audience === 'client' ? 'Share with clients' : 'Team use only'}</h3>
            <ul className="mt-2 divide-y divide-[#dce6de]">
              {REGIONAL_STANDARD_KIT.filter(item => item.audience === audience).map(item => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="text-sm font-bold">{item.title}</p>
                    <p className="mt-1 text-xs leading-5 text-[#4b655a]">{item.detail}</p>
                  </div>
                  <button type="button" onClick={() => void download(item)} disabled={Boolean(busy)} aria-label={`Download: ${item.title}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#96b1a3] bg-[#eef5ef] px-2.5 text-xs font-bold text-[#163c31] hover:bg-[#dfece2] disabled:opacity-60">
                    <Download className="size-4" aria-hidden="true" /> {busy === item.id ? 'Preparing…' : item.file.split('.').pop()?.toUpperCase()}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
