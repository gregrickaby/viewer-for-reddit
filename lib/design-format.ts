/*
 * Times as the redesign writes them, like reddit.com: "3 hr. ago". `lib/format.ts` has the
 * counts, and the live pages' own style of times.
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

/** A video's length: 0:07, 10:00, 1:02:03. */
export function designDuration(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}
