// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { NavSection } from '@/components/design/shell/nav-list'
import { SidebarNav } from '@/components/islands/sidebar-nav'

vi.mock('next/navigation', () => ({ usePathname: () => '/r/Baking' }))

const MANAGE = { href: '/subreddits', label: 'Manage communities' }
const SECTIONS: NavSection[] = [
  {
    open: true,
    title: 'Communities',
    rows: [
      MANAGE,
      { href: '/r/houseplants', label: 'r/houseplants' },
      { href: '/r/Baking', label: 'r/Baking' },
    ],
  },
]

function show(sections = SECTIONS) {
  return render(
    <SidebarNav
      filter={{ keep: MANAGE.href, section: 'Communities' }}
      ignore={[MANAGE.href]}
      rows={[]}
      sections={sections}
    />,
  )
}

const box = () => screen.getByRole('searchbox', { name: 'Filter sidebar communities' })
const type = (value: string) => fireEvent.change(box(), { target: { value } })
const shown = () => screen.getAllByRole('link').map((link) => link.textContent)
const details = () => document.querySelector('details')!
const status = () => screen.getByRole('status').textContent

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('filtering communities in the sidebar', () => {
  it('names its box for the sidebar, apart from the page filter', () => {
    show()
    expect(box().getAttribute('placeholder')).toBe('Filter communities')
  })

  it('narrows the rows at once, keeping the manage row and the current mark', () => {
    show()
    type('r/BAK')
    expect(shown()).toEqual(['Manage communities', 'r/Baking'])
    expect(screen.getByRole('link', { name: 'r/Baking' }).getAttribute('aria-current')).toBe('page')
  })

  it('opens a closed section to show a match, and closes it again when cleared', () => {
    show()
    details().open = false
    type('bak')
    expect(details().open).toBe(true)
    type('')
    expect(details().open).toBe(false)
  })

  it('says in words that nothing matches', () => {
    show()
    type('zzz')
    expect(screen.getByText('No communities match "zzz".')).toBeTruthy()
    expect(shown()).toEqual(['Manage communities'])
  })

  it('clears on Escape, and lets Escape through once empty', () => {
    show()
    type('bak')
    expect(fireEvent.keyDown(box(), { key: 'Escape' })).toBe(false)
    expect((box() as HTMLInputElement).value).toBe('')
    expect(shown()).toHaveLength(3)
    expect(fireEvent.keyDown(box(), { key: 'Escape' })).toBe(true)
  })

  it('clears with the Clear filter button and keeps focus in the box', () => {
    show()
    type('bak')
    fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(shown()).toHaveLength(3)
    expect(document.activeElement).toBe(box())
  })

  it('announces the result once typing pauses, not on every key', () => {
    show()
    type('b')
    act(() => vi.advanceTimersByTime(200))
    type('ba')
    act(() => vi.advanceTimersByTime(400))
    expect(status()).toBe('')
    act(() => vi.advanceTimersByTime(200))
    expect(status()).toBe('1 community matches')
    type('')
    expect(status()).toBe('')
  })

  it('has no box when there are no communities', () => {
    show([{ open: true, rows: [MANAGE], title: 'Communities' }])
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})
