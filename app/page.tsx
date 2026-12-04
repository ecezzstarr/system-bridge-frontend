import CompanyGrounds from './company-grounds/page'
import { CompanyGroundsInterface } from '@/components/weave/company-grounds-interface'

/** The Company Grounds is the one public entrance; former editorial content lives at /company-overview. */
export default function Home() {
  if (process.env.WEAVE_NATIVE_GROUNDS === '1') return <CompanyGroundsInterface />
  return <CompanyGrounds />
}
