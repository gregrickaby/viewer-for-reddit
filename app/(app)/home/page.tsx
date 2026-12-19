import type { Metadata } from 'next'

import { HomeFeed } from '@/components/feed/home-feed'
import { PageTransition } from '@/components/motion/transitions'

export const metadata: Metadata = { title: 'Home' }

export default function HomePage({ searchParams }: PageProps<'/home'>) {
  return (
    <PageTransition>
      <HomeFeed base="/home" heading="Home" idPrefix="home" searchParams={searchParams} />
    </PageTransition>
  )
}
