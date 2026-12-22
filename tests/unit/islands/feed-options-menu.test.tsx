// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const setFeedView = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => vi.fn())

vi.mock('@/app/actions/settings', () => ({ setFeedView }))
vi.mock('@/lib/browser/toasts', () => ({ toast }))

const { FeedOptionsMenu } = await import('@/components/islands/feed-options-menu')

const hidePopover = vi.fn()
let open = true

const sorts = [
  { label: 'Hot', href: '/user/a?sort=hot', on: false },
  { label: 'New', href: '/user/a', on: true },
  { label: 'Top', href: '/user/a?sort=top', on: false },
]
const ranges = [{ label: 'Today', href: '/user/a?sort=top&t=day', on: true }]

beforeEach(() => {
  open = true
  hidePopover.mockClear()
  setFeedView.mockReset()
  toast.mockClear()
  const original = HTMLElement.prototype.matches
  vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (
    this: HTMLElement,
    selector: string,
  ) {
    return selector === ':popover-open' ? open : original.call(this, selector)
  })
  HTMLElement.prototype.hidePopover = hidePopover
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('FeedOptionsMenu', () => {
  it('lists the sorts as links, with the current one marked, and a form for each view', () => {
    const { container } = render(
      <FeedOptionsMenu id="opts" ranges={null} sorts={sorts} view="card" />,
    )
    const links = [...container.querySelectorAll('[popover] a')]
    expect(links.map((link) => link.textContent)).toEqual(['Hot', 'New', 'Top'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(sorts.map((sort) => sort.href))
    expect(links[1]!.getAttribute('aria-current')).toBe('true')
    expect(container.querySelectorAll('[popover] form')).toHaveLength(2)
    expect(container.querySelector('button[aria-label="Feed options"]')).toBeTruthy()
  })

  it("adds Top's time ranges only when given", () => {
    const without = render(<FeedOptionsMenu id="a" ranges={null} sorts={sorts} view="card" />)
    expect(without.container.textContent).not.toContain('Today')
    cleanup()
    const { container } = render(
      <FeedOptionsMenu id="a" ranges={ranges} sorts={sorts} view="compact" />,
    )
    expect(container.textContent).toContain('Today')
  })

  it('is the View button alone on a list with no sort', () => {
    const { container } = render(
      <FeedOptionsMenu id="a" ranges={null} sorts={null} view="compact" />,
    )
    expect(container.querySelector('button[aria-label="View: Compact"]')).toBeTruthy()
    expect(container.querySelectorAll('[popover] a')).toHaveLength(0)
    expect(container.querySelectorAll('[popover] form')).toHaveLength(2)
  })

  it('closes once the view is saved, and shows a failure as a toast', async () => {
    setFeedView.mockResolvedValueOnce({ ok: true, data: { view: 'compact' } })
    const { container } = render(
      <FeedOptionsMenu id="opts" ranges={null} sorts={sorts} view="card" />,
    )
    await act(async () => {
      fireEvent.submit(container.querySelectorAll('[popover] form')[1]!)
    })
    expect(hidePopover).toHaveBeenCalledOnce()

    hidePopover.mockClear()
    setFeedView.mockResolvedValueOnce({
      ok: false,
      error: { code: 'INVALID', message: 'Pick Card or Compact.' },
    })
    await act(async () => {
      fireEvent.submit(container.querySelectorAll('[popover] form')[1]!)
    })
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Pick Card or Compact.' })
    expect(hidePopover).not.toHaveBeenCalled()
  })
})
