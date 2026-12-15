'use server'

import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction } from '@/lib/actions/run-action'
import { getThingMarkdown } from '@/lib/reddit/copy'
import { isCommentFullname, isPostFullname, isVotableFullname } from '@/lib/reddit/names'
import { castVote, saveThing } from '@/lib/reddit/writes'
import type { Vote } from '@/lib/view-models'

/*
 * Votes and saves: no re-render. The island commits its own
 * confirmed state, and the next navigation shows Reddit's truth.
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
