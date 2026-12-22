import type { ReactNode } from 'react'
import { expect, userEvent } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunitySidebar } from '@/components/design/community/community-sidebar'
import { UserFlair } from '@/components/design/community/user-flair'
import {
  byTheme,
  expectTapArea,
  interact,
  isCoarsePointer,
  withMoves,
} from '@/components/design/story/play'
import { sampleAvatar, sampleImage } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import type { CommunityPanelView, SafeHtml, FlairView } from '@/lib/view-models'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
/* reddit.com's right rail fill, light and dark. */
const PANEL = ['rgb(246, 248, 249)', 'rgb(0, 0, 0)'] as const

/** Sample text standing in for what the sanitizer returns. */
function html(value: string) {
  return value as SafeHtml
}

/** The page's sidebar column. */
function Column({ children }: { children: ReactNode }) {
  return <div style={{ maxWidth: 316 }}>{children}</div>
}

const BARE: CommunityPanelView = {
  name: 'ferngrowers',
  kind: 'community',
  href: '/r/ferngrowers',
  title: 'ferngrowers',
  description: null,
  createdUtc: 1221282054,
  visibility: 'public',
  quarantined: false,
  nsfw: false,
  members: 1,
  icon: null,
  subscribed: false,
  rules: [],
  widgets: [],
}

/** A post flair of the flair widget. */
function chip(
  text: string,
  backgroundColor: string | null = null,
  textColor: 'light' | 'dark' = 'dark',
): FlairView {
  return { backgroundColor, filter: text, parts: [{ kind: 'text', text }], text, textColor }
}

const FULL: CommunityPanelView = {
  ...BARE,
  title: 'Fern Growers: a made-up community',
  description: 'A place to talk about ferns, fronds and spores.',
  members: 12_975_514,
  icon: sampleAvatar(1),
  subscribed: true,
  rules: [
    { name: 'Be kind', description: html('<p>No insults, to anyone.</p>') },
    { name: 'Ferns only', description: null },
  ],
  widgets: [
    {
      kind: 'buttons',
      title: 'Community bookmarks',
      description: null,
      buttons: [
        {
          text: 'Wiki',
          link: { href: '/r/ferngrowers', internal: true },
          image: null,
          width: null,
          height: null,
        },
        {
          text: 'A long bookmark name that has to wrap onto a second line in the sidebar',
          link: { href: 'https://example.com/guide', internal: false },
          image: null,
          width: null,
          height: null,
        },
      ],
    },
    {
      kind: 'text',
      title: 'Schedule',
      html: html(
        '<h2>Watering week 3</h2><div data-table-scroll="" role="region" tabindex="0" aria-label="Table: Day, Plot, Who"><table><thead><tr><th>Day</th><th>Plot</th><th>Who</th></tr></thead><tbody><tr><td>Thu 08:15PM</td><td>North glasshouse</td><td>Morgan</td></tr><tr><td>Sun 01:00PM</td><td>South bed</td><td>Sam</td></tr></tbody></table></div>',
      ),
    },
    { kind: 'rules' },
    {
      kind: 'communities',
      title: 'Related growers',
      communities: [
        {
          name: 'mossgrowers',
          kind: 'community',
          href: '/r/mossgrowers',
          icon: sampleAvatar(2),
          color: '#22aa66',
          members: 4200,
          nsfw: false,
        },
        {
          name: 'fern_keeper',
          kind: 'user',
          href: '/user/fern_keeper',
          icon: null,
          color: null,
          members: null,
          nsfw: false,
        },
      ],
    },
    {
      kind: 'images',
      title: 'Highlight',
      images: [{ src: sampleImage('3-2').src, width: 600, height: 400, link: null }],
    },
    {
      kind: 'calendar',
      title: 'Meetups',
      events: [
        {
          title: 'Spore swap',
          startUtc: 1798000000,
          allDay: false,
          location: 'Glasshouse',
          description: 'Bring pots.',
        },
      ],
    },
    {
      kind: 'flair',
      title: 'Filter by flair',
      flairs: [
        chip('Help', '#0079d3', 'light'),
        chip('Show and tell', '#ffd635', 'dark'),
        chip('No color of its own'),
        chip('A flair with so long a name that it cannot fit on one line of the sidebar at all'),
      ],
    },
    { kind: 'moderators', title: 'Moderators', names: ['fern_keeper', 'moss_keeper'] },
  ],
}

const meta = preview.meta({
  title: 'Organisms/Community sidebar',
  component: CommunitySidebar,
  args: { panel: FULL },
  render: (args) => (
    <Column>
      <CommunitySidebar
        {...args}
        communityJoin={(name, kind) =>
          kind === 'user' ? (
            <Button aria-label={`Follow u/${name}`}>Follow</Button>
          ) : (
            <Button aria-label={`Join r/${name}`}>Join</Button>
          )
        }
        join={<Button variant="outlined">Joined</Button>}
      />
    </Column>
  ),
})

