import 'server-only'

import { requireAuth } from '@/lib/auth/session'
import type { SafeHtml } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditNotFoundError } from './errors'
import { parseResponse } from './listing'
import { mapSubreddit } from './mappers/community'
import { isSubredditName } from './names'
import { optionalRead } from './optional-read'
import { readSubreddit } from './reads'
import { sanitizeRedditHtml } from './sanitize'
import { PostRequirements, RulesResponse } from './schemas/responses'

/* What the create-post page needs to know about a community. */

export interface PostingCommunity {
  name: string
  title: string
  icon: string | null
  nsfw: boolean
  /** Why the reader can't post here, or null when they can try. */
  blocked: 'banned' | 'restricted' | 'flair' | null
  links: boolean
  body: 'optional' | 'required' | 'none'
  spoilers: boolean
}

export interface PostingRule {
  name: string
  description: SafeHtml | null
}

/**
 * The community's post settings. `submission_type` is `any`, `link` or `self`. The requirements
 * are optional: without them the form still works, and Reddit refuses what it won't take.
 */
export async function getPostingCommunity(name: string): Promise<PostingCommunity> {
  const subreddit = await readSubreddit(name)
  const requirements = await optionalRead(
    'post-requirements',
    async () => {
      const { accessToken } = await requireAuth()
      const path = `/api/v1/${subreddit.display_name}/post_requirements`
      const json = await redditFetch(path, { token: accessToken })
      return parseResponse(json, PostRequirements, path)
    },
    undefined,
  )
  const view = mapSubreddit(subreddit)
  const insider = subreddit.user_is_contributor || subreddit.user_is_moderator
  const textless =
    subreddit.submission_type === 'link' || requirements?.body_restriction_policy === 'notAllowed'
  return {
    name: subreddit.display_name,
    title: subreddit.title,
    icon: view.icon,
    nsfw: view.nsfw,
    blocked: subreddit.user_is_banned
      ? 'banned'
      : subreddit.subreddit_type === 'restricted' && !insider
        ? 'restricted'
        : requirements?.is_flair_required
          ? 'flair'
          : null,
    links: subreddit.submission_type !== 'self',
    body: textless
      ? 'none'
      : requirements?.body_restriction_policy === 'required'
        ? 'required'
        : 'optional',
    spoilers: subreddit.spoilers_enabled !== false,
  }
}

/** The community's rules for posts. Optional: a page without them still posts. */
export async function getPostingRules(name: string): Promise<PostingRule[]> {
  if (!isSubredditName(name)) throw new RedditNotFoundError()
  return optionalRead(
    'posting-rules',
    async () => {
      const { accessToken } = await requireAuth()
      const path = `/r/${name}/about/rules`
      const json = await redditFetch(path, { token: accessToken })
      return parseResponse(json, RulesResponse, path)
        .rules.filter((rule) => rule.kind !== 'comment')
        .map((rule) => ({
          name: rule.short_name,
          description: rule.description_html ? sanitizeRedditHtml(rule.description_html) : null,
        }))
    },
    [],
  )
}
