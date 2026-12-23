'use client'
import { useEffect, useState } from 'react'

export function PhoneNotifications({ userId }: { userId: string }) {
  const [message, setMessage] = useState('Receive alerts while WEAVE is in the background')
  const [busy, setBusy] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const sync = async (ask: boolean) => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setMessage('Use a supported browser. On iPhone, add WEAVE to your Home Screen first.')
      return
    }
    if (ask && Notification.permission === 'default') await Notification.requestPermission()
    if (Notification.permission !== 'granted') {
      setMessage(Notification.permission === 'denied' ? 'Allow notifications in your phone browser settings.' : 'Allow phone notifications to receive background alerts.')
      return
    }
    setBusy(true)
    try {
      const token = localStorage.getItem('ssb_auth_token')
      if (!token) return
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      const response = await fetch('/api/notifications/push', { headers, cache: 'no-store' })
      if (!response.ok) {
        const data=await response.json().catch(()=>null)
        throw new Error(data?.error==='Phone notifications are not enabled on this host'?'Background alerts are not enabled on this host. Your inbox still works.':'Phone notifications unavailable. Try again.')
      }
      const { publicKey } = await response.json()
      const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      await navigator.serviceWorker.ready
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
      const existing = await registration.pushManager.getSubscription()
      const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      const saved = await fetch('/api/notifications/push', { method: 'POST', headers, body: JSON.stringify(subscription.toJSON()) })
      if (!saved.ok) throw new Error('Could not save phone notifications. Try again.')
      setEnabled(true)
      setMessage('Phone notifications registered. Background delivery depends on this device and host.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not enable phone notifications. Try again.') }
    finally { setBusy(false) }
  }
  useEffect(() => { void sync(false) }, [userId])
  return <section className="weave-notice-phone" aria-label="Background phone alerts">
    <p className="text-sm font-bold">Phone alerts</p>
    <p role="status" className="weave-notice-muted mt-1 mb-2 text-xs leading-5">{message}</p>
    {!enabled && <button type="button" disabled={busy} onClick={() => void sync(true)} className="weave-notice-control">{busy ? 'Enabling…' : 'Enable phone notifications'}</button>}
  </section>
}
