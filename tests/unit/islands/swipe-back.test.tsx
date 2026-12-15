// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SwipeBack } from '@/components/islands/swipe-back'

/** A stand-in for `window.navigation` with `previous` before the current entry. */
function stubNavigation(previous: { sameDocument: boolean } | null = { sameDocument: true }) {
  const entries = previous ? [previous, { sameDocument: true }] : [{ sameDocument: true }]
  vi.stubGlobal('navigation', {
    entries: () => entries,
    currentEntry: { index: entries.length - 1 },
  })
}

let now = 0
let back: ReturnType<typeof vi.spyOn>

function touch(type: string, target: EventTarget, x: number, y: number) {
  const point = { clientX: x, clientY: y }
  const event = Object.assign(new Event(type, { bubbles: true }), {
    touches: type === 'touchend' ? [] : [point],
    changedTouches: [point],
  })
  target.dispatchEvent(event)
}

/** Drags one finger from `from` to `to` over `ms`, in a few moves, then lifts it. */
function swipe(target: EventTarget, from: [number, number], to: [number, number], ms = 200) {
  touch('touchstart', target, ...from)
  for (let step = 1; step <= 4; step++) {
    now += ms / 4
    const x = from[0] + ((to[0] - from[0]) * step) / 4
    const y = from[1] + ((to[1] - from[1]) * step) / 4
    touch('touchmove', target, x, y)
  }
  touch('touchend', target, ...to)
}

function page(html = '<p id="text">A post</p>') {
  const { container } = render(<SwipeBack />)
  container.insertAdjacentHTML('beforeend', `<main>${html}</main>`)
  return container
}

const indicator = (container: HTMLElement) => container.querySelector('[aria-hidden="true"]')!

beforeEach(() => {
  now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 })
  stubNavigation()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('SwipeBack', () => {
  it('goes back after a long swipe right from the middle of the page', () => {
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [290, 310])
    expect(back).toHaveBeenCalledOnce()
  })

  it('goes back after a short, fast flick', () => {
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [205, 300], 60)
    expect(back).toHaveBeenCalledOnce()
  })

  it('stays put after a short, slow drag', () => {
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [205, 300], 600)
    expect(back).not.toHaveBeenCalled()
  })

  it('stays put when the swipe goes left', () => {
    const container = page()
    swipe(container.querySelector('#text')!, [290, 300], [100, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('stays put when the finger moves mostly up or down', () => {
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [260, 520])
    expect(back).not.toHaveBeenCalled()
  })

  it('leaves the left edge to Safari', () => {
    const container = page()
    swipe(container.querySelector('#text')!, [10, 300], [250, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('leaves sideways scrollers alone', () => {
    const container = page('<div id="strip" style="overflow-x: auto"><img id="slide"></div>')
    const strip = container.querySelector<HTMLElement>('#strip')!
    Object.defineProperty(strip, 'scrollWidth', { configurable: true, value: 1200 })
    Object.defineProperty(strip, 'clientWidth', { configurable: true, value: 400 })
    swipe(container.querySelector('#slide')!, [150, 300], [290, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('works over a scroller with nothing to scroll', () => {
    const container = page('<div id="strip" style="overflow-x: auto"><img id="slide"></div>')
    swipe(container.querySelector('#slide')!, [150, 300], [290, 300])
    expect(back).toHaveBeenCalledOnce()
  })

  it.each([
    ['a text field', '<input id="target">'],
    ['a video', '<video id="target"></video>'],
    ['an open dialog', '<dialog open><p id="target">Image</p></dialog>'],
  ])('leaves %s alone', (_, html) => {
    const container = page(html)
    swipe(container.querySelector('#target')!, [150, 300], [290, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('stays put with a second finger down', () => {
    const container = page()
    const target = container.querySelector('#text')!
    const start = Object.assign(new Event('touchstart', { bubbles: true }), {
      touches: [
        { clientX: 150, clientY: 300 },
        { clientX: 200, clientY: 400 },
      ],
      changedTouches: [],
    })
    target.dispatchEvent(start)
    for (const x of [190, 230, 270, 290]) touch('touchmove', target, x, 300)
    touch('touchend', target, 290, 300)
    expect(back).not.toHaveBeenCalled()
  })

  it('stays put when the touch is cancelled', () => {
    const container = page()
    const target = container.querySelector('#text')!
    touch('touchstart', target, 150, 300)
    for (const x of [190, 230, 270, 290]) touch('touchmove', target, x, 300)
    touch('touchcancel', target, 290, 300)
    touch('touchend', target, 290, 300)
    expect(back).not.toHaveBeenCalled()
    expect(indicator(container).getAttribute('style')).toContain('--swipe: 0')
  })

  it('stays put when the previous entry is another site or a full page load', () => {
    stubNavigation({ sameDocument: false })
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [290, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('stays put on the first page of the visit', () => {
    stubNavigation(null)
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [290, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('does nothing without the Navigation API', () => {
    vi.stubGlobal('navigation', undefined)
    const container = page()
    swipe(container.querySelector('#text')!, [150, 300], [290, 300])
    expect(back).not.toHaveBeenCalled()
  })

  it('shows the arrow as the finger moves and marks when letting go goes back', () => {
    const container = page()
    const target = container.querySelector('#text')!
    const arrow = indicator(container)
    touch('touchstart', target, 150, 300)
    touch('touchmove', target, 180, 300)
    expect(arrow.getAttribute('style')).toMatch(/--swipe: 0\.\d+/)
    expect(arrow.hasAttribute('data-ready')).toBe(false)
    now += 400
    touch('touchmove', target, 260, 300)
    expect(arrow.hasAttribute('data-ready')).toBe(true)
    touch('touchend', target, 260, 300)
    expect(arrow.getAttribute('style')).toContain('--swipe: 0')
    expect(arrow.hasAttribute('data-ready')).toBe(false)
  })

  it('stops listening when it unmounts', () => {
    const container = page()
    const target = container.querySelector('#text')!
    cleanup()
    document.body.append(target)
    swipe(target, [150, 300], [290, 300])
    expect(back).not.toHaveBeenCalled()
  })
})
