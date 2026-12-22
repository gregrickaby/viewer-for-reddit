'use server'

import { refresh } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { COMMENT_MAX_CHARS } from '@/components/islands/composer-copy'
import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction, sessionEnded } from '@/lib/actions/run-action'
import { forgetSentPosts } from '@/lib/actions/sent-posts'
import { expiredSignOutUrl, rememberPath } from '@/lib/auth/ended'
import { getUsername } from '@/lib/auth/session'
import { isCommentFullname, isPostFullname, isThingId, isVotableFullname } from '@/lib/reddit/names'
import { waitForComment } from '@/lib/reddit/thread'
import {
  deleteThing as deleteRedditThing,
  editComment as editRedditComment,
  submitComment,
} from '@/lib/reddit/writes'
import type { SafeHtml } from '@/lib/view-models'

/*
 * Comment writes. Each re-renders the thread with `refresh()`,
 * so the server tree, not the client, shows the result.
 */

function readText(formData: FormData): string | null {
  // A form post sends CRLF, which the text box counts as one character.
  const text = formText(formData, 'text').replaceAll('\r\n', '\n').trim()
  return text.length > 0 && text.length <= COMMENT_MAX_CHARS ? text : null
}

/** A call from script names its action in a header. A plain form post ignores the result. */
async function scripted(): Promise<boolean> {
  return (await headers()).has('next-action')
}

/**
 * With no session, a scripted call is told so, which keeps the page and what was typed. A plain
 * form post would show nothing, so it signs out, which says why.
 */
async function withoutSession(keepPage: boolean): Promise<ActionResult<never> | null> {
  if (await getUsername()) return null
  if (!keepPage) redirect(expiredSignOutUrl(await rememberPath()))
  return sessionEnded()
}

/** Returns once the thread shows the comment, or the wait for it gives up. `id` is null when Reddit names none. */
export async function postComment(
  formData: FormData,
): Promise<ActionResult<{ id: string | null }>> {
  if (!(formData instanceof FormData)) return invalid()
  const parent = formText(formData, 'parent')
  const text = readText(formData)
  if (!isVotableFullname(parent)) return invalid()
  if (!text) return invalid('Write something first (up to 10,000 characters).')

  const keepPage = await scripted()
  const ended = await withoutSession(keepPage)
  if (ended) return ended

  return runAction(
    async () => {
      const { id, postId } = await submitComment(parent, text)
      if (id && postId) await waitForComment(postId, id)
      refresh()
      return { id }
    },
    { write: true, keepPage },
  )
}

/** Also returns the saved text, since the re-rendered thread can still read the old one. */
export async function editComment(
  formData: FormData,
): Promise<ActionResult<{ body: SafeHtml } | undefined>> {
  if (!(formData instanceof FormData)) return invalid()
  const thing = formText(formData, 'thing')
  const text = readText(formData)
  if (!isCommentFullname(thing)) return invalid()
  if (!text) return invalid('Write something first (up to 10,000 characters).')

  const keepPage = await scripted()
  const ended = await withoutSession(keepPage)
  if (ended) return ended

  return runAction(
    async () => {
      const { postId, body } = await editRedditComment(thing, text)
      // Reddit's thread cache lags the write, and would redraw the old text.
      if (postId) await waitForComment(postId, thing.slice(3), { body: text })
      refresh()
      return body ? { body } : undefined
    },
    { write: true, keepPage },
  )
}

/** Deletes the reader's own post or comment. Reddit refuses anyone else's. */
export async function deleteThing(formData: FormData): Promise<ActionResult> {
  if (!(formData instanceof FormData)) return invalid()
  const thing = formText(formData, 'thing')
  const post = formText(formData, 'post')
  if (!isVotableFullname(thing)) return invalid()

  return runAction(
    async () => {
      await deleteRedditThing(thing)
      // A deleted post leaves the screen in the browser, so there's nothing to poll or re-render.
      if (isPostFullname(thing)) {
        const username = await getUsername()
        if (username) forgetSentPosts(username)
        return
      }
      // The post id comes from the permalink and only drives the poll for the
      // deletion, so one that doesn't parse skips the poll, not the delete.
      if (isThingId(post)) await waitForComment(post, thing.slice(3), 'deleted')
      refresh()
    },
    { write: true },
  )
}
