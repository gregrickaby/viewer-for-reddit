import 'server-only'

import { cookies } from 'next/headers'

/*
 * Device preferences: one-year cookies, independent of the
 * Reddit account, so they survive sign-out and browser restarts.
 */

export const THEME_COOKIE = 'rv_theme'
export const BLUR_COOKIE = 'rv_blur_nsfw'
export const FEED_VIEW_COOKIE = 'rv_feed_view'
export const SETTINGS_MAX_AGE = 60 * 60 * 24 * 365

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

export const FEED_VIEWS = ['card', 'compact'] as const
export type FeedView = (typeof FEED_VIEWS)[number]

export interface Settings {
  theme: Theme
  blurNsfw: boolean
  feedView: FeedView
}

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value)
}

export function isFeedView(value: unknown): value is FeedView {
  return FEED_VIEWS.some((view) => view === value)
}

/** Reads request cookies, so call it only inside a Suspense-wrapped component. */
export async function getSettings(): Promise<Settings> {
  const jar = await cookies()
  const theme = jar.get(THEME_COOKIE)?.value
  const feedView = jar.get(FEED_VIEW_COOKIE)?.value
  return {
    theme: isTheme(theme) ? theme : 'system',
    // Absent means off.
    blurNsfw: jar.get(BLUR_COOKIE)?.value === 'on',
    feedView: isFeedView(feedView) ? feedView : 'card',
  }
}
