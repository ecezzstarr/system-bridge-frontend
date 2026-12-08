import Link from 'next/link'
import { LaunchMovement } from '@/components/flame/launch-movement'
export default function FlameLaunchPage(){
  return <main className="mx-auto max-w-3xl space-y-5 p-4 sm:p-8">
    <Link className="text-sm underline" href="/flame">Return to Flame</Link>
    <header><p className="text-sm text-muted-foreground">Hope · Dream Lovely · Stability · A Time</p>
    <h1 className="text-3xl font-semibold">Customer Door launch</h1></header>
    <LaunchMovement/>
  </main>
}
