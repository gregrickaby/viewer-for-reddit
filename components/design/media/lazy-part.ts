'use client'

import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

/* A part of a player that loads after the page, and is tried again if it can't be fetched. */

export interface LazyPart<T> {
  get: () => T | undefined
  load: () => Promise<T>
  subscribe: (notify: () => void) => () => void
}

/** A part that loads once, on the first `load()`. A failed load leaves it unloaded. */
export function lazyPart<T>(importer: () => Promise<T>): LazyPart<T> {
  let loaded: T | undefined
  const listeners = new Set<() => void>()
  return {
    get: () => loaded,
    async load() {
      loaded ??= await importer()
      for (const notify of listeners) notify()
      return loaded
    },
    subscribe(notify) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
  }
}

/**
 * The part, once it is here, and whether a try to fetch it has failed. After a failure it is
 * fetched again on a press or a play of `video`, and when the browser is back online.
 */
export function useLazyPart<T>(
  part: LazyPart<T>,
  video: RefObject<HTMLVideoElement | null>,
): [T | undefined, boolean] {
  const loaded = useSyncExternalStore(part.subscribe, part.get, () => undefined)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (loaded !== undefined) return
    const element = video.current
    const attempt = () => {
      part.load().catch((error: unknown) => {
        // Not the message: it can hold an address.
        datadogLogs.logger.warn('[media:player_load_failed]', {
          name: error instanceof Error ? error.name : 'unknown',
        })
        setFailed(true)
      })
    }
    attempt()
    window.addEventListener('online', attempt)
    element?.addEventListener('play', attempt)
    element?.addEventListener('pointerdown', attempt)
    return () => {
      window.removeEventListener('online', attempt)
      element?.removeEventListener('play', attempt)
      element?.removeEventListener('pointerdown', attempt)
    }
  }, [loaded, part, video])

  return [loaded, failed]
}
