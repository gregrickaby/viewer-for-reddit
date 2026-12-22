import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SearchBox } from '@/components/design/search/search-box'
import { NavList, type NavRow, type NavSection } from '@/components/design/shell/nav-list'
import { Sidebar, SidebarButton, SidebarToggleButton } from '@/components/design/shell/sidebar'
import { SiteHeader } from '@/components/design/shell/site-header'
import {
  boxOf,
  byTheme,
  clickAt,
  comparesLooks,
  expectApprovedLook,
  hoverWithMouse,
  interact,
  pressKey,
  withMoves,
  atRest,
} from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

// The sidebar shows from 1200px, so the Storybook UI opens these stories at the desktop size. The
// panel stories need the Menu button, which shows from 768px to 1199px. The test projects pin
// their own viewport, so they keep it.
function inUi(viewport: string) {
  return '__vitest_browser__' in globalThis
    ? {}
    : { globals: { viewport: { value: viewport, isRotated: false } } }
}

const meta = preview.meta({
  title: 'Organisms/Sidebar',
  component: Sidebar,
  ...inUi('desktop'),
  parameters: { layout: 'fullscreen' },
})

const CARD = ['rgb(255, 255, 255)', 'rgb(14, 17, 19)'] as const
const ACTION_FILL = ['rgb(229, 235, 238)', 'rgb(42, 50, 54)'] as const
const NAV_HOVER = ['rgb(246, 248, 249)', 'rgb(33, 39, 42)'] as const
const NAV_HEADING = ['rgb(87, 111, 118)', 'rgb(116, 135, 145)'] as const
const TEXT_PLAIN = ['rgb(24, 28, 31)', 'rgb(219, 228, 233)'] as const
const HOVER_TEXT = ['rgb(0, 0, 0)', 'rgb(255, 255, 255)'] as const
const FOCUS = ['rgb(1, 102, 141)', 'rgb(2, 185, 251)'] as const
const DIVIDER = ['rgba(0, 0, 0, 0.2)', 'rgba(255, 255, 255, 0.2)'] as const
const CLEAR = 'rgba(0, 0, 0, 0)'

const TOP_ROWS: NavRow[] = [
  { current: true, href: '/', icon: 'home-filled', label: 'Home' },
  { href: '/r/popular', icon: 'popular', label: 'Popular' },
  { href: '/r/all', icon: 'all', label: 'All' },
  { href: '/explore', icon: 'communities', label: 'Explore' },
]

const CREATE_FEED: NavRow = { href: '/multis#new-feed', icon: 'add', label: 'Create Custom Feed' }
const MANAGE_FEEDS: NavRow = { href: '/multis', icon: 'settings', label: 'Manage custom feeds' }

const SECTIONS: NavSection[] = [
  {
    open: true,
    title: 'Custom Feeds',
    rows: [
      CREATE_FEED,
      { href: '/custom-feeds/cozy-corners', label: 'Cozy corners', src: sampleAvatar(1) },
      { href: '/custom-feeds/weekend-projects', label: 'Weekend projects', src: sampleAvatar(2) },
      { href: '/custom-feeds/bread-and-pastry', label: 'Bread and pastry', src: sampleAvatar(3) },
      MANAGE_FEEDS,
    ],
  },
  {
    open: false,
    title: 'Recent',
    rows: [
      { href: '/r/houseplants', label: 'r/houseplants', src: sampleAvatar(4) },
      { href: '/r/Breadit', label: 'r/Breadit', src: sampleAvatar(1) },
      { href: '/r/MechanicalKeyboards', label: 'r/MechanicalKeyboards', src: sampleAvatar(2) },
    ],
  },
  {
    open: true,
    title: 'Communities',
    rows: [
      { href: '/r/CozyPlaces', label: 'r/CozyPlaces', src: sampleAvatar(1) },
      { href: '/r/woodworking', label: 'r/woodworking', src: sampleAvatar(2) },
      { href: '/r/houseplants', label: 'r/houseplants', src: sampleAvatar(3) },
      { href: '/r/Baking', label: 'r/Baking', src: sampleAvatar(4) },
      { href: '/r/Visiblemending', label: 'r/Visiblemending', src: sampleAvatar(1) },
      { href: '/r/Astronomy', label: 'r/Astronomy', src: sampleAvatar(2) },
      { color: '#ff4500', href: '/r/AskReddit', label: 'r/AskReddit' },
    ],
  },
]

