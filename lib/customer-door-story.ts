import { normalizeStoryArtDirection, type StoryArtDirection } from '@/lib/customer-door-art-direction'

export type CustomerDoorStory = {
  offerId: string
  systemSlug: string
  heroImage: string
  detailImage: string
  detail: string
  artDirection?: StoryArtDirection
}

function clean(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function customerDoorStoryImage(value: unknown) {
  if (typeof value !== 'string' || value.length > 1000) return ''
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}

export function normalizeCustomerDoorStory(value: unknown): CustomerDoorStory {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const offer = clean(input.offerId, 100)
  const system = clean(input.systemSlug, 181)
  return {
    offerId: /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(offer) ? offer.toLowerCase() : '',
    systemSlug: /^[a-z0-9][a-z0-9-]{0,179}$/.test(system) ? system : '',
    heroImage: customerDoorStoryImage(input.heroImage),
    detailImage: customerDoorStoryImage(input.detailImage),
    detail: clean(input.detail, 450),
    ...(input.artDirection?{artDirection:normalizeStoryArtDirection(input.artDirection)}:{}),
  }
}

export function customerDoorOfferAction(type?: string | null) {
  if (type === 'service') return {kind:'Service', action:'Request service', note:'What work do you need and when?'}
  if (type === 'digital') return {kind:'Digital offer', action:'Request digital offer', note:'Tell the business what access you need'}
  if (type === 'crypto') return {kind:'Exchange enquiry', action:'Send enquiry', note:'Describe your enquiry'}
  return {kind:'Product', action:'Order product', note:'Delivery or collection details'}
}

export type CustomerDoorStoryRelease = {name:string;slug:string;summary:string|null;version:string;paid:boolean}

/** Returns public metadata only, and only for this door's publisher and File Folder. */
export async function findCustomerDoorStoryRelease(
  sql: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<any[]>,
  clientId: string, fileNumber: string, slug: string,
): Promise<CustomerDoorStoryRelease | null> {
  if (!slug) return null
  const [schema] = await sql`
    SELECT to_regclass('public.weave_system_store_publications') AS publications,
      to_regclass('public.weave_system_store_versions') AS versions
  `
  if (!schema?.publications || !schema?.versions) return null
  const [release] = await sql`
    SELECT p.public_slug, p.system_name, p.summary, p.price, v.version_name
    FROM weave_system_store_publications p
    JOIN weave_system_store_versions v
      ON v.id=p.current_version_id AND v.publication_id=p.id
    JOIN client_built_systems s ON s.id=p.system_id AND s.client_id=p.client_id
      AND s.file_number=p.file_number AND s.status='active'
    WHERE p.client_id=${clientId}::uuid AND p.file_number=${fileNumber}
      AND p.public_slug=${slug} AND p.status='approved' AND v.review_status='approved'
    LIMIT 1
  `
  return release ? {name:release.system_name,slug:release.public_slug,summary:release.summary,
    version:release.version_name,paid:Number(release.price)>0} : null
}
