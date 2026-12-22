'use server'

import type { Route } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import * as z from 'zod'

import type { ActionError, ActionResult } from '@/lib/actions/result'
import { formText, runAction, sessionEnded } from '@/lib/actions/run-action'
import { expiredSignOutUrl, rememberPath } from '@/lib/auth/ended'
import { getUsername } from '@/lib/auth/session'
import { safeLinkUrl } from '@/lib/media/url'
import {
  BODY_MAX,
  CAPTION_MAX,
  FLAIR_TEXT_MAX,
  GALLERY_MAX,
  TITLE_MAX,
  type PostField,
  type PostFormState,
  type PostValues,
} from '@/lib/post-form'
import { RedditApiError, RedditForbiddenError } from '@/lib/reddit/errors'
import { isSubredditName } from '@/lib/reddit/names'
import { waitForPost } from '@/lib/reddit/processing'
import { unsealUpload, type UploadReference } from '@/lib/reddit/uploads'
import { submitGallery, submitImage, submitPost, submitVideo } from '@/lib/reddit/writes'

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
    kind: z.enum(['text', 'link', 'media']).optional(),
    flairId: z
      .string()
      .regex(/^[\w-]{1,64}$/, "That flair isn't valid. Pick it again.")
      .optional(),
    flairText: z
      .string()
      .max(FLAIR_TEXT_MAX, `Flair text can have up to ${FLAIR_TEXT_MAX} characters.`)
      .optional(),
    media: z
      .array(
        z.object({
          asset: z.string(),
          caption: z
            .string()
            .max(CAPTION_MAX, `Captions can have up to ${CAPTION_MAX} characters.`),
        }),
      )
      .max(GALLERY_MAX, `A gallery can have up to ${GALLERY_MAX} images.`)
      .optional(),
    poster: z.string().optional(),
  })
  .refine((post) => !post.url || !post.text, {
    message: 'A post can have a link or body text, not both.',
    path: ['text'],
  })

/** The schema's path for a refusal, as the form's field. */
const FIELD_BY_PATH: Partial<Record<string, PostField>> = {
  flairId: 'flair',
  flairText: 'flair',
  poster: 'media',
}

/** Where each of Reddit's refusals belongs, when it doesn't name one of the form's fields. */
const FIELD_BY_CODE: [RegExp, PostField][] = [
  [/TITLE/, 'title'],
  [/URL|LINK|ALREADY_SUB|DOMAIN/, 'url'],
  [/BODY|SELF/, 'text'],
  [/SUBREDDIT/, 'sr'],
  [/FLAIR/, 'flair'],
  [/IMAGE|VIDEO|MEDIA|GALLERY/, 'media'],
]

function fieldOf({ code = '', field }: RedditApiError): PostField | null {
  if (field === 'sr' || field === 'title' || field === 'url' || field === 'text') return field
  if (field === 'flair') return field
  return FIELD_BY_CODE.find(([pattern]) => pattern.test(code))?.[1] ?? null
}

/** Reddit's own reason, as a sentence. */
function sentence(reason: string): string {
  const text = reason.charAt(0).toUpperCase() + reason.slice(1)
  return /[.!?]$/.test(text) ? text : `${text}.`
}

/** Where the reader goes: the new post, or their own posts while Reddit processes it. */
interface Sent {
  href: string
  processing?: boolean
}

type Media =
  | { kind: 'image'; image: UploadReference }
  | { kind: 'video'; video: UploadReference; poster: UploadReference }
  | { kind: 'gallery'; items: { upload: UploadReference; caption: string }[] }

/** What the form's sealed references say was uploaded, or the refusal to show instead. */
async function readMedia(values: PostValues, username: string): Promise<Media | string> {
  const items = await Promise.all(
    (values.media ?? []).map(async ({ asset, caption }) => ({
      upload: await unsealUpload(asset, username),
      caption,
    })),
  )
  const [first] = items
  if (!first) return 'Add an image or a video.'
  const expired = 'That upload has expired. Remove it and add it again.'
  if (!items.every((item): item is { upload: UploadReference; caption: string } => !!item.upload)) {
    return expired
  }
  const uploads = items as { upload: UploadReference; caption: string }[]
  if (uploads.some(({ upload }) => upload.kind === 'video')) {
    if (uploads.length > 1) return 'A video posts on its own.'
    if (!values.poster) return 'Add a poster picture for the video.'
    const poster = await unsealUpload(values.poster, username)
    if (poster?.kind !== 'image') return expired
    return { kind: 'video', video: uploads[0]!.upload, poster }
  }
  return uploads.length === 1
    ? { kind: 'image', image: uploads[0]!.upload }
    : { kind: 'gallery', items: uploads }
}

