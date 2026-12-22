import 'server-only'

import type { FlairPart } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditApiError } from './errors'
import { parseResponse } from './listing'
import { mapFlairChoices } from './mappers/shared'
import { requireReader } from './reader'
import { forgetCommunity } from './reader-cache'
import { FlairSelector, FormResponse } from './schemas/responses'

/*
 * The reader's own flair in a community. Both calls need the `flair` permission. Callers check
 * the name with `isSubredditName` first.
 */

export interface UserFlairChoices {
  /** `sign-in` is a sign-in from before the flair permission. */
  status: 'ready' | 'sign-in'
  choices: { id: string; text: string; parts: FlairPart[]; editable: boolean }[]
}

/** The flairs the reader can give themselves. It is read with a POST, as Reddit offers it. */
export async function getUserFlairChoices(name: string): Promise<UserFlairChoices> {
  const { accessToken, scopes, username } = await requireReader()
  if (scopes && !scopes.includes('flair')) return { status: 'sign-in', choices: [] }
  const path = `/r/${name}/api/flairselector`
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    form: { name: username },
  })
  return {
    status: 'ready',
    choices: mapFlairChoices(parseResponse(json, FlairSelector, path)),
  }
}

/** Gives the reader a flair template, with their own `text` where it allows, or none for null. */
export async function selectUserFlair(
  name: string,
  templateId: string | null,
  text?: string,
): Promise<void> {
  const { accessToken, username } = await requireReader()
  const path = `/r/${name}/api/selectflair`
  try {
    const json = await redditFetch(path, {
      token: accessToken,
      method: 'POST',
      form: {
        api_type: 'json',
        name: username,
        ...(templateId ? { flair_template_id: templateId } : {}),
        ...(text ? { text } : {}),
      },
    })
    const [first] = parseResponse(json, FormResponse, path).json.errors
    if (first) throw new RedditApiError(first[1], 200, first[0], first[2] ?? null)
  } finally {
    // The community's details hold the reader's flair, and Reddit may have taken the write.
    forgetCommunity(username, name)
  }
}