const COMMUNITY_NAMES = [
  'AskReddit',
  'todayilearned',
  'worldnews',
  'science',
  'technology',
  'gaming',
  'movies',
  'music',
  'books',
  'food',
  'Cooking',
  'Baking',
  'woodworking',
  'houseplants',
  'Gardening',
  'NaturePhotos',
  'Landscapes',
  'CozyPlaces',
  'Art',
  'Design',
  'Architecture',
  'History',
  'space',
  'Astronomy',
  'physics',
  'chemistry',
  'math',
  'programming',
  'webdev',
  'linux',
  'apple',
  'android',
  'MechanicalKeyboards',
  'buildapc',
  'photography',
  'videography',
  'Filmmakers',
  'Screenwriting',
  'writing',
  'booksuggestions',
  'Fantasy',
  'printSF',
  'boardgames',
  'DnD',
  'puzzles',
  'knitting',
  'crochet',
  'Visiblemending',
  'sewing',
  'leathercraft',
  'DIY',
  'HomeImprovement',
  'InteriorDesign',
  'urbanplanning',
  'bicycling',
  'running',
  'hiking',
  'camping',
  'backpacking',
  'travel',
] as const

const MANY_SECTIONS: NavSection[] = [
  {
    open: true,
    title: 'Communities',
    rows: COMMUNITY_NAMES.map((name, index) => ({
      href: `/r/${name}`,
      label: `r/${name}`,
      src: sampleAvatar((index % 4) + 1),
    })),
  },
]

const LONG_SECTIONS: NavSection[] = [
  {
    open: true,
    title: 'Custom Feeds',
    rows: [
      CREATE_FEED,
      {
        href: '/custom-feeds/slow-weekends',
        label: 'Slow weekend projects for tiny apartments and rented kitchens',
        src: sampleAvatar(2),
      },
      {
        href: '/custom-feeds/bread',
        label: 'Bread, pastries, and long fermentations',
        src: sampleAvatar(3),
      },
      MANAGE_FEEDS,
    ],
  },
  {
    open: true,
    title: 'Communities',
    rows: [
      {
        href: '/r/WhatCouldGoWrongWithDIYHomeRenovations',
        label: 'r/WhatCouldGoWrongWithDIYHomeRenovations',
        src: sampleAvatar(4),
      },
      { href: '/r/Visiblemending', label: 'r/Visiblemending', src: sampleAvatar(1) },
    ],
  },
]

const CLOSED_SECTIONS: NavSection[] = SECTIONS.map((section) =>
  section.title === 'Custom Feeds' ? { ...section, open: false } : section,
)

const OPENED_SECTIONS: NavSection[] = SECTIONS.map((section) =>
  section.title === 'Recent' ? { ...section, open: true } : section,
)

const NO_CURRENT_ROWS: NavRow[] = TOP_ROWS.map((row) => ({ ...row, current: false }))

const OTHER_CURRENT_SECTIONS: NavSection[] = SECTIONS.map((section) => ({
  ...section,
  rows: section.rows.map((row) => ({ ...row, current: row.href === '/r/woodworking' })),
}))

const NO_CUSTOM_SECTIONS: NavSection[] = [
  ...SECTIONS.filter((section) => section.title !== 'Custom Feeds'),
  { open: true, rows: [], title: 'Empty section' },
]

function Stage({
  children,
  id,
  menu = false,
  toggle,
}: {
  children: ReactNode
  id: string
  menu?: boolean
  toggle?: ReactNode
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minBlockSize: '100vh' }}>
      <SiteHeader
        account={<Action aria-label="Account" icon="you" place="header" />}
        brand={<Link href="/">Reddit Viewer</Link>}
        menu={menu ? <SidebarButton id={id} /> : undefined}
        search={<SearchBox action="/search" />}
        settings={<Action aria-label="Settings" icon="settings" place="header" />}
      />
      <div style={{ display: 'flex', flex: 1, alignItems: 'flex-start', minBlockSize: 0 }}>
        <Sidebar id={id} toggle={toggle}>
          {children}
        </Sidebar>
        <main
          style={{
            flex: 1,
            minInlineSize: 0,
            padding: 24,
            color: 'var(--text-body)',
            font: 'var(--type-body)',
          }}
        >
          <p>Posts from the communities you follow show here.</p>
        </main>
      </div>
    </div>
  )
}

function sidebarIn(canvasElement: HTMLElement) {
  const nav = canvasElement.querySelector<HTMLElement>('nav[aria-label="Main"]')
  if (!nav) throw new Error('The sidebar is missing')
  return nav
}

/** The box inside the sidebar that scrolls, so the line on the sidebar's edge stays put. */
function scrollerOf(nav: HTMLElement) {
  return nav.firstElementChild as HTMLElement
}

function summaryOf(nav: HTMLElement, title: string) {
  const summary = [...nav.querySelectorAll<HTMLElement>('summary')].find(
    (item) => item.textContent?.trim() === title,
  )
  if (!summary) throw new Error(`The section "${title}" is missing`)
  return summary
}

async function waitForTheme() {
  const expected = import.meta.env.SB_THEME
  if (expected) await waitFor(() => expect(document.documentElement.dataset.theme).toBe(expected))
}

async function expectPhoneHidden(canvasElement: HTMLElement) {
  if (window.innerWidth >= 768) return false
  const nav = sidebarIn(canvasElement)
  await expect(nav).not.toBeVisible()
  await expect(getComputedStyle(nav).display).toBe('none')
  return true
}

