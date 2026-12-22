'use server'

import { refresh } from 'next/cache'
import * as z from 'zod'

import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction } from '@/lib/actions/run-action'
import { FLAIR_TEXT_MAX } from '@/lib/post-form'
import { isSubredditName, memberUsername } from '@/lib/reddit/names'
import {
  getUserFlairChoices,
  selectUserFlair,
  type UserFlairChoices,
} from '@/lib/reddit/user-flair'

/** A community, not a profile, which has no flair. */
const Community = z.string().refine((name) => isSubredditName(name) && !memberUsername(name))

const Flair = z.object({
  name: Community,
  /** Empty to clear the flair. */
  flairId: z.string().regex(/^[\w-]{0,64}$/),
  flairText: z
    .string()
    .max(FLAIR_TEXT_MAX, `Flair text can have up to ${FLAIR_TEXT_MAX} characters.`),
})

/** The community's flairs, read when the reader opens the panel. */
export async function loadUserFlair(name: string): Promise<ActionResult<UserFlairChoices>> {
  const parsed = Community.safeParse(name)
  if (!parsed.success) return invalid()
  // Opening a panel never signs the reader out.
  return runAction(() => getUserFlairChoices(parsed.data), { keepPage: true })
}

/** Sets or clears the reader's flair, then draws the page again with it. */
export async function saveUserFlair(formData: FormData): Promise<ActionResult> {
  if (!(formData instanceof FormData) || typeof formData.get('flairId') !== 'string') {
    return invalid()
  }
  const parsed = Flair.safeParse({
    name: formText(formData, 'name'),
    flairId: formText(formData, 'flairId'),
    flairText: formText(formData, 'flairText').trim(),
  })
  if (!parsed.success) return invalid(parsed.error.issues[0]!.message)
  const { name, flairId, flairText } = parsed.data
  return runAction(
    async () => {
      await selectUserFlair(name, flairId || null, flairId ? flairText || undefined : undefined)
      refresh()
    },
    { write: true },
  )
}
