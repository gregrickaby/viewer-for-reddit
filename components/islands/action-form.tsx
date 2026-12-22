'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from 'react'

import { unreachable } from '@/components/islands/hooks/use-enhanced-form'
import type { ActionResult } from '@/lib/actions/result'

import styles from './action-form.module.css'

type FormState = ActionResult<unknown> | null

/**
 * A form whose Server Action reports errors. `useActionState` keeps the last result, so Reddit's
 * reason shows under the form, and because the action is passed straight through, Next posts it
 * and re-renders with that state even without JavaScript.
 *
 * With JavaScript the submit is sent from `onSubmit`, so a dropped connection comes back as a
 * failed result, and the fields are cleared only after a submit that worked: a form action that
 * React runs clears them after a failed one too.
 */
export function ActionForm({
  action,
  children,
  className,
  success,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>
  children: ReactNode
  className?: string
  /** Shown after a successful submit that stays on the page. */
  success?: string
}) {
  const [posted, formAction] = useActionState(action, null)
  const [sent, send, isPending] = useActionState(
    (state: FormState, formData: FormData) => action(state, formData).catch(unreachable<unknown>),
    null,
  )
  const state = sent ?? posted
  const form = useRef<HTMLFormElement>(null)

  // Effects run again when a kept page is shown, so each result clears the fields once.
  const cleared = useRef<FormState>(null)
  useEffect(() => {
    if (!sent?.ok || cleared.current === sent) return
    cleared.current = sent
    form.current?.reset()
  }, [sent])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    // Also stops React from running `action`; the transition keeps the form's pending status.
    event.preventDefault()
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter)
    startTransition(() => send(formData))
  }

  return (
    // Busy while sending, so `AppUpdater` doesn't reload over it.
    <form
      action={formAction}
      aria-busy={isPending || undefined}
      className={className}
      onSubmit={onSubmit}
      ref={form}
    >
      {children}
      {state && !state.ok ? (
        <p className={styles.error} role="alert">
          {state.error.message}
        </p>
      ) : state?.ok && success ? (
        <p className={styles.success} role="status">
          {success}
        </p>
      ) : null}
    </form>
  )
}
