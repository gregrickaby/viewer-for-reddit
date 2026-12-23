// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FeedError } from '@/components/islands/feed-error'

const { addNextjsError } = vi.hoisted(() => ({ addNextjsError: vi.fn() }))
vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

afterEach(cleanup)

function Broken(): never {
  throw new Error('Reddit is down')
}

describe('FeedError', () => {
  it('renders its children when nothing fails', () => {
    render(
      <FeedError title="Couldn't load your home feed">
        <p>posts</p>
      </FeedError>,
    )
    expect(screen.getByText('posts')).toBeTruthy()
  })

  it('replaces only its section with an empty state and a retry button', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <div>
        <p>header</p>
        <FeedError title="Couldn't load your home feed">
          <Broken />
        </FeedError>
      </div>,
    )
    expect(screen.getByText('header')).toBeTruthy()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain("Couldn't load your home feed")
    expect(alert.textContent).toContain('Reddit may be busy or rate-limiting us.')
    expect(
      screen.getByRole('heading', { level: 2, name: "Couldn't load your home feed" }),
    ).toBeTruthy()
    const retry = screen.getByRole('button', { name: 'Try again' })
    expect(retry.className).toContain('primary')
    expect(retry.className).not.toContain('xs')
    expect(addNextjsError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Reddit is down' }),
    )
  })

  it('shows its children again when Try again succeeds', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let failing = true
    function Flaky() {
      if (failing) throw new Error('Reddit is down')
      return <p>posts</p>
    }
    render(
      <FeedError title="Couldn't load your home feed">
        <Flaky />
      </FeedError>,
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    failing = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('posts')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('FeedError around a whole page', () => {
  it("makes its title the page's h1 when asked", () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <FeedError headingLevel={1} title="Couldn't load this post">
        <Broken />
      </FeedError>,
    )
    expect(screen.getByRole('heading', { level: 1, name: "Couldn't load this post" })).toBeTruthy()
  })
})
