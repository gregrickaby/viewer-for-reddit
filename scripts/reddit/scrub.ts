/*
 * Fixtures are committed, so personal data is removed before writing.
 */

export const FIXTURE_USER = 'fixture_user'

/** Public-ish profile fields kept from /api/v1/me; everything else (prefs, email, coins…) is dropped. */
const ME_FIELDS = new Set([
  'name',
  'id',
  'icon_img',
  'snoovatar_img',
  'total_karma',
  'link_karma',
  'comment_karma',
  'created_utc',
  'over_18',
  'is_gold',
  'is_mod',
  'verified',
  'has_verified_email',
  'subreddit',
])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** What the signed-in account saved, hid, opened, joined or is to someone. Any answer becomes no. */
const VIEWER_FLAGS = new Set([
  'saved',
  'hidden',
  'clicked',
  'visited',
  'is_friend',
  'is_blocked',
  'user_has_favorited',
  'user_is_banned',
  'user_is_contributor',
  'user_is_moderator',
  'user_is_muted',
  'user_is_subscriber',
  'user_sr_flair_enabled',
])

/** The flair the account wears in a community. */
const VIEWER_FLAIR = new Set([
  'user_flair_background_color',
  'user_flair_css_class',
  'user_flair_template_id',
  'user_flair_text',
  'user_flair_text_color',
])

/** Stand-ins for votes, handed out in turn so the generated type keeps all three. */
const VOTES = [true, false, null]

/**
 * Replaces the signed-in username everywhere (case-insensitive, as a whole word or after `u_`),
 * drops modhash, and removes what the account voted, saved, joined and wears.
 */
export function scrub(value: unknown, username: string): unknown {
  // `\b` would miss a name that starts or ends with a hyphen.
  const pattern = new RegExp(
    `(?<=^|[^\\w-]|(?<![\\w-])u_)${escapeRegExp(username)}(?![\\w-])`,
    'gi',
  )
  let votes = 0
  const json = JSON.stringify(value, (key, v: unknown) => {
    if (key === 'modhash') return undefined
    if (key === 'likes') return VOTES[votes++ % VOTES.length]
    if (VIEWER_FLAGS.has(key) && typeof v === 'boolean') return false
    if (VIEWER_FLAIR.has(key)) return null
    if (key === 'user_flair_richtext') return []
    return v
  })
  return JSON.parse(json.replace(pattern, FIXTURE_USER)) as unknown
}

/** Keeps only the fields the fixtures need from `/api/v1/me`, and removes the username. */
export function scrubMe(me: unknown, username: string): unknown {
  if (typeof me !== 'object' || me === null) return me
  const kept = Object.fromEntries(Object.entries(me).filter(([key]) => ME_FIELDS.has(key)))
  return scrub(kept, username)
}
