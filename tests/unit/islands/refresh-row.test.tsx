// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as toasts from '@/lib/browser/toasts'

const loadPulled = vi.fn()
vi.mock('@/app/actions/pull', () => ({ loadPulled }))
vi.mock('next/offline', () => ({ useOffline: () => false }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  unstable_rethrow: () => {},
}))

const { PullToRefresh } = await import('@/components/islands/pull-to-refresh')
const { Pulled } = await import('@/components/islands/pulled')
const { useMarkPostOpen } = await import('@/components/islands/post-open')
const { RefreshRow } = await import('@/components/islands/refresh-row')

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  )
  window.scrollTo = vi.fn()
  loadPulled.mockReset()
  scrolled(0)
})
afterEach(cleanup)

const thread = { type: 'thread', id: 'abc', focus: null, search: {} } as const

function page(section: boolean) {
  return (
    <>
      <RefreshRow menuId="account" />
      <PullToRefresh />
      <main>
        {section ? (
          <Pulled request={thread}>
            <p>First</p>
            <textarea aria-label="Reply" defaultValue="" />
          </Pulled>
        ) : (
          <p>Settings</p>
        )}
      </main>
    </>
  )
}

function scrolled(by: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: by })
}

/** A post open over the page that has no section yet, as while it loads. */
function Post() {
  useMarkPostOpen()
  return null
}

const item = () => screen.queryByRole('button', { name: 'Refresh' })
const press = () => act(async () => void fireEvent.click(item()!))

describe('the Refresh row', () => {
  it('is not in the page the server sends', () => {
    expect(renderToString(<RefreshRow menuId="account" />)).toBe('')
  })

  it('is there only while the page has something to read again', () => {
    const view = render(page(false))
    expect(item()).toBeNull()
    view.rerender(page(true))
    expect(item()).not.toBeNull()
    view.rerender(page(false))
    expect(item()).toBeNull()
  })

  it('reads what a pull reads, and draws it', async () => {
    loadPulled.mockResolvedValue({ ok: true, data: <p>Second</p> })
    render(page(true))
    await press()
    expect(loadPulled).toHaveBeenCalledExactlyOnceWith(thread)
    await vi.waitFor(() => expect(screen.getByText('Second')).toBeTruthy())
    expect(screen.getAllByRole('status').map((el) => el.textContent)).toContain('Updated')
  })

  it('keeps typed text, and says why, as a pull does', async () => {
    const show = vi.spyOn(toasts, 'toast')
    render(page(true))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'half typed' } })
    await press()
    await vi.waitFor(() =>
      expect(show).toHaveBeenCalledWith({
        tone: 'error',
        message: 'Send or clear your comment first.',
      }),
    )
    expect(loadPulled).not.toHaveBeenCalled()
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('keeps the place of a reader down the page when the read is refused', async () => {
    scrolled(900)
    const show = vi.spyOn(toasts, 'toast')
    loadPulled.mockResolvedValue({ ok: false, error: { code: 'X', message: 'Slow down.' } })
    render(page(true))
    await press()
    await vi.waitFor(() =>
      expect(show).toHaveBeenCalledWith({ tone: 'error', message: 'Slow down.' }),
    )
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('takes a reader down the page to the top once there is something new there', async () => {
    scrolled(900)
    let finish!: (value: unknown) => void
    loadPulled.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(page(true))
    await press()
    expect(window.scrollTo).not.toHaveBeenCalled()
    await act(async () => finish({ ok: true, data: <p>Second</p> }))
    await vi.waitFor(() => expect(screen.getByText('Second')).toBeTruthy())
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
  })

  it('is not there under a post that has nothing to read, and is back once it closes', () => {
    const tree = (post: boolean) => (
      <>
        {page(true)}
        {post ? <Post /> : null}
      </>
    )
    const view = render(tree(false))
    view.rerender(tree(true))
    expect(item()).toBeNull()
    view.rerender(tree(false))
    expect(item()).not.toBeNull()
  })
})