function countsOf(rows: NavRow[], sections: NavSection[]) {
  const nonEmpty = sections.filter((section) => section.rows.length > 0)
  const open = nonEmpty.filter((section) => section.open)
  return {
    lists: (rows.length > 0 ? 1 : 0) + nonEmpty.length,
    links: rows.length + nonEmpty.reduce((total, section) => total + section.rows.length, 0),
    visibleLinks: rows.length + open.reduce((total, section) => total + section.rows.length, 0),
  }
}

async function setTestViewport(width: number, height: number) {
  if (!('__vitest_browser__' in globalThis)) return async () => {}
  const { page } = await import('vitest/browser')
  const previous = { height: window.innerHeight, width: window.innerWidth }
  await page.viewport(width, height)
  return async () => {
    await page.viewport(previous.width, previous.height)
  }
}

/**
 * Compares the sidebar with its approved picture once the photos are in and nothing is hovered,
 * focused or scrolled.
 */
async function expectSidebarLook(canvasElement: HTMLElement, nav: HTMLElement, name: string) {
  if (!comparesLooks()) return
  // Photos in a closed section are lazy and never load.
  await waitFor(() =>
    expect(
      [...nav.querySelectorAll('img')]
        .filter((image) => !image.closest('details:not([open])'))
        .every((image) => image.complete && image.naturalWidth > 0),
    ).toBe(true),
  )
  await hoverWithMouse(canvasElement.querySelector('main p')!)
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  scrollerOf(nav).scrollTop = 0
  window.scrollTo(0, 0)
  await expectApprovedLook(canvasElement, name, { element: nav, forcedStates: false })
}

async function pressButton(button: HTMLButtonElement, nav: HTMLElement) {
  const rect = button.getBoundingClientRect()
  if (await clickAt(rect.left + rect.width / 2, rect.top + rect.height / 2)) return
  if (button.checkVisibility()) {
    button.click()
    return
  }
  nav.showPopover()
}

/**
 * Checks the sidebar's box, roles, row boxes and colors at the width the story runs at.
 */
