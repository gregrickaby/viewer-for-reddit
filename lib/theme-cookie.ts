/*
 * The themes, and their cookie's name and lifetime. The server reads and sets it, the theme
 * picker rewrites it in the browser, and the root layout's script reads it before first paint,
 * so this module must load in the browser.
 */

export const THEME_COOKIE = 'rv_theme'
export const SETTINGS_MAX_AGE = 60 * 60 * 24 * 365

const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value)
}
