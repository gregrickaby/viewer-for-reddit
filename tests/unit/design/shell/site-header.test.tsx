import Link from 'next/link'
import type { ReactNode } from 'react'
// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Wordmark } from '@/components/brand/wordmark'
import { SiteHeader } from '@/components/design/shell/site-header'
import { ICON_NAMES } from '@/components/design/ui/icon'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

function header(extra: { menu?: ReactNode; searchLink?: ReactNode } = {}) {
  return (
    <SiteHeader
      account={<button type="button">Account</button>}
      brand={
        <Link href="/">
          <Wordmark />
        </Link>
      }
      search={<form role="search"></form>}
      settings={<button type="button">Gear</button>}
      {...extra}
    />
  )
}

describe('site header', () => {
  it('renders one banner landmark', () => {
    render(header())
    expect(screen.getAllByRole('banner')).toHaveLength(1)
  })

  it('shows every slot it is given', () => {
    render(
      header({
        menu: <button type="button">Open sidebar</button>,
        searchLink: <Link href="/search">Search</Link>,
      }),
    )
    for (const name of ['Reddit Viewer', 'Search', 'Gear', 'Account', 'Open sidebar']) {
      expect(
        screen.getByRole(name === 'Reddit Viewer' || name === 'Search' ? 'link' : 'button', {
          name,
        }),
      ).toBeTruthy()
    }
    expect(screen.getByRole('search')).toBeTruthy()
  })

  it('adds nothing for a search link or a menu left out', () => {
    const { container } = render(header())
    expect(screen.queryByRole('link', { name: 'Search' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open sidebar' })).toBeNull()
    expect(container.querySelectorAll('header > *')).toHaveLength(3)
    expect(container.querySelectorAll('button')).toHaveLength(2)
  })

  it('keeps the tab order: menu, brand, search, settings, account', () => {
    const { container } = render(header({ menu: <button type="button">Open sidebar</button> }))
    const names = [...container.querySelectorAll('a, button')].map((item) => item.textContent)
    expect(names).toEqual(['Open sidebar', 'Reddit Viewer', 'Gear', 'Account'])
    const parts = [...container.querySelectorAll('header *')]
    expect(parts.indexOf(container.querySelector('form')!)).toBeGreaterThan(
      parts.indexOf(container.querySelector('a')!),
    )
    expect(parts.indexOf(container.querySelector('form')!)).toBeLessThan(
      parts.indexOf(screen.getByRole('button', { name: 'Gear' })),
    )
  })

  it('renders on the server as plain markup with no script', async () => {
    const html = await renderServer(header())
    expect(html).toMatch(/^<header/)
    expect(html).not.toMatch(/<script/)
  })

  it('has a menu icon for the sidebar button', () => {
    expect(ICON_NAMES).toContain('menu')
  })
})
