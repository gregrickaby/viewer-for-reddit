import 'server-only'

import { requireAuth } from '@/lib/auth/session'
import type { FlairPart, SafeHtml } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditForbiddenError, RedditNotFoundError } from './errors'
import { parseResponse } from './listing'
import { mapSubreddit } from './mappers/community'
import { flairChoiceParts } from './mappers/shared'
import { isSubredditName } from './names'
import { optionalRead } from './optional-read'
import { readSubreddit } from './reads'
import { readRules } from './rules'
import { sanitizeRedditHtml } from './sanitize'
import { FlairSelector, PostRequirements } from './schemas/responses'

/* What the create-post page needs to know about a community. */

export interface PostingCommunity {
  name: string
  title: string
  icon: string | null
  nsfw: boolean
  /** Why the reader can't post here, or null when they can try. */
  blocked: 'banned' | 'restricted' | null
  links: boolean
  body: 'optional' | 'required' | 'none'
  spoilers: boolean
  /** Which files the community takes. */
  media: { images: boolean; videos: boolean; galleries: boolean }
  /** Null when there is no flair to offer and none is needed. */
  flair: PostingFlair | null
}

export interface PostingFlair {
  /** `sign-in` is a sign-in from before the flair permission; `unavailable` is a failed read. */
  status: 'ready' | 'sign-in' | 'unavailable'
  required: boolean
  choices: { id: string; text: string; parts: FlairPart[]; editable: boolean }[]
}

/**
 * The flair a new post can take. It is read with a POST, which is how Reddit offers it, and needs
 * the `flair` permission.
 */
async function getFlair(name: string, required: boolean): Promise<PostingFlair | null> {
  const flair = await optionalRead<Omit<PostingFlair, 'required'>>(
    'post-flair',
    async () => {
      const { accessToken, scopes } = await requireAuth()
      if (scopes && !scopes.includes('flair')) return { status: 'sign-in', choices: [] }
      const path = `/r/${name}/api/flairselector`
      try {
        const json = await redditFetch(path, {
          token: accessToken,
          method: 'POST',
          form: { is_newlink: true },
        })
        const choices = (parseResponse(json, FlairSelector, path).choices ?? []).map((choice) => {
          const text = choice.flair_text || 'Flair'
          return {
            id: choice.flair_template_id,
            text,
            parts: flairChoiceParts(text, choice.richtext),
            editable: choice.flair_text_editable === true,
          }
        })
        return { status: 'ready', choices }
      } catch (error) {
        if (error instanceof RedditForbiddenError) return { status: 'unavailable', choices: [] }
        throw error
      }
    },
    { status: 'unavailable', choices: [] },
  )
  const empty = flair.status !== 'sign-in' && flair.choices.length === 0
  if (empty && !required) return null
  return { ...flair, required, status: empty ? 'unavailable' : flair.status }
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
  const blocked = subreddit.user_is_banned
    ? 'banned'
    : subreddit.subreddit_type === 'restricted' && !insider
      ? 'restricted'
      : null
  const flairRequired = requirements?.is_flair_required === true
  const images = subreddit.submission_type !== 'self' && subreddit.allow_images !== false
  return {
    name: subreddit.display_name,
    title: subreddit.title,
    icon: view.icon,
    nsfw: view.nsfw,
    blocked,
    media: {
      images,
      videos: subreddit.submission_type !== 'self' && subreddit.allow_videos !== false,
      galleries: images && subreddit.allow_galleries !== false,
    },
    flair:
      !blocked && (flairRequired || subreddit.link_flair_enabled !== false)
        ? await getFlair(subreddit.display_name, flairRequired)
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
      const rules = await readRules(name, accessToken)
      return rules
        .filter((rule) => rule.kind !== 'comment')
        .map((rule) => ({
          name: rule.short_name,
          description: rule.description_html ? sanitizeRedditHtml(rule.description_html) : null,
        }))
    },
    [],
  )
}
