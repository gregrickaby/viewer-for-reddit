'use client'

import { startTransition, useRef } from 'react'

import { trackWrite } from '@/components/islands/writes-in-flight'
import type { ActionError, ActionResult } from '@/lib/actions/result'

import { unreachable } from './use-enhanced-form'

interface Options {
  /** Sends one request to set the state. A rejection counts as a failure. */
  send: (target: boolean) => Promise<ActionResult<unknown>>
  /** A request failed. The state is back at `confirmed`. */
  onFailure: (failure: { target: boolean; error: ActionError; confirmed: boolean }) => void
  /** Nothing is in flight and Reddit agrees with the last press. */
  onSettled: (confirmed: boolean) => void
  /** A request started or the queue emptied. */
  onBusy: (busy: boolean) => void
  /** What Reddit has now, when something outside the queue may have changed it. */
  known?: () => boolean
}

/**
 * A two-state switch that talks to Reddit, safe to press fast. A press sets the wanted state; one
 * request runs at a time, and when it settles another goes only if Reddit still differs from the
 * wanted state. So the same request is never sent twice, and the last press wins. A failure puts
 * the wanted state back to what Reddit last confirmed.
 */
export function useToggleQueue(initial: boolean, options: Options) {
  const confirmed = useRef(initial)
  const wanted = useRef(initial)
  const running = useRef(false)

  async function run() {
    if (running.current) return
    running.current = true
    options.onBusy(true)
    try {
      while (wanted.current !== confirmed.current) {
        const target = wanted.current
        const result = await trackWrite(options.send(target)).catch(unreachable<never>)
        if (result.ok) {
          confirmed.current = target
        } else {
          wanted.current = confirmed.current
          options.onFailure({ target, error: result.error, confirmed: confirmed.current })
        }
      }
    } finally {
      running.current = false
      options.onBusy(false)
    }
    options.onSettled(confirmed.current)
  }

  return {
    /**
     * Asks for `target`. Does nothing if Reddit already has it and nothing is waiting. `has` is
     * what the caller knows Reddit has, in place of `known`.
     */
    request(target: boolean, has?: boolean) {
      const known = has ?? options.known?.()
      if (!running.current && known !== undefined) confirmed.current = known
      wanted.current = target
      startTransition(run)
    },
    /** Records a state Reddit reached without a request from here, such as a report hiding a post. */
    adopt(value: boolean) {
      confirmed.current = value
      wanted.current = value
    },
  }
}
