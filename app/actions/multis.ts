'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'

import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction } from '@/lib/actions/run-action'
import { RedditApiError, RedditNotFoundError } from '@/lib/reddit/errors'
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
import { getSubreddit } from '@/lib/reddit/reads'

/*
 * Custom feed actions. Each validates its
 * input, lets the data layer derive the multipath from the session, and
 * re-renders. The `…Form` variants take `useActionState`'s previous state
 * first, so `ActionForm` can show errors with or without JavaScript.
 */

type FormState = ActionResult<unknown> | null

const VISIBILITIES: readonly MultiVisibility[] = ['private', 'public', 'hidden']

/** Reddit's refusals of a custom feed write, in the words people read. */
const FEED_MESSAGES: Record<string, string> = {
  MULTI_EXISTS: 'You already have a custom feed with that name.',
  BAD_MULTI_NAME: "That name won't work. Use letters, numbers, and underscores (2–50).",
  MULTI_TOO_MANY: 'Reddit limits how many custom feeds you can have.',
}

/** Runs a custom feed write, naming Reddit's own refusals "custom feed", never by Reddit's old word. */
async function namingFeeds<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    const message = error instanceof RedditApiError && error.code && FEED_MESSAGES[error.code]
    if (!message) throw error
    throw new RedditApiError(error.message, error.status, undefined, error.field, message)
  }
}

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
  const description = text(formData, 'description')
  if (displayName.length === 0 || displayName.length > 50) return null
  if (description.length > 500) return null
  return { displayName, description }
}

export async function createMultiForm(_: FormState, formData: FormData): Promise<FormState> {
  if (!(formData instanceof FormData)) return invalid()
  const details = readDetails(formData)
  if (!details) return invalid('Give it a name (up to 50 characters).')
  if (!multiSlug(details.displayName)) {
    return invalid('Use at least two letters or numbers in the name.')
  }

  const result = await runAction(() => namingFeeds(() => createRedditMulti(details)), {
    write: true,
  })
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
      await namingFeeds(() => updateRedditMulti(name, { ...details, visibility }))
      refresh()
      return { saved: true }
    },
    { write: true },
  )
}

export async function deleteMulti(formData: FormData): Promise<ActionResult> {
  if (!(formData instanceof FormData)) return invalid()
  const name = text(formData, 'name')
  if (!isMultiName(name)) return invalid()
  const result = await runAction(() => deleteRedditMulti(name), { write: true })
  if (!result.ok) return result
  redirect('/multis')
}

/** The delete confirmation: `deleteMulti` with form state. */
export async function deleteMultiForm(_: FormState, formData: FormData): Promise<FormState> {
  return deleteMulti(formData)
}

/**
 * Adds or removes one community or person. Adding checks it exists first
 * (and uses its canonical capitalization), so nothing is written for a typo.
 */
export async function setMembership(
  formData: FormData,
): Promise<ActionResult<{ subreddit: string; member: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const name = text(formData, 'multi')
  const subreddit = memberName(text(formData, 'subreddit'))
  const member = formData.get('member')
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
    if (username === null) return (await getSubreddit(member)).name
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
    if (!(error instanceof RedditNotFoundError)) throw error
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
