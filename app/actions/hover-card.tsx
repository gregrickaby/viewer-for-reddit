'use server'

import type { ReactNode } from 'react'
import * as z from 'zod'

import { PreviewNotice } from '@/components/design/ui/hover-card'
import { HoverCardBody } from '@/components/hover-card/hover-card'
import type { ActionResult } from '@/lib/actions/result'
import { invalid, runInPlace } from '@/lib/actions/run-action'
import { getHoverCard, type HoverCardKind } from '@/lib/reddit/cards'
import { RedditForbiddenError, RedditNotFoundError } from '@/lib/reddit/errors'
import { isSubredditName, isUsername } from '@/lib/reddit/names'
import { getSettings } from '@/lib/settings'

const Request = z.object({
  kind: z.enum(['subreddit', 'user']),
  name: z.string().max(50),
})

const PAUSED = 'Previews are paused. Try again in a minute.'

const FORBIDDEN: Record<RedditForbiddenError['reason'], string> = {
  private: 'is private.',
  banned: 'is banned.',
  quarantined: 'is quarantined.',
  gold_only: 'is for Reddit Premium members only.',
  unknown: '',
}

async function renderCard(kind: HoverCardKind, name: string): Promise<ReactNode> {
  const label = kind === 'subreddit' ? `r/${name}` : `u/${name}`
  try {
    const [card, { blurNsfw }] = await Promise.all([getHoverCard(kind, name), getSettings()])
    return <HoverCardBody blurNsfw={blurNsfw} card={card} now={Date.now()} />
  } catch (error) {
    if (error instanceof RedditForbiddenError) {
      const reason = FORBIDDEN[error.reason]
      return (
        <PreviewNotice message={reason ? `${label} ${reason}` : `Reddit won't show ${label}.`} />
      )
    }
    if (error instanceof RedditNotFoundError) {
      const gone = kind === 'subreddit' ? 'was banned' : 'was deleted'
      return <PreviewNotice message={`${label} doesn't exist or ${gone}.`} />
    }
    throw error
  }
}

/**
 * The hover card for a subreddit or user link, rendered on the server. The hover
 * card island shows it as is, so the browser never sees Reddit's JSON.
 */
export async function loadHoverCard(input: unknown): Promise<ActionResult<ReactNode>> {
  const parsed = Request.safeParse(input)
  if (!parsed.success) return invalid()
  const { kind, name } = parsed.data
  if (!(kind === 'subreddit' ? isSubredditName(name) : isUsername(name))) return invalid()

  const result = await runInPlace(() => renderCard(kind, name))
  // The cap may be this reader's, not Reddit's, and the link still works either way.
  if (!result.ok && result.error.code === 'RATE_LIMITED') {
    return { ok: false, error: { code: 'RATE_LIMITED', message: PAUSED } }
  }
  return result
}
