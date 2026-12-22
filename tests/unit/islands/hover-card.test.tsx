// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

const loadHoverCard = vi.fn<(input: unknown) => Promise<ActionResult<unknown>>>()
vi.mock('@/app/actions/hover-card', () => ({ loadHoverCard }))
let pathname = '/home'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

const { HoverCard } = await import('@/components/islands/hover-card')
const { hoverCardTarget } = await import('@/lib/hover-card')

let finePointer = true
function stubSupport(supported: boolean) {
  if (supported) {
    Object.defineProperty(HTMLAnchorElement.prototype, 'interestForElement', {
      configurable: true,
      value: null,
    })
  } else {
    delete (HTMLAnchorElement.prototype as { interestForElement?: unknown }).interestForElement
  }
}

beforeEach(() => {
  pathname = '/home'
  finePointer = true
  stubSupport(true)
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: finePointer && query === '(hover: hover) and (pointer: fine)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
  loadHoverCard.mockReset()
})
afterEach(() => {
  cleanup()
  stubSupport(false)
})

function link(href: string): HTMLAnchorElement {
  const anchor = document.createElement('a')
  anchor.href = href
  document.body.append(anchor)
  return anchor
}

/** What the browser does after a hover: an `interest` event on the popover, naming the link. */
async function hover(source: Element) {
  const popover = document.getElementById('hover-card')!
  await act(async () => {
    popover.dispatchEvent(Object.assign(new Event('interest'), { source }))
  })
  return popover
}

describe('HoverCard', () => {
  it('renders nothing without interest invokers, so links stay plain', () => {
    stubSupport(false)
    render(<HoverCard />)
    expect(document.getElementById('hover-card')).toBeNull()
  })

  it('renders nothing on touch screens', () => {
    finePointer = false
    render(<HoverCard />)
    expect(document.getElementById('hover-card')).toBeNull()
  })

  it('loads the card for the hovered link and shows it in a hint popover', async () => {
    loadHoverCard.mockResolvedValue({ ok: true, data: <p>Card for pics</p> })
    render(<HoverCard />)
    const popover = await hover(link('/r/pics'))

    expect(popover.getAttribute('popover')).toBe('hint')
    expect(loadHoverCard).toHaveBeenCalledWith({ kind: 'subreddit', name: 'pics' })
    expect(screen.getByText('Card for pics')).toBeTruthy()
  })

  it('shows a placeholder while the card loads', async () => {
    loadHoverCard.mockReturnValue(new Promise(() => {}))
    render(<HoverCard />)
    const popover = await hover(link('/user/spez'))
    expect(loadHoverCard).toHaveBeenCalledWith({ kind: 'user', name: 'spez' })
    expect(popover.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('asks the server once per name, however often the reader hovers it', async () => {
    loadHoverCard.mockImplementation(async (input) => ({
      ok: true,
      data: <p>{`Card for ${(input as { name: string }).name}`}</p>,
    }))
    render(<HoverCard />)
    await hover(link('/r/pics'))
    await hover(link('/user/spez'))
    await hover(link('/r/Pics'))

    expect(loadHoverCard).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Card for pics')).toBeTruthy()
  })

  it('starts each page with no cards', async () => {
    loadHoverCard.mockResolvedValue({ ok: true, data: <p>Card for pics</p> })
    const { rerender } = render(<HoverCard />)
    await hover(link('/r/pics'))
    pathname = '/r/pics'
    rerender(<HoverCard />)
    await hover(link('/r/pics'))
    expect(loadHoverCard).toHaveBeenCalledTimes(2)
  })

  it('shows a short error and tries again on the next hover', async () => {
    loadHoverCard.mockResolvedValueOnce({
      ok: false,
      error: { code: 'RATE_LIMITED', message: 'Reddit is rate-limiting us. Try again in 30s.' },
    })
    render(<HoverCard />)
    await hover(link('/r/pics'))
    expect(screen.getByText('Reddit is rate-limiting us. Try again in 30s.')).toBeTruthy()

    loadHoverCard.mockResolvedValueOnce({ ok: true, data: <p>Card for pics</p> })
    await hover(link('/r/pics'))
    expect(loadHoverCard).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Card for pics')).toBeTruthy()
  })

  it('does not ask again for a name the server rejected', async () => {
    loadHoverCard.mockResolvedValue({
      ok: false,
      error: { code: 'INVALID', message: "That request wasn't valid." },
    })
    render(<HoverCard />)
    await hover(link('/r/x'))
    await hover(link('/r/x'))
    expect(loadHoverCard).toHaveBeenCalledTimes(1)
  })

  it('says so when the connection drops, instead of loading forever', async () => {
    loadHoverCard.mockRejectedValue(new Error('network'))
    render(<HoverCard />)
    await hover(link('/r/pics'))
    expect(screen.getByText("Couldn't load this preview.")).toBeTruthy()
  })

  it('ignores interest from anything but a subreddit or user link', async () => {
    render(<HoverCard />)
    await hover(link('/r/pics/comments/abc/a_post'))
    await hover(document.createElement('button'))
    expect(loadHoverCard).not.toHaveBeenCalled()
  })
})

describe('hoverCardTarget', () => {
  it.each([
    ['/r/pics', { kind: 'subreddit', name: 'pics', key: 'r:pics' }],
    ['/r/AskReddit/', { kind: 'subreddit', name: 'AskReddit', key: 'r:askreddit' }],
    ['/user/Spez', { kind: 'user', name: 'Spez', key: 'u:spez' }],
    ['/r/pics/top', null],
    ['/user/spez/m/news', null],
    ['/home', null],
  ])('reads %s', (pathname, expected) => {
    expect(hoverCardTarget(pathname)).toEqual(expected)
  })
})

describe('HoverCard with an ended session', () => {
  it('shows nothing and stops asking, on the next page too', async () => {
    const error = { code: 'SIGNED_OUT' as const, message: 'Reddit needs you to sign in again.' }
    loadHoverCard.mockResolvedValue({ ok: false, error })
    const view = render(<HoverCard />)
    await hover(link('/r/pics'))
    expect(document.getElementById('hover-card')).toBeNull()
    pathname = '/r/pics'
    view.rerender(<HoverCard />)
    expect(document.getElementById('hover-card')).toBeNull()
    expect(loadHoverCard).toHaveBeenCalledTimes(1)
  })
})

describe('an address with no about page', () => {
  it.each(['/r/pics+aww', '/r/pics%2Baww', '/r/all', '/r/popular'])('gets no card: %s', (path) => {
    expect(hoverCardTarget(path)).toBeNull()
  })
})
