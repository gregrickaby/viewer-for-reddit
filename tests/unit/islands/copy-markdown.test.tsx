// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ markdown: string }>
let resolve: (value: Result) => void = () => {}
const copyMarkdown = vi.fn<(id: string, post: string | null) => Promise<Result>>(
  () => new Promise<Result>((r) => (resolve = r)),
)
vi.mock('@/app/actions/things', () => ({ copyMarkdown }))
const toast = vi.fn()
vi.mock('@/lib/toasts', () => ({ toast }))

const { CopyMarkdown } = await import('@/components/islands/copy-markdown')

class FakeItem {
  constructor(public data: Record<string, Promise<Blob>>) {}
}

let written = ''
const write = vi.fn(async (items: FakeItem[]) => {
  const blob = await items[0]!.data['text/plain']
  written = await blob!.text()
})

beforeEach(() => {
  written = ''
  copyMarkdown.mockReset()
  copyMarkdown.mockImplementation(() => new Promise<Result>((r) => (resolve = r)))
  write.mockClear()
  toast.mockClear()
  vi.stubGlobal('ClipboardItem', FakeItem)
  vi.stubGlobal('navigator', { clipboard: { write } })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const click = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }))
  })
const copied = () => screen.getByRole('button').hasAttribute('data-copied')
const errors = () =>
  toast.mock.calls.filter(([arg]) => arg.tone === 'error').map(([arg]) => arg.message)
const lastError = () => errors().at(-1)

describe('CopyMarkdown', () => {
  it('shows only the icon with a tooltip when iconOnly', () => {
    render(<CopyMarkdown fullname="t3_abc" iconOnly post={null} />)
    expect(screen.getByText('Copy').className).toBe('visually-hidden')
    expect(screen.getByRole('button', { name: 'Copy as Markdown' }).title).toBe('Copy as Markdown')
  })

  it('copies the action markdown and confirms it with a toast', async () => {
    render(<CopyMarkdown fullname="t1_abc" post="xyz" />)
    await click()
    await act(async () => resolve({ ok: true, data: { markdown: '# Hi' } }))
    expect(copyMarkdown).toHaveBeenCalledWith('t1_abc', 'xyz')
    expect(written).toBe('# Hi')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Copied as Markdown' })
    expect(screen.queryByRole('status')).toBeNull()
    expect(copied()).toBe(true)
  })

  it('starts the clipboard write inside the click, before the action settles', async () => {
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(write).toHaveBeenCalledTimes(1)
    expect(toast).not.toHaveBeenCalled()
    await act(async () => resolve({ ok: true, data: { markdown: 'x' } }))
  })

  it('reports a failed result', async () => {
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    await act(async () => resolve({ ok: false, error: { code: 'NOT_FOUND', message: 'Gone' } }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(lastError()).toBe('Gone')
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('reports a rejected action', async () => {
    copyMarkdown.mockRejectedValueOnce(new Error('boom'))
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(lastError()).toBe('Could not copy.')
  })

  it('reports a refused write', async () => {
    write.mockRejectedValueOnce(new Error('denied'))
    copyMarkdown.mockResolvedValueOnce({ ok: true, data: { markdown: 'x' } })
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(lastError()).toBe('Could not copy.')
  })

  it('handles a failed result after the write was already refused', async () => {
    write.mockImplementationOnce(async () => {
      throw new Error('not focused')
    })
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    await act(async () => resolve({ ok: false, error: { code: 'RATE_LIMITED', message: 'Slow' } }))
    expect(lastError()).toBe('Could not copy.')
  })

  it('ignores clicks while a copy is in flight, and copies again afterwards', async () => {
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(screen.getByRole('button')).toHaveProperty('disabled', true)
    await act(async () => resolve({ ok: false, error: { code: 'NOT_FOUND', message: 'Gone' } }))
    expect(screen.getByRole('button')).toHaveProperty('disabled', false)
    await click()
    await act(async () => resolve({ ok: true, data: { markdown: 'x' } }))
    expect(copyMarkdown).toHaveBeenCalledTimes(2)
    expect(errors()).toEqual(['Gone'])
  })

  it('reports a missing clipboard API', async () => {
    vi.stubGlobal('navigator', {})
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(lastError()).toBe('Could not copy.')
    expect(copyMarkdown).not.toHaveBeenCalled()
  })

  it('reports a missing ClipboardItem', async () => {
    vi.stubGlobal('ClipboardItem', undefined)
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(lastError()).toBe('Could not copy.')
  })

  it('clears the copied mark after two seconds and restarts the timer on a new click', async () => {
    vi.useFakeTimers()
    copyMarkdown.mockResolvedValue({ ok: true, data: { markdown: 'x' } })
    render(<CopyMarkdown fullname="t3_abc" post={null} />)
    await click()
    expect(copied()).toBe(true)
    await act(async () => vi.advanceTimersByTime(1500))
    await click()
    await act(async () => vi.advanceTimersByTime(1500))
    expect(copied()).toBe(true)
    await act(async () => vi.advanceTimersByTime(600))
    expect(copied()).toBe(false)
  })

  it('renders no button on the server', () => {
    expect(renderToString(<CopyMarkdown fullname="t3_abc" post={null} />)).toBe('')
  })
})
