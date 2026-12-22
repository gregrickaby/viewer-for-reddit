// `pollThreadLive` renders new comments and an edited post body after the page loads, so the
// components and styles it uses have to ship with the page (ADR 0002).
import '@/components/design/comments/comment.module.css'
import '@/components/design/ui/formatted-text.module.css'
import '@/components/islands/comment-menu'
import '@/components/islands/vote'

import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/feed-page.module.css'
import { PageColumns } from '@/components/design/shell/page-columns'
import { FeedError } from '@/components/islands/feed-error'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { SubredditSidebar } from '@/components/subreddit/subreddit-sidebar'
import { ThreadSection, ThreadSkeleton } from '@/components/thread/thread-section'
import { communityName } from '@/lib/format'

type Props = PageProps<'/r/[subreddit]/comments/[id]/[[...rest]]'>

/** The title comes from the URL slug, so metadata needs no Reddit call. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { subreddit, rest } = await params
  const slug = rest?.[0]?.replace(/_/g, ' ').trim()
  const community = communityName(subreddit)
  return { title: slug ? `${slug} · ${community}` : community }
}

export default function PostPage({ params, searchParams }: Props) {
  return (
    <PageTransition>
      <PageColumns sidebar={<SubredditSidebar params={params} />}>
        <div className={styles.page}>
          <FeedError headingLevel={1} title="Couldn't load this post">
            <Suspense
              fallback={
                <SkeletonExit>
                  <ThreadSkeleton />
                </SkeletonExit>
              }
            >
              <Reveal>
                <div className={styles.page}>
                  <ThreadSection params={params} searchParams={searchParams} />
                </div>
              </Reveal>
            </Suspense>
          </FeedError>
        </div>
      </PageColumns>
    </PageTransition>
  )
}
