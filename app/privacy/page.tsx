import { CompanyAction, CompanyCard, CompanyPageIntro } from '@/components/weave/company-interface'
import Link from 'next/link'
import { WEAVE_COMPANY } from '@/lib/company-profile'

export const metadata = {
  title: 'Privacy | Weave of Presence',
}

export default function PrivacyPage() {
  return (
    <main className="weave-company-page weave-company-page--reading" data-weave-company-ui="page">
      <CompanyPageIntro area="Weave of Presence" title="Privacy Notice" description="Effective September 25, 2026." />
      <CompanyCard>
          <p>Weave of Presence is operated by {WEAVE_COMPANY.legalName}, registered with the Corporate Affairs Commission under RC {WEAVE_COMPANY.registrationNumber}. <Link href="/company" className="underline underline-offset-2">Company information</Link>.</p>
          <p>
            Weave processes information that a person chooses to provide when using its website, Client paths, System Switch,
            Bridge AI, support functions, or connected integrations. This can include account information, messages, business
            information, transaction records, and technical records needed to operate and secure the service.
          </p>
          <p>
            A ChatGPT-origin referral stores the user need and optional continuity context used to create a short-lived crossing.
            The crossing records its source as ChatGPT/OpenAI for attribution. It does not mean that OpenAI endorses Weave.
          </p>
          <p>
            Referral crossings expire after 24 hours unless they are continued through the normal Weave process. Weave uses
            information to provide requested services, maintain security, prevent abuse, keep operational records, and satisfy
            applicable legal obligations.
          </p>
          <p>
            Information is accessed according to the permissions of the person’s role and
            assigned work. Customer orders, File Folder business records, employment terms,
            financial verification and system audit information should be available only to
            the people authorized to operate or review those functions.
          </p>
          <p>
            Weave may rely on hosting, payment processors, email or communication providers,
            and technology integrations for the services a user selects. Relevant provider
            notices and transaction terms may apply. Do not assume that an AI-generated
            record substitutes for authorization or proof of payment.
          </p>
          <p>
            Users may contact Support to ask about inaccurate records, suspected unauthorized
            access or applicable privacy rights. Records are retained or corrected according
            to the service purpose, documented legal obligations and applicable law; this
            notice does not promise a fixed deletion period that has not been established.
          </p>
          <p>
            Weave does not require a person to provide more information than is needed for the function they choose to use.
            Users should not place passwords, private keys, or other account secrets into ordinary messages or referral context.
          </p>
      </CompanyCard>
      <nav className="weave-company-actions" aria-label="Company policies and support">
        <CompanyAction href="/terms">Terms</CompanyAction>
        <CompanyAction href="/policies">Company policies</CompanyAction>
        <CompanyAction href="/support">Support</CompanyAction>
        <CompanyAction href="/">Return to Weave</CompanyAction>
      </nav>
    </main>
  )
}
