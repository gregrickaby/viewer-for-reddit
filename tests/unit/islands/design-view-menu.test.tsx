// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const setFeedView = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => vi.fn())

vi.mock('@/app/actions/settings', () => ({ setFeedView }))
vi.mock('@/lib/toasts', () => ({ toast }))

const { DesignViewMenu } = await import('@/components/islands/design-view-menu')

const hidePopover = vi.fn()
let open = true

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

async function pick(container: HTMLElement, index: number) {
  await act(async () => {
    fireEvent.submit(container.querySelectorAll('[popover] form')[index]!)
  })
}

describe('DesignViewMenu', () => {
  it('is the View menu, with a form post for each view', () => {
    const { container } = render(<DesignViewMenu current="card" />)
    expect(container.querySelectorAll('[popover] form')).toHaveLength(2)
    expect(container.querySelector('button[aria-label="View: Card"]')).toBeTruthy()
  })

  it('stays open until the action returns, then closes', async () => {
    let finish: (value: unknown) => void = () => {}
    setFeedView.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { container } = render(<DesignViewMenu current="card" />)
    await pick(container, 1)
    expect(setFeedView).toHaveBeenCalledOnce()
    expect(hidePopover).not.toHaveBeenCalled()
    await act(async () => finish({ ok: true, data: { view: 'compact' } }))
    expect(hidePopover).toHaveBeenCalledOnce()
    expect(toast).not.toHaveBeenCalled()
  })

  it('closes when the view picked is the one already in use', async () => {
    setFeedView.mockResolvedValue({ ok: true, data: { view: 'card' } })
    const { container } = render(<DesignViewMenu current="card" />)
    await pick(container, 0)
    expect(hidePopover).toHaveBeenCalledOnce()
  })

  it('shows a failed result as a toast and stays open', async () => {
    setFeedView.mockResolvedValue({
      ok: false,
      error: { code: 'INVALID', message: 'Pick Card or Compact.' },
    })
    const { container } = render(<DesignViewMenu current="card" />)
    await pick(container, 1)
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Pick Card or Compact.' })
    expect(hidePopover).not.toHaveBeenCalled()
  })

  it('shows a rejected action as a toast and stays open', async () => {
    setFeedView.mockRejectedValue(new Error('offline'))
    const { container } = render(<DesignViewMenu current="card" />)
    await pick(container, 1)
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't reach the server. Try again.",
    })
    expect(hidePopover).not.toHaveBeenCalled()
  })

  it('leaves a menu that is already closed alone', async () => {
    open = false
    setFeedView.mockResolvedValue({ ok: true, data: { view: 'compact' } })
    const { container } = render(<DesignViewMenu current="card" />)
    await pick(container, 1)
    expect(hidePopover).not.toHaveBeenCalled()
  })
})
