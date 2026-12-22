'use client'

import { useEffect, useRef, type FormEventHandler, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

interface ReportFormProps {
  /** A Server Action or an address, passed straight to the form so it works without script. */
  action?: string | ((formData: FormData) => void | Promise<void>)
  children: ReactNode
  className?: string
  /** True while the caller is sending: a submit does nothing. */
  locked?: boolean
}

/** Watches the form's action and calls `onSettled` when it finishes, failed or not. */
function Settled({ onSettled }: { onSettled: () => void }) {
  const { pending } = useFormStatus()
  const wasPending = useRef(false)
  useEffect(() => {
    if (wasPending.current && !pending) onSettled()
    wasPending.current = pending
  }, [onSettled, pending])
  return null
}

/**
 * The form of the report panel. A function action runs once per send: the first submit takes a
 * guard, and a second one before the action settles, such as a double tap or Enter twice, is
 * stopped before React runs the action. The caller's `pending` state arrives with a render and
 * is too late for that. The guard lets go when the action settles, so Report works again after
 * a failure. A string action leaves the page, so it isn't guarded: a page restored from the
 * browser's cache must not stay dead.
 *
 * @summary the report panel's form, with a guard against a double send
 */
export function ReportForm({ action, children, className, locked = false }: ReportFormProps) {
  const sending = useRef(false)
  const guarded = typeof action === 'function'
  const onSubmit: FormEventHandler = (event) => {
    if (!guarded) return
    if (sending.current || locked) event.preventDefault()
    else sending.current = true
  }
  return (
    <form
      action={action}
      className={className}
      method={typeof action === 'string' ? 'post' : undefined}
      onSubmit={onSubmit}
    >
      {guarded ? (
        <Settled
          onSettled={() => {
            sending.current = false
          }}
        />
      ) : null}
      {children}
    </form>
  )
}
