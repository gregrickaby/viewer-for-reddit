import type { Metadata } from 'next'
import { Suspense } from 'react'

import { FeedError } from '@/components/islands/feed-error'
import { FilesNote } from '@/components/submit/files-note'
import { SubmitTo } from '@/components/submit/submit-screen'
import { addressName } from '@/lib/community-address'
import { communityName } from '@/lib/format'

export async function generateMetadata({
  params,
}: PageProps<'/r/[subreddit]/submit'>): Promise<Metadata> {
  const { subreddit } = await params
  return { title: `Submit to ${communityName(addressName(subreddit))}` }
}

async function Submit({ params }: Pick<PageProps<'/r/[subreddit]/submit'>, 'params'>) {
  const { subreddit } = await params
  return <SubmitTo name={addressName(subreddit)} />
}

export default function CommunitySubmitPage({ params }: PageProps<'/r/[subreddit]/submit'>) {
  return (
    <>
      <FilesNote />
      <FeedError title="Couldn't load the post form">
        <Suspense>
          <Submit params={params} />
        </Suspense>
      </FeedError>
    </>
  )
}
