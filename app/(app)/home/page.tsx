import type { Metadata } from 'next'

import { HomeColumns } from '@/components/feed/home-columns'
import { HomeFeed } from '@/components/feed/home-feed'
import { PageTransition } from '@/components/motion/transitions'

export const metadata: Metadata = { title: 'Home' }

export default function HomePage({ searchParams }: PageProps<'/home'>) {
  return (
    <PageTransition>
      <HomeColumns>
        <HomeFeed heading="Home" searchParams={searchParams} />
      </HomeColumns>
    </PageTransition>
  )
}
