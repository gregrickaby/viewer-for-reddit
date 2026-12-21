'use client'

import { setTheme } from '@/app/actions/settings'
import { Button } from '@/components/design/button'
import { ThemeChoice } from '@/components/design/theme-choice'
import { formAction } from '@/lib/actions/form-action'
import type { Theme } from '@/lib/settings'

const ONE_YEAR = 60 * 60 * 24 * 365

/** Applies a theme now, as the root layout's script would on load, and remembers it. */
function applyTheme(next: Theme) {
  const write = () => {
    document.documentElement.dataset.theme = next
    document.cookie = `rv_theme=${next}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax; Secure`
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (document.startViewTransition && !reduced) document.startViewTransition(write)
  else write()
}

/**
 * The display mode radios. With JavaScript a pick applies at once, crossfading with a view
 * transition, and writes the theme cookie, so the next load draws it without a flash. Without
 * JavaScript the Save button, shown only then, posts the form to `setTheme`.
 */
export function ThemeSetting({ theme }: { theme: Theme }) {
  return (
    <form action={formAction(setTheme)}>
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
