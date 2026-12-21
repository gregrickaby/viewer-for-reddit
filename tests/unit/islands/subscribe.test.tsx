// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ subscribed: boolean }>
let resolve: (value: Result) => void = () => {}
const setSubscription = vi.fn<(formData: FormData) => Promise<Result>>(
  () => new Promise<Result>((r) => (resolve = r)),
)
const toast = vi.fn()
vi.mock('@/lib/toasts', () => ({ toast }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription }))

const { SubscribeButton } = await import('@/components/islands/subscribe-button')

beforeEach(() => {
  setSubscription.mockClear()
  toast.mockClear()
})
afterEach(cleanup)

describe('SubscribeButton', () => {
  it('joins at once and keeps it when Reddit agrees', async () => {
    render(<SubscribeButton kind="community" name="typescript" subscribed={false} />)
    const button = screen.getByRole('button', { name: 'Join r/typescript' })
    await act(async () => fireEvent.click(button))
    expect(screen.getByRole('button').textContent).toBe('Joined')
    expect(Object.fromEntries(setSubscription.mock.calls[0]![0])).toEqual({
      name: 'typescript',
      kind: 'community',
      subscribe: 'true',
    })
    await act(async () => resolve({ ok: true, data: { subscribed: true } }))
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Joined r/typescript' })
  })

  it.each([
    ['community', false, false, 'Join'],
    ['community', true, false, 'Joined'],
    ['community', false, true, 'Join'],
    ['community', true, true, 'Joined'],
    ['user', false, false, 'Follow'],
    ['user', true, true, 'Following'],
  ] as const)(
    'names a %s click for Datadog without the name (subscribed: %s, design: %s)',
    (kind, subscribed, design, expected) => {
      render(
        <SubscribeButton design={design} kind={kind} name="pandafan" subscribed={subscribed} />,
      )
      expect(screen.getByRole('button').getAttribute('data-dd-action-name')).toBe(expected)
    },
  )

  it.each([false, true])('names the button that asks before leaving (design: %s)', (design) => {
    const { container } = render(
      <SubscribeButton confirmLeave design={design} kind="community" name="pics" subscribed />,
    )
    const trigger = container.querySelector('button[popovertarget]')!
    expect(trigger.getAttribute('data-dd-action-name')).toBe('Joined')
  })

  it('names the button by its text alone when the row already names who it is for', () => {
    render(<SubscribeButton design kind="community" name="typescript" plain subscribed={false} />)
    const button = screen.getByRole('button', { name: 'Join' })
    expect(button.getAttribute('aria-label')).toBeNull()
  })

  it('keeps the full name on a design button by default', () => {
    render(<SubscribeButton design kind="community" name="typescript" subscribed={false} />)
    expect(screen.getByRole('button', { name: 'Join r/typescript' })).toBeTruthy()
  })

  it.each([
    ['community', 'pics', true, 'Left r/pics'],
    ['user', 'spez', true, 'Unfollowed u/spez'],
    ['user', 'spez', false, 'Following u/spez'],
  ] as const)('confirms %s %s (now subscribed: %s)', async (kind, name, wasSubscribed, message) => {
    render(<SubscribeButton kind={kind} name={name} subscribed={wasSubscribed} />)
    await act(async () => fireEvent.click(screen.getByRole('button')))
    await act(async () => resolve({ ok: true, data: { subscribed: !wasSubscribed } }))
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message })
  })

  it('rolls back with the reason when Reddit refuses', async () => {
    render(<SubscribeButton kind="user" name="spez" subscribed />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Following u/spez' })))
    expect(screen.getByRole('button').textContent).toBe('Follow')
    await act(async () =>
      resolve({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Reddit is rate-limiting us. Try again in 5s.' },
      }),
    )
    expect(screen.getByRole('button').textContent).toBe('Following')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: 'Reddit is rate-limiting us. Try again in 5s.',
    })
  })

  it('asks before leaving on the manage page', async () => {
    const hidePopover = vi.fn()
    render(<SubscribeButton confirmLeave kind="community" name="pics" subscribed />)
    const confirm = document.querySelector<HTMLElement>('[popover]')!
    Object.assign(confirm, { hidePopover })
    expect(screen.getByText('Leave r/pics?')).toBeTruthy()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Leave' })))
    expect(hidePopover).toHaveBeenCalled()
    expect(Object.fromEntries(setSubscription.mock.calls[0]![0])).toMatchObject({
      subscribe: 'false',
    })
    // Left: the plain Join button replaces the confirm.
    expect(screen.getByRole('button', { name: 'Join r/pics' })).toBeTruthy()
  })

  it('asks before unfollowing a person', () => {
    render(<SubscribeButton confirmLeave kind="user" name="spez" subscribed />)
    expect(screen.getByText('Unfollow u/spez?')).toBeTruthy()
  })
})
