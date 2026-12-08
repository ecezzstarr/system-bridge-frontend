import content from '@/scripts/regional-standard-kit-content.json'

export const REGIONAL_STANDARD_KIT = [
  { id: 'client-collection', title: 'Download the full Client collection', detail: 'Cover ad, seven shareable cards, Client guide and business worksheet.', file: 'client-collection.zip', type: 'application/zip', audience: 'client' },
  { id: 'cover', title: 'From your workshop to the customer', detail: 'Main ad: what Clients can sell, Hope, Stability, settlement and naira checkout.', file: 'cover.jpg', type: 'image/jpeg', audience: 'client' },
  ...content.cards.map(card => ({ id: card.id, title: card.headline, detail: card.summary, file: card.id + '.png', type: 'image/png', audience: 'client' })),
  { id: 'client-guide', title: 'Run your business with Standard', detail: 'Full guide to the Folder, Client setup, promotion, stock, sales and payouts.', file: 'client-guide.pdf', type: 'application/pdf', audience: 'client' },
  { id: 'business-worksheet', title: 'Business planning worksheet', detail: 'Editable capacity, price, margin, stock and launch checklist.', file: 'business-worksheet.csv', type: 'text/csv; charset=utf-8', audience: 'client' },
  { id: 'team-tools', title: 'Download the team tools', detail: 'Internal playbook, outreach scripts and reusable worksheet.', file: 'team-tools.zip', type: 'application/zip', audience: 'team' },
  { id: 'team-playbook', title: 'From first conversation to first sale', detail: 'Role responsibilities, handoffs, evidence and escalation boundaries.', file: 'team-playbook.pdf', type: 'application/pdf', audience: 'team' },
  { id: 'outreach-scripts', title: 'Outreach and handoff scripts', detail: 'Ready-to-adapt messages for a consented lead, approval, outlet or after-sale follow-up.', file: 'outreach-scripts.txt', type: 'text/plain; charset=utf-8', audience: 'team' },
] as const

export function canUseRegionalStandardKit(context: { kind: 'manager' | 'member'; member: { position: string } | null }) {
  return context.kind === 'manager' || context.member?.position === 'Distribution Manager' ||
    context.member?.position === 'Assistant Distribution Manager'
}
