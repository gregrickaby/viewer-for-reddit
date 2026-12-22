import type { Metadata } from 'next'
import { Suspense } from 'react'

import { FeedError } from '@/components/islands/feed-error'
import { SubmitAnywhere } from '@/components/submit/submit-screen'

export const metadata: Metadata = { title: 'Submit to Reddit' }

export default function SubmitPage() {
  return (
    <FeedError title="Couldn't load the post form">
      <Suspense>
        <SubmitAnywhere />
      </Suspense>
    </FeedError>
  )
}
