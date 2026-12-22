// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { placeTooltip, Tooltip } from '@/components/design/ui/tooltip'

const OPEN_DELAY = 750

let shown: HTMLElement[] = []

beforeEach(() => {
  vi.useFakeTimers()
  shown = []
  vi.stubGlobal('CSS', { supports: () => true, escape: (value: string) => value })
  HTMLElement.prototype.showPopover = function showPopover(this: HTMLElement) {
    shown.push(this)
    this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open' }))
  }
  HTMLElement.prototype.hidePopover = function hidePopover(this: HTMLElement) {
    shown = shown.filter((element) => element !== this)
    this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed' }))
  }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Reflect.deleteProperty(HTMLElement.prototype, 'showPopover')
  Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover')
})

function tip() {
  return document.querySelector<HTMLElement>('[data-tooltip]')!
}

function isOpen(element: HTMLElement = tip()) {
  return shown.includes(element)
}

function mouse(target: Element, type: 'pointerenter' | 'pointerleave') {
  const event = new Event(type, { bubbles: false })
  Object.defineProperty(event, 'pointerType', { value: 'mouse' })
  act(() => {
    target.dispatchEvent(event)
  })
}

function pointer(target: Element, type: string, pointerType: string) {
  const event = new Event(type, { bubbles: type !== 'pointerenter' && type !== 'pointerleave' })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  act(() => {
    target.dispatchEvent(event)
  })
}

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function keyboardFocus(element: HTMLElement) {
  vi.spyOn(element, 'matches').mockImplementation((selector) => selector === ':focus-visible')
  act(() => {
    element.focus()
  })
}

