// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = { pathname: '/home', search: '' }
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}))

const { TabBar, TabBarNav } = await import('@/components/islands/tab-bar')

const scrollTo = vi.fn()
let reduceMotion = false

beforeEach(() => {
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  window.matchMedia = ((query: string) => ({
    matches: reduceMotion && query.includes('reduce'),
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  scrollTo.mockClear()
  reduceMotion = false
  nav.pathname = '/home'
  nav.search = ''
})

const tab = (name: string) => screen.getByRole('link', { name })

describe('TabBar', () => {
  it('links to the five sections', () => {
    render(<TabBar />)
    expect(tab('Home').getAttribute('href')).toBe('/home')
    expect(tab('Subreddits').getAttribute('href')).toBe('/subreddits')
    expect(tab('Search').getAttribute('href')).toBe('/search')
    expect(tab('Saved').getAttribute('href')).toBe('/saved')
    expect(tab('Settings').getAttribute('href')).toBe('/settings')
  })

  it.each([
    ['/home', 'Home', 'page'],
    ['/r/popular', 'Home', 'page'],
    ['/r/all', 'Home', 'page'],
    ['/subreddits', 'Subreddits', 'page'],
    ['/r/pics', 'Subreddits', 'true'],
    ['/r/pics/comments/abc/title', 'Subreddits', 'true'],
    ['/search', 'Search', 'page'],
    ['/saved', 'Saved', 'page'],
    ['/settings', 'Settings', 'page'],
  ])('marks the current section on %s', (pathname, name, current) => {
    nav.pathname = pathname
    render(<TabBar />)
    expect(tab(name).getAttribute('aria-current')).toBe(current)
    expect(
      screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current')),
    ).toHaveLength(1)
  })

  it('marks nothing on a page outside the five sections', () => {
    nav.pathname = '/user/spez'
    render(<TabBar />)
    expect(screen.getAllByRole('link').some((link) => link.hasAttribute('aria-current'))).toBe(
      false,
    )
  })

  it('scrolls to the top instead of reloading when the current tab is tapped', () => {
    render(<TabBar />)
    const event = fireEvent.click(tab('Home'))
    expect(event).toBe(false)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })

  it("returns to the section's first page from deeper in it", () => {
    nav.pathname = '/r/pics/comments/abc/title'
    render(<TabBar />)
    const event = fireEvent.click(tab('Subreddits'))
    expect(event).toBe(true)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('returns to page one from a later page, keeping the sort or query', () => {
    nav.search = 'sort=top&t=week&after=t3_x&count=25'
    render(<TabBar />)
    expect(tab('Home').getAttribute('aria-current')).toBe('true')
    expect(tab('Home').getAttribute('href')).toBe('/home?sort=top&t=week')
    const event = fireEvent.click(tab('Home'))
    expect(event).toBe(true)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('keeps Popular and the search query when their tab returns to page one', () => {
    nav.pathname = '/r/popular'
    nav.search = 'after=t3_x'
    render(<TabBar />)
    expect(tab('Home').getAttribute('href')).toBe('/r/popular')
    cleanup()
    nav.pathname = '/search'
    nav.search = 'q=pics&after=t3_x'
    render(<TabBar />)
    expect(tab('Search').getAttribute('href')).toBe('/search?q=pics')
  })

  it('scrolls to the top of a search instead of clearing it', () => {
    nav.pathname = '/search'
    nav.search = 'q=pics'
    render(<TabBar />)
    expect(tab('Search').getAttribute('href')).toBe('/search?q=pics')
    expect(fireEvent.click(tab('Search'))).toBe(false)
    expect(scrollTo).toHaveBeenCalled()
  })

  it('jumps without animation when motion is reduced', () => {
    reduceMotion = true
    render(<TabBar />)
    fireEvent.click(tab('Home'))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
  })

  it('navigates normally from another tab', () => {
    render(<TabBar />)
    fireEvent.click(tab('Saved'))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('has a static fallback with the same links and nothing marked', () => {
    render(<TabBarNav current={null} />)
    expect(screen.getAllByRole('link')).toHaveLength(5)
    expect(screen.getAllByRole('link').some((link) => link.hasAttribute('aria-current'))).toBe(
      false,
    )
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeTruthy()
  })
})
