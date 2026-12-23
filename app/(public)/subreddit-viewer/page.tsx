import type { Metadata } from 'next'

import { SubredditViewerScreen } from '@/components/site/subreddit-viewer-screen'
import { OPEN_GRAPH, TWITTER } from '@/lib/site'

const title = 'Subreddit Viewer: Read Any Community Without Ads'
const description =
  'Read subreddits without ads. Sort by Hot, New, Top, or Rising, search inside a community, and combine several into one feed. Free with a Reddit account.'

export const metadata: Metadata = {
  title: 'Subreddit Viewer',
  description,
  alternates: { canonical: '/subreddit-viewer' },
  openGraph: { ...OPEN_GRAPH, title, description, url: '/subreddit-viewer' },
  twitter: { ...TWITTER, title, description },
}

export default function SubredditViewerPage() {
  return <SubredditViewerScreen />
}
