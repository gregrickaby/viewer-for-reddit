// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommunitySidebar } from '@/components/design/community/community-sidebar'
import type { CommunityPanelView, FlairView } from '@/lib/view-models'

afterEach(cleanup)

const bare: CommunityPanelView = {
  name: 'ferngrowers',
  kind: 'community',
  href: '/r/ferngrowers',
  title: 'r/FernGrowers',
  description: null,
  createdUtc: 1221282054,
  visibility: 'public',
  quarantined: false,
  nsfw: false,
  members: 12_975_514,
  icon: null,
  subscribed: false,
  rules: [],
  widgets: [],
}

const picture = 'https://styles.redditmedia.com/pic.png'

function flair(name: string, backgroundColor: string | null = null): FlairView {
  return {
    text: name,
    parts: [{ kind: 'text', text: name }],
    backgroundColor,
    textColor: 'light',
    filter: name,
  }
}

describe('community sidebar', () => {
  it('is a labelled landmark with the facts, and no empty sections', () => {
    render(<CommunitySidebar panel={bare} />)
    const panel = screen.getByRole('complementary', { name: 'Community information' })
    expect(panel.textContent).toContain('Created September 13, 2008')
    expect(panel.textContent).toContain('13M members')
    expect(panel.textContent).not.toContain('r/FernGrowers')
    expect(screen.getAllByRole('heading')).toHaveLength(1)
  })

  it('numbers the rules, each opening in place when it has a text', () => {
    const { container } = render(
      <CommunitySidebar
        panel={{
          ...bare,
          rules: [
            { name: 'Be kind', description: '<p>No insults.</p>' as never },
            { name: 'Ferns only', description: null },
          ],
        }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'r/ferngrowers rules' })).toBeTruthy()
    expect(container.querySelectorAll('ol > li')).toHaveLength(2)
    expect(container.querySelectorAll('details')).toHaveLength(1)
    expect(container.querySelector('summary h2, summary h3')).toBeNull()
  })

  it('puts the rules where the rules box is', () => {
    render(
      <CommunitySidebar
        panel={{
          ...bare,
          rules: [{ name: 'Be kind', description: null }],
          widgets: [{ kind: 'flair', title: 'Flair', flairs: [flair('Help')] }, { kind: 'rules' }],
        }}
      />,
    )
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'r/ferngrowers',
      'Flair',
      'r/ferngrowers rules',
    ])
  })

  it('links each flair to the community’s posts with it, and marks the one that is on', () => {
    render(
      <CommunitySidebar
        activeFlair="Free Talk"
        panel={{
          ...bare,
          widgets: [
            {
              kind: 'flair',
              title: 'Flair',
              flairs: [flair('Help', '#ff0000'), flair('Free Talk')],
            },
          ],
        }}
      />,
    )
    const help = screen.getByRole('link', { name: 'Help' })
    expect(help.getAttribute('href')).toBe('/r/ferngrowers?f=flair_name%3A%22Help%22')
    expect(help.style.backgroundColor).not.toBe('')
    expect(help.getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('link', { name: 'Free Talk' }).getAttribute('aria-current')).toBe(
      'page',
    )
  })

  it('writes black on a light flair, and draws one it can’t search for as no link', () => {
    render(
      <CommunitySidebar
        panel={{
          ...bare,
          widgets: [
            {
              kind: 'flair',
              title: 'Flair',
              flairs: [
                { ...flair('Gold', '#ffd635'), textColor: 'dark' },
                { ...flair('Picture only'), filter: undefined },
              ],
            },
          ],
        }}
      />,
    )
    expect(screen.getByRole('link', { name: 'Gold' }).className).toContain('chipDark')
    expect(screen.queryByRole('link', { name: 'Picture only' })).toBeNull()
    expect(screen.getByText('Picture only')).toBeTruthy()
  })

  it('draws the bookmarks first, with a submenu that opens in place', () => {
    const { container } = render(
      <CommunitySidebar
        panel={{
          ...bare,
          rules: [{ name: 'Be kind', description: null }],
          bookmarks: [
            { text: 'Wiki', link: { href: 'https://example.com/wiki', internal: false } },
            {
              text: 'More',
              children: [{ text: 'Inside', link: { href: '/r/x', internal: true } }],
            },
          ],
        }}
      />,
    )
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'r/ferngrowers',
      'Community bookmarks',
      'r/ferngrowers rules',
    ])
    const wiki = screen.getByRole('link', { name: 'Wiki' })
    expect(wiki.getAttribute('target')).toBe('_blank')
    expect(wiki.getAttribute('rel')).toContain('noopener')
    expect(container.querySelector('details summary')!.textContent).toBe('More')
    expect(container.querySelector('details a')!.getAttribute('href')).toBe('/r/x')
  })

  it('links to every moderator on reddit.com', () => {
    render(
      <CommunitySidebar
        panel={{
          ...bare,
          widgets: [{ kind: 'moderators', title: 'Moderators', names: ['fern_keeper'] }],
        }}
      />,
    )
    const all = screen.getByRole('link', { name: 'View All Moderators' })
    expect(all.getAttribute('href')).toBe('https://www.reddit.com/mod/ferngrowers/moderators/')
    expect(all.getAttribute('target')).toBe('_blank')
  })

  it('blurs NSFW pictures only under the reader’s setting', () => {
    const panel: CommunityPanelView = {
      ...bare,
      nsfw: true,
      widgets: [
        {
          kind: 'images',
          title: 'Highlight',
          images: [{ src: picture, width: 2, height: 1, link: null }],
        },
      ],
    }
    const plain = render(<CommunitySidebar panel={panel} />)
    expect(plain.container.querySelector('img')?.getAttribute('class')).toBeFalsy()
    cleanup()
    const blurred = render(<CommunitySidebar blurNsfw panel={panel} />)
    expect(blurred.container.querySelector('img')?.getAttribute('class')).toContain('blurred')
  })

  it('leaves out a button with no safe address', () => {
    render(
      <CommunitySidebar
        panel={{
          ...bare,
          widgets: [
            {
              kind: 'buttons',
              title: 'Bookmarks',
              description: null,
              buttons: [{ text: 'Trap', link: null, image: null, width: null, height: null }],
            },
          ],
        }}
      />,
    )
    expect(screen.queryByText('Trap')).toBeNull()
  })

  it('draws every box, without a heading for one that has no title', () => {
    render(
      <CommunitySidebar
        panel={{
          ...bare,
          kind: 'user',
          name: 'fern_keeper',
          visibility: null,
          quarantined: true,
          icon: picture,
          widgets: [
            { kind: 'text', title: '', html: '<p>Untitled words</p>' as never },
            {
              kind: 'buttons',
              title: 'Bookmarks',
              description: '<p>Handy</p>' as never,
              buttons: [
                {
                  text: 'Guide',
                  link: { href: 'https://example.com', internal: false },
                  image: picture,
                  width: null,
                  height: null,
                },
              ],
            },
            {
              kind: 'images',
              title: '',
              images: [
                {
                  src: picture,
                  width: null,
                  height: null,
                  link: { href: '/r/ferns', internal: true },
                },
              ],
            },
            {
              kind: 'calendar',
              title: 'Meetups',
              events: [
                {
                  title: 'All day',
                  startUtc: 1798000000,
                  allDay: true,
                  location: null,
                  description: null,
                },
                {
                  title: 'Timed',
                  startUtc: 1798000000,
                  allDay: false,
                  location: 'Glasshouse',
                  description: 'Bring pots',
                },
                {
                  title: 'Undated',
                  startUtc: null,
                  allDay: false,
                  location: null,
                  description: null,
                },
              ],
            },
            { kind: 'moderators', title: 'Moderators', names: ['moss_keeper'] },
          ],
        }}
      />,
    )
    const panel = screen.getByRole('complementary')
    expect(panel.textContent).toContain('Untitled words')
    expect(panel.textContent).toContain('Quarantined')
    expect(panel.textContent).not.toContain('members')
    expect(screen.getByRole('link', { name: 'Guide' }).getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('img', { name: 'Picture 1' })).toBeTruthy()
    expect(panel.querySelectorAll('time')).toHaveLength(3)
  })
})
