/*
 * The signed-in pages' frame and pieces for the page stories. The layout is the app's own CSS
 * modules, so a story moves when the app does.
 */
import Link from 'next/link'
import type { ReactNode } from 'react'
import { expect } from 'storybook/test'

import feedStyles from '@/app/(app)/layout.module.css'
import { Wordmark } from '@/components/brand/wordmark'
import { PostCard } from '@/components/design/post/post-card'
import { SearchBox } from '@/components/design/search/search-box'
import { AccountMenu } from '@/components/design/shell/account-menu'
import { BottomTabs, type BottomTab } from '@/components/design/shell/bottom-tabs'
import { CreateLink } from '@/components/design/shell/create-link'
import { NavList, type NavSection } from '@/components/design/shell/nav-list'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { Sidebar, SidebarButton } from '@/components/design/shell/sidebar'
import { SiteHeader } from '@/components/design/shell/site-header'
import { FEED_SORTS } from '@/components/design/story/feed-sorts'
import { base, mediaProps, moreFor, text } from '@/components/design/story/post-card-kit'
import { sampleAvatar, sampleImage } from '@/components/design/story/sample-media'
import { SortMenu, ViewMenu } from '@/components/design/ui/dropdown-menu'
import { MenuItem } from '@/components/design/ui/menu'
import { Switch } from '@/components/design/ui/switch'
import posts from '@/components/feed/home-posts.module.css'
import listing from '@/components/feed/listing-feed.module.css'
import { SidebarMore } from '@/components/shell/sidebar-more'

type Current = 'home' | 'communities' | 'search' | 'saved' | 'you' | null

const SIDEBAR_ID = 'story-sidebar'

const SECTIONS: NavSection[] = [
  {
    open: true,
    title: 'Custom Feeds',
    rows: [
      { href: '/m/cozy_corners', label: 'Cozy corners', src: sampleAvatar(1) },
      { href: '/m/weekend_projects', label: 'Weekend projects', src: sampleAvatar(2) },
    ],
  },
  {
    open: true,
    title: 'Communities',
    rows: [
      { href: '/r/DogTraining', label: 'r/DogTraining', src: sampleAvatar(2) },
      { href: '/r/Photography', label: 'r/Photography', src: sampleAvatar(4) },
      { href: '/r/PugLife', label: 'r/PugLife', src: sampleAvatar(1) },
    ],
  },
]

function tabs(current: Current): BottomTab[] {
  const rows = [
    ['home', '/home', 'Home', 'home'],
    ['communities', '/subreddits', 'Communities', 'communities'],
    ['search', '/search', 'Search', 'search'],
    ['saved', '/saved', 'Saved', 'saved'],
    ['you', '/user/fernfan', 'You', 'you'],
  ] as const
  return rows.map(([key, href, label, icon]) => ({
    href,
    label,
    icon,
    current: key === current,
  }))
}

/** The signed-in shell of `app/(app)/layout.tsx`, drawn from the design components. */
export function AppFrame({
  children,
  current = 'home',
}: {
  children: ReactNode
  current?: Current
}) {
  return (
    <div className={feedStyles.shell}>
      <SiteHeader
        account={
          <AccountMenu
            avatarSrc={sampleAvatar(3)}
            id="story-account"
            name="fernfan"
            profileHref="/user/fernfan"
            refresh={null}
            savedHref="/saved"
            settingsHref="/settings"
            signOut={
              <MenuItem href="#sign-out" icon="logout">
                Sign out
              </MenuItem>
            }
            subscriptionsHref="/subreddits"
          />
        }
        brand={
          <Link href="/home">
            <Wordmark />
          </Link>
        }
        create={<CreateLink href="/submit" />}
        menu={<SidebarButton id={SIDEBAR_ID} />}
        search={<SearchBox action="/search" />}
        settings={
          <QuickSettingsMenu id="story-settings">
            <Switch label="Blur NSFW media" on />
          </QuickSettingsMenu>
        }
      />
      <div className={feedStyles.body}>
        <Sidebar id={SIDEBAR_ID}>
          <NavList
            rows={[
              { href: '/home', icon: 'home', label: 'Home' },
              { href: '/r/popular', icon: 'popular', label: 'Popular' },
              { href: '/r/all', icon: 'all', label: 'All' },
            ]}
            sections={SECTIONS}
          />
          <SidebarMore />
        </Sidebar>
        <main className={feedStyles.main}>{children}</main>
      </div>
      <BottomTabs tabs={tabs(current)} />
    </div>
  )
}

/** A feed's sort and View menus. */
export function FeedToolbar({ sort = true }: { sort?: boolean }) {
  return (
    <div className={listing.toolbar}>
      {sort ? (
        <SortMenu current="best" id="story-sort" options={FEED_SORTS} variant="feed" />
      ) : null}
      <ViewMenu cardHref="#card" compactHref="#compact" current="card" id="story-view" />
    </div>
  )
}

const PICTURES = ['4-3', '3-2', '16-9'] as const

function cardProps(index: number) {
  const postId = `page${index}`
  const { community: _, ...rest } = base
  return {
    ...rest,
    more: moreFor(postId),
    postId,
    href: `/r/PugLife/comments/${postId}/our_pug_learned_to_open_the_back_door`,
  }
}

/** A page of feed cards, pictures and text in turn, as `HomePosts` lists them. */
export function PostList({ count = 4, byline = false }: { count?: number; byline?: boolean }) {
  return (
    <ol className={posts.list} role="list">
      {Array.from({ length: count }, (_, index) => {
        const { title, community } = mediaProps('image')
        const who = byline ? { author: { href: '/user/fernfan', name: 'fernfan' } } : { community }
        return (
          <li className={posts.item} key={index}>
            {index % 2 === 1 ? (
              <PostCard {...cardProps(index)} {...who} {...text} />
            ) : (
              <PostCard
                {...cardProps(index)}
                {...who}
                image={sampleImage(PICTURES[(index / 2) % PICTURES.length]!)}
                kind="image"
                title={title}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** What every page holds to: the landmarks, one `h1`, no sideways scroll, and the phone's tabs. */
export async function expectPage(canvasElement: HTMLElement, { headings = 1 } = {}) {
  const page = canvasElement.ownerDocument.documentElement
  await expect(canvasElement.querySelectorAll('main')).toHaveLength(1)
  await expect(canvasElement.querySelectorAll('header').length).toBeGreaterThan(0)
  await expect(canvasElement.querySelectorAll('h1')).toHaveLength(headings)
  const wide = [...canvasElement.querySelectorAll('*')]
    .filter((element) => element.getBoundingClientRect().right > page.clientWidth + 0.5)
    .map((element) => `${element.tagName}.${element.getAttribute('class')}`)
  if (page.scrollWidth > page.clientWidth) {
    await expect(wide.slice(0, 6)).toEqual([])
  }
  const bar = canvasElement.querySelector('nav[aria-label="Main"]:not([popover])')
  const phone = matchMedia('(width < 768px)').matches
  await expect(bar !== null && getComputedStyle(bar).display !== 'none').toBe(phone)
  const menu = canvasElement.querySelector('[popovertarget="story-sidebar"]')
  await expect(menu !== null && menu.checkVisibility()).toBe(
    !phone && matchMedia('(width < 1200px)').matches,
  )
}
