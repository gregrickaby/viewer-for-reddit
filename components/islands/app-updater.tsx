'use client'

import { useEffect } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

import { DEPLOYMENT_MESSAGE, DEPLOYMENT_QUESTION } from '@/lib/browser/service-worker'
import { holdsUnsentText } from '@/lib/browser/unsent-text'

import { hasWritesInFlight } from './writes-in-flight'

/** The fewest milliseconds between two checks for a new version. */
export const CHECK_EVERY_MS = 60_000
/** The most milliseconds after a return that a reload still counts as part of it. */
const RELOAD_WITHIN_MS = 2000
/** Session storage key: the newest deployment this tab already reloaded for. */
export const RELOADED_KEY = 'app-reloaded-for'

/** Events that mean the person has started using the page since they came back. */
const USE_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const

/**
 * Whether the reader is past the first page of a list, where a reload would lose their place: the
 * address starts further down, or a page loaded after the first has come into view or gone by.
 */
function isPastFirstPage(): boolean {
  const query = new URLSearchParams(window.location.search)
  if (query.has('after') || query.has('before')) return true
  return [...document.querySelectorAll('[data-later-page]')].some(
    // Next hides a page the reader has left with an inline `display: none`.
    (page) =>
      !page.closest('[style*="display: none"]') &&
      page.getBoundingClientRect().top < window.innerHeight,
  )
}

/** Whether something on the page would be interrupted by a reload. */
function isBusy(): boolean {
  if (holdsUnsentText() || hasWritesInFlight() || isPastFirstPage()) return true
  // Files chosen for a post, uploading or uploaded, would have to be picked again.
  if (document.querySelector('[data-chosen-files]')) return true
  // An iframe is an embedded player someone pressed: only its own page knows where it is.
  if (
    document.querySelector('dialog[open], iframe, form[aria-busy="true"], form [aria-busy="true"]')
  ) {
    return true
  }
  // A popover panel never gets the `open` attribute. The toaster is a manual popover.
  const panels = [...document.querySelectorAll('[popover="auto"]')]
  if (panels.some((panel) => panel.matches(':popover-open'))) return true
  // A muted loop is a GIF: nothing is lost when it starts again.
  return [...document.querySelectorAll('video')].some(
    (video) => !video.paused && !video.ended && !(video.muted && video.loop),
  )
}

function alreadyReloadedFor(id: string): boolean {
  try {
    return window.sessionStorage.getItem(RELOADED_KEY) === id
  } catch {
    return false
  }
}

function rememberReload(id: string) {
  try {
    window.sessionStorage.setItem(RELOADED_KEY, id)
  } catch {
    // Storage is blocked: the check above never matches, so a tab whose ids still differ can
    // reload again on each later return.
  }
}

/**
 * Registers the service worker (install and offline screen) and keeps the app current. When the
 * person comes back to the tab, it asks the browser for a new `/sw.js`; the worker's bytes carry
 * its deployment id and it tells the page. A page on an older deployment reloads, but only
 * once that check has reached the server, within two seconds of the return, before the person
 * taps, types or scrolls, and never over unsent text, files chosen for a post, an open dialog
 * or panel, a write still being sent, an embedded player, a playing video (muted loops aside), or a reader past the
 * first page of a list. Otherwise it waits for the next return. A
 * tab reloads at most once for each deployment, unless session storage is blocked. With
 * `enabled` false it removes any worker the browser holds and registers none.
 *
 * @summary the service worker registration and update check
 */
export function AppUpdater({ deploymentId, enabled }: { deploymentId: string; enabled: boolean }) {
  useEffect(() => {
    const container = navigator.serviceWorker
    if (!container) return
    if (!enabled) {
      void container
        .getRegistrations()
        .then((all) => Promise.all(all.map((registration) => registration.unregister())))
        .catch(() => {})
      return
    }
    if (process.env.NODE_ENV === 'development') return

    let registration: ServiceWorkerRegistration | undefined
    let newer: string | null = null
    let checkedAt = 0
    // Each time the page is hidden a new visit starts, and a check belongs to one visit.
    let visit = 0
    let checkedVisit = -1
    let used = false
    let mounted = true

    function ask() {
      registration?.active?.postMessage({ type: DEPLOYMENT_QUESTION })
    }

    function onMessage(event: MessageEvent) {
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null) return
      const message = data as { type?: unknown; id?: unknown }
      if (message.type !== DEPLOYMENT_MESSAGE || typeof message.id !== 'string') return
      newer = message.id !== deploymentId ? message.id : null
    }

    function markUsed() {
      used = true
    }

    async function onReturn() {
      if (document.visibilityState !== 'visible') {
        visit += 1
        return
      }
      if (checkedVisit === visit) return
      const current = visit
      checkedVisit = current
      used = false
      if (!registration) return
      const returnedAt = Date.now()
      // Between the once-a-minute checks, ask only when there is something to reload for.
      if (returnedAt - checkedAt < CHECK_EVERY_MS && (!newer || alreadyReloadedFor(newer))) return
      checkedAt = returnedAt
      try {
        // The proof that the server answers: without it a reload could land offline.
        await registration.update()
      } catch {
        return
      }
      ask()
      // The worker's answer arrives as a message; give it a moment before deciding.
      await new Promise((resolve) => setTimeout(resolve, 300))
      if (!mounted || visit !== current || document.visibilityState !== 'visible') return
      if (Date.now() - returnedAt > RELOAD_WITHIN_MS) return
      if (!newer || used || isBusy() || alreadyReloadedFor(newer)) return
      rememberReload(newer)
      window.location.reload()
    }

    container.addEventListener('message', onMessage)
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('pageshow', onReturn)
    for (const name of USE_EVENTS)
      window.addEventListener(name, markUsed, { capture: true, passive: true })

    container
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registered) => {
        registration = registered
        ask()
      })
      .catch((caught: unknown) => {
        datadogLogs.logger.warn('[sw:register-failed]', {
          name: caught instanceof Error ? caught.name : 'unknown',
        })
      })

    return () => {
      mounted = false
      container.removeEventListener('message', onMessage)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('pageshow', onReturn)
      for (const name of USE_EVENTS) window.removeEventListener(name, markUsed, { capture: true })
    }
  }, [deploymentId, enabled])

  return null
}
