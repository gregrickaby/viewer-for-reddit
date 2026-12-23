'use server'

import * as z from 'zod'

import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction } from '@/lib/actions/run-action'
import { getThingMarkdown } from '@/lib/reddit/copy'
import { isCommentFullname, isPostFullname, isVotableFullname } from '@/lib/reddit/names'
import {
  castVote,
  reportPost,
  saveThing,
  setPostFollowed,
  setPostHidden,
} from '@/lib/reddit/writes'
import type { Vote } from '@/lib/view-models'

/*
 * Votes, saves, hides, follows and reports: no re-render. The island records what Reddit confirmed
 * in `components/islands/kept.tsx`, which visited pages are drawn with.
 */

const VOTES = new Map<string, Vote>([
  ['1', 1],
  ['0', 0],
  ['-1', -1],
])

/**
 * `target` is the arrow that was pressed and `current` the vote the page showed,
 * so the same form works with and without JavaScript: pressing the active
 * arrow clears the vote.
 */
export async function vote(formData: FormData): Promise<ActionResult<{ likes: Vote }>> {
  if (!(formData instanceof FormData)) return invalid()
  const id = formText(formData, 'id')
  const target = VOTES.get(formText(formData, 'target'))
  const current = VOTES.get(formText(formData, 'current'))
  if (!isVotableFullname(id) || !target || current === undefined) return invalid()

  const likes: Vote = current === target ? 0 : target
  return runAction(
    async () => {
      await castVote(id, likes)
      return { likes }
    },
    { write: true },
  )
}

/** `saved` is the state to set, as `"true"` or `"false"`. */
export async function setSaved(formData: FormData): Promise<ActionResult<{ saved: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const id = formText(formData, 'id')
  const saved = formData.get('saved')
  if (!isVotableFullname(id) || (saved !== 'true' && saved !== 'false')) return invalid()

  return runAction(
    async () => {
      await saveThing(id, saved === 'true')
      return { saved: saved === 'true' }
    },
    { write: true },
  )
}

const Reason = z.string().trim().min(1).max(100)

/** `hidden` is the state to set, as `"true"` or `"false"`. Hiding needs the `report` permission. */
export async function setHidden(formData: FormData): Promise<ActionResult<{ hidden: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const id = formText(formData, 'id')
  const hidden = formData.get('hidden')
  if (!isPostFullname(id) || (hidden !== 'true' && hidden !== 'false')) return invalid()

  return runAction(
    async () => {
      await setPostHidden(id, hidden === 'true')
      return { hidden: hidden === 'true' }
    },
    { write: true },
  )
}

/** `followed` is the state to set, as `"true"` or `"false"`. */
export async function setFollowed(
  formData: FormData,
): Promise<ActionResult<{ followed: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const id = formText(formData, 'id')
  const followed = formData.get('followed')
  if (!isPostFullname(id) || (followed !== 'true' && followed !== 'false')) return invalid()

  return runAction(
    async () => {
      await setPostFollowed(id, followed === 'true')
      return { followed: followed === 'true' }
    },
    { write: true },
  )
}

/** One call: Reddit hides a reported post for the reporter, so there is no `/api/hide` after it. */
export async function report(formData: FormData): Promise<ActionResult<void>> {
  if (!(formData instanceof FormData)) return invalid()
  const id = formText(formData, 'id')
  const reason = Reason.safeParse(formData.get('reason'))
  if (!isPostFullname(id) || !reason.success) return invalid('Pick a reason to report this post.')

  return runAction(() => reportPost(id, reason.data), { write: true })
}

/**
 * A post or comment as markdown. A comment needs its post's fullname; the read
 * pairs them by the comment's own `link_id`, so a wrong pairing finds nothing.
 */
export async function copyMarkdown(
  id: string,
  post: string | null,
): Promise<ActionResult<{ markdown: string }>> {
  if (typeof id !== 'string' || !isVotableFullname(id)) return invalid()
  if (isCommentFullname(id)) {
    if (typeof post !== 'string' || !isPostFullname(post)) return invalid()
  } else {
    post = null
  }

  return runAction(async () => ({ markdown: await getThingMarkdown(id, post) }))
}