/** Every part: facts, bookmarks, a schedule, rules, related communities, pictures and more. */
export const Full = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const panel = canvas.getByRole('complementary', { name: 'Community information' })
    await expect(getComputedStyle(panel).backgroundColor).toBe(byTheme(PANEL[0], PANEL[1]))
    await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    await expect(canvas.getByText('13M')).toBeVisible()
    await expect(canvas.getByText('September 13, 2008')).toBeVisible()
    await expect(
      [...canvasElement.querySelectorAll('h2')].map((heading) => heading.textContent).slice(0, 4),
    ).toEqual(['r/ferngrowers', 'Community bookmarks', 'Schedule', 'Watering week 3'])
    await expect(canvas.getByRole('heading', { name: 'r/ferngrowers rules' })).toBeDefined()
    await expect(canvas.getByRole('link', { name: /^A long bookmark/ })).toHaveAttribute(
      'target',
      '_blank',
    )
    await expect(canvas.getByRole('link', { name: 'u/moss_keeper' })).toHaveAttribute(
      'href',
      '/user/moss_keeper',
    )
  },
})

/** A rule opens on a press to show its text. */
export const RuleOpens = meta.story({
  tags: HIDDEN,
  play: withMoves(async ({ canvas }) => {
    const text = canvas.getByText('No insults, to anyone.')
    await expect(text).not.toBeVisible()
    await interact(async () => {
      await userEvent.click(canvas.getByText('Be kind'))
      await expect(text).toBeVisible()
    })
  }),
})

/** No description, rules or boxes, and a title that only repeats the name. */
export const Bare = meta.story({
  args: { panel: BARE },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll('h2')).toHaveLength(1)
    await expect(canvas.getByText('member', { exact: false })).toBeVisible()
  },
})

/** A private, quarantined community says both. */
export const PrivateAndQuarantined = meta.story({
  name: 'Private and quarantined',
  args: { panel: { ...BARE, visibility: 'private', quarantined: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Private')).toBeVisible()
    await expect(canvas.getByText('Quarantined')).toBeVisible()
  },
})

/** An NSFW community with the reader's blur setting on. */
export const NsfwBlurred = meta.story({
  name: 'NSFW blurred',
  args: { blurNsfw: true, panel: { ...FULL, nsfw: true } },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('NSFW')).toBeVisible()
    const picture = canvasElement.querySelector<HTMLImageElement>(
      'img[loading="lazy"][width="600"]',
    )!
    await expect(getComputedStyle(picture).filter).toBe('blur(8px)')
  },
})

/** A person's profile: u/name, and no member count. */
export const Profile = meta.story({
  args: {
    panel: { ...BARE, kind: 'user', name: 'fern_keeper', href: '/user/fern_keeper', members: 0 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'u/fern_keeper' })).toBeVisible()
    await expect(canvas.queryByText(/member/)).toBeNull()
  },
})

/** The flairs in their own colors, each a link, with the one the page shows marked. */
export const FlairChips = meta.story({
  name: 'Flair filter on',
  args: {
    activeFlair: 'Help',
    panel: { ...BARE, widgets: FULL.widgets.filter((widget) => widget.kind === 'flair') },
  },
  play: async ({ canvas }) => {
    const help = canvas.getByRole('link', { name: 'Help' })
    await expect(help).toHaveAttribute('href', '/r/ferngrowers?f=flair_name%3A%22Help%22')
    await expect(help).toHaveAttribute('aria-current', 'page')
    // A chip grows to a full tap target on touch.
    const height = isCoarsePointer() ? 44 : 32
    await expect(help.offsetHeight).toBe(height)
    await expectTapArea(help)
    await expect(getComputedStyle(help).color).toBe('rgb(255, 255, 255)')
    await expect(getComputedStyle(help).textDecorationLine).toBe('none')
    const dark = canvas.getByRole('link', { name: 'Show and tell' })
    await expect(getComputedStyle(dark).color).toBe('rgb(0, 0, 0)')
    await expect(dark).not.toHaveAttribute('aria-current')
    const long = canvas.getByRole('link', { name: /^A flair with so long/ })
    await expect(long.scrollWidth).toBeGreaterThan(long.clientWidth)
    await expect(long.offsetHeight).toBe(height)
  },
})

/** The community's menu: its wiki, its links, and a submenu that opens in place. */
export const Bookmarks = meta.story({
  args: {
    panel: {
      ...BARE,
      bookmarks: [
        { text: 'Wiki', link: { href: 'https://www.reddit.com/r/ferns/wiki/', internal: false } },
        { text: 'Free talk', link: { href: '/r/ferns/search?q=free', internal: true } },
        {
          text: 'More places',
          children: [{ text: 'Moss growers', link: { href: '/r/mossgrowers', internal: true } }],
        },
      ],
    },
  },
  play: withMoves(async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Wiki' })).toHaveAttribute('target', '_blank')
    const inside = canvas.getByText('Moss growers')
    await expect(inside).not.toBeVisible()
    await interact(async () => {
      await userEvent.click(canvas.getByText('More places'))
      await expect(inside).toBeVisible()
    })
  }),
})

/** The reader's own flair block sits under the community's facts, over its bookmarks. */
export const WithUserFlair = meta.story({
  name: 'With user flair',
  args: {
    userFlair: (
      <UserFlair
        avatar={sampleAvatar(2)}
        editable
        flair={{
          backgroundColor: null,
          parts: [{ kind: 'text', text: 'Frond counter' }],
          textColor: 'dark',
        }}
        panelId="sidebar-user-flair"
        username="fern_reader"
      >
        Flairs
      </UserFlair>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'User flair' })).toBeVisible()
    await expect(canvas.getByText('u/fern_reader')).toBeVisible()
  },
})
