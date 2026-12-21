/*
 * Times and counts as the redesign writes them, like reddit.com: "3 hr. ago", "1.2K".
 * `lib/format.ts` keeps the live pages' own style of times.
 */

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

function ago(value: number, singular: string, plural = singular): string {
  return `${value} ${value === 1 ? singular : plural} ago`
}

/** "just now", "5 min. ago", "3 hr. ago", "1 day ago", "2 days ago", "3 mo. ago", "2 yr. ago". */
export function designTimeAgo(utcSeconds: number, nowMs: number): string {
  const elapsed = Math.max(0, Math.floor(nowMs / 1000 - utcSeconds))
  if (elapsed < MINUTE) return 'just now'
  if (elapsed < HOUR) return ago(Math.floor(elapsed / MINUTE), 'min.')
  if (elapsed < DAY) return ago(Math.floor(elapsed / HOUR), 'hr.')
  if (elapsed < MONTH) return ago(Math.floor(elapsed / DAY), 'day', 'days')
  if (elapsed < YEAR) return ago(Math.floor(elapsed / MONTH), 'mo.')
  return ago(Math.floor(elapsed / YEAR), 'yr.')
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** 999, 1K, 1.2K, 999.9K, 1M. */
export function designCount(value: number): string {
  return Math.abs(value) < 1000 ? String(value) : compact.format(value)
}

/** "1 comment", "1.2K comments". */
export function designPlural(count: number, noun: string): string {
  return `${designCount(count)} ${noun}${count === 1 ? '' : 's'}`
}

/** A video's length: 0:07, 10:00, 1:02:03. */
export function designDuration(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}
