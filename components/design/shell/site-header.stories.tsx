import Link from 'next/link'
import type { ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SearchBox } from '@/components/design/search/search-box'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { AccountMenu } from '@/components/design/shell/account-menu'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { SiteHeader } from '@/components/design/shell/site-header'
import { openMenu } from '@/components/design/story/menu-play'
import { boxOf, byTheme, expectTapArea, interact, withMoves } from '@/components/design/story/play'
import { FeedCards } from '@/components/design/story/post-card-kit'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'
import { MenuItem } from '@/components/design/ui/menu'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Organisms/Site header',
  component: SiteHeader,
  parameters: { layout: 'fullscreen' },
})

const FILL = ['rgb(255, 255, 255)', 'rgb(14, 17, 19)'] as const
const LINE = ['rgba(0, 0, 0, 0.2)', 'rgba(255, 255, 255, 0.2)'] as const
const BRAND = ['rgb(255, 69, 0)', 'rgb(255, 255, 255)'] as const
const ICON = ['rgb(24, 28, 31)', 'rgb(219, 228, 233)'] as const

/** Whether the pseudo states addon has rewritten `:focus` in the page's rules (Storybook UI only). */
function pseudoStatesRewrite() {
  return [...document.styleSheets].some((sheet) =>
    [...sheet.cssRules].some((rule) => rule.cssText.includes('.pseudo-focus')),
  )
}

/** Feed cards under the header, so the page is taller than the window; `tall` also holds on a tall wide window. */
function Page({ children, tall = false }: { children: ReactNode; tall?: boolean }) {
  return (
    <>
      {children}
      <main
        style={{
          padding: 16,
          minHeight: tall ? '200vh' : undefined,
          font: 'var(--type-body)',
          color: 'var(--text-body)',
        }}
      >
        <FeedCards count={tall ? 12 : 8} />
      </main>
    </>
  )
}

interface Options {
  /** Keeps panel ids apart between stories. */
  uid: string
  menu?: boolean
  searchLink?: boolean
  avatar?: boolean
  /** Limits the search box to this community. */
  community?: string
}

/** The header as a page makes it, with the real search box, gear and account button. */
function Header({ uid, menu, searchLink, avatar = true, community }: Options) {
  return (
    <SiteHeader
      account={
        <AccountMenu
          avatarSrc={avatar ? sampleAvatar(2) : null}
          id={`site-header-account-${uid}`}
          name="fern_fan"
          profileHref="/user/fern_fan"
          savedHref="/saved"
          settingsHref="/settings"
          signOut={
            <MenuItem action="/auth/sign-out" icon="logout">
              Sign out
            </MenuItem>
          }
          subscriptionsHref="/subscriptions"
        />
      }
      brand={<Link href="/">Reddit Viewer</Link>}
      menu={menu ? <Action aria-label="Open sidebar" icon="menu" place="header" /> : undefined}
      search={
        <SearchBox
          action={community ? `/r/${community}/search` : '/search'}
          scope={community ? { name: community, icon: sampleAvatar(1) } : undefined}
        />
      }
      searchLink={
        searchLink ? (
          <Action aria-label="Search" href="/search" icon="search" place="header" />
        ) : undefined
      }
      settings={
        <QuickSettingsMenu id={`site-header-settings-${uid}`}>
          <ThemeChoice name="theme" value="system" />
        </QuickSettingsMenu>
      }
    />
  )
}

function visible(element: Element | null | undefined): element is HTMLElement {
  return !!element && (element as HTMLElement).checkVisibility()
}

/**
 * Checks the header at the width the story runs at: the bar's height, which parts show, the
 * search box's width and place, the gear, the colors, the tap areas and the tab order.
 */
