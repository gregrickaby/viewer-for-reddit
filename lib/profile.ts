import { PROFILE_TABS, pick, type ProfileTab } from '@/lib/url-state'

const DAY = 86_400_000

/** Whether `username` is the signed-in viewer's own account. Reddit names compare without case. */
export function isOwnProfile(viewer: string | null, username: string): boolean {
  return viewer !== null && viewer.toLowerCase() === username.toLowerCase()
}

/** What a profile page lists: one of the person's listings, or the viewer's own saved items. */
export type ProfileSection = { kind: 'listing'; tab: ProfileTab } | { kind: 'saved' }

/**
 * The section the `tab` address names. Saved belongs to the viewer: on anyone else's profile
 * its address opens Overview, so no saved request is made there.
 */
export function profileSection(tab: string | string[] | undefined, own: boolean): ProfileSection {
  if (own && (Array.isArray(tab) ? tab[0] : tab) === 'saved') return { kind: 'saved' }
  return { kind: 'listing', tab: pick(PROFILE_TABS, tab) }
}

/** How old an account is, in the short form of the About panel: `4 y`, `3 mo` or `12 d`. */
export function redditAge(createdUtc: number, nowMs: number): string {
  const days = Math.max(0, Math.floor((nowMs - createdUtc * 1000) / DAY))
  if (days >= 365) return `${Math.floor(days / 365)} y`
  if (days >= 30) return `${Math.min(11, Math.floor(days / 30))} mo`
  return `${days} d`
}
