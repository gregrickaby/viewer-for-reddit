// @vitest-environment happy-dom
import type { MouseEvent, ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    className,
    interestfor,
    onClick,
  }: {
    href: string
    children: ReactNode
    className?: string
    interestfor?: string
    onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  }) => (
    <a className={className} href={href} interestfor={interestfor} onClick={onClick}>
      {children}
    </a>
  ),
}))

const { ThreadBackLink } = await import('@/components/islands/thread-back-link')

interface Entry {
  url: string | null
  sameDocument: boolean
}

const POST = '/r/aww/comments/abc/a_post'

/** A stand-in for `window.navigation`: the history entries and which one is current. */
function stubNavigation(entries: Entry[], current = entries.length - 1) {
  const navigation = Object.assign(new EventTarget(), {
    entries: () => entries.map((entry, index) => ({ ...entry, index })),
    currentEntry: { index: current },
  })
  vi.stubGlobal('navigation', navigation)
  return navigation
}

const here = (path: string, sameDocument = true): Entry => ({
  url: `${location.origin}${path}`,
  sameDocument,
})

function renderLink() {
  render(<ThreadBackLink className="crumb" postId="abc" subreddit="aww" />)
  return screen.getByRole('link')
}

function click(link: HTMLElement, init: MouseEventInit = {}) {
  const event = new window.MouseEvent('click', { bubbles: true, cancelable: true, ...init })
  fireEvent(link, event)
  return event
}

let go: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  go = vi.spyOn(window.history, 'go').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  go.mockRestore()
})

describe('ThreadBackLink', () => {
  it('goes back in history to the feed the post was opened from, and names it', () => {
    stubNavigation([here('/home'), here(POST)])
    const link = renderLink()
    expect(link.textContent).toBe('← Home')
    expect(link.getAttribute('href')).toBe('/home')
    expect(link.className).toBe('crumb')
    // The hover card is for the subreddit, so a link back to Home doesn't show it.
    expect(link.hasAttribute('interestfor')).toBe(false)

    expect(click(link).defaultPrevented).toBe(true)
    expect(go).toHaveBeenCalledWith(-1)
  })

  it('keeps the feed query in the link, and names a subreddit feed', () => {
    stubNavigation([here('/r/aww?sort=top&t=week'), here(POST)])
    const link = renderLink()
    expect(link.textContent).toBe('← r/aww')
    expect(link.getAttribute('href')).toBe('/r/aww?sort=top&t=week')
    expect(link.getAttribute('interestfor')).toBe('hover-card')
  })

  it('skips entries the post added itself: a comment sort, the #comments jump, more replies', () => {
    stubNavigation([
      here('/home'),
      here(POST),
      here(`${POST}#comments`),
      here(`${POST}?sort=new`),
      here(`${POST}?sort=new&more=c1`),
    ])
    const link = renderLink()
    expect(link.textContent).toBe('← Home')
    click(link)
    expect(go).toHaveBeenCalledWith(-4)
  })

  it('leaves a modified or middle click to the browser, so it can open a new tab', () => {
    stubNavigation([here('/home'), here(POST)])
    const link = renderLink()
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
    ]) {
      expect(click(link, init).defaultPrevented).toBe(false)
    }
    fireEvent(link, new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 1 }))
    expect(go).not.toHaveBeenCalled()
  })

  it('links to the subreddit when the post is the first page in the tab', () => {
    stubNavigation([here(`${POST}?sort=new`), here(POST)])
    const link = renderLink()
    expect(link.textContent).toBe('← r/aww')
    expect(link.getAttribute('href')).toBe('/r/aww')
    expect(link.getAttribute('interestfor')).toBe('hover-card')
    expect(click(link).defaultPrevented).toBe(false)
    expect(go).not.toHaveBeenCalled()
  })

  it('links to the subreddit when the page before was loaded separately, as after a reload', () => {
    stubNavigation([here('/home', false), here(POST)])
    expect(renderLink().textContent).toBe('← r/aww')
  })

  it('links to the subreddit when the page before is outside the app or has no address', () => {
    for (const before of [
      { url: 'https://example.com/home', sameDocument: true },
      { url: null, sameDocument: true },
      here('/about'),
    ]) {
      stubNavigation([before, here(POST)])
      expect(renderLink().textContent).toBe('← r/aww')
      cleanup()
    }
  })

  it('links to the subreddit in a browser without the Navigation API', () => {
    vi.stubGlobal('navigation', undefined)
    expect(renderLink().textContent).toBe('← r/aww')
  })

  it('updates when the current history entry changes', async () => {
    const navigation = stubNavigation([here(POST), here('/home')], 0)
    const link = renderLink()
    expect(link.textContent).toBe('← r/aww')

    navigation.entries = () =>
      [here('/home'), here(POST)].map((entry, index) => ({ ...entry, index }))
    navigation.currentEntry = { index: 1 }
    await act(async () => {
      navigation.dispatchEvent(new Event('currententrychange'))
    })
    expect(link.textContent).toBe('← Home')
  })
})
