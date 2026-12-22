// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
vi.mock('next/navigation', () => ({
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === 'NEXT_REDIRECT') throw error
  },
}))

const { useEnhancedForm } = await import('@/components/islands/hooks/use-enhanced-form')

let next: ActionResult<{ n: number }> = { ok: true, data: { n: 1 } }
const action = vi.fn(async (_formData: FormData) => next)

function Probe({
  inlineError,
  success,
}: {
  inlineError?: boolean
  success?: (result: { ok: true; data: { n: number } }, formData: FormData) => string | null
}) {
  const { formProps, error } = useEnhancedForm(action, {
    optimistic: () => {},
    inlineError,
    success,
  })
  return (
    <form {...formProps}>
      <button type="submit">Go</button>
      {error ? <p role="alert">{error}</p> : null}
    </form>
  )
}

const failure: ActionResult<{ n: number }> = {
  ok: false,
  error: { code: 'REDDIT', message: 'Locked.' },
}
const submit = () => act(async () => fireEvent.click(screen.getByRole('button')))

beforeEach(() => {
  toast.mockClear()
  action.mockClear()
  next = { ok: true, data: { n: 1 } }
})
afterEach(cleanup)

describe('useEnhancedForm', () => {
  it('toasts a failed result and renders nothing inline', async () => {
    next = failure
    render(<Probe />)
    await submit()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Locked.' })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('turns a rejected action into an error toast and still settles', async () => {
    const settled = vi.fn()
    function Settling() {
      const { formProps } = useEnhancedForm(action, { optimistic: () => {}, settled })
      return (
        <form {...formProps}>
          <button type="submit">Go</button>
        </form>
      )
    }
    action.mockRejectedValueOnce(new Error('Failed to fetch'))
    render(<Settling />)
    await submit()
    const result = {
      ok: false,
      error: { code: 'UNAVAILABLE', message: "Couldn't reach the server. Try again." },
    }
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: result.error.message })
    expect(settled).toHaveBeenCalledWith(result, expect.any(FormData))
  })

  it("lets Next's redirect through instead of reporting it as unreachable", async () => {
    const settled = vi.fn()
    let thrown: unknown
    function Redirecting() {
      const { formProps } = useEnhancedForm(action, { optimistic: () => {}, settled })
      return (
        <form {...formProps}>
          <button type="submit">Go</button>
        </form>
      )
    }
    const onError = (event: ErrorEvent) => {
      thrown = event.error
      event.preventDefault()
    }
    window.addEventListener('error', onError)
    action.mockRejectedValueOnce(new Error('NEXT_REDIRECT'))
    render(<Redirecting />)
    try {
      await submit()
    } catch (error) {
      thrown = error
    }
    window.removeEventListener('error', onError)
    expect(toast).not.toHaveBeenCalled()
    expect(settled).not.toHaveBeenCalled()
    expect((thrown as Error | undefined)?.message).toBe('NEXT_REDIRECT')
  })

  it('keeps the error inline with inlineError', async () => {
    next = failure
    render(<Probe inlineError />)
    await submit()
    expect(screen.getByRole('alert').textContent).toBe('Locked.')
    expect(toast).not.toHaveBeenCalled()
  })

  it('toasts the success message', async () => {
    const success = vi.fn(() => 'Done')
    render(<Probe success={success} />)
    await submit()
    expect(success).toHaveBeenCalledWith({ ok: true, data: { n: 1 } }, expect.any(FormData))
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Done' })
  })

  it('shows no toast when success returns null or is missing', async () => {
    const { unmount } = render(<Probe success={() => null} />)
    await submit()
    unmount()
    render(<Probe />)
    await submit()
    expect(toast).not.toHaveBeenCalled()
  })

  it('does not call success for a failed result', async () => {
    next = failure
    const success = vi.fn(() => 'Done')
    render(<Probe success={success} />)
    await submit()
    expect(success).not.toHaveBeenCalled()
  })
})
