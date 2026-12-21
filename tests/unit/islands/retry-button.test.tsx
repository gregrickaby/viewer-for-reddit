import { Suspense, use, useState } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const { RetryButton } = await import('@/components/islands/retry-button')

afterEach(() => {
  cleanup()
  refresh.mockReset()
})

const never = new Promise<void>(() => {})

/** Stands in for the page a refresh re-renders: the refresh suspends it, as a slow read does. */
function Page() {
  const [wait, setWait] = useState<Promise<void> | null>(null)
  if (wait) use(wait)
  refresh.mockImplementation(() => setWait(never))
  return <RetryButton />
}

describe('RetryButton', () => {
  it('refreshes the page once, however many times it is pressed while the refresh runs', async () => {
    render(
      <Suspense fallback="loading">
        <Page />
      </Suspense>,
    )
    const button = await screen.findByRole('button', { name: 'Try again' })
    await act(async () => fireEvent.click(button))
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('aria-disabled')).toBe('true')

    await act(async () => fireEvent.click(button))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('refreshes again on a later press, once the first has finished', async () => {
    refresh.mockImplementation(() => {})
    render(<RetryButton />)
    const button = screen.getByRole('button', { name: 'Try again' })
    await act(async () => fireEvent.click(button))
    await act(async () => fireEvent.click(button))
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
