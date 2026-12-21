import { FormattedText } from '@/components/design/formatted-text'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { LiveUpdates } from '@/components/islands/live-updates'
import { RedditHtml } from '@/components/reddit-html'
import { getLiveEvent, getLiveUpdates } from '@/lib/reddit/live'
import { isLiveCursor } from '@/lib/reddit/names'
import { handleReadError } from '@/lib/reddit/read-errors'
import { requestTime } from '@/lib/request-time'
import type { LiveEventView, LiveUpdateView, Page } from '@/lib/view-models'

import { LiveEmpty } from './live-empty'
import styles from './live-page.module.css'
import { LiveUpdateItems } from './live-update-items'

export interface LiveSectionProps {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * A live thread: its title and notes, then the updates. The first page is rendered
 * here; `LiveUpdates` polls for newer ones. `?after=` shows an older page without
 * JavaScript, as plain links, and that view doesn't poll.
 */
export async function LiveSection({ params, searchParams }: LiveSectionProps) {
  const [{ id }, search] = await Promise.all([params, searchParams])
  const after = typeof search.after === 'string' && isLiveCursor(search.after) ? search.after : null

  let event: LiveEventView
  let page: Page<LiveUpdateView>
  try {
    ;[event, page] = await Promise.all([getLiveEvent(id), getLiveUpdates(id, { after })])
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  const now = await requestTime()
  const items = <LiveUpdateItems now={now} updates={page.items} />
  const older = page.after ? `/live/${id}?after=${page.after}` : null

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>{event.title}</h1>
        {event.description ? (
          <FormattedText>
            <RedditHtml html={event.description} />
          </FormattedText>
        ) : null}
        {event.resources ? (
          <div className={styles.notes}>
            <FormattedText>
              <RedditHtml html={event.resources} />
            </FormattedText>
          </div>
        ) : null}
      </header>

      {after ? (
        <>
          {page.items.length === 0 ? (
            <LiveEmpty live={event.live} />
          ) : (
            <ol className={styles.updates} role="list">
              {items}
            </ol>
          )}
          <nav aria-label="Pages" className={styles.nav}>
            <a className={styles.pageLink} href={`/live/${id}`}>
              Latest updates
            </a>
            {older ? (
              <a className={styles.pageLink} href={older}>
                Older updates
              </a>
            ) : null}
          </nav>
        </>
      ) : (
        <>
          <LiveUpdates
            empty={page.items.length === 0}
            id={id}
            live={event.live}
            newest={page.items[0]?.name ?? null}
            older={page.after}
            viewers={event.viewers}
          >
            {items}
          </LiveUpdates>
          <noscript>
            <nav aria-label="Pages" className={styles.nav}>
              <a className={styles.pageLink} href={`/live/${id}`}>
                Reload for new updates
              </a>
              {older ? (
                <a className={styles.pageLink} href={older}>
                  Older updates
                </a>
              ) : null}
            </nav>
          </noscript>
        </>
      )}
    </>
  )
}
