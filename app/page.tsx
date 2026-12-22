import type { Metadata } from 'next'
import CompanyGrounds from './company-grounds/page'
import { CompanyOpenWorldLaunch } from '@/components/weave/company-open-world-launch'

export const metadata: Metadata = {
  title: 'Weave of Presence Ltd | Company Grounds',
  description: 'Build a business as a Client, work online as a Bridger or sell and distribute company products or complete approved physical jobs and services in person as an Agent. See how people work together at Weave of Presence Ltd.',
}

/** Company Grounds is the public address. Keep a reversible fallback for release recovery. */
export default function Home() {
  if (process.env.WEAVE_NATIVE_GROUNDS === '0') return <CompanyGrounds />
  return <CompanyOpenWorldLaunch />
}
