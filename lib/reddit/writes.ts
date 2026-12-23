import 'server-only'

import type { Auth } from '@/lib/auth/session'
import type { PostValues } from '@/lib/post-form'
import type { SafeHtml, Vote } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditApiError, RedditError, RedditScopeError } from './errors'
import { parseItems, parseResponse } from './listing'
import { mapComment } from './mappers/comment'
import { requireReader } from './reader'
import { communitySection, forget, forgetAfter, ownerKey, UNSURE_JOIN } from './reader-cache'
import { dropSubscription, recordSubscription } from './recent-subscriptions'
import { CommentThing } from './schemas/comment'
import {
  EmptyResponse,
  FormResponse,
  MediaSubmitResponse,
  SubmitResponse,
} from './schemas/responses'
import type { UploadReference } from './uploads'

/*
 * Writes. Like the reads, each derives the token from the
 * session. Callers validate ids first (lib/reddit/names.ts).
 */

export async function castVote(fullname: string, dir: Vote): Promise<void> {
  const { accessToken } = await requireReader()
  const json = await redditFetch('/api/vote', {
    token: accessToken,
    method: 'POST',
    form: { id: fullname, dir },
  })
  parseResponse(json, EmptyResponse, '/api/vote')
}

/** Saves the post or comment, or unsaves it when `saved` is false. */
export async function saveThing(fullname: string, saved: boolean): Promise<void> {
  const { accessToken } = await requireReader()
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
  const { accessToken } = await requireReader()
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
  const { accessToken } = await requireReader()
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
  const { accessToken, username } = await requireReader()
  await forgetAfter(username, ['subscriptions', communitySection(srName)], async () => {
    try {
      const json = await redditFetch('/api/subscribe', {
        token: accessToken,
        method: 'POST',
        form: { action: subscribe ? 'sub' : 'unsub', sr_name: srName, skip_initial_defaults: true },
      })
      parseResponse(json, EmptyResponse, '/api/subscribe')
      recordSubscription(ownerKey(username, accessToken) ?? '', srName, subscribe)
    } catch (error) {
      // A 4xx means Reddit took nothing. After anything else it may have, so its answer stands
      // over an earlier change to this one.
      if (!(error instanceof RedditError && error.status >= 400 && error.status < 500)) {
        dropSubscription(ownerKey(username, accessToken) ?? '', srName)
        forget(username, UNSURE_JOIN)
      }
      throw error
    }
  })
}

/** Throws when the sign-in is known to lack `scope`. Unknown scopes pass: Reddit's refusal is the check then. */
function requireScope({ scopes }: Auth, scope: string): void {
  if (scopes && !scopes.includes(scope)) throw new RedditScopeError(scope)
}

/** Hides a post from the reader's feeds, or brings it back. Needs the `report` permission. */
export async function setPostHidden(fullname: string, hidden: boolean): Promise<void> {
  const auth = await requireReader()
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
  const { accessToken } = await requireReader()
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
  const auth = await requireReader()
  requireScope(auth, 'report')
  const json = await redditFetch('/api/report', {
    token: auth.accessToken,
    method: 'POST',
    form: { api_type: 'json', thing_id: fullname, reason },
  })
  const [first] = parseResponse(json, FormResponse, '/api/report').json.errors
  if (first) throw new RedditApiError(first[1], 200, first[0], first[2] ?? null)
}

/** The flair of a new post, left out when there is none. */
function flairOf({ flairId, flairText }: PostValues) {
  return flairId
    ? { flair_id: flairId, ...(flairText ? { flair_text: flairText } : {}) }
    : ({} as Record<string, string>)
}

const UNSURE = "Reddit didn't confirm the post. Check your profile before trying again."

/** Reddit's first refusal inside a 200, with its words kept for the form. */
function refuseOn(errors: (string | null)[][]) {
  const [first] = errors
  if (!first) return
  const [code, reason, field] = first as [string, string, (string | null)?]
  throw new RedditApiError(reason, 200, code, field ?? null, reason)
}

/**
 * Creates a text post, or a link post when there is a link. Returns the new post's id. Reddit
 * answers a refusal inside a 200, as `json.errors`, whose words are kept for the form.
 */
export async function submitPost(values: PostValues): Promise<string> {
  const { nsfw, spoiler, sr, text, title, url } = values
  const { accessToken } = await requireReader()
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
      ...flairOf(values),
    },
  })
  const { errors, data } = parseResponse(json, SubmitResponse, path).json
  refuseOn(errors)
  if (!data) throw new RedditApiError(UNSURE, 200, undefined, null, UNSURE)
  return data.id
}

/** A picture or video post's answer: the socket that reports on it, when Reddit gives one. */
async function submitFile(values: PostValues, form: Record<string, string>) {
  const { nsfw, spoiler, sr, title } = values
  const { accessToken } = await requireReader()
  const path = '/api/submit'
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    form: {
      api_type: 'json',
      sr,
      title,
      ...form,
      nsfw,
      spoiler,
      sendreplies: true,
      ...flairOf(values),
    },
  })
  const { errors, data } = parseResponse(json, MediaSubmitResponse, path).json
  refuseOn(errors)
  if (!data) throw new RedditApiError(UNSURE, 200, undefined, null, UNSURE)
  return { socket: data.websocket_url ?? null }
}

export function submitImage(values: PostValues, image: UploadReference) {
  return submitFile(values, { kind: 'image', url: image.url })
}

export function submitVideo(values: PostValues, video: UploadReference, poster: UploadReference) {
  return submitFile(values, { kind: 'video', url: video.url, video_poster_url: poster.url })
}

/** Creates a gallery of uploaded pictures, in order. Returns the new post's id. */
export async function submitGallery(
  values: PostValues,
  items: { upload: UploadReference; caption: string }[],
): Promise<string> {
  const { nsfw, spoiler, sr, title } = values
  const { accessToken } = await requireReader()
  const path = '/api/submit_gallery_post.json'
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    json: {
      api_type: 'json',
      show_error_list: true,
      sr,
      title,
      items: items.map(({ upload, caption }) => ({
        media_id: upload.assetId,
        caption,
        outbound_url: '',
      })),
      nsfw,
      spoiler,
      sendreplies: true,
      validate_on_submit: true,
      ...flairOf(values),
    },
  })
  const { errors, data } = parseResponse(json, MediaSubmitResponse, path).json
  refuseOn(errors)
  const id = /\/comments\/([a-z0-9]+)/.exec(data?.url ?? '')?.[1]
  if (!id) throw new RedditApiError(UNSURE, 200, undefined, null, UNSURE)
  return id
}
