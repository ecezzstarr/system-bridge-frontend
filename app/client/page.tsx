'use client'

import { useEffect } from 'react'
import { useAuth } from '@/lib/auth-provider'
import { CompanyAction, CompanyCard, CompanyPageIntro } from '@/components/weave/company-interface'

export default function ClientHomePage() {
  const { user } = useAuth()
  useEffect(() => {
    if (user?.role === 'client') window.location.href = '/client/dashboard'
  }, [user])

  return <section className="weave-company-page weave-company-page--reading" data-weave-company-ui="page" aria-label="Dream Lovely client access">
    <nav className="weave-company-inline-nav" aria-label="Company navigation">
      <CompanyAction href="/company-grounds">Company Grounds</CompanyAction>
    </nav>
    <CompanyPageIntro area="Dream Lovely · Client access" title="Your File Folder"
      description="Sign in to use your File Folder, or register with a File Number issued by Weave.">
      <CompanyAction href="/client/login" primary>Sign in as a Client</CompanyAction>
      <CompanyAction href="/client/register">Register as a Client</CompanyAction>
    </CompanyPageIntro>
    <CompanyCard label="Before you register">
      <h2>Before you register</h2>
      <p>You’ll need a File Number. Registration creates your Client account. It does not buy or create a File Folder.</p>
    </CompanyCard>
  </section>
}