async function expectSidebar(
  canvasElement: HTMLElement,
  { rows, sections }: { rows: NavRow[]; sections: NavSection[] },
) {
  await waitForTheme()
  const nav = sidebarIn(canvasElement)
  const style = getComputedStyle(nav)
  const counts = countsOf(rows, sections)

  await expect(nav.tagName).toBe('NAV')
  await expect(nav).toHaveAttribute('aria-label', 'Main')
  await expect(nav).toHaveAttribute('popover', 'auto')
  await expect(nav.id).not.toBe('')
  await expect(nav).toBeVisible()

  const rect = nav.getBoundingClientRect()
  await expect(Math.round(rect.width)).toBe(272)
  await expect(rect.width).toBeLessThanOrEqual(document.documentElement.clientWidth)
  await expect(style.backgroundColor).toBe(byTheme(...CARD))
  await expect(style.borderRightWidth).toBe('1px')
  await expect(style.borderRightColor).toBe(byTheme(...DIVIDER))
  await expect(style.overflowY).toBe('hidden')

  const scroller = scrollerOf(nav)
  const inner = getComputedStyle(scroller)
  await expect(inner.paddingTop).toBe('16px')
  await expect(inner.paddingBottom).toBe('16px')
  await expect(inner.paddingLeft).toBe('16px')
  await expect(inner.paddingRight).toBe('24px')
  await expect(inner.overflowY).toBe('scroll')
  await expect(inner.overflowX).toBe('hidden')
  await expect(inner.overscrollBehavior).toBe('contain')
  await expect(inner.scrollbarWidth).toBe('thin')
  await expect(inner.scrollbarGutter).toBe('stable')
  await expect(Math.round(scroller.getBoundingClientRect().height)).toBe(Math.round(rect.height))

  if (window.innerWidth >= 1200) {
    await expect(style.position).toBe('sticky')
    await expect(Math.round(rect.top)).toBe(57)
    const height = document.documentElement.clientHeight - 57
    await expect(Math.abs(rect.height - height)).toBeLessThanOrEqual(1)
  }

  const allLists = within(nav).getAllByRole('list', { hidden: true })
  await expect(allLists).toHaveLength(counts.lists)
  const allLinks = within(nav).getAllByRole('link', { hidden: true })
  await expect(allLinks).toHaveLength(counts.links)
  const allItems = within(nav).getAllByRole('listitem', { hidden: true })
  await expect(allItems).toHaveLength(counts.links)
  for (const list of allLists) {
    for (const child of list.children) await expect(child.tagName).toBe('LI')
  }

  const visibleLinks = allLinks.filter((link) => link.checkVisibility())
  await expect(visibleLinks).toHaveLength(counts.visibleLinks)
  const current = nav.querySelectorAll('a[aria-current="page"]')
  await expect(current).toHaveLength(1)
  await expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1)

  for (const link of visibleLinks) {
    const linkStyle = getComputedStyle(link)
    await expect(link.closest('li')).not.toBeNull()
    await expect(Math.round(link.getBoundingClientRect().height)).toBe(40)
    await expect(linkStyle.borderRadius).toBe('8px')
    await expect(linkStyle.fontSize).toBe('14px')
    await expect(linkStyle.lineHeight).toBe('20px')
    await expect(linkStyle.fontWeight).toBe('400')
    await expect(linkStyle.textDecorationLine).toBe('none')
    await expect(linkStyle.color).toBe(byTheme(...TEXT_PLAIN))
    const label = link.lastElementChild as HTMLElement
    const labelStyle = getComputedStyle(label)
    await expect(labelStyle.color).toBe(byTheme(...TEXT_PLAIN))
    await expect(labelStyle.textOverflow).toBe('ellipsis')
    await expect(labelStyle.whiteSpace).toBe('nowrap')
  }

  for (const summary of nav.querySelectorAll<HTMLElement>('summary')) {
    await expect(Math.round(summary.getBoundingClientRect().height)).toBe(40)
    const heading = summary.firstElementChild as HTMLElement
    const chevron = summary.lastElementChild as HTMLElement
    const headingStyle = getComputedStyle(heading)
    await expect(headingStyle.color).toBe(byTheme(...NAV_HEADING))
    await expect(headingStyle.fontSize).toBe('12px')
    await expect(headingStyle.lineHeight).toBe('16px')
    await expect(headingStyle.fontWeight).toBe('600')
    await expect(headingStyle.textTransform).toBe('uppercase')
    await expect(headingStyle.letterSpacing).toBe('1.2px')
    await expect(boxOf(chevron.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
    await expect(boxOf(chevron)).toEqual({ width: 24, height: 24 })
  }

  return nav
}

/**
 * Home is current in the top rows, Custom Feeds and Communities are open and Recent is closed.
 *
 * @summary the sidebar with Home current
 */
export const Default = meta.story({
  render: () => (
    <Stage id="sidebar-story-default">
      <NavList rows={TOP_ROWS} sections={SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: SECTIONS })
    const current = nav.querySelector<HTMLAnchorElement>('a[aria-current="page"]')!
    await expect(current).toHaveTextContent('Home')
    await expect(getComputedStyle(current).backgroundColor).toBe(byTheme(...ACTION_FILL))
    const currentLabel = current.lastElementChild as HTMLElement
    await expect(getComputedStyle(currentLabel).color).toBe(byTheme(...TEXT_PLAIN))

    const links = [...nav.querySelectorAll<HTMLAnchorElement>('a')]
    const popular = links.find((link) => link.textContent === 'Popular')!
    if (await hoverWithMouse(popular)) {
      await waitFor(() =>
        expect(getComputedStyle(popular).backgroundColor).toBe(byTheme(...NAV_HOVER)),
      )
      await waitFor(() =>
        expect(getComputedStyle(popular.lastElementChild!).color).toBe(byTheme(...HOVER_TEXT)),
      )
      await hoverWithMouse(current)
      await waitFor(() =>
        expect(getComputedStyle(current).backgroundColor).toBe(byTheme(...ACTION_FILL)),
      )
      await waitFor(() => expect(getComputedStyle(currentLabel).color).toBe(byTheme(...HOVER_TEXT)))
    }

    const homeIcon = current.querySelector('svg')!
    await expect(boxOf(homeIcon)).toEqual({ width: 20, height: 20 })
    await expect(boxOf(homeIcon.parentElement!)).toEqual({ width: 32, height: 32 })

    const cozy = links.find((link) => link.textContent === 'r/CozyPlaces')!
    const picture = cozy.querySelector('img')!
    await expect(boxOf(picture)).toEqual({ width: 24, height: 24 })
    await expect(boxOf(picture.closest('span')!.parentElement!)).toEqual({ width: 32, height: 32 })

    const ask = links.find((link) => link.textContent === 'r/AskReddit')!
    const fallback = ask.querySelector('svg')!
    await expect(boxOf(fallback)).toEqual({ width: 24, height: 24 })
    await expect(boxOf(fallback.parentElement!)).toEqual({ width: 32, height: 32 })
    await expect(getComputedStyle(fallback.parentElement!).color).toBe('rgb(255, 69, 0)')

    const feeds = summaryOf(nav, 'Custom Feeds')
    await atRest(feeds)
    await waitFor(() =>
      expect(getComputedStyle(feeds.lastElementChild!).transform).toBe(
        'matrix(-1, 0, 0, -1, 0, 0)',
      ),
    )
    const recent = summaryOf(nav, 'Recent')
    await expect(getComputedStyle(recent.lastElementChild!).transform).toBe('none')

    const divider = nav.querySelector('hr')!
    const dividerStyle = getComputedStyle(divider)
    await expect(dividerStyle.marginTop).toBe('12px')
    await expect(dividerStyle.marginBottom).toBe('12px')
    await expect(dividerStyle.borderTopWidth).toBe('1px')
    await expectSidebarLook(canvasElement, nav, 'sidebar-default')
  },
})

