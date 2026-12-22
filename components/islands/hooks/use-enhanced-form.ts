'use client'

import { unstable_rethrow } from 'next/navigation'
import { addTransitionType, startTransition, useState, useTransition, type FormEvent } from 'react'

import { trackWrite } from '@/components/islands/writes-in-flight'
import { formAction, type ServerAction } from '@/lib/actions/form-action'
import type { ActionResult } from '@/lib/actions/result'
import { toast } from '@/lib/browser/toasts'

interface Handlers<T> {
  /** Runs first, inside the transition: set optimistic state here. */
  optimistic: (formData: FormData) => void
  /** Runs when the action returns, in a new transition: commit confirmed state here. */
  settled?: (result: ActionResult<T>, formData: FormData) => void
  /** Returns a confirmation for a successful result, shown as a toast; `null` shows none. */
  success?: (result: Extract<ActionResult<T>, { ok: true }>, formData: FormData) => string | null
  /** Returns the error as `error` for the form to render, instead of a toast. */
  inlineError?: boolean
  /** Tags the transition, so only matching `<ViewTransition>`s animate (e.g. `list-change`). */
  transitionType?: string
}

/**
 * Keeps a `<form action={serverAction}>` progressively enhanced (it posts
 * before hydration and without JS) and, once hydrated, runs the action in a
 * transition with optimistic state.
 *
 * Calling `preventDefault()` in `onSubmit` stops React from also running the
 * form's `action`; React only records the pending form status.
 */
export function useEnhancedForm<T>(serverAction: ServerAction<T>, handlers: Handlers<T>) {
  const [isPending, startPending] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const formData = new FormData(event.currentTarget, submitter)
    startPending(async () => {
      if (handlers.transitionType) addTransitionType(handlers.transitionType)
      setError(null)
      handlers.optimistic(formData)
      const result = await trackWrite(serverAction(formData)).catch(unreachable<T>)
      // State updates after an `await` need their own transition.
      startTransition(() => {
        if (!result.ok) {
          if (handlers.inlineError) setError(result.error.message)
          else toast({ tone: 'error', message: result.error.message })
        } else {
          const message = handlers.success?.(result, formData)
          if (message) toast({ tone: 'success', message })
        }
        handlers.settled?.(result, formData)
      })
    })
  }

  return {
    formProps: { action: formAction(serverAction), onSubmit },
    isPending,
    error,
    clearError: () => setError(null),
  }
}

/**
 * A rejected action that isn't Next's own control flow (a redirect, such as
 * signing out an expired session, must keep going) means the request never got
 * an answer: offline or dropped. It fails like any other result.
 */
export function unreachable<T>(error: unknown): ActionResult<T> {
  unstable_rethrow(error)
  return {
    ok: false,
    error: { code: 'UNAVAILABLE', message: "Couldn't reach the server. Try again." },
  }
}