async function send(username: string, values: PostValues, media: Media | null): Promise<Sent> {
  const at = (id: string) => ({ href: `/r/${values.sr}/comments/${id}` })
  if (!media) return at(await submitPost(values))
  if (media.kind === 'gallery') return at(await submitGallery(values, media.items))
  const { socket } =
    media.kind === 'image'
      ? await submitImage(values, media.image)
      : await submitVideo(values, media.video, media.poster)
  const result = socket ? await waitForPost(socket) : null
  if (result === 'failed') {
    const reason = "Reddit couldn't process that file. Try another one."
    throw new RedditApiError(reason, 200, 'MEDIA_FAILED', null, reason)
  }
  return result ? at(result.postId) : { href: `/user/${username}?tab=submitted`, processing: true }
}

/** How long a sent post is remembered, so a repeat of it gets the same post back. */
const REPEAT_MS = 60_000
const sent = new Map<string, Promise<Sent>>()

/** Sends the post once: a second press or a retry of the same post joins the first. */
function sendOnce(username: string, values: PostValues, media: Media | null): Promise<Sent> {
  const key = JSON.stringify([username, values])
  const earlier = sent.get(key)
  if (earlier) return earlier
  const request = send(username, values, media)
  sent.set(key, request)
  request.then(
    () => setTimeout(() => sent.delete(key), REPEAT_MS).unref?.(),
    () => sent.delete(key),
  )
  return request
}

/** The fields of the tab that was sent: a link or a video typed on another tab is left out. */
function forTab(values: PostValues): PostValues {
  const { kind, media, poster, ...rest } = values
  if (!kind) return rest
  return {
    ...rest,
    kind,
    url: kind === 'link' ? rest.url : '',
    text: kind === 'text' ? rest.text : '',
    ...(kind === 'media' ? { media, poster } : {}),
  }
}

function readValues(formData: FormData): PostValues {
  const optional = (key: string) => formText(formData, key).trim() || undefined
  const kind = optional('kind')
  const captions = formData.getAll('caption')
  const media = formData.getAll('asset').map((asset, index) => {
    const caption = captions[index]
    return { asset: String(asset), caption: typeof caption === 'string' ? caption.trim() : '' }
  })
  const flairId = optional('flairId')
  const flairText = flairId ? optional('flairText') : undefined
  const poster = optional('poster')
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
    ...(kind ? { kind: kind as PostValues['kind'] } : {}),
    ...(flairId ? { flairId } : {}),
    ...(flairText ? { flairText } : {}),
    ...(media.length ? { media } : {}),
    ...(poster ? { poster } : {}),
  }
}

/**
 * Run before each upload. The proxy refreshes the session on a Server Action, and doesn't run on
 * the upload route, where it would hold the whole file.
 */
export async function prepareUpload(): Promise<ActionResult> {
  return (await getUsername()) ? { ok: true, data: undefined } : sessionEnded()
}

/**
 * Creates a post: text, link, picture, gallery or video. A scripted call gets the new post's address, so the form can load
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

  const parsed = Post.safeParse(forTab(values))
  if (!parsed.success) {
    const [issue] = parsed.error.issues
    const path = String(issue!.path[0])
    return fail(
      { code: 'INVALID', message: issue!.message },
      FIELD_BY_PATH[path] ?? (path as PostField),
    )
  }
  if (parsed.data.kind === 'link' && !parsed.data.url) {
    return fail({ code: 'INVALID', message: 'Add a link.' }, 'url')
  }

  // A call from script names its action in a header. It keeps the page and what was typed.
  const scripted = (await headers()).has('next-action')
  const username = await getUsername()
  if (!username) {
    if (!scripted) redirect(expiredSignOutUrl(await rememberPath()))
    const ended = sessionEnded()
    return ended.ok ? null : fail(ended.error, null)
  }

  let media: Media | null = null
  if (parsed.data.kind === 'media') {
    const read = await readMedia(parsed.data, username)
    if (typeof read === 'string') return fail({ code: 'INVALID', message: read }, 'media')
    media = read
  }

  let refusal: PostField | null = null
  let reason: string | undefined
  const result = await runAction(
    async () => {
      try {
        return await sendOnce(username, parsed.data, media)
      } catch (error) {
        if (error instanceof RedditApiError) {
          refusal = fieldOf(error)
          // A picture post has no link or body to point at.
          if (media && (refusal === 'url' || refusal === 'text')) refusal = 'media'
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

  if (!scripted) redirect(result.data.href as Route)
  return { ok: true, ...result.data }
}