/**
 * Custom Feeds is closed, so its rows and chevron are folded away while Communities stays open.
 *
 * @summary the sidebar with Custom Feeds closed
 */
export const ClosedSection = meta.story({
  name: 'Closed section',
  render: () => (
    <Stage id="sidebar-story-closed">
      <NavList rows={TOP_ROWS} sections={CLOSED_SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: CLOSED_SECTIONS })
    const feeds = summaryOf(nav, 'Custom Feeds')
    const details = feeds.closest('details')!
    await expect(details.open).toBe(false)
    for (const link of details.querySelectorAll('a')) await expect(link).not.toBeVisible()
    await expect(getComputedStyle(feeds.lastElementChild!).transform).toBe('none')
    const communities = summaryOf(nav, 'Communities').closest('details')!
    await expect(communities.open).toBe(true)
  },
})

/**
 * Recent is open, with all its rows visible and its chevron turned over.
 *
 * @summary the sidebar with Recent open
 */
export const OpenedSection = meta.story({
  name: 'Opened section',
  tags: HIDDEN,
  render: () => (
    <Stage id="sidebar-story-opened">
      <NavList rows={TOP_ROWS} sections={OPENED_SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: OPENED_SECTIONS })
    const recent = summaryOf(nav, 'Recent')
    const details = recent.closest('details')!
    await expect(details.open).toBe(true)
    const firstRow = details.querySelector('a')!
    await expect(firstRow).toBeVisible()
    await expect(Math.round(firstRow.getBoundingClientRect().height)).toBe(40)
    await waitFor(() =>
      expect(getComputedStyle(recent.lastElementChild!).transform).toBe(
        'matrix(-1, 0, 0, -1, 0, 0)',
      ),
    )
    await expectSidebarLook(canvasElement, nav, 'sidebar-opened-section')
  },
})

/**
 * A community row is current instead of Home.
 *
 * @summary the sidebar with a community current
 */
export const AnotherCurrentRow = meta.story({
  name: 'Another current row',
  tags: HIDDEN,
  render: () => (
    <Stage id="sidebar-story-current">
      <NavList rows={NO_CURRENT_ROWS} sections={OTHER_CURRENT_SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, {
      rows: NO_CURRENT_ROWS,
      sections: OTHER_CURRENT_SECTIONS,
    })
    const current = nav.querySelector<HTMLAnchorElement>('a[aria-current="page"]')!
    await expect(current).toHaveTextContent('r/woodworking')
    await expect(current.closest('details')).not.toBeNull()
    await expect(getComputedStyle(current).backgroundColor).toBe(byTheme(...ACTION_FILL))
    await expect(getComputedStyle(current.lastElementChild!).color).toBe(byTheme(...TEXT_PLAIN))
  },
})

/**
 * Long feed and community names stay on one line and end with an ellipsis, while rows stay 40px
 * tall and the sidebar stays 272px wide.
 *
 * @summary the sidebar with long names
 */
export const LongNames = meta.story({
  name: 'Long names',
  render: () => (
    <Stage id="sidebar-story-long">
      <NavList rows={TOP_ROWS} sections={LONG_SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: LONG_SECTIONS })
    const labels = [
      'Slow weekend projects for tiny apartments and rented kitchens',
      'r/WhatCouldGoWrongWithDIYHomeRenovations',
    ]
    for (const text of labels) {
      const link = [...nav.querySelectorAll<HTMLAnchorElement>('a')].find(
        (item) => item.textContent === text,
      )!
      const label = link.lastElementChild as HTMLElement
      const labelStyle = getComputedStyle(label)
      await expect(labelStyle.overflow).toBe('hidden')
      await expect(labelStyle.textOverflow).toBe('ellipsis')
      await expect(labelStyle.whiteSpace).toBe('nowrap')
      await expect(Math.round(link.getBoundingClientRect().height)).toBe(40)
      await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
    }
    await expect(nav.scrollWidth).toBeLessThanOrEqual(nav.clientWidth)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
    await expectSidebarLook(canvasElement, nav, 'sidebar-long-names')
  },
})

/**
 * Sixty communities make the sidebar taller than the window, so the sidebar scrolls inside
 * itself while the page stays put.
 *
 * @summary the sidebar with sixty communities
 */
