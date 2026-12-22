import type { ReactElement } from 'react'
// @vitest-environment happy-dom
import { act, cleanup } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BottomTab } from '@/components/design/shell/bottom-tabs'
import type { NavRow } from '@/components/design/shell/nav-list'

const nav = { pathname: '/r/pics' }
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))

const ROWS: NavRow[] = [
  { href: '/r/pics', label: 'r/pics' },
  { href: '/r/news', label: 'r/news' },
]

/**
 * Loads the islands as a browser does: `entry` is the document's navigation timing entry (none
 * when the browser has no entry), and the location already names the page navigated to since.
 */
async function loadIslands(entry: string | null, location: string) {
  vi.resetModules()
  history.replaceState(null, '', location)
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue(
    entry ? ([{ name: entry }] as unknown as PerformanceEntryList) : [],
  )
  const { SidebarNav } = await import('@/components/islands/sidebar-nav')
  const { BottomBar } = await import('@/components/islands/bottom-bar')
  return { BottomBar, SidebarNav }
}

/** Server-renders `element` for `served`, then hydrates it after the router moved to `later`. */
async function hydrateAfterNavigation(
  entry: string | null,
  served: string,
  later: string,
  element: (islands: Awaited<ReturnType<typeof loadIslands>>) => ReactElement,
) {
  nav.pathname = served
  const host = document.createElement('div')
  host.innerHTML = renderToString(element(await loadIslands(entry, served)))
  document.body.append(host)
  nav.pathname = later
  const islands = await loadIslands(entry, later)
  await act(async () => {
    hydrateRoot(host, element(islands))
  })
  return host
}

const TABS: BottomTab[] = [
  { href: '/home', label: 'Home', icon: 'home', current: false },
  { href: '/r/pics', label: 'Pics', icon: 'communities', current: false },
]

const currentRows = (root: ParentNode) =>
  [...root.querySelectorAll('a[aria-current="page"]')].map((row) => row.getAttribute('href'))

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  nav.pathname = '/r/pics'
})

describe('hydration after a navigation made before the HTML hydrated', () => {
  it('hydrates the sidebar as the server rendered it, then follows the router', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const host = await hydrateAfterNavigation(
      'https://x.test/r/pics?a=1#b',
      '/r/pics',
      '/r/news',
      ({ SidebarNav }) => <SidebarNav rows={ROWS} sections={[]} />,
    )

    expect(errors.mock.calls.map((call) => String(call[0]))).toEqual([])
    expect(currentRows(host)).toEqual(['/r/news'])
  })

  it('hydrates the bottom bar as the server rendered it, then follows the router', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const host = await hydrateAfterNavigation(
      'https://x.test/home',
      '/home',
      '/r/pics',
      ({ BottomBar }) => <BottomBar tabs={TABS} />,
    )

    expect(errors.mock.calls.map((call) => String(call[0]))).toEqual([])
    expect(
      [...host.querySelectorAll('a[aria-current]')].map((a) => a.getAttribute('href')),
    ).toEqual(['/r/pics'])
  })

  it('follows the router when the browser has no navigation entry', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const host = await hydrateAfterNavigation(null, '/r/news', '/r/news', ({ SidebarNav }) => (
      <SidebarNav rows={ROWS} sections={[]} />
    ))

    expect(errors.mock.calls.map((call) => String(call[0]))).toEqual([])
    expect(currentRows(host)).toEqual(['/r/news'])
  })
})
