// @vitest-environment happy-dom
import type { MouseEvent, ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    className,
    interestfor,
    onClick,
    'aria-label': ariaLabel,
  }: {
    href: string
    children: ReactNode
    className?: string
    interestfor?: string
    'aria-label'?: string
    onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  }) => (
    <a
      aria-label={ariaLabel}
      className={className}
      href={href}
      interestfor={interestfor}
      onClick={onClick}
    >
      {children}
    </a>
  ),
}))

const { DesignThreadBackLink } = await import('@/components/islands/design-thread-back-link')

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
  render(<DesignThreadBackLink postId="abc" subreddit="aww" />)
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
  vi.unstubAllGlobals()
})

describe('DesignThreadBackLink', () => {
  it('points at the community with no history to use', () => {
    const link = renderLink()
    expect(link.getAttribute('href')).toBe('/r/aww')
    expect(link.getAttribute('aria-label')).toBe('Back to r/aww')
    expect(click(link).defaultPrevented).toBe(false)
  })

  it('goes back in history to the page the post was opened from, and names it', () => {
    stubNavigation([here('/r/pics?sort=top'), here(POST)])
    const link = renderLink()
    expect(link.getAttribute('aria-label')).toBe('Back to r/pics')
    expect(link.getAttribute('href')).toBe('/r/pics?sort=top')
    expect(link.getAttribute('interestfor')).toBe('hover-card')
    expect(click(link).defaultPrevented).toBe(true)
    expect(go).toHaveBeenCalledWith(-1)
  })

  it('leaves a modified click to the browser', () => {
    stubNavigation([here('/home'), here(POST)])
    const link = renderLink()
    expect(link.hasAttribute('interestfor')).toBe(false)
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      expect(click(link, init).defaultPrevented).toBe(false)
    }
    expect(go).not.toHaveBeenCalled()
  })
})
