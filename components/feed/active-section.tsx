import { EmptyState } from '@/components/design/empty-state'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { getActiveThreads } from '@/lib/reddit/active'
import { handleReadError } from '@/lib/reddit/read-errors'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import type { PostView } from '@/lib/view-models'

import { HomePosts } from './home-posts'
import posts from './home-posts.module.css'
import styles from './listing-feed.module.css'

/** Busy game, match, and daily threads from the last 12 hours, on one page of the approved cards. */
export async function ActiveSection() {
  const now = await requestTime()
  let threads: PostView[]
  try {
    threads = await getActiveThreads(now)
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  const { blurNsfw, feedView } = await getSettings()

  if (threads.length === 0) {
    return (
      <div data-feed-empty>
        <EmptyState title="Nothing busy right now">
          Game, match, and daily threads show up here while people are in them.
        </EmptyState>
      </div>
    )
  }
  return (
    <section aria-label="Active threads" className={styles.feed}>
      <ol className={posts.list} role="list">
        <HomePosts blurNsfw={blurNsfw} eagerFirst now={now} posts={threads} view={feedView} />
      </ol>
    </section>
  )
}
