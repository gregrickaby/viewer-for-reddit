// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Tabs } from '@/components/design/tabs'

afterEach(cleanup)

const TABS = [
  { href: '/r/PlantClinic', label: 'Posts', current: false },
  { href: '/r/PlantClinic/comments', label: 'Comments', current: true },
  { href: '/r/PlantClinic/about', label: 'About', current: false },
]

describe('tabs', () => {
  it('renders a navigation landmark with the given label', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    const nav = screen.getByRole('navigation', { name: 'Community pages' })
    expect(nav.tagName).toBe('NAV')
    expect(nav.getAttribute('aria-label')).toBe('Community pages')
  })

  it('renders one link per tab with its href and label', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(3)
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Posts', '/r/PlantClinic'],
      ['Comments', '/r/PlantClinic/comments'],
      ['About', '/r/PlantClinic/about'],
    ])
  })

  it('marks only the current tab with aria-current page', () => {
    render(<Tabs label="Community pages" tabs={TABS} />)
    expect(screen.getByRole('link', { name: 'Comments' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Posts' }).hasAttribute('aria-current')).toBe(false)
    expect(screen.getByRole('link', { name: 'About' }).hasAttribute('aria-current')).toBe(false)
  })

  it('does not use the tablist pattern for page navigation', () => {
    const { container } = render(<Tabs label="Community pages" look="pill" tabs={TABS} />)
    expect(container.querySelector('[role="tablist"]')).toBeNull()
    expect(container.querySelector('[role="tab"]')).toBeNull()
    expect(container.querySelector('[aria-selected]')).toBeNull()
  })

  it('shows a count inside the link text when given', () => {
    render(
      <Tabs
        label="Community pages"
        tabs={[
          { href: '/r/PlantClinic', label: 'Posts', count: '42', current: true },
          { href: '/r/PlantClinic/comments', label: 'Comments', count: '0', current: false },
        ]}
      />,
    )
    expect(screen.getByRole('link', { name: 'Posts 42' }).textContent).toBe('Posts 42')
    expect(screen.getByRole('link', { name: 'Comments 0' }).textContent).toBe('Comments 0')
  })

  it('renders nothing when tabs is empty', () => {
    const { container } = render(<Tabs label="Community pages" tabs={[]} />)
    expect(container.querySelector('nav')).toBeNull()
  })

  it('adds the pill class for the pill look', () => {
    const { container } = render(<Tabs label="Community pages" look="pill" tabs={TABS} />)
    expect(container.querySelector('nav')?.className).toContain('pill')
  })

  it('adds the underline class for the underline look', () => {
    const { container } = render(<Tabs label="Community pages" look="underline" tabs={TABS} />)
    expect(container.querySelector('nav')?.className).toContain('underline')
  })

  it('is a server component with no use client directive', () => {
    const source = readFileSync(resolve(process.cwd(), 'components/design/tabs.tsx'), 'utf8')
    expect(source).not.toMatch(/^\s*['"]use client['"]/)
  })
})
