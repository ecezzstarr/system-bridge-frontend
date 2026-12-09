import Link from 'next/link'

/** Legacy workshop entry opens River's shared Flame databoard.
 * Never mount a floating second assistant over the workshop. */
export function RiverChat(){
 return <Link href="/flame?model=river" className="inline-flex min-h-11 items-center px-3 text-sm font-medium underline underline-offset-4">
  Ask River in Flame
 </Link>
}