async function expectHeader(
  canvasElement: HTMLElement,
  { menu = false, searchLink = false }: { menu?: boolean; searchLink?: boolean } = {},
) {
  const width = window.innerWidth
  // Layout is as wide as the viewport minus a classic scrollbar; breakpoints use the full width.
  const layout = document.documentElement.clientWidth
  const phone = width < 768
  const header = canvasElement.querySelector('header')!
  const box = header.getBoundingClientRect()
  const style = getComputedStyle(header)
  const brand = header.querySelector<HTMLElement>('a[href="/"]')!
  const search = header.querySelector<HTMLElement>('form[role="search"], form')!
  const gear = header.querySelector<HTMLElement>('button[aria-label="Settings"]')!
  const avatar = header.querySelector<HTMLElement>('button[aria-label="Open account menu"]')!
  const sidebar = header.querySelector<HTMLElement>('button[aria-label="Open sidebar"]')
  const link = header.querySelector<HTMLElement>('a[aria-label="Search"]')

  await expect(canvasElement.querySelectorAll(':scope > header')).toHaveLength(1)
  await expect(style.backgroundColor).toBe(byTheme(...FILL))
  await expect(style.position).toBe(phone ? 'static' : 'sticky')
  await expect(box.left).toBe(0)
  await expect(box.width).toBe(layout)

  // Parts that show.
  await expect(visible(brand)).toBe(true)
  await expect(visible(brand)).toBe(phone || width >= 960)
  await expect(visible(sidebar)).toBe(menu && width >= 768 && width < 1200)
  await expect(visible(link)).toBe(searchLink && phone)
  await expect(visible(search)).toBe(!(phone && searchLink))
  await expect(visible(gear)).toBe(true)
  await expect(visible(avatar)).toBe(true)

  // The bar.
  const searchBox = search.getBoundingClientRect()
  if (phone) {
    await expect(style.borderBottomWidth).toBe('0px')
    if (searchLink) {
      await expect(box.height).toBe(56)
    } else {
      await expect(Math.round(searchBox.top - box.top - 8)).toBeGreaterThanOrEqual(48)
      await expect(Math.round(searchBox.left)).toBe(19)
      await expect(Math.round(layout - searchBox.right)).toBe(19)
      await expect(Math.round(box.bottom - searchBox.bottom)).toBe(8)
    }
    await expect(Math.round(brand.getBoundingClientRect().left)).toBe(16)
  } else {
    await expect(box.height).toBe(57)
    await expect(style.borderBottomWidth).toBe('1px')
    await expect(style.borderBottomColor).toBe(byTheme(...LINE))
    await expect(style.insetBlockStart).toBe('0px')
    await expect(style.zIndex).toBe('10')
  }

  // The search box.
  if (!(phone && searchLink)) {
    if (width >= 1200) {
      await expect(Math.round(searchBox.width)).toBe(560)
      const start = width >= 1416 ? layout / 2 - 280 : layout / 2 - 370
      await expect(Math.round(searchBox.left)).toBe(Math.round(start))
      await expect(Math.round(brand.getBoundingClientRect().left)).toBe(24)
    } else if (!phone) {
      await expect(searchBox.width).toBeLessThanOrEqual(750)
      await expect(searchBox.width).toBeGreaterThan(400)
      // The box starts 24px after the left group, or at 16px when the group is empty.
      const edges = [brand, sidebar]
        .filter(visible)
        .map((part) => part.getBoundingClientRect().right)
      const after = edges.length ? Math.max(...edges) + 24 : 16
      await expect(Math.round(searchBox.left)).toBe(Math.round(after))
    }
  }

  // The gear and the avatar.
  await expect(boxOf(gear)).toEqual({ width: 40, height: 40 })
  await expect(boxOf(gear.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
  await expect(getComputedStyle(gear).borderRadius).toBe('999px')
  await expect(getComputedStyle(gear).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  await expect(getComputedStyle(gear).color).toBe(byTheme(...ICON))
  await expect(Math.round(layout - avatar.getBoundingClientRect().right)).toBe(16)
  await expect(boxOf(avatar)).toEqual({ width: 32, height: 32 })

  // The name.
  const name = getComputedStyle(brand)
  await expect(name.color).toBe(byTheme(...BRAND))
  await expect(name.fontWeight).toBe('700')
  await expect(name.fontSize).toBe('20px')
  await expect(name.textDecorationLine).toBe('none')
  await expect(name.whiteSpace).toBe('nowrap')
  await expect(boxOf(brand).height).toBeGreaterThanOrEqual(44)

  // Tap areas, on touch screens.
  for (const part of [gear, avatar, brand, sidebar, link]) {
    if (visible(part)) await expectTapArea(part)
  }

  // Tab order is the markup order: menu, name, search, gear, account. No part moves with `order`.
  const names = [...header.querySelectorAll<HTMLElement>('a, button, input')]
    .filter((item) => visible(item) && !item.closest('[popover]'))
    .filter((item) => item.tagName !== 'BUTTON' || !item.closest('form'))
    .map((item) => item.getAttribute('aria-label') ?? item.textContent)
  const expected = [
    ...(menu && width >= 768 && width < 1200 ? ['Open sidebar'] : []),
    ...(phone || width >= 960 ? ['Reddit Viewer'] : []),
    ...(searchLink && phone ? ['Search'] : []),
    ...(!(phone && searchLink) ? ['Search Reddit'] : []),
    'Settings',
    'Open account menu',
  ]
  await expect(names).toEqual(expected)
  for (const child of header.children) await expect(getComputedStyle(child).order).toBe('0')
}

/**
 * Home: the bar with the name, the gear and the avatar. On a phone the search box has its own
 * row under the bar; from 768px it sits in the bar.
 *
 * @summary the header on the Home page
 */
export const Home = meta.story({
  render: () => (
    <Page>
      <Header uid="home" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectHeader(canvasElement)
  },
})

/**
 * A page other than Home. On a phone a search button stands in the bar in place of the search
 * row; from 768px the search box is in the bar as usual.
 *
 * @summary the header with a search link for phones
 */
export const PostPage = meta.story({
  name: 'Post page',
  render: () => (
    <Page>
      <Header searchLink uid="post" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectHeader(canvasElement, { searchLink: true })
  },
})

/**
 * With the button that opens the sidebar, which shows from 768px to 1199px.
 *
 * @summary the header with the sidebar button
 */
export const WithMenuButton = meta.story({
  name: 'With the menu button',
  render: () => (
    <Page>
      <Header menu uid="menu" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectHeader(canvasElement, { menu: true })
  },
})

/**
 * An account without a profile picture: the avatar button shows a person icon.
 *
 * @summary the header for an account with no profile picture
 */
export const NoProfilePicture = meta.story({
  name: 'No profile picture',
  tags: HIDDEN,
  render: () => (
    <Page>
      <Header avatar={false} uid="plain" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectHeader(canvasElement)
    const avatar = canvasElement.querySelector('button[aria-label="Open account menu"]')!
    await expect(avatar.querySelector('img')).toBeNull()
    await expect(avatar.querySelector('svg')).not.toBeNull()
  },
})

/**
 * The account menu open under the avatar: a small menu from 768px, a sheet on a phone.
 *
 * @summary the account menu open from the header
 */
export const AccountMenuOpen = meta.story({
  name: 'Account menu open',
  tags: HIDDEN,
  render: () => (
    <Page>
      <Header uid="open" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = await openMenu(canvasElement, 1)
    await expect(trigger).toHaveAccessibleName('Open account menu')
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAccessibleName('Account')
  },
})

/**
 * Scrolls the window. From 768px the header stays at the top of the window; under 768px it
 * scrolls away with the page.
 */
export const Scrolled = meta.story({
  tags: HIDDEN,
  render: () => (
    <Page tall>
      <Header uid="scroll" />
    </Page>
  ),
  play: withMoves(async ({ canvasElement }) => {
    const header = canvasElement.querySelector('header')!
    await interact(async () => {
      window.scrollTo(0, 300)
      await waitFor(() => expect(window.scrollY).toBeGreaterThan(100))
      const top = Math.round(header.getBoundingClientRect().top)
      if (window.innerWidth >= 768) {
        await expect(top).toBe(0)
      } else {
        await expect(top).toBeLessThan(0)
      }
      if (window.innerWidth >= 768) {
        // The bar is covered by scroll padding, except while focus is inside it: a focused search
        // box must not make the browser scroll the page to "reveal" it.
        const html = document.documentElement
        await expect(getComputedStyle(html).scrollPaddingBlockStart).toBe('65px')
        header.querySelector<HTMLElement>('input')!.focus()
        // The Storybook UI's pseudo states addon rewrites `:not(:has(:focus))` into a list that
        // always matches, so the focused value can only be checked where it is not loaded.
        if (!pseudoStatesRewrite()) {
          await expect(getComputedStyle(html).scrollPaddingBlockStart).not.toBe('65px')
        }
        ;(document.activeElement as HTMLElement).blur()
        await expect(getComputedStyle(html).scrollPaddingBlockStart).toBe('65px')
      }
      window.scrollTo(0, 0)
    })
  }),
})

/**
 * In a community on a narrow phone: the chip truncates a long name, and the header stays as wide
 * as the screen.
 *
 * @summary the header's search box limited to a community
 */
export const CommunitySearch = meta.story({
  tags: HIDDEN,
  render: () => (
    <div style={{ inlineSize: 375, maxInlineSize: '100%' }}>
      <Header community="AbcdefghijklmnopqrstU" uid="community" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    // The 375px box stands for a phone; wider screens keep their own header layout.
    if (window.innerWidth >= 768) return
    const header = canvasElement.querySelector('header')!
    const form = header.querySelector('form')!
    const input = form.querySelector('input')!
    await expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth)
    await expect(form.getBoundingClientRect().right).toBeLessThanOrEqual(
      header.getBoundingClientRect().right,
    )
    await expect(input.getBoundingClientRect().width).toBeGreaterThan(80)
    await expect(input.getAttribute('placeholder')).toBe('Search in r/AbcdefghijklmnopqrstU')
  },
})
