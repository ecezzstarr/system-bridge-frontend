import type { Metadata } from 'next'
import CompanyGrounds from './company-grounds/page'
import { CompanyOpenWorldLaunch } from '@/components/weave/company-open-world-launch'

export const metadata: Metadata = {
  title: 'Weave of Presence Ltd | Company Grounds',
  description: 'The online address of Weave of Presence Ltd. Enter Company Grounds and find the department, workspace or Customer Door you need.',
}

/** Company Grounds is the public address. Keep a reversible fallback for release recovery. */
export default function Home() {
  if (process.env.WEAVE_NATIVE_GROUNDS === '0') return <CompanyGrounds />
  return <CompanyOpenWorldLaunch />
}
