'use client'

import { useSyncExternalStore } from 'react'

import { SidebarToggleButton } from '@/components/design/shell/sidebar'
import { NAV_COOKIE, type NavState } from '@/lib/nav-cookie'
import { SETTINGS_MAX_AGE } from '@/lib/theme-cookie'

const NAV_EVENT = 'rv:nav'

function subscribe(changed: () => void) {
  window.addEventListener(NAV_EVENT, changed)
  return () => window.removeEventListener(NAV_EVENT, changed)
}

function isExpanded() {
  return document.documentElement.dataset.nav !== 'collapsed'
}

/** Applies the choice now, as the root layout's script would on load, and remembers it. */
function apply(next: NavState) {
  document.documentElement.dataset.nav = next
  document.cookie = `${NAV_COOKIE}=${next}; Path=/; Max-Age=${SETTINGS_MAX_AGE}; SameSite=Lax; Secure`
  window.dispatchEvent(new Event(NAV_EVENT))
}

/**
 * Collapses and expands the desktop navigation. The choice lives on `<html data-nav>`, which the
 * styles follow, so the page is right before this island hydrates.
 */
export function SidebarToggle({ controls }: { controls: string }) {
  const expanded = useSyncExternalStore(subscribe, isExpanded, () => true)
  return (
    <SidebarToggleButton
      controls={controls}
      expanded={expanded}
      onToggle={() => apply(expanded ? 'collapsed' : 'expanded')}
    />
  )
}
