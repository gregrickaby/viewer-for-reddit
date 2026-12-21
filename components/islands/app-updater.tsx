'use client'

import { useEffect } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

import { DEPLOYMENT_MESSAGE, DEPLOYMENT_QUESTION } from '@/lib/service-worker'

/** The fewest milliseconds between two checks for a new version. */
export const CHECK_EVERY_MS = 60_000
/** Session storage key: the newest deployment this tab already reloaded for. */
export const RELOADED_KEY = 'app-reloaded-for'

/** Events that mean the person has started using the page since they came back. */
const USE_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const

const TEXT_INPUTS =
  'input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"], input[type="password"], input[type="number"]'

/** Whether any text box or editor holds text the person hasn't sent. */
function holdsUnsentText(): boolean {
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    `textarea, ${TEXT_INPUTS}`,
  )) {
    if (field.value !== field.defaultValue) return true
  }
  for (const editor of document.querySelectorAll<HTMLElement>(
    '[contenteditable]:not([contenteditable="false"])',
  )) {
    if ((editor.textContent ?? '').trim() !== '') return true
  }
  return false
}

/** Whether something on the page would be interrupted by a reload. */
function isBusy(): boolean {
  if (holdsUnsentText()) return true
  if (document.querySelector('dialog[open], form[aria-busy="true"], form [aria-busy="true"]')) {
    return true
  }
  return [...document.querySelectorAll('video')].some((video) => !video.paused && !video.ended)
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
    // Storage is blocked: the check above never matches, and the worker still limits reloads
    // to one per return.
  }
}

/**
 * Registers the service worker (install and offline screen) and keeps the app current. When the
 * person comes back to the tab, it asks the browser for a new `/sw.js`; the worker's bytes carry
 * its deployment id and it tells the page. A page on an older deployment reloads, but only
 * straight after the return (before the person taps, types or scrolls) and never over unsent
 * text, an open dialog, a form being sent, or a playing video. Otherwise it waits for the next
 * return. A tab reloads at most once for each deployment. With `enabled` false it removes any
 * worker the browser holds and registers none.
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
    let checking = false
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
      if (document.visibilityState !== 'visible' || checking) return
      checking = true
      used = false
      try {
        const now = Date.now()
        if (registration && now - checkedAt >= CHECK_EVERY_MS) {
          checkedAt = now
          await registration.update().catch(() => {})
          ask()
          // The worker's answer arrives as a message; give it a moment before deciding.
          await new Promise((resolve) => setTimeout(resolve, 300))
        }
        if (!mounted || !newer || used || isBusy() || alreadyReloadedFor(newer)) return
        rememberReload(newer)
        window.location.reload()
      } finally {
        checking = false
      }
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