describe('tooltip markup', () => {
  it('renders the child as it is, then the tooltip text in a popover span after it', () => {
    const html = renderToString(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    expect(html).toMatch(/^<button type="button">Share<\/button><span /)
    expect(html).toMatch(/<span [^>]*popover="manual"/)
    expect(html).toContain('Copy a link to this post')
  })

  it('leaves the role, name and text of the child alone', () => {
    const { container } = render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    expect(container.children).toHaveLength(2)
    expect(container.firstElementChild?.tagName).toBe('BUTTON')
    expect(container.firstElementChild?.textContent).toBe('Share')
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy()
    expect(tip().tagName).toBe('SPAN')
    expect(tip().textContent).toBe('Copy a link to this post')
    expect(isOpen()).toBe(false)
  })

  it('uses a hint popover where the browser has one, and a manual one where it does not', () => {
    const { unmount } = render(
      <Tooltip text="Copy a link">
        <button type="button">Share</button>
      </Tooltip>,
    )
    // happy-dom keeps unknown values of the popover property as written.
    expect(['hint', 'manual']).toContain(tip().getAttribute('popover'))
    unmount()
    Object.defineProperty(HTMLElement.prototype, 'popover', {
      configurable: true,
      get: () => '',
      set: () => {},
    })
    render(
      <Tooltip text="Copy a link">
        <button type="button">Share</button>
      </Tooltip>,
    )
    expect(tip().getAttribute('popover')).toBe('manual')
    Reflect.deleteProperty(HTMLElement.prototype, 'popover')
  })
})

describe('tooltip opening and closing', () => {
  function setup() {
    render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    return screen.getByRole('button', { name: 'Share' })
  }

  it('opens after 750ms of mouse hover, and not before', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY - 1)
    expect(isOpen()).toBe(false)
    wait(1)
    expect(isOpen()).toBe(true)
  })

  it('does not open if the pointer leaves first', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(400)
    mouse(button, 'pointerleave')
    wait(2000)
    expect(isOpen()).toBe(false)
  })

  it('never opens for touch or a pen', () => {
    const button = setup()
    pointer(button, 'pointerenter', 'touch')
    pointer(button, 'pointerdown', 'touch')
    pointer(button, 'pointerenter', 'pen')
    wait(5000)
    expect(isOpen()).toBe(false)
    vi.spyOn(button, 'matches').mockReturnValue(false)
    act(() => {
      button.focus()
    })
    expect(isOpen()).toBe(false)
  })

  it('opens at once on keyboard focus, and not on a focus that :focus-visible rejects', () => {
    const button = setup()
    vi.spyOn(button, 'matches').mockReturnValue(false)
    act(() => {
      button.focus()
    })
    expect(isOpen()).toBe(false)
    act(() => {
      button.blur()
    })
    vi.restoreAllMocks()
    keyboardFocus(button)
    expect(isOpen()).toBe(true)
  })

  it('opens at once on focus where :focus-visible cannot be asked', () => {
    const button = setup()
    vi.spyOn(button, 'matches').mockImplementation(() => {
      throw new SyntaxError('unsupported selector')
    })
    act(() => {
      button.focus()
    })
    expect(isOpen()).toBe(true)
  })

  it('closes on blur', () => {
    const button = setup()
    keyboardFocus(button)
    act(() => {
      button.blur()
    })
    expect(isOpen()).toBe(false)
  })

  it('closes shortly after the pointer leaves the button', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    mouse(button, 'pointerleave')
    expect(isOpen()).toBe(true)
    wait(500)
    expect(isOpen()).toBe(false)
  })

  it('stays open while the pointer crosses onto the tooltip, and closes when it leaves it', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    mouse(button, 'pointerleave')
    wait(40)
    mouse(tip(), 'pointerenter')
    wait(2000)
    expect(isOpen()).toBe(true)
    mouse(tip(), 'pointerleave')
    wait(500)
    expect(isOpen()).toBe(false)
  })

  it('stays open when the pointer comes back to the button before the close delay ends', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    mouse(button, 'pointerleave')
    wait(40)
    mouse(button, 'pointerenter')
    wait(2000)
    expect(isOpen()).toBe(true)
  })

  it('closes on Escape without letting the key reach the dialog or sheet around it', () => {
    const onKeyDown = vi.fn()
    const { container } = render(
      <div>
        <Tooltip text="Copy a link to this post">
          <button type="button">Share</button>
        </Tooltip>
      </div>,
    )
    container.addEventListener('keydown', onKeyDown)
    keyboardFocus(screen.getByRole('button', { name: 'Share' }))
    expect(isOpen()).toBe(true)
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.activeElement!.dispatchEvent(event)
    })
    expect(isOpen()).toBe(false)
    expect(event.defaultPrevented).toBe(true)
    expect(onKeyDown).not.toHaveBeenCalled()
  })

  it('leaves Escape alone when no tooltip is open, and when another key is pressed', () => {
    const button = setup()
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      button.dispatchEvent(escape)
    })
    expect(escape.defaultPrevented).toBe(false)
    keyboardFocus(button)
    const other = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    act(() => {
      button.dispatchEvent(other)
    })
    expect(other.defaultPrevented).toBe(false)
    expect(isOpen()).toBe(true)
  })

  it('closes when the browser closes it, and then opens again on the next hover', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    act(() => {
      tip().hidePopover()
    })
    expect(isOpen()).toBe(false)
    mouse(button, 'pointerleave')
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    expect(isOpen()).toBe(true)
  })

  it('closes when the button is pressed, and stays shut until the pointer comes back', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    pointer(button, 'pointerdown', 'mouse')
    expect(isOpen()).toBe(false)
    wait(OPEN_DELAY * 2)
    expect(isOpen()).toBe(false)
    mouse(button, 'pointerleave')
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    expect(isOpen()).toBe(true)
  })

  it('closes when a key activates the button, and does not open again on a click while shut', () => {
    const button = setup()
    keyboardFocus(button)
    fireEvent.click(button)
    expect(isOpen()).toBe(false)
  })

  it('does not open from a press that began before the pointer left', () => {
    const button = setup()
    mouse(button, 'pointerenter')
    pointer(button, 'pointerdown', 'mouse')
    wait(OPEN_DELAY * 2)
    expect(isOpen()).toBe(false)
  })

  it('clears its timers and listeners when it unmounts', () => {
    const { unmount } = render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    const button = screen.getByRole('button', { name: 'Share' })
    mouse(button, 'pointerenter')
    wait(OPEN_DELAY)
    mouse(button, 'pointerleave')
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(shown).toHaveLength(0)
    document.dispatchEvent(escape)
    expect(escape.defaultPrevented).toBe(false)
  })

  it('removes the listeners it added to the page when it closes', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const button = setup()
    keyboardFocus(button)
    act(() => {
      button.blur()
    })
    const added = add.mock.calls.map(([type]) => type).sort()
    const removed = remove.mock.calls.map(([type]) => type).sort()
    expect(added.length).toBeGreaterThan(0)
    expect(removed).toEqual(added)
  })
})

