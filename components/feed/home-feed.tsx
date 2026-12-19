import { ListingFeed } from '@/components/feed/listing-feed'
import { HOME_SORTS } from '@/lib/url-state'

export interface HomeFeedProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** A heading for screen readers, which the page doesn't show. */
  heading?: string
}

/** The Home feed: Best by default, linking to `/home`. */
export function HomeFeed({ heading, searchParams }: HomeFeedProps) {
  return ListingFeed({
    base: '/home',
    errorTitle: "Couldn't load your home feed",
    header: heading ? <h1 className="visually-hidden">{heading}</h1> : null,
    idPrefix: 'home',
    searchParams,
    sorts: HOME_SORTS,
    source: { type: 'home' },
  })
}
