// @vitest-environment happy-dom

import { Activity, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  dotWindow,
  FETCH_AHEAD,
  Gallery,
  loadsNow,
  pageAtScroll,
  positionText,
  stepTarget,
  type GalleryItem,
} from '@/components/design/media/gallery'

// The link's own prefetch observer would join the gallery's in these tests, so it is a plain anchor here.
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: ComponentProps<'a'>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const WIDTH = 400
const PITCH = WIDTH + 8

function items(count: number, extra: (index: number) => Partial<GalleryItem> = () => ({})) {
  return Array.from({ length: count }, (_, index) => ({
    key: `picture-${index}`,
    href: `/full/${index}.jpg`,
    image: { alt: `Picture ${index + 1}`, height: 3, src: `/p/${index}.jpg`, width: 4 },
    ...extra(index),
  })) as GalleryItem[]
}

describe('dotWindow', () => {
  it.each([2, 5])('shows every dot at full size for %i slides', (count) => {
    for (let page = 0; page < count; page++) {
      expect(dotWindow(count, page)).toEqual({ edges: [], first: 0, last: count - 1 })
    }
  })

  it('shows a window of up to seven dots for 6 or more slides, and shrinks the dots 3 away', () => {
    for (const count of [6, 7, 20]) {
      for (let page = 0; page < count; page++) {
        const visible = 4 + Math.min(page, count - 1 - page, 3)
        const { edges, first, last } = dotWindow(count, page)
        expect(first).toBe(Math.max(0, page - 3))
        expect(last - first + 1).toBe(Math.min(visible, count))
        expect(edges).toEqual([page - 3, page + 3].filter((index) => index >= 0 && index < count))
        expect(last).toBeLessThan(count)
      }
    }
  })

  it('has the widths the pill draws for 20 slides: 4 dots at the ends, 7 in the middle', () => {
    const widths = Array.from({ length: 20 }, (_, page) => {
      const { first, last } = dotWindow(20, page)
      return last - first + 1
    })
    expect(widths.slice(0, 5)).toEqual([4, 5, 6, 7, 7])
    expect(widths.slice(-5)).toEqual([7, 7, 6, 5, 4])
  })
})

describe('pure helpers', () => {
  it('reads the page from how far the strip has scrolled, in either direction', () => {
    expect(pageAtScroll(0, PITCH, 5)).toBe(0)
    expect(pageAtScroll(PITCH * 2 + 20, PITCH, 5)).toBe(2)
    expect(pageAtScroll(-PITCH * 3, PITCH, 5)).toBe(3)
    expect(pageAtScroll(PITCH * 40, PITCH, 5)).toBe(4)
    expect(pageAtScroll(100, 0, 5)).toBe(0)
    expect(pageAtScroll(100, PITCH, 0)).toBe(0)
  })

  it('steps one slide and stops at the ends', () => {
    expect(stepTarget(2, 1, 5)).toBe(3)
    expect(stepTarget(2, -1, 5)).toBe(1)
    expect(stepTarget(0, -1, 5)).toBe(0)
    expect(stepTarget(4, 1, 5)).toBe(4)
  })

  it('draws the first picture always, and the rest only when near and within reach', () => {
    expect(loadsNow(0, 0, false)).toBe(true)
    expect(loadsNow(1, 0, false)).toBe(false)
    expect(loadsNow(1, 0, true)).toBe(true)
    expect(loadsNow(FETCH_AHEAD, 0, true)).toBe(true)
    expect(loadsNow(FETCH_AHEAD + 1, 0, true)).toBe(false)
    expect(loadsNow(FETCH_AHEAD + 1, 1, true)).toBe(true)
    expect(loadsNow(8, 8, true)).toBe(true)
  })

  it('draws the picture it starts on, and its neighbors, not the first picture', () => {
    expect(loadsNow(0, 6, true, 6, 6)).toBe(false)
    expect(loadsNow(6, 6, true, 6, 6)).toBe(true)
    expect(loadsNow(3, 6, true, 6, 6)).toBe(true)
    expect(loadsNow(9, 6, true, 6, 6)).toBe(true)
    expect(loadsNow(10, 6, true, 6, 6)).toBe(false)
    expect(loadsNow(6, 6, false, 6, 6)).toBe(true)
    expect(loadsNow(5, 6, false, 6, 6)).toBe(false)
  })

  it('says the position as the live region does', () => {
    expect(positionText(3, 9)).toBe('Item 4 of 9')
  })
})

