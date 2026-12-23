'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'

import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction } from '@/lib/actions/run-action'
import { RedditApiError, RedditForbiddenError, RedditNotFoundError } from '@/lib/reddit/errors'
import {
  createMulti as createRedditMulti,
  deleteMulti as deleteRedditMulti,
  multiSlug,
  setMultiMembership,
  updateMulti as updateRedditMulti,
  type MultiVisibility,
} from '@/lib/reddit/multis'
import { isMultiMember, isMultiName, memberUsername, profileMember } from '@/lib/reddit/names'
import { getProfile } from '@/lib/reddit/people'
import { uncached } from '@/lib/reddit/reader-cache'
import { getSubreddit } from '@/lib/reddit/reads'

/*
 * Custom feed actions. Each validates its
 * input, lets the data layer derive the multipath from the session, and
 * re-renders. The `…Form` variants take `useActionState`'s previous state
 * first, so `ActionForm` can show errors with or without JavaScript.
 */

type FormState = ActionResult<unknown> | null

const VISIBILITIES: readonly MultiVisibility[] = ['private', 'public', 'hidden']

function text(formData: FormData, key: string): string {
  return formText(formData, key).trim()
}

/**
 * Accepts `pics`, `r/pics`, `/r/pics/`, `u/spez`, `/u/spez/`, `/user/spez/`, or `u_spez`.
 * A person comes back as `u_spez`, the name Reddit stores in a multi.
 */
function memberName(value: string): string {
  const person = /^\/?u(?:ser)?\/([^/]+)\/?$/i.exec(value)
  if (person) return profileMember(person[1]!)
  return value.replace(/^\/?r\//i, '').replace(/\/$/, '')
}

function readDetails(formData: FormData) {
  const displayName = text(formData, 'displayName')
  // A form post sends CRLF, which the text box counts as one character.
  const description = text(formData, 'description').replaceAll('\r\n', '\n')
  if (displayName.length === 0 || displayName.length > 50) return null
  if (description.length > 500) return null
  return { displayName, description }
}

/** Opens the new feed on success, so only a failure comes back. */
export async function createMultiForm(_: FormState, formData: FormData): Promise<FormState> {
  if (!(formData instanceof FormData)) return invalid()
  const details = readDetails(formData)
  if (!details) return invalid('Give it a name (up to 50 characters).')
  if (!multiSlug(details.displayName)) {
    return invalid('Use at least two letters or numbers in the name.')
  }

  const result = await runAction(
    async () => {
      const multi = await createRedditMulti(details)
      refresh()
      return multi
    },
    { write: true },
  )
  if (!result.ok) return result
  redirect(`/multis/${result.data.name}`)
}

export async function updateMultiForm(_: FormState, formData: FormData): Promise<FormState> {
  if (!(formData instanceof FormData)) return invalid()
  const name = text(formData, 'name')
  const details = readDetails(formData)
  const visibility = VISIBILITIES.find((value) => value === formData.get('visibility'))
  if (!isMultiName(name) || !visibility) return invalid()
  if (!details) return invalid('Give it a name (up to 50 characters) and a shorter description.')

  return runAction(
    async () => {
      await updateRedditMulti(name, { ...details, visibility })
      refresh()
      return { saved: true }
    },
    { write: true },
  )
}

/** Goes to `/multis` on success, so only a failure comes back. */
export async function deleteMulti(formData: FormData): Promise<ActionResult> {
  if (!(formData instanceof FormData)) return invalid()
  const name = text(formData, 'name')
  if (!isMultiName(name)) return invalid()
  const result = await runAction(
    async () => {
      await deleteRedditMulti(name)
      refresh()
    },
    { write: true },
  )
  if (!result.ok) return result
  redirect('/multis')
}

/** The delete confirmation: `deleteMulti` with form state. */
export async function deleteMultiForm(_: FormState, formData: FormData): Promise<FormState> {
  return deleteMulti(formData)
}

/**
 * The feed's name and whether the member should be in it, from a menu tick's `feed` pair
 * (`news:true`) or else the `multi` and `member` fields. Neither is validated as a name here.
 */
function readMembership(formData: FormData): [string, unknown] {
  if (!formData.has('feed')) return [text(formData, 'multi'), formData.get('member')]
  const [, name = '', member] = /^([^:]*):(true|false)$/.exec(formText(formData, 'feed')) ?? []
  return [name, member]
}

/**
 * Adds or removes one community or person. Adding checks it exists first
 * (and uses its canonical capitalization), so nothing is written for a typo.
 */
export async function setMembership(
  formData: FormData,
): Promise<ActionResult<{ subreddit: string; member: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const [name, member] = readMembership(formData)
  const subreddit = memberName(text(formData, 'subreddit'))
  if (!isMultiName(name) || (member !== 'true' && member !== 'false')) return invalid()
  if (!isMultiMember(subreddit)) {
    return invalid('Enter a community or person, like r/pics or u/spez.')
  }

  return runAction(
    async () => {
      const canonical = member === 'true' ? await canonicalName(subreddit) : subreddit
      await setMultiMembership(name, canonical, member === 'true')
      refresh()
      return { subreddit: canonical, member: member === 'true' }
    },
    { write: true },
  )
}

/** The member's own capitalization, or an error naming it if it doesn't exist. */
async function canonicalName(member: string): Promise<string> {
  const username = memberUsername(member)
  try {
    // Never from what is kept: the write depends on the community being there now.
    if (username === null) return (await uncached(() => getSubreddit(member))).name
    const profile = await getProfile(username)
    if (profile.kind === 'suspended') {
      throw new RedditApiError(
        'Suspended user',
        403,
        undefined,
        null,
        `u/${username} is suspended.`,
      )
    }
    return profileMember(profile.user.name)
  } catch (error) {
    const banned = error instanceof RedditForbiddenError && error.reason === 'banned'
    if (!(error instanceof RedditNotFoundError || banned)) throw error
    throw new RedditApiError(
      'Unknown member',
      404,
      undefined,
      null,
      `${username === null ? 'r' : 'u'}/${username ?? member} doesn't exist.`,
    )
  }
}

/** The "Add a community or person" text form: `setMembership` with form state. */
export async function addToMultiForm(_: FormState, formData: FormData): Promise<FormState> {
  if (!(formData instanceof FormData)) return invalid()
  formData.set('member', 'true')
  return setMembership(formData)
}
