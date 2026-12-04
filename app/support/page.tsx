import { CompanyAction, CompanyCard, CompanyPageIntro } from '@/components/weave/company-interface'

export const metadata = { title: 'Support | Weave of Presence' }

export default function SupportPage() {
  return <main className="weave-company-page weave-company-page--reading" data-weave-company-ui="page">
    <CompanyPageIntro area="Weave of Presence" title="Support"
      description="Use the support channel for the part of Weave you’re working in." />
    <div className="weave-company-grid">
      <CompanyCard label="Clients">
        <h2>Clients</h2><p>Sign in and open support from your File Folder.</p>
        <div className="weave-company-actions"><CompanyAction href="/client/login" primary>Sign in as a Client</CompanyAction></div>
      </CompanyCard>
      <CompanyCard label="Staff">
        <h2>Staff</h2><p>Sign in and use support or messages from your department dashboard.</p>
        <div className="weave-company-actions"><CompanyAction href="/login">Sign in as staff</CompanyAction></div>
      </CompanyCard>
    </div>
    <h2 className="weave-company-section-title">If you came through a referral</h2>
    <p>Reopen your original referral link to continue where you left off.</p>
    <p className="mt-3 weave-company-meta">Never send passwords, wallet private keys, seed phrases or sign-in codes in support messages.</p>
    <nav className="weave-company-actions" aria-label="Support information">
      <CompanyAction href="/privacy">Privacy</CompanyAction>
      <CompanyAction href="/terms">Terms</CompanyAction>
      <CompanyAction href="/company-grounds">Company Grounds</CompanyAction>
    </nav>
  </main>
}