describe('tooltip for screen readers', () => {
  it('has the tooltip role and describes the button with it, while closed', () => {
    render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    expect(isOpen()).toBe(false)
    const button = screen.getByRole('button', { name: 'Share' })
    expect(tip().getAttribute('role')).toBe('tooltip')
    expect(button.getAttribute('aria-describedby')).toBe(tip().id)
    expect(tip().id).not.toBe('')
  })

  it('takes its description back on unmount', () => {
    const { unmount } = render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    const button = screen.getByRole('button', { name: 'Share' })
    unmount()
    expect(button.hasAttribute('aria-describedby')).toBe(false)
  })

  it('gives every tooltip its own id', () => {
    render(
      <>
        <Tooltip text="One tip">
          <button type="button">One</button>
        </Tooltip>
        <Tooltip text="Two tip">
          <button type="button">Two</button>
        </Tooltip>
      </>,
    )
    const [first, second] = document.querySelectorAll<HTMLElement>('[data-tooltip]')
    expect(first!.id).not.toBe(second!.id)
  })
})

describe('tooltip placement in a browser with anchor positioning', () => {
  it('names its anchor, and puts the name back on unmount', () => {
    const { unmount } = render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    const button = screen.getByRole('button', { name: 'Share' })
    expect(tip().getAttribute('data-place')).toBe('anchor')
    expect(button.style.getPropertyValue('anchor-name')).toMatch(/^--tooltip-/)
    expect(tip().style.getPropertyValue('--tooltip-anchor')).toBe(
      button.style.getPropertyValue('anchor-name'),
    )
    unmount()
    expect(button.style.getPropertyValue('anchor-name')).toBe('')
  })
})

describe('tooltip arrow in a browser with anchor positioning', () => {
  it('measures where the arrow goes along both axes, and again when the page moves', () => {
    render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    const button = screen.getByRole('button', { name: 'Share' })
    const box = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
    let anchor = box(100, 20, 40, 20)
    vi.spyOn(button, 'getBoundingClientRect').mockImplementation(() => anchor)
    vi.spyOn(tip(), 'getBoundingClientRect').mockReturnValue(box(70, 48, 100, 32))
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 0
    })
    keyboardFocus(button)
    expect(tip().style.top).toBe('')
    expect(tip().style.getPropertyValue('--arrow-x')).toBe('46px')
    expect(tip().getAttribute('data-side')).toBe('bottom')
    anchor = box(120, 20, 40, 20)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(tip().style.getPropertyValue('--arrow-x')).toBe('66px')
    act(() => {
      button.blur()
    })
    anchor = box(80, 20, 40, 20)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(tip().style.getPropertyValue('--arrow-x')).toBe('66px')
  })
})

