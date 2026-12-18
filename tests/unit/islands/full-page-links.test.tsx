// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FullPageLinks } from '@/components/islands/full-page-links'

afterEach(cleanup)

/** A click as React would meet it, on the root, so a window listener that stops it is seen. */
function clickOutcome(link: HTMLElement, init: MouseEventInit = {}) {
  const reached = vi.fn()
  document.body.addEventListener('click', reached)
  fireEvent.click(link, init)
  document.body.removeEventListener('click', reached)
  return reached.mock.calls.length > 0
}

const LINKS: { name: string; href: string; target?: string; download?: boolean }[] = [
  { name: 'next page', href: '/design?after=t3_a' },
  { name: 'here', href: '/design' },
  { name: 'a post', href: '/r/pics/comments/abc/post' },
  { name: 'a lookalike', href: '/designer' },
  { name: 'elsewhere', href: 'https://example.com/x' },
  { name: 'new tab', href: '/r/pics', target: '_blank' },
  { name: 'download', href: '/r/pics/file', download: true },
]

function setup() {
  render(
    <>
      <FullPageLinks stay="/design" />
      {LINKS.map(({ download, href, name, target }) => (
        <a download={download} href={href} key={name} target={target}>
          {name}
        </a>
      ))}
      <a href={LINKS[2]!.href}>
        <span>inner</span>
      </a>
      <p>not a link</p>
    </>,
  )
}

describe('FullPageLinks', () => {
  it('keeps the client router out of a link that leaves the page, and lets the browser follow it', () => {
    setup()
    const link = screen.getByRole('link', { name: 'a post' })
    expect(clickOutcome(link)).toBe(false)
    expect(clickOutcome(screen.getByRole('link', { name: 'a lookalike' }))).toBe(false)
    expect(clickOutcome(screen.getByText('inner'))).toBe(false)
  })

  it('does not cancel the click itself', () => {
    setup()
    const link = screen.getByRole('link', { name: 'a post' })
    expect(fireEvent.click(link)).toBe(true)
  })

  it('leaves links inside the page, other sites, other targets and downloads alone', () => {
    setup()
    for (const name of ['next page', 'here', 'elsewhere', 'new tab', 'download']) {
      expect(clickOutcome(screen.getByRole('link', { name })), name).toBe(true)
    }
    expect(clickOutcome(screen.getByText('not a link'))).toBe(true)
  })

  it("leaves clicks that open a tab or aren't a plain left click to the browser", () => {
    setup()
    const link = screen.getByRole('link', { name: 'a post' })
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      expect(clickOutcome(link, init), JSON.stringify(init)).toBe(true)
    }
  })

  it('leaves a click an earlier listener already cancelled', () => {
    const cancel = (event: Event) => event.preventDefault()
    window.addEventListener('click', cancel, { capture: true })
    try {
      setup()
      expect(clickOutcome(screen.getByRole('link', { name: 'a post' }))).toBe(true)
    } finally {
      window.removeEventListener('click', cancel, { capture: true })
    }
  })

  it('stops listening when the page goes away', () => {
    const { unmount } = render(<FullPageLinks stay="/design" />)
    const remove = vi.spyOn(window, 'removeEventListener')
    unmount()
    expect(remove).toHaveBeenCalledWith('click', expect.any(Function), { capture: true })
  })

  it('leaves a link to the page already open to its own handlers, such as the bottom bar scrolling to the top', () => {
    render(
      <>
        <FullPageLinks stay="/design" />
        <a aria-current="page" href={LINKS[2]!.href}>
          Home
        </a>
      </>,
    )
    expect(clickOutcome(screen.getByRole('link', { name: 'Home' }))).toBe(true)
  })

  it('also leaves a current link to another page to its handlers, so the client router takes it', () => {
    render(
      <>
        <FullPageLinks stay="/design" />
        <a aria-current="page" href={LINKS[2]!.href}>
          Elsewhere
        </a>
      </>,
    )
    expect(clickOutcome(screen.getByRole('link', { name: 'Elsewhere' }))).toBe(true)
  })
})