describe('server output', () => {
  it('has every slide and a picture for each, the later ones inside noscript', () => {
    const html = renderToString(<Gallery items={items(4)} label="Trail" />)
    expect(html.match(/aria-roledescription="slide"/g)).toHaveLength(4)
    for (let index = 0; index < 4; index++) {
      expect(html).toContain(`href="/full/${index}.jpg"`)
    }
    expect(html).toMatch(/<img [^>]*loading="lazy"[^>]*src="\/p\/0\.jpg"/)
    expect(html.match(/<noscript>/g)).toHaveLength(6)
    expect(html.match(/<img /g)).toHaveLength(8)
    expect(html.match(/<noscript>(?:(?!<\/noscript>).)*loading="lazy"/g)).toHaveLength(6)
    expect(html).not.toContain('inert')
  })

  it('loads the first picture at once and with high priority when asked', () => {
    const html = renderToString(<Gallery items={items(2)} label="Trail" priority />)
    expect(html).toMatch(/<img [^>]*loading="eager"/)
    expect(html).toMatch(/fetchPriority="high"/i)
  })

  it('renders nothing for no items', () => {
    expect(renderToString(<Gallery items={[]} label="Trail" />)).toBe('')
  })
})

type Callback = (entries: { isIntersecting: boolean }[]) => void

let observed: { callback: Callback; disconnect: ReturnType<typeof vi.fn>; options?: unknown }[]
let resizes: { callback: () => void; disconnect: ReturnType<typeof vi.fn> }[]
let reduced: boolean
let stripWidth = WIDTH
const rectOf = Element.prototype.getBoundingClientRect

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'cancelAnimationFrame',
      'clearTimeout',
      'performance',
      'requestAnimationFrame',
      'setTimeout',
    ],
  })
  observed = []
  resizes = []
  reduced = false
  stripWidth = WIDTH
  Element.prototype.getBoundingClientRect = () => ({ width: stripWidth }) as DOMRect
  Object.defineProperty(HTMLImageElement.prototype, 'complete', {
    configurable: true,
    get: () => false,
  })
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn()
      constructor(
        callback: Callback,
        public options?: unknown,
      ) {
        observed.push({ callback, disconnect: this.disconnect, options })
      }
      observe() {}
    },
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      disconnect = vi.fn()
      constructor(callback: () => void) {
        resizes.push({ callback, disconnect: this.disconnect })
      }
      observe() {}
    },
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLImageElement.prototype, 'complete')
  Element.prototype.getBoundingClientRect = rectOf
})

function strip() {
  return screen.getByRole('group', { name: 'Slides' })
}

function arrow(name: 'Next page' | 'Previous page') {
  return screen.getByRole('button', { name })
}

function pagePosition() {
  return document
    .querySelector<HTMLElement>('[aria-hidden="true"][style]')!
    .style.getPropertyValue('--page')
}

function pictures() {
  return [...document.querySelectorAll('img')].filter((img) => img.alt !== '')
}

function slides() {
  return [...document.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]')]
}