export const ManyCommunities = meta.story({
  name: 'Many communities',
  tags: HIDDEN,
  render: () => (
    <Stage id="sidebar-story-many">
      <NavList rows={TOP_ROWS} sections={MANY_SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: MANY_SECTIONS })
    await expect(nav.querySelectorAll('li')).toHaveLength(64)
    const scroller = scrollerOf(nav)
    await waitFor(() => expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight))
    // No thumb until a mouse or keyboard focus is on the sidebar, and never a track.
    if (await hoverWithMouse(canvasElement.querySelector('main p')!)) {
      await waitFor(() =>
        expect(getComputedStyle(scroller).scrollbarColor).toBe(`${CLEAR} ${CLEAR}`),
      )
      await hoverWithMouse(scroller)
      await waitFor(() =>
        expect(getComputedStyle(scroller).scrollbarColor).toBe(`${byTheme(...DIVIDER)} ${CLEAR}`),
      )
      await hoverWithMouse(canvasElement.querySelector('main p')!)
    }
    scroller.querySelector('a')!.focus()
    await expect(getComputedStyle(scroller).scrollbarColor).toBe(`${byTheme(...DIVIDER)} ${CLEAR}`)
    // WebKit scrolls a focused link into view a moment later, which would undo the scroll below.
    ;(document.activeElement as HTMLElement).blur()
    const links = nav.querySelectorAll<HTMLAnchorElement>('a')
    const last = links[links.length - 1]!
    scroller.scrollTop = scroller.scrollHeight
    await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0))
    await waitFor(() =>
      expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        nav.getBoundingClientRect().bottom + 1,
      ),
    )
    await expect(window.scrollY).toBe(0)
  },
})

/**
 * No Custom Feeds section and an empty section are both absent, along with their dividers.
 *
 * @summary the sidebar with no Custom Feeds section
 */
export const NoCustomFeeds = meta.story({
  name: 'No custom feeds',
  render: () => (
    <Stage id="sidebar-story-nofeeds">
      <NavList rows={TOP_ROWS} sections={NO_CUSTOM_SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, {
      rows: TOP_ROWS,
      sections: NO_CUSTOM_SECTIONS,
    })
    const headings = [...nav.querySelectorAll('summary')].map((summary) =>
      summary.textContent?.trim(),
    )
    await expect(headings).toEqual(['Recent', 'Communities'])
    await expect(nav.querySelectorAll('details')).toHaveLength(2)
    await expect(nav.querySelectorAll('hr')).toHaveLength(2)
    await expect(nav.textContent).not.toContain('Custom Feeds')
    await expect(nav.textContent).not.toContain('Empty section')
    await expectSidebarLook(canvasElement, nav, 'sidebar-no-custom-feeds')
  },
})

/**
 * Top rows in one list and the sections in another: a line still opens the first section, and
 * the rest keep their lines between them.
 *
 * @summary the sidebar with rows and sections in separate lists
 */
export const SplitLists = meta.story({
  name: 'Rows then streamed sections',
  tags: HIDDEN,
  render: () => (
    <Stage id="sidebar-story-split">
      <NavList rows={TOP_ROWS} sections={[]} />
      <NavList leadingDivider rows={[]} sections={SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: SECTIONS })
    const firstSection = nav.querySelector('details')!
    const firstList = nav.querySelector('ul')!
    await expect(firstList.nextElementSibling?.tagName).toBe('HR')
    await expect(firstSection.previousElementSibling?.tagName).toBe('HR')
    await expect(nav.querySelectorAll('hr')).toHaveLength(3)
  },
})

/**
 * The panel opened from the header's Menu button at 1000px: fixed at the left edge under the
 * 57px header, 272px wide, down to the bottom of the window.
 *
 * @summary the sidebar panel opened from the button
 */
export const PanelOpened = meta.story({
  name: 'Panel opened from the button',
  ...inUi('tablet1000'),
  render: () => (
    <Stage id="sidebar-story-panel" menu>
      <NavList rows={TOP_ROWS} sections={SECTIONS} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = sidebarIn(canvasElement)
    const button = canvasElement.querySelector<HTMLButtonElement>('button[aria-label="Menu"]')!
    await expect(button).toHaveAccessibleName('Menu')
    await expect(button).toHaveAttribute('popovertarget', nav.id)
    await expect(button).toHaveAttribute('type', 'button')
    const restore = await setTestViewport(1000, 800)
    try {
      if (window.innerWidth < 1200) await expect(nav).not.toBeVisible()
      await pressButton(button, nav)
      await waitFor(() => expect(nav.matches(':popover-open')).toBe(true))
      await waitFor(() => expect(nav).toBeVisible())
      await expectSidebar(canvasElement, { rows: TOP_ROWS, sections: SECTIONS })
      const style = getComputedStyle(nav)
      const rect = nav.getBoundingClientRect()
      await expect(style.position).toBe('fixed')
      await expect(Math.round(rect.left)).toBe(0)
      await expect(Math.round(rect.top)).toBe(57)
      await expect(Math.round(rect.width)).toBe(272)
      const height = document.documentElement.clientHeight - 57
      await expect(Math.abs(rect.height - height)).toBeLessThanOrEqual(1)
      await expect(style.borderRightWidth).toBe('1px')
      await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth,
      )
    } finally {
      await restore()
    }
  },
})

/**
 * Opens the panel from the Menu button by keyboard, closes it with Escape and checks that focus goes back
 * to the button.
 */
