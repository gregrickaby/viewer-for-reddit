/*
 * Display formatting. Pure and dependency-free, so islands may use it too.
 */

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Reddit-style counts: 950, 1.2K, 34K, 1.5M. */
export function compactNumber(value: number): string {
  return Math.abs(value) < 1000 ? String(value) : compact.format(value)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * A full timestamp for tooltips, like "Dec 15, 2026, 1:18 AM UTC". The server doesn't know the
 * viewer's time zone, so it's UTC. Built by hand because `Intl` output varies by engine (WebKit
 * writes "Dec 15, 2026 at 1:18 AM"), and islands must match the server's HTML.
 */
export function absoluteTime(utcSeconds: number): string {
  const date = new Date(utcSeconds * 1000)
  const hours = date.getUTCHours()
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  const day = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`
  return `${day}, ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'} UTC`
}

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/**
 * A date with no time, like "March 3, 2022". UTC for the same reason as `absoluteTime`, and
 * built by hand so islands match the server's HTML.
 */
export function dateOnly(utcSeconds: number): string {
  const date = new Date(utcSeconds * 1000)
  return `${FULL_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`
}

export function isoTime(utcSeconds: number): string {
  return new Date(utcSeconds * 1000).toISOString()
}

/**
 * A community's title as the line under its name, or nothing when it is empty or only repeats the
 * name (ignoring case and an `r/` prefix).
 */
export function taglineOf(title: string, name: string): string | undefined {
  const bare = (value: string) => value.trim().toLowerCase().replace(/^r\//, '')
  return bare(title) && bare(title) !== bare(name) ? title.trim() : undefined
}

/** A profile's own community is named `u_<username>` by Reddit. */
const PROFILE_COMMUNITY = /^u_/

/** Whether a community name is a profile's own, `u_<username>`. */
export function isProfileCommunity(name: string): boolean {
  return PROFILE_COMMUNITY.test(name)
}

/** A community's prefix and name, apart: `r/` and `pics`, or `u/` and `spez` for a profile's. */
export function communityParts(name: string): [prefix: string, bare: string] {
  return PROFILE_COMMUNITY.test(name) ? ['u/', name.slice(2)] : ['r/', name]
}

/** A path segment as written: `pics%2Baww` reads as `pics+aww`. A broken escape stays as it is. */
export function addressName(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/** How a community reads: `r/pics`, or `u/spez` for a profile's community. */
export function communityName(name: string): string {
  return communityParts(name).join('')
}

/** Where a community's name links: `/r/pics`, or `/user/spez` for a profile's community. */
export function communityPath(name: string): string {
  return PROFILE_COMMUNITY.test(name) ? `/user/${name.slice(2)}` : `/r/${name}`
}

/** "1 comment", "2.3K comments". */
export function plural(count: number, noun: string): string {
  return `${compactNumber(count)} ${noun}${count === 1 ? '' : 's'}`
}

/** "1 second", "42 seconds", "2 minutes": how long to wait, rounded up to whole units. */
export function waitTime(seconds: number): string {
  const secs = Math.max(1, Math.ceil(seconds))
  if (secs < 120) return `${secs} ${secs === 1 ? 'second' : 'seconds'}`
  return `${Math.ceil(secs / 60)} minutes`
}

/** `waitTime` for a ticking wait: from 2 minutes it keeps the seconds, "3 minutes 5 seconds". */
export function countdownTime(seconds: number): string {
  const secs = Math.max(1, Math.ceil(seconds))
  if (secs < 120) return waitTime(secs)
  const minutes = `${Math.floor(secs / 60)} minutes`
  return secs % 60 ? `${minutes} ${waitTime(secs % 60)}` : minutes
}

/* Times written like reddit.com: "3 hr. ago". */

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

function ago(value: number, singular: string, plural = singular): string {
  return `${value} ${value === 1 ? singular : plural} ago`
}

/** "just now", "5 min. ago", "3 hr. ago", "1 day ago", "2 days ago", "3 mo. ago", "2 yr. ago". */
export function timeAgo(utcSeconds: number, nowMs: number): string {
  const elapsed = Math.max(0, Math.floor(nowMs / 1000 - utcSeconds))
  if (elapsed < MINUTE) return 'just now'
  if (elapsed < HOUR) return ago(Math.floor(elapsed / MINUTE), 'min.')
  if (elapsed < DAY) return ago(Math.floor(elapsed / HOUR), 'hr.')
  if (elapsed < MONTH) return ago(Math.floor(elapsed / DAY), 'day', 'days')
  if (elapsed < YEAR) return ago(Math.floor(elapsed / MONTH), 'mo.')
  return ago(Math.floor(elapsed / YEAR), 'yr.')
}

/** A video's length: 0:07, 10:00, 1:02:03. */
export function duration(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

/** A link's site name, such as `example.com`, or the whole text when it isn't an address. */
export function hostOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, '') || url
}

/** What a comment search found, such as `2 comments match "fern".` */
export function matchText(query: string, count: number): string {
  if (count === 0) return `No comments match "${query}".`
  return `${plural(count, 'comment')} ${count === 1 ? 'matches' : 'match'} "${query}".`
}

/** Flair text without the `:name:` emoji codes that have no picture here. */
export function withoutEmojiCodes(text: string): string {
  // A code holds a letter or `_`, so the `:30:` of a time stays.
  return text.replace(/:(?=[\w-]*[a-z_])[\w-]+:/gi, '').trim()
}
