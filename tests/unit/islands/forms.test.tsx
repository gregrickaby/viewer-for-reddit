// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
}
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

const pending = {
  vote: deferred<ActionResult<{ likes: number }>>(),
  save: deferred<ActionResult<{ saved: boolean }>>(),
  blur: deferred<ActionResult<{ blur: boolean }>>(),
}
type Action<T> = (formData: FormData) => Promise<ActionResult<T>>
const vote = vi.fn<Action<{ likes: number }>>(() => pending.vote.promise)
const setSaved = vi.fn<Action<{ saved: boolean }>>(() => pending.save.promise)
const setBlurNsfw = vi.fn<Action<{ blur: boolean }>>(() => pending.blur.promise)
vi.mock('@/app/actions/things', () => ({ vote, setSaved }))
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
vi.mock('@/app/actions/settings', () => ({ setBlurNsfw, setTheme: vi.fn() }))

const { applyVote } = await import('@/components/islands/hooks/use-vote')
const { SettingSwitch } = await import('@/components/islands/setting-switch')

beforeEach(() => {
  pending.vote = deferred()
  pending.save = deferred()
  pending.blur = deferred()
  vote.mockClear()
  setSaved.mockClear()
  setBlurNsfw.mockClear()
  toast.mockClear()
})
afterEach(cleanup)

const failure = {
  ok: false as const,
  error: { code: 'REDDIT' as const, message: 'This thread is locked.' },
}

describe('applyVote', () => {
  it('sets, switches, and clears votes, moving the score by the difference', () => {
    expect(applyVote({ likes: 0, score: 10 }, 1)).toEqual({ likes: 1, score: 11 })
    expect(applyVote({ likes: 1, score: 11 }, -1)).toEqual({ likes: -1, score: 9 })
    expect(applyVote({ likes: -1, score: 9 }, -1)).toEqual({ likes: 0, score: 10 })
  })
})

describe('SettingSwitch', () => {
  it('flips at once and confirms', async () => {
    render(<SettingSwitch checked label="Blur NSFW media" />)
    const toggle = screen.getByRole('switch')
    await act(async () => fireEvent.click(toggle))
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(Object.fromEntries(setBlurNsfw.mock.calls[0]![0])).toEqual({ blur: 'off' })
    await act(async () => pending.blur.resolve({ ok: true, data: { blur: false } }))
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(toast).not.toHaveBeenCalled()
  })

  it('rolls back on failure', async () => {
    render(<SettingSwitch checked={false} label="Blur NSFW media" />)
    await act(async () => fireEvent.click(screen.getByRole('switch')))
    await act(async () => pending.blur.resolve(failure))
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'This thread is locked.' })
  })
})
