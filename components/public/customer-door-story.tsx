import Link from 'next/link'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { customerDoorOfferAction, type CustomerDoorStory as Story, type CustomerDoorStoryRelease } from '@/lib/customer-door-story'
import styles from './customer-door-story.module.css'

type StoryOffer = { id:string; name:string; description?:string|null; offer_type?:string|null }

export function CustomerDoorStory({ story, offer, release }: {
  story:Story
  offer?:StoryOffer
  release?:CustomerDoorStoryRelease|null
}) {
  // Only a verified public release or an enabled offer supplied by the
  // storefront can produce a public story. Configuration alone is not access.
  if (!release && !offer) return null
  const action = release
    ? {kind:'Technology', action:'View system release'}
    : customerDoorOfferAction(offer?.offer_type)
  const item = release ?? offer
  const summary = release?.summary ?? (!release ? offer?.description : null)
  const details = story.detail || story.detailImage
  return <section aria-labelledby="customer-story-title" data-customer-door-story={release?'system':'offer'} className={`${styles.story} border-y border-black/10`}>
    <div className="mx-auto max-w-7xl space-y-12 px-5 py-10 md:space-y-20 md:px-8 md:py-16">
      <div className={`grid min-w-0 items-center gap-7 ${story.heroImage?'md:grid-cols-[.9fr_1.1fr]':''}`}>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="text-xs font-bold uppercase tracking-[.17em] text-[#54503f]">Featured · {action.kind}</p>
          <h2 id="customer-story-title" className="mt-3 text-4xl font-semibold tracking-tight md:text-6xl">{item?.name}</h2>
          {summary&&<p className="mt-4 max-w-xl text-base leading-relaxed text-[#514c42]">{summary}</p>}
          {release&&<p className="mt-3 text-sm font-medium text-[#514c42]">Approved release · {release.version}</p>}
          {details&&<a href="#customer-story-detail" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-bold underline underline-offset-4">See the details <ArrowDown aria-hidden="true" className="h-4 w-4"/></a>}
        </div>
        {story.heroImage&&<StoryImage url={story.heroImage} alt={item?.name||action.kind}/>}
      </div>

      {details&&<div id="customer-story-detail" className={`grid min-w-0 scroll-mt-24 items-center gap-7 border-t border-black/15 pt-7 ${story.detailImage?'md:grid-cols-2':''}`}>
        {story.detailImage&&<StoryImage url={story.detailImage} alt={`Closer look at ${item?.name||action.kind}`}/>}
        {story.detail&&<p className="min-w-0 max-w-xl whitespace-pre-line text-lg leading-relaxed [overflow-wrap:anywhere]">{story.detail}</p>}
      </div>}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-black/15 pt-6">
        <p className="text-sm font-medium text-[#514c42]">{release
          ? (release.paid?'See the release and the publisher’s purchase pathway.':'Open or download the release when the publisher provides that option.')
          : offer?.offer_type==='service'?'Send the business your requirements. A request is not a confirmed booking.':'Continue with this exact offer.'}</p>
        {release
          ? <Link href={`/system-store/${encodeURIComponent(release.slug)}`} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#172e29] px-5 text-sm font-bold text-white">{action.action}<ArrowRight aria-hidden="true" className="h-4 w-4"/></Link>
          : <a href={`#offer-${offer?.id}`} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#172e29] px-5 text-sm font-bold text-white">{action.action}<ArrowRight aria-hidden="true" className="h-4 w-4"/></a>}
      </div>
    </div>
  </section>
}

function StoryImage({url,alt}:{url:string;alt:string}) {
  return <figure className={`${styles.visual} relative aspect-[4/3] min-w-0 overflow-hidden rounded-2xl`}>
    {/* Remote client-owned media is fetched only by the browser, without a referrer. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={url} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain"/>
  </figure>
}