describe('tooltip placement measured by script', () => {
  const rect = (x: number, y: number, width: number, height: number) =>
    ({
      x,
      y,
      left: x,
      top: y,
      width,
      height,
      right: x + width,
      bottom: y + height,
      toJSON: () => ({}),
    }) as DOMRect

  function measured(anchor: DOMRect, size = { width: 120, height: 32 }) {
    vi.stubGlobal('CSS', { supports: () => false, escape: (value: string) => value })
    vi.stubGlobal('innerWidth', 400)
    vi.stubGlobal('innerHeight', 300)
    render(
      <Tooltip text="Copy a link to this post">
        <button type="button">Share</button>
      </Tooltip>,
    )
    const button = screen.getByRole('button', { name: 'Share' })
    vi.spyOn(button, 'getBoundingClientRect').mockImplementation(() => anchor)
    vi.spyOn(tip(), 'getBoundingClientRect').mockImplementation(() =>
      rect(0, 0, size.width, size.height),
    )
    return button
  }

  it('is chosen where the browser cannot anchor, and sets nothing on the button', () => {
    const button = measured(rect(100, 100, 40, 20))
    expect(tip().getAttribute('data-place')).toBe('measured')
    expect(button.style.getPropertyValue('anchor-name')).toBe('')
  })

  it('places the tooltip 8px under the button, centered, with the arrow on the button', () => {
    const button = measured(rect(100, 100, 40, 20))
    keyboardFocus(button)
    expect(tip().style.top).toBe('128px')
    expect(tip().style.left).toBe('60px')
    expect(tip().getAttribute('data-side')).toBe('bottom')
    expect(tip().style.getPropertyValue('--arrow-x')).toBe('56px')
  })

  it('follows scrolling and resizing while it is open, and stops when it closes', () => {
    let anchor = rect(100, 100, 40, 20)
    const button = measured(anchor)
    vi.spyOn(button, 'getBoundingClientRect').mockImplementation(() => anchor)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 0
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    keyboardFocus(button)
    anchor = rect(100, 60, 40, 20)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(tip().style.top).toBe('88px')
    anchor = rect(100, 40, 40, 20)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(tip().style.top).toBe('68px')
    act(() => {
      button.blur()
    })
    anchor = rect(100, 10, 40, 20)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(tip().style.top).toBe('68px')
  })

  it('does not place a tooltip that has closed before the frame came', () => {
    const button = measured(rect(100, 100, 40, 20))
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    )
    vi.stubGlobal('cancelAnimationFrame', () => {})
    keyboardFocus(button)
    const before = tip().style.top
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('scroll'))
    })
    expect(frames).toHaveLength(1)
    act(() => {
      button.blur()
    })
    frames.forEach((frame) => frame(0))
    expect(tip().style.top).toBe(before)
  })
})

describe('placeTooltip', () => {
  const viewport = { width: 400, height: 300 }
  const size = { width: 100, height: 32 }
  const anchor = (left: number, top: number, width = 40, height = 20) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  })

  it('puts it below the button by default, 8px away', () => {
    const place = placeTooltip({ anchor: anchor(100, 50), size, viewport })
    expect(place.side).toBe('bottom')
    expect(place.top).toBe(78)
    expect(place.left).toBe(70)
    expect(place.arrow).toBe(46)
  })

  it('flips above when there is no room below', () => {
    const place = placeTooltip({ anchor: anchor(100, 270), size, viewport })
    expect(place.side).toBe('top')
    expect(place.top).toBe(270 - 8 - 32)
  })

  it('keeps the first choice when neither side has room', () => {
    const place = placeTooltip({
      anchor: anchor(100, 10, 40, 280),
      size,
      viewport,
    })
    expect(place.side).toBe('bottom')
  })

  it('shifts along the edge and keeps the arrow on the button', () => {
    const left = placeTooltip({ anchor: anchor(0, 50), size, viewport })
    expect(left.left).toBe(8)
    expect(left.arrow).toBe(8)
    const right = placeTooltip({ anchor: anchor(360, 50), size, viewport })
    expect(right.left).toBe(400 - 8 - 100)
    expect(right.arrow).toBe(360 + 20 - right.left - 4)
  })

  it('clamps the arrow to the box when the button is wider than the tooltip', () => {
    const place = placeTooltip({
      anchor: anchor(0, 50, 400, 20),
      size,
      viewport,
    })
    expect(place.arrow).toBeGreaterThanOrEqual(4)
    expect(place.arrow).toBeLessThanOrEqual(100 - 12)
  })

  it('stays inside a screen narrower than the tooltip', () => {
    const place = placeTooltip({
      anchor: anchor(100, 50),
      size: { width: 500, height: 32 },
      viewport: { width: 320, height: 300 },
    })
    expect(place.left).toBe(8)
  })
})

describe('a tooltip that only repeats the name', () => {
  it('is not read a second time as the description', () => {
    render(
      <Tooltip text="Collapse navigation">
        <button aria-label="Collapse navigation" type="button" />
      </Tooltip>,
    )
    expect(screen.getByRole('button').getAttribute('aria-describedby')).toBeNull()
  })
})