export const PanelButton = meta.story({
  name: 'Open and close the panel',
  ...inUi('tablet1000'),
  tags: HIDDEN,
  render: () => (
    <Stage id="sidebar-story-panel-button" menu>
      <NavList rows={TOP_ROWS} sections={SECTIONS} />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent: user }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = sidebarIn(canvasElement)
    const button = canvasElement.querySelector<HTMLButtonElement>('button[aria-label="Menu"]')!
    const restore = await setTestViewport(1000, 800)
    try {
      await interact(async () => {
        button.focus()
        await expect(document.activeElement).toBe(button)
        if (!(await pressKey('Enter'))) await pressButton(button, nav)
        await waitFor(() => expect(nav.matches(':popover-open')).toBe(true))
        if (!(await pressKey('Escape'))) await user.keyboard('{Escape}')
        await waitFor(() => expect(nav.matches(':popover-open')).toBe(false))
        await waitFor(() => expect(document.activeElement).toBe(button))
      })
    } finally {
      await restore()
    }
  }),
})

/**
 * Folds a section with a click and with the keyboard, opening it again each time.
 *
 * @summary folding a section by click and keyboard
 */
export const FoldSections = meta.story({
  name: 'Fold sections',
  tags: HIDDEN,
  render: () => (
    <Stage id="sidebar-story-fold">
      <NavList rows={TOP_ROWS} sections={SECTIONS} />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const nav = sidebarIn(canvasElement)
    const feeds = summaryOf(nav, 'Custom Feeds')
    const details = feeds.closest('details')!
    const firstRow = details.querySelector('a')!
    await expect(details.open).toBe(true)
    await expect(firstRow).toBeVisible()
    await interact(async () => {
      await userEvent.click(feeds)
      await waitFor(() => expect(details.open).toBe(false))
      await expect(firstRow).not.toBeVisible()
      await atRest(feeds)
      await waitFor(() => expect(getComputedStyle(feeds.lastElementChild!).transform).toBe('none'))
      await userEvent.click(feeds)
      await waitFor(() => expect(details.open).toBe(true))
      await expect(firstRow).toBeVisible()
      feeds.focus()
      await expect(document.activeElement).toBe(feeds)
      await expect(getComputedStyle(feeds).outlineColor).toBe(byTheme(...FOCUS))
      if (await pressKey('Enter')) {
        await waitFor(() => expect(details.open).toBe(false))
        await pressKey('Enter')
        await waitFor(() => expect(details.open).toBe(true))
      }
      await atRest(feeds)
      await waitFor(() =>
        expect(getComputedStyle(feeds.lastElementChild!).transform).toBe(
          'matrix(-1, 0, 0, -1, 0, 0)',
        ),
      )
    })
  }),
})

/** Writes the choice where the styles read it, as the app's island does. */
function setNav(expanded: boolean) {
  document.documentElement.dataset.nav = expanded ? 'expanded' : 'collapsed'
}

function Folding({ id, start }: { id: string; start: boolean }) {
  const [expanded, setExpanded] = useState(start)
  return (
    <Stage
      id={id}
      toggle={
        <SidebarToggleButton
          controls={id}
          expanded={expanded}
          onToggle={() => {
            setNav(!expanded)
            setExpanded(!expanded)
          }}
        />
      }
    >
      <NavList rows={TOP_ROWS} sections={SECTIONS} />
    </Stage>
  )
}

/** Sets the choice before the story draws, so it opens in its state, and clears it afterwards. */
function remembered(expanded: boolean) {
  return () => {
    setNav(expanded)
    return () => {
      delete document.documentElement.dataset.nav
    }
  }
}

function partsOf(canvasElement: HTMLElement) {
  const nav = sidebarIn(canvasElement)
  return {
    nav,
    column: nav.parentElement!,
    button: canvasElement.querySelector<HTMLButtonElement>('button[aria-controls]')!,
    zone: canvasElement.querySelector<HTMLElement>('[data-hover-zone]')!,
    main: canvasElement.querySelector('main')!,
  }
}

function shownLinks(nav: HTMLElement) {
  return [...nav.querySelectorAll('a')].filter((link) =>
    link.checkVisibility({ visibilityProperty: true }),
  )
}

async function expectWidth(column: HTMLElement, width: number) {
  await waitFor(() => expect(Math.round(column.getBoundingClientRect().width)).toBe(width))
}

/** The button is a 32px circle with its middle on the column's edge. */
async function expectButtonOnEdge(button: HTMLElement, edge: number) {
  await waitFor(() => expect(boxOf(button)).toEqual({ width: 32, height: 32 }))
  await waitFor(() => {
    const rect = button.getBoundingClientRect()
    return expect(Math.round(rect.left + rect.width / 2)).toBe(edge)
  })
}

/**
 * From 1200px a round button sits on the sidebar's edge and collapses it.
 *
 * @summary the expanded sidebar with its collapse button
 */
