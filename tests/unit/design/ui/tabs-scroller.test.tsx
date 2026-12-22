// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TabsScroller } from '@/components/design/ui/tabs-scroller'

// happy-dom lays nothing out, so the observers and every box are given to the component.
let see: (entries: { target: Element; isIntersecting: boolean }[]) => void

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof see) {
        see = callback
      }
      observe() {}
      disconnect() {}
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
afterEach(cleanup)

/**
 * A row from 0 to 300 with 10px of padding and arrows that reach 40px in, so a tab is in the
 * clear from 50 to 260 going back, and up to 260 going on. `tabs` are each tab's left and right.
 */
function show(tabs: [number, number][]) {
  render(
    <TabsScroller look="underline">
      <nav
        style={
          { '--arrow': '32px', '--arrow-gap': '8px', paddingLeft: '10px' } as React.CSSProperties
        }
      >
        <span data-edge="start" />
        {tabs.map((_, index) => (
          <a href={`#${index}`} key={index}>
            Tab {index}
          </a>
        ))}
        <span data-edge="end" />
      </nav>
    </TabsScroller>,
  )
  const row = document.querySelector('nav')!
  const box =
    ([left, right]: [number, number]) =>
    () =>
      ({ left, right, width: right - left }) as DOMRect
  row.getBoundingClientRect = box([0, 300])
  screen.getAllByRole('link').forEach((link, index) => {
    link.getBoundingClientRect = box(tabs[index]!)
  })
  row.scrollLeft = 100
  return vi.spyOn(row, 'scrollTo').mockImplementation(() => {})
}

/** Which ends of the row have their marker out of view. */
function moreAt(start: boolean, end: boolean) {
  const edge = (side: string) => document.querySelector(`[data-edge="${side}"]`)!
  act(() =>
    see([
      { target: edge('start'), isIntersecting: !start },
      { target: edge('end'), isIntersecting: !end },
    ]),
  )
}

const arrow = (name: 'Previous tabs' | 'More tabs') => screen.getByRole('button', { name })

describe('the arrows of a tabs row', () => {
  it('stay out of the way until the row is measured', () => {
    show([[0, 100]])
    expect(screen.queryByRole('button')).toBeNull()
    moreAt(false, true)
    expect(arrow('More tabs').parentElement!.getAttribute('data-shown')).toBe('true')
    expect(arrow('Previous tabs').parentElement!.getAttribute('data-shown')).toBe('false')
  })

  it.each<[string, 'Previous tabs' | 'More tabs', [number, number][], number]>([
    [
      'brings the tab cut off on the right to just after the back arrow',
      'More tabs',
      [
        [60, 160],
        [200, 320],
      ],
      // 100 + (200 - 50)
      250,
    ],
    [
      'moves on by the hidden part of a tab too wide to start further left',
      'More tabs',
      [[50, 500]],
      // 100 + (500 - 260)
      340,
    ],
    [
      'brings the tab cut off on the left to just before the forward arrow',
      'Previous tabs',
      [
        [-80, 20],
        [60, 160],
      ],
      // 100 + (20 - 260)
      -140,
    ],
    [
      'moves back by the hidden part of a tab too wide to end further right',
      'Previous tabs',
      [[-200, 260]],
      // 100 + (-200 - 50)
      -150,
    ],
  ])('%s', (_, name, tabs, left) => {
    const scrollTo = show(tabs)
    moreAt(true, true)
    fireEvent.click(arrow(name))
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left })
  })

  it.each(['Previous tabs', 'More tabs'] as const)(
    'leaves the row alone on "%s" when no tab is cut off that way',
    (name) => {
      const scrollTo = show([[60, 160]])
      moreAt(true, true)
      fireEvent.click(arrow(name))
      expect(scrollTo).not.toHaveBeenCalled()
    },
  )

  it('hands focus to the back arrow when the forward one goes at the end of the row', () => {
    show([[0, 100]])
    moreAt(true, true)
    arrow('More tabs').focus()
    moreAt(true, false)
    expect(document.activeElement).toBe(arrow('Previous tabs'))
  })

  it('hands focus to the forward arrow when the back one goes at the start of the row', () => {
    show([[0, 100]])
    moreAt(true, true)
    arrow('Previous tabs').focus()
    moreAt(false, true)
    expect(document.activeElement).toBe(arrow('More tabs'))
  })
})
