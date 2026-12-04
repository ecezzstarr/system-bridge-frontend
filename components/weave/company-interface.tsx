import Link from 'next/link'
import type { ReactNode } from 'react'

export function CompanyPageIntro({ area, title, description, children }: {
  area: string; title: string; description: string; children?: ReactNode
}) {
  return <header className="weave-company-intro" data-weave-company-ui="intro">
    <p className="weave-company-kicker">{area}</p>
    <h1>{title}</h1>
    <p className="weave-company-description">{description}</p>
    {children && <div className="weave-company-actions">{children}</div>}
  </header>
}

export function CompanyCard({ children, label }: { children: ReactNode; label?: string }) {
  return <article className="weave-company-card" data-weave-company-ui="card" aria-label={label}>{children}</article>
}

export function CompanyAction({ href, primary, children }: { href: string; primary?: boolean; children: ReactNode }) {
  return <Link href={href} className="weave-company-action" data-kind={primary ? 'primary' : 'secondary'}>{children}</Link>
}
