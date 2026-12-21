// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ subreddit: string; member: boolean }>
let resolve: (value: Result) => void = () => {}
const setMembership = vi.fn<(formData: FormData) => Promise<Result>>(
  () => new Promise<Result>((r) => (resolve = r)),
)
const toast = vi.fn()
vi.mock('@/lib/toasts', () => ({ toast }))
vi.mock('@/app/actions/multis', () => ({ setMembership }))

const { FeedMemberButton, FeedMemberCheckbox } =
  await import('@/components/islands/feed-member-toggle')

beforeEach(() => {
  setMembership.mockClear()
  toast.mockClear()
})
afterEach(cleanup)

describe('FeedMemberCheckbox', () => {
  it('ticks at once and keeps it when Reddit agrees', async () => {
    render(<FeedMemberCheckbox label="News" member={false} multi="news" subreddit="pics" />)
    const box = screen.getByRole('checkbox', { name: 'News' })
    expect(box.getAttribute('aria-checked')).toBe('false')
    await act(async () => fireEvent.click(box))
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true')
    expect(Object.fromEntries(setMembership.mock.calls[0]![0])).toEqual({
      multi: 'news',
      subreddit: 'pics',
      member: 'true',
    })
    await act(async () => resolve({ ok: true, data: { subreddit: 'pics', member: true } }))
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Added r/pics to News' })
  })

  it('unticks again, with the reason, when Reddit refuses', async () => {
    render(<FeedMemberCheckbox label="News" member multi="news" subreddit="pics" />)
    await act(async () => fireEvent.click(screen.getByRole('checkbox')))
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
    await act(async () => resolve({ ok: false, error: { code: 'REDDIT', message: 'Nope.' } }))
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Nope.' })
  })
})

describe('FeedMemberButton', () => {
  it('confirms a removal, naming a person', async () => {
    render(
      <FeedMemberButton label="News" member memberLabel="u/spez" multi="news" subreddit="u_spez" />,
    )
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Remove u/spez from News' })),
    )
    expect(screen.getByRole('button').textContent).toBe('Add')
    await act(async () => resolve({ ok: true, data: { subreddit: 'u_spez', member: false } }))
    expect(screen.getByRole('button').textContent).toBe('Add')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Removed u/spez from News' })
  })

  it('rolls back with the reason on failure', async () => {
    render(<FeedMemberButton label="News" member multi="news" subreddit="pics" />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Remove r/pics from News' })),
    )
    await act(async () => resolve({ ok: false, error: { code: 'REDDIT', message: 'Nope.' } }))
    expect(screen.getByRole('button').textContent).toBe('Remove')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Nope.' })
  })
})
