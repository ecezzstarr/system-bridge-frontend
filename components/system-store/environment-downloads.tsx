'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { RESOURCE_CACHE, resources, resourceUrl, saveResource } from '@/lib/environment-downloads'

function ResourceDownload({resource}: {resource: typeof resources[keyof typeof resources]}) {
  const [state, setState] = useState<'checking'|'available'|'saving'|'removing'|'saved'|'unsupported'>('checking')
  const [bytes, setBytes] = useState(0)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    let mounted = true
    async function check() {
      try {
        if (!('serviceWorker' in navigator)) throw new Error()
        const cache = await caches.open(RESOURCE_CACHE)
        const saved = await cache.match(resourceUrl(resource))
        if (mounted) setState(saved ? 'saved' : 'available')
      } catch {
        if (mounted) setState('unsupported')
      }
    }
    void check()
    return () => { mounted = false; active.current?.abort(); active.current = null }
  }, [resource])

  async function change() {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setError('')
    setBytes(0)
    const removing = state === 'saved'
    setState(removing ? 'removing' : 'saving')
    try {
      if (removing) {
        const cache = await caches.open(RESOURCE_CACHE)
        await cache.delete(resourceUrl(resource))
      } else {
        await saveResource(resource, controller.signal, setBytes)
      }
      if (active.current === controller) setState(removing ? 'available' : 'saved')
    } catch {
      if (active.current !== controller) return
      setState(removing ? 'saved' : 'available')
      if (!controller.signal.aborted) setError(removing ? 'Could not remove the file. Try again.' : 'Download interrupted. Check your connection and available storage, then retry.')
    } finally {
      if (active.current === controller) active.current = null
    }
  }
  return <li className="border-t border-current/20 py-3">
    <h3 className="font-semibold">{resource.title}</h3>
    <p className="text-sm" role="status">{(resource.bytes / 1000000).toFixed(2)} MB · {state === 'saved' ? 'Saved on this device' : state === 'removing' ? 'Removing…' : state === 'saving' ? Math.floor(100 * bytes / resource.bytes) + '%' : state === 'unsupported' ? 'Open online on this browser' : state === 'checking' ? 'Checking device' : 'Available to download'}</p>
    <div className="flex flex-wrap gap-x-5">
      {(state === 'available' || state === 'saved') && <button type="button" className="min-h-11 underline" onClick={change}>{state === 'saved' ? 'Remove download' : 'Download'}</button>}
      {state === 'saving' && <button type="button" className="min-h-11 underline" onClick={()=>active.current?.abort()}>Cancel</button>}
      <Link href={resource.href} prefetch={false} className="inline-flex min-h-11 items-center underline">Open</Link>
    </div>
    {error && <p role="alert">{error}</p>}
  </li>
}

export function EnvironmentDownloads() {
  return <section id="environment-downloads" className="mx-auto w-full max-w-4xl px-4 py-6">
    <h2 className="text-xl font-semibold">Environment downloads</h2>
    <p className="my-2 text-sm">Save these files for your next visit. Opening Weave and using company systems requires a connection.</p>
    <ul>{Object.values(resources).map(resource => <ResourceDownload key={resource.path} resource={resource}/>)}</ul>
  </section>
}
