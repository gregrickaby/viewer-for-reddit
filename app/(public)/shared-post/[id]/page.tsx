import type { Metadata } from 'next'
import { io } from 'next/cache'

import { SignInScreen } from '@/components/site/sign-in-screen'
import { getLinkCard } from '@/lib/reddit/link-card'
import { HOME_TITLE, OPEN_GRAPH, TWITTER } from '@/lib/site'

type Props = PageProps<'/shared-post/[id]'>

/** The proxy shows this page at `/?next=<post>`, so it sets no `url` for the card. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  // The card's read uses the clock, which a prerender may not.
  await io()
  const card = await getLinkCard(id)
  const page: Metadata = { title: { absolute: HOME_TITLE }, robots: { index: false } }

  if (card === 'general') {
    return {
      ...page,
      openGraph: { ...OPEN_GRAPH, title: HOME_TITLE },
      twitter: { ...TWITTER, title: HOME_TITLE },
    }
  }

  const title = `From the ${card.community} community on Reddit: ${card.title}`
  const image = `/api/card/${id}`
  return {
    ...page,
    openGraph: { ...OPEN_GRAPH, title, images: [{ url: image, alt: title }] },
    twitter: {
      ...TWITTER,
      title,
      images: [{ url: `${image}?shape=wide`, width: 1200, height: 630, alt: title }],
    },
  }
}

export default function SharedPostPage({ searchParams }: Props) {
  return <SignInScreen searchParams={searchParams} />
}