export const WithCollapseButton = meta.story({
  name: 'With the collapse button',
  beforeEach: remembered(true),
  render: () => <Folding id="sidebar-story-expanded" start />,
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    await waitForTheme()
    const restore = await setTestViewport(1280, 800)
    try {
      if (window.innerWidth < 1200) return
      const { button, column, nav } = partsOf(canvasElement)
      await expectWidth(column, 272)
      await expect(button).toHaveAccessibleName('Collapse navigation')
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await expect(button).toHaveAttribute('aria-controls', nav.id)
      await expectButtonOnEdge(button, 272)
      await expect(Math.round(button.getBoundingClientRect().top)).toBe(77)
      await expect(getComputedStyle(button).backgroundColor).toBe(byTheme(...CARD))
      await expect(shownLinks(nav).length).toBeGreaterThan(0)
    } finally {
      await restore()
    }
  },
})

/**
 * Collapsed to a 32px strip with the button on its edge. The page column moves over, and a mouse
 * resting on the strip slides the whole sidebar over the page.
 *
 * @summary the collapsed sidebar
 */
export const Collapsed = meta.story({
  beforeEach: remembered(false),
  render: () => <Folding id="sidebar-story-collapsed" start={false} />,
  play: async ({ canvasElement }) => {
    if (await expectPhoneHidden(canvasElement)) return
    await waitForTheme()
    const restore = await setTestViewport(1280, 800)
    try {
      if (window.innerWidth < 1200) return
      const { button, column, main, nav, zone } = partsOf(canvasElement)
      await expectWidth(column, 32)
      await expect(Math.round(main.getBoundingClientRect().left)).toBe(32)
      await expect(button).toHaveAccessibleName('Expand navigation')
      await expect(button).toHaveAttribute('aria-expanded', 'false')
      await atRest(column)
      await expectButtonOnEdge(button, 32)
      await waitFor(() => expect(shownLinks(nav)).toHaveLength(0))
      await waitFor(() => expect(Math.round(nav.getBoundingClientRect().right)).toBe(32))
      const link = nav.querySelector('a')!
      link.focus()
      await expect(document.activeElement).not.toBe(link)

      // To the side of the closed sidebar, so the hover lands on the zone itself.
      if (await hoverWithMouse(zone, { x: 40, y: 200 })) {
        await waitFor(() => expect(column).toHaveAttribute('data-flyout'))
        await atRest(column)
        await waitFor(() => expect(Math.round(nav.getBoundingClientRect().left)).toBe(0))
        await waitFor(() => expect(shownLinks(nav).length).toBeGreaterThan(0))
        await expect(Math.round(column.getBoundingClientRect().width)).toBe(32)
        // The button rides the flyout's edge, clear of the first row, and hovering it keeps it open.
        await expectButtonOnEdge(button, 272)
        const icon = nav.querySelector('a svg')!.getBoundingClientRect()
        const box = button.getBoundingClientRect()
        await expect(
          box.left < icon.right &&
            icon.left < box.right &&
            box.top < icon.bottom &&
            icon.top < box.bottom,
        ).toBe(false)
        await hoverWithMouse(button)
        await new Promise((resolve) => setTimeout(resolve, 500))
        await expect(Math.round(nav.getBoundingClientRect().left)).toBe(0)
        await expect(shownLinks(nav).length).toBeGreaterThan(0)
        await expectButtonOnEdge(button, 272)
        await hoverWithMouse(main.querySelector('p')!)
        await waitFor(() => expect(column).not.toHaveAttribute('data-flyout'))
        await atRest(column)
        await waitFor(() => expect(shownLinks(nav)).toHaveLength(0))
        await waitFor(() => expect(Math.round(nav.getBoundingClientRect().right)).toBe(32))
        await expectButtonOnEdge(button, 32)
        // Reaching for the closed button doesn't open the sidebar under it.
        await hoverWithMouse(button)
        await new Promise((resolve) => setTimeout(resolve, 500))
        await expect(Math.round(nav.getBoundingClientRect().right)).toBe(32)
      }
    } finally {
      await restore()
    }
  },
})

/**
 * Collapses and expands by keyboard, with focus staying on the button.
 */
export const CollapseAndExpand = meta.story({
  name: 'Collapse and expand',
  tags: HIDDEN,
  beforeEach: remembered(true),
  render: () => <Folding id="sidebar-story-folding" start />,
  play: withMoves(async ({ canvasElement, userEvent: user }) => {
    if (await expectPhoneHidden(canvasElement)) return
    const restore = await setTestViewport(1280, 800)
    try {
      if (window.innerWidth < 1200) return
      const { button, column, nav } = partsOf(canvasElement)
      const press = async () => {
        if (!(await pressKey('Enter'))) await user.keyboard('{Enter}')
      }
      await interact(async () => {
        button.focus()
        await press()
        await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'false'))
        await expectWidth(column, 32)
        await waitFor(() => expect(shownLinks(nav)).toHaveLength(0))
        await expect(document.activeElement).toBe(button)
        await press()
        await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'true'))
        await expectWidth(column, 272)
        await waitFor(() => expect(shownLinks(nav).length).toBeGreaterThan(0))
        await expect(document.activeElement).toBe(button)
      })
    } finally {
      await restore()
    }
  }),
})
