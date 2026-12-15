// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const nav = { pathname: '/home', search: '' }
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}))

const { FeedSwitcher } = await import('@/components/islands/feed-switcher')

afterEach(() => {
  cleanup()
  nav.pathname = '/home'
  nav.search = ''
})

const links = () =>
  screen.getByRole('navigation', { name: 'Feed and sort' }).querySelectorAll('a[href]')

describe('FeedSwitcher', () => {
  it('names the feed and its sort, defaulting to Best on Home', () => {
    render(<FeedSwitcher />)
    const button = screen.getByRole('button', { name: /Home.*Best/ })
    const menu = document.getElementById(button.getAttribute('popovertarget')!)!
    expect(menu.getAttribute('popover')).toBe('auto')
    expect(button.closest('[data-feed-switcher]')).not.toBeNull()
  })

  it('links the three feeds and the sorts of the current one, marking both', () => {
    nav.search = 'sort=new'
    render(<FeedSwitcher />)
    expect(screen.getByRole('button', { name: /Home.*New/ })).toBeTruthy()
    const hrefs = [...links()].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/home',
      '/r/popular',
      '/r/all',
      '/home',
      '/home?sort=hot',
      '/home?sort=new',
      '/home?sort=top&t=week',
      '/home?sort=rising',
    ])
    const current = [...links()]
      .filter((a) => a.hasAttribute('aria-current'))
      .map((a) => `${a.textContent} ${a.getAttribute('aria-current')}`)
    // Only the sort link points at this exact page.
    expect(current).toEqual(['Home true', 'New page'])
  })

  it('names the feed and sort in full, whatever the layout shows', () => {
    render(<FeedSwitcher />)
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Home feed, sorted by Best')
  })

  it('lists the time ranges while the sort uses one', () => {
    nav.search = 'sort=top&t=day'
    render(<FeedSwitcher />)
    const times = screen.getByRole('list', { name: 'Time' }).querySelectorAll('a')
    expect([...times].map((a) => a.getAttribute('href'))).toEqual([
      '/home?sort=top&t=hour',
      '/home?sort=top&t=day',
      '/home?sort=top&t=week',
      '/home?sort=top&t=month',
      '/home?sort=top&t=year',
      '/home?sort=top&t=all',
    ])
    expect(screen.getByRole('link', { name: 'Today' }).getAttribute('aria-current')).toBe('page')
  })

  it('has no time ranges for sorts without one', () => {
    render(<FeedSwitcher />)
    expect(screen.queryByRole('list', { name: 'Time' })).toBeNull()
  })

  it('offers Popular and All without Best, and keeps the time range on Top', () => {
    nav.pathname = '/r/popular'
    nav.search = 'sort=top&t=day'
    render(<FeedSwitcher />)
    expect(screen.getByRole('button', { name: /Popular.*Top/ })).toBeTruthy()
    const hrefs = [...links()].map((a) => a.getAttribute('href'))
    expect(hrefs.slice(3, 7)).toEqual([
      '/r/popular',
      '/r/popular?sort=new',
      '/r/popular?sort=top&t=day',
      '/r/popular?sort=rising',
    ])
  })

  it('renders nothing away from the three feeds', () => {
    for (const pathname of ['/r/pics', '/search', '/saved']) {
      nav.pathname = pathname
      const { container } = render(<FeedSwitcher />)
      expect(container.innerHTML).toBe('')
      cleanup()
    }
  })

  it('closes after a link is chosen', () => {
    render(<FeedSwitcher />)
    const button = screen.getByRole('button', { name: /Home.*Best/ })
    const menu = document.getElementById(button.getAttribute('popovertarget')!)!
    const hide = vi.fn()
    menu.hidePopover = hide
    fireEvent.click(screen.getByRole('link', { name: 'Hot' }))
    expect(hide).toHaveBeenCalled()
  })
})
