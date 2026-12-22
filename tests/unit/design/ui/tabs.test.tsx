// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const linkProps: Record<string, unknown>[] = []

vi.mock('next/link', () => ({
  default: ({ children, prefetch, ...props }: Record<string, unknown>) => {
    linkProps.push({ ...props, prefetch })
    return <a {...props}>{children as never}</a>
  },
}))

import { Tabs } from '@/components/design/ui/tabs'

afterEach(() => {
  cleanup()
  linkProps.length = 0
})

const TABS = [
  { href: '/r/PlantClinic', label: 'Posts', current: false },
  { href: '/r/PlantClinic/comments', label: 'Comments', current: true },
  { href: '/r/PlantClinic/about', label: 'About', current: false },
]

describe('tabs', () => {
  it('renders a navigation landmark with the given label', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    const nav = screen.getByRole('navigation', { name: 'Community pages' })
    expect(nav.tagName).toBe('NAV')
    expect(nav.getAttribute('aria-label')).toBe('Community pages')
  })

  it('renders one link per tab with its href and label', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(3)
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Posts', '/r/PlantClinic'],
      ['Comments', '/r/PlantClinic/comments'],
      ['About', '/r/PlantClinic/about'],
    ])
  })

  it('marks only the current tab with aria-current page', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    expect(screen.getByRole('link', { name: 'Comments' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Posts' }).hasAttribute('aria-current')).toBe(false)
    expect(screen.getByRole('link', { name: 'About' }).hasAttribute('aria-current')).toBe(false)
  })

  it('does not use the tablist pattern for page navigation', () => {
    const { container } = render(<Tabs label="Community pages" look="pill" tabs={TABS} />)
    expect(container.querySelector('[role="tablist"]')).toBeNull()
    expect(container.querySelector('[role="tab"]')).toBeNull()
    expect(container.querySelector('[aria-selected]')).toBeNull()
  })

  it('shows a count inside the link text when given', () => {
    render(
      <Tabs
        label="Community pages"
        tabs={[
          { href: '/r/PlantClinic', label: 'Posts', count: '42', current: true },
          { href: '/r/PlantClinic/comments', label: 'Comments', count: '0', current: false },
        ]}
      />,
    )
    expect(screen.getByRole('link', { name: 'Posts 42' }).textContent).toBe('Posts 42')
    expect(screen.getByRole('link', { name: 'Comments 0' }).textContent).toBe('Comments 0')
  })

  it('renders nothing when tabs is empty', () => {
    const { container } = render(<Tabs label="Community pages" tabs={[]} />)
    expect(container.querySelector('nav')).toBeNull()
  })

  it('adds the pill class for the pill look', () => {
    const { container } = render(<Tabs label="Community pages" look="pill" tabs={TABS} />)
    expect(container.querySelector('nav')?.className).toContain('pill')
  })

  it('adds the underline class for the underline look', () => {
    const { container } = render(<Tabs label="Community pages" look="underline" tabs={TABS} />)
    expect(container.querySelector('nav')?.className).toContain('underline')
  })

  it('is a server component with no use client directive', () => {
    const source = readFileSync(resolve(process.cwd(), 'components/design/ui/tabs.tsx'), 'utf8')
    expect(source).not.toMatch(/^\s*['"]use client['"]/)
  })

  it('turns prefetch off only on the current tab, since it links to the page it is on', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    expect(linkProps).toHaveLength(3)
    expect(linkProps.map((props) => props.prefetch)).toEqual([undefined, false, undefined])
  })
})

interface FakeObserver {
  callback: IntersectionObserverCallback
  targets: Element[]
  disconnect: ReturnType<typeof vi.fn<() => void>>
}

describe('tabs arrows', () => {
  const observers: FakeObserver[] = []

  beforeEach(() => {
    observers.length = 0
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        fake: FakeObserver
        constructor(callback: IntersectionObserverCallback) {
          this.fake = { callback, targets: [], disconnect: vi.fn() }
          observers.push(this.fake)
        }
        observe(target: Element) {
          this.fake.targets.push(target)
        }
        disconnect() {
          this.fake.disconnect()
        }
      },
    )
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function report(start: boolean, end: boolean) {
    const observer = observers[0]!
    const [first, last] = observer.targets
    act(() => {
      observer.callback(
        [
          { target: first, isIntersecting: start },
          { target: last, isIntersecting: end },
        ] as IntersectionObserverEntry[],
        {} as IntersectionObserver,
      )
    })
  }

  function covers(container: HTMLElement) {
    return [...container.querySelectorAll<HTMLElement>('[data-shown]')]
  }

  it('renders both arrows hidden, with no names to reach, before any report', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    act(() => {})
    expect(covers(container)).toHaveLength(2)
    for (const cover of covers(container)) {
      expect(cover.hidden).toBe(true)
      expect(cover.dataset.shown).toBe('false')
    }
    expect(screen.queryByRole('button', { name: 'More tabs' })).toBeNull()
  })

  it('keeps arrows out of the tab order', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    for (const button of container.querySelectorAll('button')) {
      expect(button.getAttribute('tabindex')).toBe('-1')
      expect(button.getAttribute('type')).toBe('button')
    }
  })

  it('shows no arrow when both edges are in view', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    report(true, true)
    expect(covers(container).map((cover) => cover.dataset.shown)).toEqual(['false', 'false'])
  })

  it('shows only the forward arrow at the start of the row', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    report(true, false)
    expect(covers(container).map((cover) => cover.dataset.shown)).toEqual(['false', 'true'])
    expect(screen.getByRole('button', { name: 'More tabs' })).toBeTruthy()
  })

  it('shows only the back arrow at the end of the row', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    report(false, true)
    expect(covers(container).map((cover) => cover.dataset.shown)).toEqual(['true', 'false'])
    expect(screen.getByRole('button', { name: 'Previous tabs' })).toBeTruthy()
  })

  it('shows both arrows in the middle of the row', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    report(false, false)
    expect(covers(container).map((cover) => cover.dataset.shown)).toEqual(['true', 'true'])
  })

  it('watches a marker at each end of the row from the row itself', () => {
    const { container } = render(<Tabs label="Community pages" tabs={TABS} />)
    const observer = observers[0]!
    expect(observer.targets.map((target) => (target as HTMLElement).dataset.edge)).toEqual([
      'start',
      'end',
    ])
    expect(container.querySelector('nav')?.contains(observer.targets[0] ?? null)).toBe(true)
  })

  it('keeps the observer and its markers when the tabs change', () => {
    const { container, rerender } = render(<Tabs label="Community pages" tabs={TABS} />)
    const markers = [...container.querySelectorAll('[data-edge]')]
    rerender(
      <Tabs
        label="Community pages"
        tabs={[...TABS, { href: '/x', label: 'More', current: false }]}
      />,
    )
    expect(observers).toHaveLength(1)
    expect(observers[0]!.disconnect).not.toHaveBeenCalled()
    expect([...container.querySelectorAll('[data-edge]')]).toEqual(markers)
  })

  it('disconnects the observer on unmount', () => {
    const { unmount } = render(<Tabs label="Community pages" tabs={TABS} />)
    unmount()
    expect(observers[0]!.disconnect).toHaveBeenCalled()
  })
})
