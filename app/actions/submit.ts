'use server'

import type { Route } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import * as z from 'zod'

import type { ActionError } from '@/lib/actions/result'
import { formText, runAction, sessionEnded } from '@/lib/actions/run-action'
import { expiredSignOutUrl, rememberPath } from '@/lib/auth/ended'
import { getUsername } from '@/lib/auth/session'
import { safeLinkUrl } from '@/lib/media/url'
import {
  BODY_MAX,
  TITLE_MAX,
  type PostField,
  type PostFormState,
  type PostValues,
} from '@/lib/post-form'
import { RedditApiError, RedditForbiddenError } from '@/lib/reddit/errors'
import { isSubredditName } from '@/lib/reddit/names'
import { submitPost } from '@/lib/reddit/writes'

const Post = z
  .object({
    sr: z.string().refine(isSubredditName, 'Choose a community.'),
    title: z
      .string()
      .min(1, 'Add a title.')
      .max(TITLE_MAX, `Titles can have up to ${TITLE_MAX} characters.`),
    url: z
      .string()
      .refine(
        (url) => url === '' || safeLinkUrl(url),
        'Enter a full link, starting with https://.',
      ),
    text: z.string().max(BODY_MAX, 'Body text can have up to 40,000 characters.'),
    nsfw: z.boolean(),
    spoiler: z.boolean(),
  })
  .refine((post) => !post.url || !post.text, {
    message: 'A post can have a link or body text, not both.',
    path: ['text'],
  })

/** Where each of Reddit's refusals belongs, when it doesn't name one of the form's fields. */
const FIELD_BY_CODE: [RegExp, PostField][] = [
  [/TITLE/, 'title'],
  [/URL|LINK|ALREADY_SUB|DOMAIN/, 'url'],
  [/BODY|SELF/, 'text'],
  [/SUBREDDIT/, 'sr'],
]

function fieldOf({ code = '', field }: RedditApiError): PostField | null {
  if (field === 'sr' || field === 'title' || field === 'url' || field === 'text') return field
  return FIELD_BY_CODE.find(([pattern]) => pattern.test(code))?.[1] ?? null
}

/** Reddit's own reason, as a sentence. */
function sentence(reason: string): string {
  const text = reason.charAt(0).toUpperCase() + reason.slice(1)
  return /[.!?]$/.test(text) ? text : `${text}.`
}

/** How long a sent post is remembered, so a repeat of it gets the same post back. */
const REPEAT_MS = 60_000
const sent = new Map<string, Promise<string>>()

/** Sends the post once: a second press or a retry of the same post joins the first. */
function sendOnce(username: string, values: PostValues): Promise<string> {
  const key = JSON.stringify([username, values])
  const earlier = sent.get(key)
  if (earlier) return earlier
  const request = submitPost(values)
  sent.set(key, request)
  request.then(
    () => setTimeout(() => sent.delete(key), REPEAT_MS).unref?.(),
    () => sent.delete(key),
  )
  return request
}

function readValues(formData: FormData): PostValues {
  return {
    sr: formText(formData, 'sr').trim(),
    // A title is one line, though its box can wrap and take a pasted break.
    title: formText(formData, 'title')
      .replace(/\s*[\r\n]+\s*/g, ' ')
      .trim(),
    url: formText(formData, 'url').trim(),
    // A form post sends CRLF, which the text box counts as one character.
    text: formText(formData, 'text').replaceAll('\r\n', '\n').trim(),
    nsfw: formData.has('nsfw'),
    spoiler: formData.has('spoiler'),
  }
}

/**
 * Creates a text or link post. A scripted call gets the new post's address, so the form can load
 * it as its own page rather than over itself; a plain form post is redirected there.
 */
export async function createPost(_: PostFormState, formData: FormData): Promise<PostFormState> {
  const values = formData instanceof FormData ? readValues(formData) : readValues(new FormData())
  const fail = (error: ActionError, field: PostField | null): PostFormState => ({
    ok: false,
    error,
    field,
    values,
  })

  const parsed = Post.safeParse(values)
  if (!parsed.success) {
    const [issue] = parsed.error.issues
    return fail({ code: 'INVALID', message: issue!.message }, issue!.path[0] as PostField)
  }

  // A call from script names its action in a header. It keeps the page and what was typed.
  const scripted = (await headers()).has('next-action')
  const username = await getUsername()
  if (!username) {
    if (!scripted) redirect(expiredSignOutUrl(await rememberPath()))
    const ended = sessionEnded()
    return ended.ok ? null : fail(ended.error, null)
  }

  let refusal: PostField | null = null
  let reason: string | undefined
  const result = await runAction(
    async () => {
      try {
        return await sendOnce(username, parsed.data)
      } catch (error) {
        if (error instanceof RedditApiError) {
          refusal = fieldOf(error)
          reason = error.explanation
        }
        if (error instanceof RedditForbiddenError) refusal = 'sr'
        throw error
      }
    },
    { write: true, keepPage: scripted },
  )
  if (!result.ok) {
    return fail(reason ? { ...result.error, message: sentence(reason) } : result.error, refusal)
  }

  const href = `/r/${values.sr}/comments/${result.data}`
  if (!scripted) redirect(href as Route)
  return { ok: true, href }
}
