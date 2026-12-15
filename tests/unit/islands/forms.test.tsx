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
  layout: deferred<ActionResult<{ layout: 'full-bleed' | 'grouped' | 'compact' }>>(),
}
type Action<T> = (formData: FormData) => Promise<ActionResult<T>>
const vote = vi.fn<Action<{ likes: number }>>(() => pending.vote.promise)
const setSaved = vi.fn<Action<{ saved: boolean }>>(() => pending.save.promise)
const setBlurNsfw = vi.fn<Action<{ blur: boolean }>>(() => pending.blur.promise)
const setLayout = vi.fn<Action<{ layout: 'full-bleed' | 'grouped' | 'compact' }>>(
  () => pending.layout.promise,
)
vi.mock('@/app/actions/things', () => ({ vote, setSaved }))
const toast = vi.fn()
vi.mock('@/lib/toasts', () => ({ toast }))
vi.mock('@/app/actions/settings', () => ({ setBlurNsfw, setLayout, setTheme: vi.fn() }))

const { VoteButtons, applyVote } = await import('@/components/islands/vote-buttons')
const { SaveButton } = await import('@/components/islands/save-button')
const { SettingSwitch } = await import('@/components/islands/setting-switch')
const { LayoutPicker } = await import('@/components/islands/layout-picker')

beforeEach(() => {
  pending.vote = deferred()
  pending.save = deferred()
  pending.blur = deferred()
  pending.layout = deferred()
  document.documentElement.dataset.layout = 'full-bleed'
  setLayout.mockClear()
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

describe('VoteButtons', () => {
  const renderVote = (hideScore = false) =>
    render(<VoteButtons fullname="t3_abc" hideScore={hideScore} likes={0} noun="post" score={10} />)
  const up = () => screen.getByRole('button', { name: /^Upvote/ })
  const down = () => screen.getByRole('button', { name: /^Downvote/ })

  it('shows the vote at once and keeps it when Reddit agrees', async () => {
    renderVote()
    await act(async () => fireEvent.click(up()))
    expect(up().getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('11')).toBeTruthy()
    const sent = vote.mock.calls[0]![0]
    expect(Object.fromEntries(sent)).toEqual({ id: 't3_abc', current: '0', target: '1' })

    await act(async () => pending.vote.resolve({ ok: true, data: { likes: 1 } }))
    expect(up().getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('11')).toBeTruthy()
    expect(toast).not.toHaveBeenCalled()
  })

  it('rolls back and explains when Reddit refuses', async () => {
    renderVote()
    await act(async () => fireEvent.click(down()))
    expect(screen.getByText('9')).toBeTruthy()
    await act(async () => pending.vote.resolve(failure))
    expect(down().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('10')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'This thread is locked.' })
  })

  it('hides the score when Reddit does', () => {
    renderVote(true)
    expect(screen.getByText('•')).toBeTruthy()
    expect(up().getAttribute('aria-label')).toBe('Upvote post, score hidden')
  })
})

describe('SaveButton', () => {
  it('toggles at once and confirms', async () => {
    render(<SaveButton fullname="t3_abc" saved={false} />)
    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(screen.getByRole('button').textContent).toContain('Saved')
    expect(Object.fromEntries(setSaved.mock.calls[0]![0])).toEqual({ id: 't3_abc', saved: 'true' })
    await act(async () => pending.save.resolve({ ok: true, data: { saved: true } }))
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Saved' })
  })

  it('confirms an unsave', async () => {
    render(<SaveButton fullname="t3_abc" saved />)
    await act(async () => fireEvent.click(screen.getByRole('button')))
    await act(async () => pending.save.resolve({ ok: true, data: { saved: false } }))
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Removed from saved' })
  })

  it('rolls back on failure', async () => {
    render(<SaveButton fullname="t3_abc" saved />)
    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(screen.getByRole('button').textContent).toContain('Save')
    await act(async () => pending.save.resolve(failure))
    expect(screen.getByRole('button').textContent).toContain('Saved')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'This thread is locked.' })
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

describe('LayoutPicker', () => {
  const option = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })

  it('offers the three layouts and marks the current one', () => {
    render(<LayoutPicker layout="full-bleed" />)
    expect(option('Full bleed').getAttribute('aria-pressed')).toBe('true')
    expect(option('Grouped').getAttribute('aria-pressed')).toBe('false')
    expect(option('Compact').getAttribute('aria-pressed')).toBe('false')
  })

  it('posts the choice as a plain form without JavaScript', () => {
    const { container } = render(<LayoutPicker layout="full-bleed" />)
    const button = option('Compact')
    expect(button.getAttribute('type')).toBe('submit')
    expect(button.getAttribute('name')).toBe('layout')
    expect(button.getAttribute('value')).toBe('compact')
    expect(container.querySelector('form')).not.toBeNull()
  })

  it('switches the page at once, before the server confirms', async () => {
    render(<LayoutPicker layout="full-bleed" />)
    await act(async () => fireEvent.click(option('Compact')))
    expect(option('Compact').getAttribute('aria-pressed')).toBe('true')
    expect(document.documentElement.dataset.layout).toBe('compact')
    expect(Object.fromEntries(setLayout.mock.calls[0]![0])).toEqual({ layout: 'compact' })
    await act(async () => pending.layout.resolve({ ok: true, data: { layout: 'compact' } }))
    expect(option('Compact').getAttribute('aria-pressed')).toBe('true')
    expect(toast).not.toHaveBeenCalled()
  })

  it('puts the old layout back when saving fails', async () => {
    render(<LayoutPicker layout="grouped" />)
    document.documentElement.dataset.layout = 'grouped'
    await act(async () => fireEvent.click(option('Compact')))
    await act(async () => pending.layout.resolve(failure))
    expect(option('Grouped').getAttribute('aria-pressed')).toBe('true')
    expect(document.documentElement.dataset.layout).toBe('grouped')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'This thread is locked.' })
  })
})
