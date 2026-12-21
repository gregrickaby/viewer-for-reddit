/*
 * Display formatting. Pure and dependency-free, so islands may use it too.
 */

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Reddit-style counts: 950, 1.2k, 34k, 1.5m. */
export function compactNumber(value: number): string {
  return Math.abs(value) < 1000 ? String(value) : compact.format(value).toLowerCase()
}

const UNITS: Array<[limit: number, seconds: number, suffix: string]> = [
  [60 * 60, 60, 'm'],
  [60 * 60 * 24, 60 * 60, 'h'],
  [60 * 60 * 24 * 30, 60 * 60 * 24, 'd'],
  [60 * 60 * 24 * 365, 60 * 60 * 24 * 30, 'mo'],
  [Number.POSITIVE_INFINITY, 60 * 60 * 24 * 365, 'y'],
]

/** Short relative age, like Reddit's: now, 5m, 3h, 2d, 4mo, 2y. */
export function timeAgo(utcSeconds: number, nowMs: number): string {
  const elapsed = Math.max(0, Math.floor(nowMs / 1000 - utcSeconds))
  if (elapsed < 60) return 'now'
  const [, seconds, suffix] = UNITS.find(([limit]) => elapsed < limit)!
  return `${Math.floor(elapsed / seconds)}${suffix}`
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

export function isoTime(utcSeconds: number): string {
  return new Date(utcSeconds * 1000).toISOString()
}

/** "1 comment", "2.3k comments". */
export function plural(count: number, noun: string): string {
  return `${compactNumber(count)} ${noun}${count === 1 ? '' : 's'}`
}

/** "1 second", "42 seconds", "2 minutes": how long to wait, rounded up to whole units. */
export function waitTime(seconds: number): string {
  const secs = Math.max(1, Math.ceil(seconds))
  if (secs < 120) return `${secs} ${secs === 1 ? 'second' : 'seconds'}`
  return `${Math.ceil(secs / 60)} minutes`
}
