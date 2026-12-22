'use client'

import { useEffect, useRef } from 'react'

import { setTheme } from '@/app/actions/settings'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { Button } from '@/components/design/ui/button'
import { formAction } from '@/lib/actions/form-action'
import type { Theme } from '@/lib/settings'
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
 * transition, and writes the theme cookie, so the next load draws it without a flash. Without
 * JavaScript the Save button, shown only then, posts the form to `setTheme`.
 *
 * It sits in the header's quick settings menu and on the Settings page, so a pick in one checks
 * the same mode in the other. Each is its own form, so their radio groups never merge, and the
 * radio being picked keeps focus.
 */
export function ThemeSetting({ theme }: { theme: Theme }) {
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const follow = (event: Event) => {
      const picked = (event as CustomEvent<Theme>).detail
      for (const radio of form.current?.querySelectorAll<HTMLInputElement>('input[name="theme"]') ??
        []) {
        radio.checked = radio.value === picked
      }
    }
    window.addEventListener(THEME_EVENT, follow)
    return () => window.removeEventListener(THEME_EVENT, follow)
  }, [])

  return (
    <form action={formAction(setTheme)} ref={form}>
      <ThemeChoice
        name="theme"
        onChange={applyTheme}
        saveSlot={
          <noscript>
            <Button type="submit">Save</Button>
          </noscript>
        }
        value={theme}
      />
    </form>
  )
}
