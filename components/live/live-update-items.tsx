import { FormattedText } from '@/components/design/formatted-text'
import { LiveUpdate } from '@/components/design/live-update'
import { DesignLiveTime } from '@/components/islands/design-live-time'
import { RedditHtml } from '@/components/reddit-html'
import type { LiveUpdateView } from '@/lib/view-models'

/** The list items of a run of updates. The caller owns the `<ol>`, so pages can be appended. */
export function LiveUpdateItems({ updates, now }: { updates: LiveUpdateView[]; now: number }) {
  return updates.map((update) => (
    <LiveUpdate
      author={update.author}
      authorHref={update.author ? `/user/${update.author}` : undefined}
      key={update.name}
      struck={update.stricken}
      time={<DesignLiveTime now={now} utc={update.createdUtc} />}
    >
      {update.body ? (
        <FormattedText>
          <RedditHtml html={update.body} />
        </FormattedText>
      ) : null}
    </LiveUpdate>
  ))
}
