// @vitest-environment happy-dom
import Link from 'next/link'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ subscribed: boolean }>
let resolve: (value: Result) => void = () => {}
const setSubscription = vi.fn<(formData: FormData) => Promise<Result>>(
  () => new Promise<Result>((r) => (resolve = r)),
)
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription }))

const { LeaveButton } = await import('@/components/islands/leave-button')

beforeEach(() => {
  setSubscription.mockClear()
  toast.mockClear()
  HTMLElement.prototype.hidePopover = vi.fn()
})
afterEach(cleanup)

const submit = (name: string) => screen.getByRole('button', { name, hidden: true })

describe('LeaveButton', () => {
  it('opens a panel that names the community and asks before leaving', () => {
    const { container } = render(<LeaveButton kind="community" name="pics" />)
    const opener = screen.getByRole('button', { name: 'Joined r/pics' })
    const panel = container.querySelector('dialog')!
    expect(opener.getAttribute('popovertarget')).toBe(panel.id)
    expect(panel.textContent).toContain('Leave r/pics?')
    expect(submit('Leave').getAttribute('type')).toBe('submit')
    expect(submit('Cancel').getAttribute('popovertargetaction')).toBe('hide')
  })

  it('says Unfollow for a person', () => {
    const { container } = render(<LeaveButton kind="user" name="spez" />)
    expect(screen.getByRole('button', { name: 'Following u/spez' })).toBeTruthy()
    expect(container.querySelector('dialog')!.textContent).toContain('Unfollow u/spez?')
  })

  it('posts the name, the kind and subscribe=false, closes the panel and confirms with a toast', async () => {
    render(<LeaveButton kind="community" name="pics" />)
    await act(async () => fireEvent.click(submit('Leave')))
    expect(Object.fromEntries(setSubscription.mock.calls[0]![0])).toEqual({
      name: 'pics',
      kind: 'community',
      subscribe: 'false',
    })
    expect(HTMLElement.prototype.hidePopover).toHaveBeenCalled()
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Left r/pics' })
  })

  it('confirms unfollowing a person', async () => {
    render(<LeaveButton kind="user" name="spez" />)
    await act(async () => fireEvent.click(submit('Unfollow')))
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Unfollowed u/spez' })
  })

  it('marks the button busy while the action runs', async () => {
    render(<LeaveButton kind="community" name="pics" />)
    expect(submit('Leave').getAttribute('aria-busy')).toBe('false')
    await act(async () => fireEvent.click(submit('Leave')))
    expect(submit('Leave').getAttribute('aria-busy')).toBe('true')
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(submit('Leave').getAttribute('aria-busy')).toBe('false')
  })

  it('sends nothing on a second press while the first is on its way', async () => {
    render(<LeaveButton kind="community" name="pics" />)
    await act(async () => fireEvent.click(submit('Leave')))
    expect(submit('Leave').getAttribute('aria-disabled')).toBe('true')
    await act(async () => fireEvent.click(submit('Leave')))
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(setSubscription).toHaveBeenCalledOnce()
  })

  it('shows the reason when Reddit refuses and keeps the button', async () => {
    render(<LeaveButton kind="community" name="pics" />)
    await act(async () => fireEvent.click(submit('Leave')))
    await act(async () =>
      resolve({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Reddit is rate-limiting us. Try again in 5s.' },
      }),
    )
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: 'Reddit is rate-limiting us. Try again in 5s.',
    })
    expect(screen.getByRole('button', { name: 'Joined r/pics' })).toBeTruthy()
  })

  it('moves focus to the next row once the row is on its way out, not to the page', async () => {
    render(
      <section aria-label="Communities">
        <ul>
          <li>
            <Link href="/r/a">r/a</Link>
          </li>
          <li>
            <Link href="/r/pics">r/pics</Link>
            <LeaveButton kind="community" name="pics" />
          </li>
          <li>
            <Link href="/r/c">r/c</Link>
          </li>
        </ul>
      </section>,
    )
    await act(async () => fireEvent.click(submit('Leave')))
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(document.activeElement?.getAttribute('href')).toBe('/r/c')
  })

  it('moves focus to the previous row when the last row is left, and to the list when it is the only one', async () => {
    const { unmount } = render(
      <section aria-label="Communities">
        <ul>
          <li>
            <Link href="/r/a">r/a</Link>
          </li>
          <li>
            <Link href="/r/pics">r/pics</Link>
            <LeaveButton kind="community" name="pics" />
          </li>
        </ul>
      </section>,
    )
    await act(async () => fireEvent.click(submit('Leave')))
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(document.activeElement?.getAttribute('href')).toBe('/r/a')
    unmount()

    render(
      <section aria-label="Communities">
        <ul>
          <li>
            <Link href="/r/pics">r/pics</Link>
            <LeaveButton kind="community" name="pics" />
          </li>
        </ul>
      </section>,
    )
    await act(async () => fireEvent.click(submit('Leave')))
    await act(async () => resolve({ ok: true, data: { subscribed: false } }))
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Communities')
  })
})