async function runFor(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

function nearScreen() {
  act(() => {
    for (const entry of observed) entry.callback([{ isIntersecting: true }])
  })
}

describe('Gallery', () => {
  it('renders nothing for no items', () => {
    const { container } = render(<Gallery items={[]} label="Trail" />)
    expect(container.innerHTML).toBe('')
  })

  it('shows one picture with no arrows, no dots and nothing to scroll to', () => {
    render(<Gallery items={items(1)} label="Trail" />)
    const group = screen.getByRole('group', { name: 'Trail' })
    expect(group.hasAttribute('aria-roledescription')).toBe(false)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(document.querySelector('[aria-hidden="true"][style]')).toBeNull()
    expect(slides()).toHaveLength(1)
    expect(slides()[0]!.hasAttribute('inert')).toBe(false)
    const strip = screen.getAllByRole('group')[1]!
    expect(fireEvent.keyDown(strip, { key: 'ArrowRight' })).toBe(true)
    expect((strip as HTMLElement).scrollLeft).toBe(0)
  })

  it('seeds the start scroll once: more slides later do not pull it back to `initialPage`', () => {
    const view = render(<Gallery fill initialPage={2} items={items(5)} label="Trail" />)
    expect(strip().scrollLeft).toBe(2 * PITCH)

    strip().scrollLeft = 0
    view.rerender(<Gallery fill initialPage={2} items={items(6)} label="Trail" />)
    expect(strip().scrollLeft).toBe(0)
  })

  it('is a labelled carousel of slides numbered N of M, with only the current one reachable', () => {
    render(<Gallery items={items(3)} label="Trail" />)
    expect(screen.getByRole('group', { name: 'Trail' }).getAttribute('aria-roledescription')).toBe(
      'carousel',
    )
    expect(slides().map((slide) => slide.getAttribute('aria-label'))).toEqual([
      '1 of 3',
      '2 of 3',
      '3 of 3',
    ])
    expect(slides().map((slide) => slide.hasAttribute('inert'))).toEqual([false, true, true])
    expect(document.querySelector('[role="status"]')!.textContent).toBe('')
    expect(arrow('Previous page').getAttribute('aria-disabled')).toBe('true')
    expect(arrow('Next page').getAttribute('aria-disabled')).toBe('false')
    expect(document.querySelector('[aria-hidden="true"][style] button')).toBeNull()
  })

  it('draws no picture beyond the first until the gallery is near, then 3 past the current one', () => {
    render(<Gallery items={items(9)} label="Trail" />)
    expect(observed[0]!.options).toEqual({ rootMargin: '800px' })
    expect(pictures()).toHaveLength(1)
    nearScreen()
    expect(observed[0]!.disconnect).toHaveBeenCalled()
    expect(pictures()).toHaveLength(1 + FETCH_AHEAD)
    expect(document.querySelectorAll('img[alt=""]')).toHaveLength(1 + FETCH_AHEAD)
  })

  it('loads three past a slide it moves to, and the slide itself when it jumps', async () => {
    render(<Gallery items={items(9)} label="Trail" />)
    nearScreen()
    fireEvent.click(arrow('Next page'))
    expect(pictures()).toHaveLength(5)
    await runFor(300)
    act(() => {
      strip().scrollLeft = 7 * PITCH
      fireEvent.scroll(strip())
    })
    await runFor(20)
    expect(pictures()).toHaveLength(9)
  })

  it('moves one slide for an arrow, moves the dots at once, and announces after it settles', async () => {
    render(<Gallery items={items(3)} label="Trail" />)
    fireEvent.click(arrow('Next page'))
    expect(pagePosition()).toBe('1')
    expect(arrow('Previous page').getAttribute('aria-disabled')).toBe('false')
    expect(document.querySelector('[role="status"]')!.textContent).toBe('')
    await runFor(300)
    expect(strip().scrollLeft).toBe(PITCH)
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 2 of 3')
    expect(slides().map((slide) => slide.hasAttribute('inert'))).toEqual([true, false, true])
  })

  it('goes two slides for two quick clicks', async () => {
    render(<Gallery items={items(5)} label="Trail" />)
    fireEvent.click(arrow('Next page'))
    await runFor(60)
    fireEvent.click(arrow('Next page'))
    await runFor(400)
    expect(strip().scrollLeft).toBe(2 * PITCH)
    expect(pagePosition()).toBe('2')
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 3 of 5')
  })

  it('stops at both ends and does nothing when a dimmed arrow is clicked', async () => {
    const onOpen = vi.fn()
    render(<Gallery items={items(2)} label="Trail" onOpen={onOpen} />)
    fireEvent.click(arrow('Previous page'))
    await runFor(300)
    expect(strip().scrollLeft).toBe(0)
    fireEvent.click(arrow('Next page'))
    await runFor(300)
    expect(arrow('Next page').getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(arrow('Next page'))
    await runFor(300)
    expect(strip().scrollLeft).toBe(PITCH)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('moves in an instant under reduced motion', () => {
    reduced = true
    render(<Gallery items={items(3)} label="Trail" />)
    fireEvent.click(arrow('Next page'))
    expect(strip().scrollLeft).toBe(PITCH)
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 2 of 3')
  })

  it('follows a swipe, and speaks only once the strip has stopped', async () => {
    render(<Gallery items={items(5)} label="Trail" />)
    act(() => {
      strip().scrollLeft = 2 * PITCH
      fireEvent.scroll(strip())
    })
    await runFor(20)
    expect(pagePosition()).toBe('2')
    expect(arrow('Previous page').getAttribute('aria-disabled')).toBe('false')
    expect(document.querySelector('[role="status"]')!.textContent).toBe('')
    await runFor(150)
    fireEvent(strip(), new Event('scrollend'))
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 3 of 5')
    // Settling on the same page again says nothing new.
    await runFor(150)
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 3 of 5')
  })

  it('keeps the current slide when it is resized', async () => {
    render(<Gallery items={items(5)} label="Trail" />)
    fireEvent.click(arrow('Next page'))
    await runFor(300)
    fireEvent.click(arrow('Next page'))
    await runFor(300)
    stripWidth = 300
    act(() => resizes[0]!.callback())
    expect(strip().scrollLeft).toBe(2 * (300 + 8))
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 3 of 5')
    // A resize that keeps the width does nothing.
    act(() => resizes[0]!.callback())
    expect(strip().scrollLeft).toBe(2 * 308)
  })

  describe('keyboard', () => {
    it('moves one slide with Right and Left, and stops at the ends', async () => {
      render(<Gallery items={items(3)} label="Trail" />)
      fireEvent.keyDown(strip(), { key: 'ArrowLeft' })
      await runFor(300)
      expect(strip().scrollLeft).toBe(0)
      fireEvent.keyDown(strip(), { key: 'ArrowRight' })
      await runFor(300)
      fireEvent.keyDown(strip(), { key: 'ArrowRight' })
      await runFor(300)
      expect(strip().scrollLeft).toBe(2 * PITCH)
      fireEvent.keyDown(strip(), { key: 'ArrowRight' })
      await runFor(300)
      expect(strip().scrollLeft).toBe(2 * PITCH)
      fireEvent.keyDown(strip(), { key: 'ArrowLeft' })
      await runFor(300)
      expect(strip().scrollLeft).toBe(PITCH)
    })

    it('keeps the key from also scrolling the strip, and ignores other keys and modifiers', async () => {
      render(<Gallery items={items(3)} label="Trail" />)
      expect(fireEvent.keyDown(strip(), { key: 'ArrowRight' })).toBe(false)
      await runFor(300)
      expect(fireEvent.keyDown(strip(), { key: 'ArrowDown' })).toBe(true)
      expect(fireEvent.keyDown(strip(), { ctrlKey: true, key: 'ArrowRight' })).toBe(true)
      expect(fireEvent.keyDown(strip(), { key: 'ArrowRight', shiftKey: true })).toBe(true)
      await runFor(300)
      expect(strip().scrollLeft).toBe(PITCH)
    })

    it('goes the other way on a right-to-left page', async () => {
      render(
        <div dir="rtl" style={{ direction: 'rtl' }}>
          <Gallery items={items(3)} label="Trail" />
        </div>,
      )
      strip().style.direction = 'rtl'
      fireEvent.keyDown(strip(), { key: 'ArrowRight' })
      await runFor(300)
      expect(strip().scrollLeft).toBe(0)
      fireEvent.keyDown(strip(), { key: 'ArrowLeft' })
      await runFor(300)
      expect(strip().scrollLeft).toBe(-PITCH)
      expect(pagePosition()).toBe('1')
    })

    it('keeps focus on the strip when the slide that held it goes out of reach', async () => {
      render(<Gallery items={items(3)} label="Trail" />)
      const link = slides()[0]!.querySelector('a')!
      link.focus()
      fireEvent.keyDown(link, { key: 'ArrowRight' })
      await runFor(300)
      expect(document.activeElement).toBe(strip())
    })
  })

  describe('pictures', () => {
    it('opens the full picture link, and hands the click to onOpen with the slide index', () => {
      const onOpen = vi.fn((_index: number, event: { preventDefault: () => void }) =>
        event.preventDefault(),
      )
      render(<Gallery items={items(2)} label="Trail" onOpen={onOpen} />)
      const link = slides()[0]!.querySelector('a')!
      expect(link.getAttribute('href')).toBe('/full/0.jpg')
      fireEvent.click(link)
      expect(onOpen).toHaveBeenCalledWith(0, expect.anything())
    })

    it('starts on `initialPage`: it reports that page and draws only that picture and its neighbors', () => {
      const onPageChange = vi.fn()
      render(
        <Gallery
          fill
          initialPage={6}
          items={items(12)}
          label="Trail"
          onPageChange={onPageChange}
        />,
      )
      expect(onPageChange).toHaveBeenCalledWith(6)
      expect(onPageChange).not.toHaveBeenCalledWith(0)
      expect(screen.queryByAltText('Picture 1')).toBeNull()
      expect(screen.queryByAltText('Picture 3')).toBeNull()
      expect(screen.getByAltText('Picture 7')).toBeTruthy()
      expect(screen.getByAltText('Picture 4')).toBeTruthy()
      expect(screen.getByAltText('Picture 10')).toBeTruthy()
      expect(screen.queryByAltText('Picture 11')).toBeNull()
    })

    it('hands each linked picture to the full-screen viewer, unless the caller opens its own', () => {
      const { container, rerender } = render(
        <Gallery items={items(2, (index) => ({ caption: `Caption ${index}` }))} label="Trail" />,
      )
      expect(container.querySelector('[data-pictures]')).not.toBeNull()
      const link = container.querySelectorAll<HTMLAnchorElement>('a[data-picture]')[1]!
      expect(link.getAttribute('aria-haspopup')).toBe('dialog')
      expect(link.dataset).toMatchObject({
        alt: 'Picture 2',
        caption: 'Caption 1',
        src: '/p/1.jpg',
      })

      rerender(<Gallery items={items(2)} label="Trail" onOpen={() => {}} />)
      expect(container.querySelector('[data-pictures]')).toBeNull()
      expect(container.querySelector('a[data-picture]')).toBeNull()
    })

    it('draws a clip the caller made, and a picture with no link', () => {
      render(
        <Gallery
          items={[
            { key: 'clip', media: <div data-clip /> },
            { key: 'plain', image: { alt: 'Plain', height: 1, src: '/plain.jpg', width: 1 } },
          ]}
          label="Trail"
        />,
      )
      expect(document.querySelector('[data-clip]')).not.toBeNull()
      nearScreen()
      expect(screen.getByAltText('Plain').closest('a')).toBeNull()
    })

    it('shows the alt text, with no picture, when one fails to load', () => {
      render(<Gallery items={items(2)} label="Trail" />)
      fireEvent.error(screen.getByAltText('Picture 1'))
      expect(screen.queryByAltText('Picture 1')).toBeNull()
      expect(screen.getByText('Picture 1')).toBeTruthy()
      expect(slides()[0]!.querySelector('img')).toBeNull()
    })

    it('finds a picture that failed before the page woke up', () => {
      Object.defineProperty(HTMLImageElement.prototype, 'complete', {
        configurable: true,
        get: () => true,
      })
      Object.defineProperty(HTMLImageElement.prototype, 'currentSrc', {
        configurable: true,
        get: () => '/p/0.jpg',
      })
      try {
        render(<Gallery items={items(2)} label="Trail" />)
        expect(screen.queryByAltText('Picture 1')).toBeNull()
        expect(screen.getByText('Picture 1')).toBeTruthy()
      } finally {
        Reflect.deleteProperty(HTMLImageElement.prototype, 'currentSrc')
      }
    })
  })

  describe('captions', () => {
    const heights = { client: 32, scroll: 80 }

    beforeEach(() => {
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
        configurable: true,
        get: () => heights.scroll,
      })
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
        configurable: true,
        get: () => heights.client,
      })
    })

    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollHeight')
      Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
      heights.scroll = 80
    })

    it('offers more and less where the text is cut, and not where it fits', () => {
      const { unmount } = render(
        <Gallery items={items(1, () => ({ caption: 'A long caption' }))} label="Trail" />,
      )
      const more = screen.getByRole('button', { name: 'more' })
      expect(more.getAttribute('aria-expanded')).toBe('false')
      fireEvent.click(more)
      expect(screen.getByRole('button', { name: 'less' }).getAttribute('aria-expanded')).toBe(
        'true',
      )
      fireEvent.click(screen.getByRole('button', { name: 'less' }))
      expect(screen.getByRole('button', { name: 'more' })).toBeTruthy()
      unmount()

      heights.scroll = 32
      render(<Gallery items={items(1, () => ({ caption: 'Short' }))} label="Trail" />)
      expect(screen.queryByRole('button', { name: /more|less/ })).toBeNull()
      expect(screen.getByText('Short').getAttribute('title')).toBe('Short')
    })

    it('makes the open text a named stop in the tab order only while it overflows', () => {
      render(<Gallery items={items(1, () => ({ caption: 'A long caption' }))} label="Trail" />)
      const text = screen.getByText('A long caption')
      expect(text.hasAttribute('tabindex')).toBe(false)
      fireEvent.click(screen.getByRole('button', { name: 'more' }))
      expect(text.getAttribute('tabindex')).toBe('0')
      expect(text.getAttribute('aria-label')).toBe('Caption text')
      expect(text.getAttribute('role')).toBe('group')
      heights.client = 100
      act(() => resizes.at(-1)?.callback())
      expect(text.hasAttribute('tabindex')).toBe(false)
      expect(screen.getByRole('button', { name: 'less' })).toBeTruthy()
    })

    it('draws a link under the caption that opens in a new tab and leaves no trail', () => {
      heights.scroll = 32
      render(
        <Gallery
          items={items(1, () => ({
            caption: 'Trail notes',
            link: { href: 'https://example.com/trail', label: 'example.com/trail' },
          }))}
          label="Trail"
        />,
      )
      const link = screen.getByRole('link', { name: 'example.com/trail' })
      expect(link.getAttribute('href')).toBe('https://example.com/trail')
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toBe('noopener nofollow ugc')
    })

    it('draws a link with no text', () => {
      render(
        <Gallery
          items={items(1, () => ({
            link: { href: 'https://example.com/a', label: 'example.com/a' },
          }))}
          label="Trail"
        />,
      )
      expect(screen.getByRole('link', { name: 'example.com/a' })).toBeTruthy()
      expect(document.querySelector('p[title]')).toBeNull()
    })
  })

  describe('cleaning up', () => {
    it('removes every listener, observer and frame when it unmounts mid-move', async () => {
      Object.defineProperty(window, 'onscrollend', { configurable: true, value: null })
      const remove = vi.spyOn(HTMLElement.prototype, 'removeEventListener')
      const { unmount } = render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.click(arrow('Next page'))
      await runFor(40)
      expect(strip().style.scrollSnapType).toBe('none')
      const element = strip()
      unmount()
      expect(observed.every((entry) => entry.disconnect.mock.calls.length > 0)).toBe(true)
      expect(resizes.every((entry) => entry.disconnect.mock.calls.length > 0)).toBe(true)
      expect(remove.mock.calls.map(([type]) => type)).toEqual(
        expect.arrayContaining(['scroll', 'scrollend', 'pointerdown', 'touchstart', 'wheel']),
      )
      expect(element.style.scrollSnapType).toBe('')
      // The move's frame was cancelled: nothing scrolls the removed strip any more.
      const stopped = element.scrollLeft
      await runFor(500)
      expect(element.scrollLeft).toBe(stopped)
      remove.mockRestore()
      Reflect.deleteProperty(window, 'onscrollend')
    })

    it('lets a hand on the strip take over, and the dots, arrows and slides agree with the strip', async () => {
      render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.click(arrow('Next page'))
      await runFor(40)
      fireEvent.touchStart(strip())
      expect(strip().style.scrollSnapType).toBe('')
      const stopped = strip().scrollLeft
      await runFor(400)
      expect(strip().scrollLeft).toBe(stopped)
      const page = pageAtScroll(stopped, PITCH, 4)
      expect(pagePosition()).toBe(String(page))
      expect(arrow('Previous page').getAttribute('aria-disabled')).toBe(String(page === 0))
      expect(slides().map((slide) => slide.hasAttribute('inert'))).toEqual(
        slides().map((_, index) => index !== page),
      )
    })

    it('reads the page back from the strip when a hand lands before the first frame', async () => {
      render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.click(arrow('Next page'))
      expect(pagePosition()).toBe('1')
      fireEvent.pointerDown(strip())
      expect(pagePosition()).toBe('0')
      expect(arrow('Previous page').getAttribute('aria-disabled')).toBe('true')
      expect(slides().map((slide) => slide.hasAttribute('inert'))).toEqual([
        false,
        true,
        true,
        true,
      ])
      await runFor(600)
      expect(document.querySelector('[role="status"]')!.textContent).toBe('')
      expect(strip().scrollLeft).toBe(0)
    })

    it('keeps a move going through a mostly vertical wheel, and stops for a sideways one', async () => {
      render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.click(arrow('Next page'))
      await runFor(40)
      fireEvent.wheel(strip(), { deltaX: 10, deltaY: 40 })
      fireEvent.wheel(strip(), { deltaX: 40, deltaY: 40 })
      await runFor(400)
      expect(strip().scrollLeft).toBe(PITCH)
      fireEvent.click(arrow('Next page'))
      await runFor(40)
      fireEvent.wheel(strip(), { deltaX: 40, deltaY: 5 })
      const stopped = strip().scrollLeft
      await runFor(400)
      expect(strip().scrollLeft).toBe(stopped)
    })

    it('lets the tail of a trackpad swipe pass, and takes over for a new sideways gesture', async () => {
      render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.wheel(strip(), { deltaX: 30, deltaY: 2 })
      fireEvent.click(arrow('Next page'))
      await runFor(16)
      fireEvent.wheel(strip(), { deltaX: 12, deltaY: 1 })
      await runFor(400)
      expect(strip().scrollLeft).toBe(PITCH)
      expect(pagePosition()).toBe('1')
      // After a quiet gap a sideways wheel is a new gesture, and it takes over.
      await runFor(300)
      fireEvent.click(arrow('Next page'))
      await runFor(40)
      fireEvent.wheel(strip(), { deltaX: 30, deltaY: 2 })
      const stopped = strip().scrollLeft
      await runFor(400)
      expect(strip().scrollLeft).toBe(stopped)
    })

    it('keeps the destination when the strip is resized mid-move', async () => {
      render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.click(arrow('Next page'))
      await runFor(40)
      stripWidth = 300
      act(() => resizes[0]!.callback())
      expect(strip().scrollLeft).toBe(308)
      expect(pagePosition()).toBe('1')
      await runFor(400)
      expect(strip().scrollLeft).toBe(308)
    })
  })

  describe('where the strip really is', () => {
    it('reads a swipe made before the page woke up, without announcing it', () => {
      const { unmount } = render(<Gallery items={items(5)} label="Trail" />)
      unmount()
      const first = render(<Gallery items={items(5)} label="Trail" />)
      first.unmount()
      // A new gallery whose strip is already on slide 3 when its effect runs.
      const scrollLeft = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft')
      Object.defineProperty(HTMLElement.prototype, 'scrollLeft', {
        configurable: true,
        get: () => 2 * PITCH,
        set: () => {},
      })
      try {
        render(<Gallery items={items(5)} label="Trail" />)
        expect(pagePosition()).toBe('2')
        expect(arrow('Previous page').getAttribute('aria-disabled')).toBe('false')
        expect(document.querySelector('[role="status"]')!.textContent).toBe('')
        expect(slides().map((slide) => slide.hasAttribute('inert'))).toEqual([
          true,
          true,
          false,
          true,
          true,
        ])
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollLeft')
        if (scrollLeft) Object.defineProperty(Element.prototype, 'scrollLeft', scrollLeft)
      }
    })

    it('never leaves every slide inert when the slides shrink below the page', async () => {
      const { rerender } = render(<Gallery items={items(5)} label="Trail" />)
      fireEvent.click(arrow('Next page'))
      await runFor(300)
      fireEvent.click(arrow('Next page'))
      await runFor(300)
      fireEvent.click(arrow('Next page'))
      await runFor(300)
      fireEvent.click(arrow('Next page'))
      await runFor(300)
      expect(pagePosition()).toBe('4')
      rerender(<Gallery items={items(2)} label="Trail" />)
      expect(slides().filter((slide) => !slide.hasAttribute('inert'))).toHaveLength(1)
      expect(arrow('Next page').getAttribute('aria-disabled')).toBe('true')
      expect(pagePosition()).toBe('1')
      expect(document.querySelector('[role="status"]')!.textContent).toBe('Item 5 of 5')
    })

    it('reads the strip again when it is shown after being hidden, without a stretch or a word', async () => {
      const gallery = (mode: 'hidden' | 'visible') => (
        <Activity mode={mode}>
          <Gallery items={items(4)} label="Trail" />
        </Activity>
      )
      const { rerender } = render(gallery('visible'))
      expect(document.querySelector('[data-parity]')).toBeNull()
      fireEvent.click(arrow('Next page'))
      await runFor(300)
      fireEvent.click(arrow('Next page'))
      await runFor(300)
      expect(document.querySelector('[data-parity]')).not.toBeNull()
      rerender(gallery('hidden'))
      // Hidden, the browser puts the strip back at the start.
      document.querySelector<HTMLElement>('[aria-label="Slides"]')!.scrollLeft = 0
      rerender(gallery('visible'))
      expect(pagePosition()).toBe('0')
      expect(arrow('Previous page').getAttribute('aria-disabled')).toBe('true')
      expect(slides().map((slide) => slide.hasAttribute('inert'))).toEqual([
        false,
        true,
        true,
        true,
      ])
      expect(document.querySelector('[data-parity]')).toBeNull()
    })
  })

  describe("focus and keys that are not the gallery's", () => {
    it('moves focus to the strip when a swipe takes the slide that held it away', async () => {
      render(<Gallery items={items(3)} label="Trail" />)
      const link = slides()[0]!.querySelector('a')!
      link.focus()
      act(() => {
        strip().scrollLeft = PITCH
        fireEvent.scroll(strip())
      })
      await runFor(20)
      expect(document.activeElement).toBe(strip())
    })

    it('leaves focus alone when it is somewhere else', async () => {
      render(
        <>
          <button type="button">Elsewhere</button>
          <Gallery items={items(3)} label="Trail" />
        </>,
      )
      const other = screen.getByRole('button', { name: 'Elsewhere' })
      other.focus()
      act(() => {
        strip().scrollLeft = PITCH
        fireEvent.scroll(strip())
      })
      await runFor(20)
      expect(document.activeElement).toBe(other)
    })

    it('leaves arrow keys to a slider in a clip, with no move and no prevented key', async () => {
      render(
        <Gallery
          items={[
            { key: 'clip', media: <input aria-label="Volume" max="1" min="0" type="range" /> },
            ...items(2),
          ]}
          label="Trail"
        />,
      )
      const slider = screen.getByRole('slider', { name: 'Volume' })
      slider.focus()
      expect(fireEvent.keyDown(slider, { key: 'ArrowRight' })).toBe(true)
      await runFor(400)
      expect(strip().scrollLeft).toBe(0)
      expect(document.activeElement).toBe(slider)
    })

    it('ignores held keys under reduced motion too, so one hold is one move', async () => {
      reduced = true
      render(<Gallery items={items(6)} label="Trail" />)
      fireEvent.keyDown(strip(), { key: 'ArrowRight' })
      expect(fireEvent.keyDown(strip(), { key: 'ArrowRight', repeat: true })).toBe(false)
      fireEvent.keyDown(strip(), { key: 'ArrowRight', repeat: true })
      expect(strip().scrollLeft).toBe(PITCH)
      expect(pictures()).toHaveLength(1)
    })

    it('ignores held keys while a move runs, but still keeps them from scrolling the strip', async () => {
      render(<Gallery items={items(4)} label="Trail" />)
      fireEvent.keyDown(strip(), { key: 'ArrowRight' })
      await runFor(40)
      expect(fireEvent.keyDown(strip(), { key: 'ArrowRight', repeat: true })).toBe(false)
      await runFor(400)
      expect(strip().scrollLeft).toBe(PITCH)
      fireEvent.keyDown(strip(), { key: 'ArrowRight', repeat: true })
      await runFor(400)
      expect(strip().scrollLeft).toBe(2 * PITCH)
    })
  })

  it('uses the fractional width, so the 20th slide lands where it is', async () => {
    stripWidth = 361.5
    render(<Gallery items={items(20)} label="Trail" />)
    fireEvent.click(arrow('Next page'))
    await runFor(300)
    act(() => {
      strip().scrollLeft = 19 * (361.5 + 8)
      fireEvent.scroll(strip())
    })
    await runFor(20)
    expect(pagePosition()).toBe('19')
    fireEvent.click(arrow('Previous page'))
    await runFor(300)
    expect(strip().scrollLeft).toBe(18 * (361.5 + 8))
  })
})
