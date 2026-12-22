import 'server-only'

import * as z from 'zod'

import { logger } from '@/lib/logger'
import { safeMediaUrl } from '@/lib/media/url'
import type { AvatarView } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditAuthError, RedditForbiddenError, RedditRateLimitError } from './errors'
import { parseResponse } from './listing'
import { isAccountFullname } from './names'
import { EXTRA_RESERVE, secondsUntilAllowed } from './rate-limit'
import { requireReader } from './reader'

/*
 * Comment authors' profile pictures. Comment listings name an author's account only, so the
 * pictures of everyone on a page are read together, `BATCH` accounts a call, and saved for
 * `AVATAR_TTL_MS`. A profile picture is public, so every reader shares what is saved.
 *
 * Pictures are decoration: nobody waits for them to see the comments, and a read that fails or
 * is refused leaves the generic icon.
 */

export const AVATAR_TTL_MS = 6 * 60 * 60 * 1000
const AVATAR_MAX = 10_000
/** The most accounts one call takes. */
const BATCH = 100
/**
 * The page stays open until its pictures settle, so a read is given up in time. The limit counts
 * this server's own delay too, such as rendering a long thread, so it is well above Reddit's.
 */
const TIMEOUT_MS = 10_000
const SCOPE = 'privatemessages'

const Response = z.record(z.string(), z.unknown())
const Account = z.object({
  profile_img: z.string().nullish(),
  profile_over_18: z.boolean().nullish(),
})

/** Null: the account has no picture, or Reddit doesn't know it (deleted or suspended). */
const saved = new Map<string, { at: number; avatar: AvatarView | null }>()

/** Test hook. */
export function clearAvatarCache(): void {
  saved.clear()
}

function remember(id: string, avatar: AvatarView | null): void {
  saved.delete(id)
  saved.set(id, { at: Date.now(), avatar })
  // Oldest first: a Map iterates in insertion order.
  while (saved.size > AVATAR_MAX) saved.delete(saved.keys().next().value!)
}

function toAvatar(entry: unknown): AvatarView | null {
  const account = Account.safeParse(entry)
  if (!account.success) return null
  // Reddit escapes the ampersands of some picture addresses as HTML.
  const src = safeMediaUrl(account.data.profile_img?.replaceAll('&amp;', '&'))
  return src ? { src, nsfw: account.data.profile_over_18 === true } : null
}

async function read(ids: string[], token: string): Promise<Map<string, AvatarView | null>> {
  const path = '/api/user_data_by_account_ids'
  try {
    const json = await redditFetch(path, {
      token,
      query: { ids: ids.join(',') },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const accounts = parseResponse(json, Response, path)
    const found = new Map(ids.map((id) => [id, toAvatar(accounts[id])]))
    for (const [id, avatar] of found) remember(id, avatar)
    return found
  } catch (error) {
    // Refusals are expected, and would log on every page view.
    const expected =
      error instanceof RedditForbiddenError ||
      error instanceof RedditAuthError ||
      error instanceof RedditRateLimitError
    if (!expected) {
      logger.warn('[reddit:avatars] read failed', {
        error: error instanceof Error ? error.name : 'unknown',
      })
    }
    return new Map()
  }
}

/** An author's picture: at once when it is known, else a promise of it. */
export type Avatars = (id: string) => AvatarView | null | Promise<AvatarView | null>

/**
 * The pictures of these authors. It starts the reads and returns without waiting for them.
 *
 * @param authors Account fullnames (`t2_…`), repeats and blanks included.
 */
export async function loadAvatars(
  authors: ReadonlyArray<string | null | undefined>,
): Promise<Avatars> {
  const now = Date.now()
  const known = new Map<string, AvatarView | null>()
  const unknown: string[] = []
  for (const id of new Set(authors)) {
    if (!id || !isAccountFullname(id)) continue
    const entry = saved.get(id)
    if (entry && now - entry.at < AVATAR_TTL_MS) known.set(id, entry.avatar)
    else unknown.push(id)
  }

  const reads = new Map<string, Promise<AvatarView | null>>()
  if (unknown.length > 0) {
    const auth = await requireReader()
    const { accessToken, scopes } = auth
    const allowed =
      (!scopes || scopes.includes(SCOPE)) &&
      secondsUntilAllowed(auth.accessToken, now, EXTRA_RESERVE) === 0
    for (let start = 0; allowed && start < unknown.length; start += BATCH) {
      const ids = unknown.slice(start, start + BATCH)
      const batch = read(ids, accessToken)
      for (const id of ids) {
        reads.set(
          id,
          batch.then((found) => found.get(id) ?? null),
        )
      }
    }
  }
  return (id) => reads.get(id) ?? known.get(id) ?? null
}
