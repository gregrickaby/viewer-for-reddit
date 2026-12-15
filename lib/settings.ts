import 'server-only'

import { cookies } from 'next/headers'

/*
 * Device preferences: one-year cookies, independent of the
 * Reddit account, so they survive sign-out and browser restarts.
 */

export const THEME_COOKIE = 'rv_theme'
export const BLUR_COOKIE = 'rv_blur_nsfw'
export const LAYOUT_COOKIE = 'rv_layout'
export const SETTINGS_MAX_AGE = 60 * 60 * 24 * 365

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/** Full Bleed is the default: listed first. */
export const LAYOUTS = ['full-bleed', 'grouped', 'compact'] as const
export type Layout = (typeof LAYOUTS)[number]

export interface Settings {
  theme: Theme
  blurNsfw: boolean
  layout: Layout
}

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value)
}

export function isLayout(value: unknown): value is Layout {
  return LAYOUTS.some((layout) => layout === value)
}

/** Reads request cookies, so call it only inside a Suspense-wrapped component. */
export async function getSettings(): Promise<Settings> {
  const jar = await cookies()
  const theme = jar.get(THEME_COOKIE)?.value
  const layout = jar.get(LAYOUT_COOKIE)?.value
  return {
    theme: isTheme(theme) ? theme : 'system',
    // Absent means off.
    blurNsfw: jar.get(BLUR_COOKIE)?.value === 'on',
    layout: isLayout(layout) ? layout : 'full-bleed',
  }
}
