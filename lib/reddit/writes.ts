import 'server-only'

import { requireAuth, type Auth } from '@/lib/auth/session'
import type { PostValues } from '@/lib/post-form'
import type { SafeHtml, Vote } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditApiError, RedditScopeError } from './errors'
import { parseItems, parseResponse } from './listing'
import { mapComment } from './mappers/comment'
import { recordSubscription } from './recent-subscriptions'
import { CommentThing } from './schemas/comment'
import { EmptyResponse, FormResponse, SubmitResponse } from './schemas/responses'

/*
 * Writes. Like the reads, each derives the token from the
 * session. Callers validate ids first (lib/reddit/names.ts).
 */

export async function castVote(fullname: string, dir: Vote): Promise<void> {
  const { accessToken } = await requireAuth()
  const json = await redditFetch('/api/vote', {
    token: accessToken,
    method: 'POST',
    form: { id: fullname, dir },
  })
  parseResponse(json, EmptyResponse, '/api/vote')
}

/** Saves the post or comment, or unsaves it when `saved` is false. */
export async function saveThing(fullname: string, saved: boolean): Promise<void> {
  const { accessToken } = await requireAuth()
  const path = saved ? '/api/save' : '/api/unsave'
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    form: { id: fullname },
  })
  parseResponse(json, EmptyResponse, path)
}

/**
 * Posts `text` through one of Reddit's `api_type=json` form endpoints. Reddit
 * reports failures such as a locked thread inside a 200 response, as
 * `json.errors`; the first becomes a `RedditApiError` with its code.
 */
async function submitForm(path: string, form: Record<string, string>) {
  const { accessToken } = await requireAuth()
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    form: { api_type: 'json', ...form },
  })
  const { errors, data } = parseResponse(json, FormResponse, path).json
  const [first] = errors
  if (first) throw new RedditApiError(first[1], 200, first[0], first[2] ?? null)
  return parseItems(data?.things ?? [], CommentThing, path)
}

/** Replies to a post (`t3_`) or comment (`t1_`). Returns the new comment's id and its post's. */
export async function submitComment(
  parent: string,
  text: string,
): Promise<{ id: string | null; postId: string | null }> {
  const [created] = await submitForm('/api/comment', { thing_id: parent, text })
  return {
    id: created?.data.id ?? null,
    postId: created?.data.link_id?.replace(/^t3_/, '') ?? null,
  }
}

/** Returns the comment's post id and its saved text, each null when Reddit omits it. */
export async function editComment(
  fullname: string,
  text: string,
): Promise<{ postId: string | null; body: SafeHtml | null }> {
  const [edited] = await submitForm('/api/editusertext', { thing_id: fullname, text })
  return {
    postId: edited?.data.link_id?.replace(/^t3_/, '') ?? null,
    body: edited ? mapComment(edited.data).body : null,
  }
}

/** Deletes the reader's own post or comment. */
export async function deleteThing(fullname: string): Promise<void> {
  const { accessToken } = await requireAuth()
  const json = await redditFetch('/api/del', {
    token: accessToken,
    method: 'POST',
    form: { id: fullname },
  })
  parseResponse(json, EmptyResponse, '/api/del')
}

/**
 * Joins or leaves a community. Following a person is the same call on their
 * profile subreddit, `u_<name>`.
 */
export async function setSubscription(srName: string, subscribe: boolean): Promise<void> {
  const { accessToken } = await requireAuth()
  const json = await redditFetch('/api/subscribe', {
    token: accessToken,
    method: 'POST',
    form: { action: subscribe ? 'sub' : 'unsub', sr_name: srName, skip_initial_defaults: true },
  })
  parseResponse(json, EmptyResponse, '/api/subscribe')
  recordSubscription(accessToken, srName, subscribe)
}

/** Throws when the sign-in is known to lack `scope`. Unknown scopes pass: Reddit's refusal is the check then. */
function requireScope({ scopes }: Auth, scope: string): void {
  if (scopes && !scopes.includes(scope)) throw new RedditScopeError(scope)
}

/** Hides a post from the reader's feeds, or brings it back. Needs the `report` permission. */
export async function setPostHidden(fullname: string, hidden: boolean): Promise<void> {
  const auth = await requireAuth()
  requireScope(auth, 'report')
  const path = hidden ? '/api/hide' : '/api/unhide'
  const json = await redditFetch(path, {
    token: auth.accessToken,
    method: 'POST',
    form: { id: fullname },
  })
  parseResponse(json, EmptyResponse, path)
}

/** Turns notifications for a post's replies on or off. */
export async function setPostFollowed(fullname: string, follow: boolean): Promise<void> {
  const { accessToken } = await requireAuth()
  const json = await redditFetch('/api/follow_post', {
    token: accessToken,
    method: 'POST',
    form: { fullname, follow },
  })
  parseResponse(json, EmptyResponse, '/api/follow_post')
}

/**
 * Reports a post. Reddit hides a reported post for the reporter itself. Needs the `report`
 * permission. Reddit answers a refusal inside a 200, as `json.errors`.
 */
export async function reportPost(fullname: string, reason: string): Promise<void> {
  const auth = await requireAuth()
  requireScope(auth, 'report')
  const json = await redditFetch('/api/report', {
    token: auth.accessToken,
    method: 'POST',
    form: { api_type: 'json', thing_id: fullname, reason },
  })
  const [first] = parseResponse(json, FormResponse, '/api/report').json.errors
  if (first) throw new RedditApiError(first[1], 200, first[0], first[2] ?? null)
}

/**
 * Creates a text post, or a link post when there is a link. Returns the new post's id. Reddit
 * answers a refusal inside a 200, as `json.errors`, whose words are kept for the form.
 */
export async function submitPost({
  nsfw,
  spoiler,
  sr,
  text,
  title,
  url,
}: PostValues): Promise<string> {
  const { accessToken } = await requireAuth()
  const path = '/api/submit'
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    form: {
      api_type: 'json',
      sr,
      kind: url ? 'link' : 'self',
      title,
      ...(url ? { url } : { text }),
      nsfw,
      spoiler,
      sendreplies: true,
      // Reddit then refuses a link the community already has, rather than posting it again.
      resubmit: false,
    },
  })
  const { errors, data } = parseResponse(json, SubmitResponse, path).json
  const [first] = errors
  if (first) throw new RedditApiError(first[1], 200, first[0], first[2] ?? null, first[1])
  if (!data) {
    const unsure = "Reddit didn't confirm the post. Check your profile before trying again."
    throw new RedditApiError(unsure, 200, undefined, null, unsure)
  }
  return data.id
}
