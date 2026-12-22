// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BottomTabs, type BottomTab } from '@/components/design/shell/bottom-tabs'
import { Icon, type IconName } from '@/components/design/ui/icon'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

function tabs(current: BottomTab['icon'] | 'none' = 'home', avatar?: string | null): BottomTab[] {
  const all: Omit<BottomTab, 'current'>[] = [
    { href: '/home', label: 'Home', icon: 'home' },
    { href: '/subreddits', label: 'Communities', icon: 'communities' },
    { href: '/search', label: 'Search', icon: 'search' },
    { href: '/saved', label: 'Saved', icon: 'saved' },
    { href: '/user/greg', label: 'You', icon: 'you', avatar },
  ]
  return all.map((tab) => ({ ...tab, current: tab.icon === current }))
}

function pathOf(label: string) {
  return screen.getByRole('link', { name: label }).querySelector('path')!.getAttribute('d')
}

function iconPath(name: IconName) {
  const { container } = render(<Icon name={name} />)
  const d = container.querySelector('path')!.getAttribute('d')
  cleanup()
  return d
}

describe('bottom tabs', () => {
  it('renders one navigation landmark named Main', () => {
    render(<BottomTabs tabs={tabs()} />)
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })

  it('links every tab to its page with its label visible', () => {
    render(<BottomTabs tabs={tabs()} />)
    for (const [label, href] of [
      ['Home', '/home'],
      ['Communities', '/subreddits'],
      ['Search', '/search'],
      ['Saved', '/saved'],
      ['You', '/user/greg'],
    ]) {
      const link = screen.getByRole('link', { name: label })
      expect(link.getAttribute('href')).toBe(href)
      expect(link.textContent).toBe(label)
    }
  })

  it('marks only the current tab as the current page', () => {
    render(<BottomTabs tabs={tabs('saved')} />)
    const marked = screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'))
    expect(marked.map((link) => link.textContent)).toEqual(['Saved'])
    expect(marked[0]?.getAttribute('aria-current')).toBe('page')
  })

  it('draws the filled icon on the current tab only', () => {
    const expected = [iconPath('saved-filled'), iconPath('home'), iconPath('search')]
    render(<BottomTabs tabs={tabs('saved')} />)
    expect([pathOf('Saved'), pathOf('Home'), pathOf('Search')]).toEqual(expected)
  })

  it('shows the profile picture instead of the icon when a tab has one', () => {
    render(<BottomTabs tabs={tabs('home', '/avatar.jpg')} />)
    const you = screen.getByRole('link', { name: 'You' })
    expect(you.querySelector('img')).toBeTruthy()
    expect(you.querySelector('svg')).toBeNull()
    expect(screen.getByRole('link', { name: 'Home' }).querySelector('img')).toBeNull()
  })

  it('shows the icon when a tab has no profile picture', () => {
    render(<BottomTabs tabs={tabs('home', null)} />)
    const you = screen.getByRole('link', { name: 'You' })
    expect(you.querySelector('img')).toBeNull()
    expect(you.querySelector('svg')).toBeTruthy()
  })

  it('draws a slot the caller gives in place of the icon and the picture', () => {
    const list = tabs('home', '/avatar.jpg').map((tab) =>
      tab.icon === 'you' ? { ...tab, picture: <b data-testid="slot" /> } : tab,
    )
    render(<BottomTabs tabs={list} />)
    const you = screen.getByRole('link', { name: 'You' })
    expect(you.querySelector('[data-testid="slot"]')).toBeTruthy()
    expect(you.querySelector('img')).toBeNull()
    expect(you.querySelector('svg')).toBeNull()
  })

  it('has a button named Show tabs that calls onShow', () => {
    const onShow = vi.fn()
    render(<BottomTabs onShow={onShow} shrunk tabs={tabs()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show tabs' }))
    expect(onShow).toHaveBeenCalledTimes(1)
  })

  it('keeps both the bar and the button in the markup', () => {
    render(<BottomTabs tabs={tabs()} />)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getAllByRole('link')).toHaveLength(5)
    expect(within(nav).getAllByRole('button')).toHaveLength(1)
  })

  it('calls onCurrent for the current tab only', () => {
    const onCurrent = vi.fn()
    render(<BottomTabs onCurrent={onCurrent} tabs={tabs('search')} />)
    fireEvent.click(screen.getByRole('link', { name: 'Home' }))
    expect(onCurrent).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Search' }))
    expect(onCurrent).toHaveBeenCalledTimes(1)
  })

  it("shows the current tab's filled icon on the button", () => {
    const expected = iconPath('communities-filled')
    render(<BottomTabs shrunk tabs={tabs('communities')} />)
    const button = screen.getByRole('button', { name: 'Show tabs' })
    expect(button.querySelector('path')!.getAttribute('d')).toBe(expected)
  })

  it('shows the filled home icon on the button when no tab is current', () => {
    const expected = iconPath('home-filled')
    render(<BottomTabs shrunk tabs={tabs('none')} />)
    const button = screen.getByRole('button', { name: 'Show tabs' })
    expect(button.querySelector('path')!.getAttribute('d')).toBe(expected)
  })

  it("shows the current tab's picture on the button", () => {
    render(<BottomTabs shrunk tabs={tabs('you', '/avatar.jpg')} />)
    const button = screen.getByRole('button', { name: 'Show tabs' })
    expect(button.querySelector('img')).toBeTruthy()
  })

  it('renders on the server as plain markup with no script', async () => {
    const html = await renderServer(<BottomTabs tabs={tabs()} />)
    expect(html).toMatch(/^<nav/)
    expect(html).not.toMatch(/<script/)
  })
})
