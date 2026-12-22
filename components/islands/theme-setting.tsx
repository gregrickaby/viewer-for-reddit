'use client'

import { useEffect, useRef } from 'react'

import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { isTheme, type Theme } from '@/lib/settings'
import { SETTINGS_MAX_AGE, THEME_COOKIE } from '@/lib/theme-cookie'

const THEME_EVENT = 'rv:theme'

/** Applies a theme now, as the root layout's script would on load, and remembers it. */
function applyTheme(next: Theme) {
  const write = () => {
    document.documentElement.dataset.theme = next
    document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=${SETTINGS_MAX_AGE}; SameSite=Lax; Secure`
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (document.startViewTransition && !reduced) document.startViewTransition(write)
  else write()
  window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: next }))
}

/**
 * The display mode radios. With JavaScript a pick applies at once, crossfading with a view
 * transition, and writes the theme cookie, so the next load draws it without a flash.
 *
 * It sits in the header's quick settings menu and on the Settings page, so a pick in one checks
 * the same mode in the other. Each is its own form, so their radio groups never merge, and the
 * radio being picked keeps focus.
 */
export function ThemeSetting({ theme }: { theme: Theme }) {
  const form = useRef<HTMLFormElement>(null)
  /** Effects have run before: this is a hidden page shown again. */
  const shown = useRef(false)

  useEffect(() => {
    const check = (picked: Theme) => {
      for (const radio of form.current?.querySelectorAll<HTMLInputElement>('input[name="theme"]') ??
        []) {
        radio.checked = radio.value === picked
      }
    }
    const follow = (event: Event) => check((event as CustomEvent<Theme>).detail)
    // A hidden page hears no picks, so it reads the mode in use when it is shown again.
    const current = document.documentElement.dataset.theme
    if (shown.current && isTheme(current)) check(current)
    shown.current = true
    window.addEventListener(THEME_EVENT, follow)
    return () => window.removeEventListener(THEME_EVENT, follow)
  }, [])

  return (
    // Enter on a radio submits a form with no button: the pick has applied already.
    <form onSubmit={(event) => event.preventDefault()} ref={form}>
      <ThemeChoice name="theme" onChange={applyTheme} value={theme} />
    </form>
  )
}
