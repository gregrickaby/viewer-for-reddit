import type { ComponentProps, ReactNode } from 'react'
import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  CommunityHeader,
  CommunityHeaderSkeleton,
} from '@/components/design/community/community-header'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectSteadyLook,
} from '@/components/design/story/play'
import { sampleAvatar, sampleImage } from '@/components/design/story/sample-media'
import { Button, ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { taglineOf } from '@/lib/format'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

const meta = preview.meta({
  title: 'Organisms/Community header',
  parameters: { layout: 'fullscreen' },
  component: CommunityHeader,
  args: {
    name: 'reactjs',
    icon: sampleAvatar(1),
    color: '#ff4500',
    banner: sampleImage('4-1').src,
    members: 518000,
    nsfw: false,
    description: (
      <FormattedText place="post">
        <p>The library for web and native user interfaces.</p>
      </FormattedText>
    ),
  },
})

const joined = (
  <>
    <Button variant="outlined">+ Multi</Button>
    <Button variant="outlined">Joined</Button>
  </>
)

const notJoined = (
  <>
    <Button variant="outlined">+ Multi</Button>
    <Button variant="primary">Join</Button>
  </>
)

const LONG_DESCRIPTION = (
  <FormattedText place="post">
    <p>
      A place for everyone who builds with React, from first components to large production apps.
      Share what you made, ask how something works, and help others get unstuck. Questions about
      hooks, Server Components, routing, testing and tooling are all welcome here.
    </p>
    <p>
      Read the rules before you post. Be kind, search before you ask, and show the code you are
      stuck on, so the answer can be about your problem and not a guess at it.
    </p>
    <ul>
      <li>Posts need a clear title.</li>
      <li>Link to a small example when you can.</li>
      <li>No spam, and no job ads outside the monthly thread.</li>
    </ul>
  </FormattedText>
)

/** Waits for the icon and the banner picture, so the screenshot never catches them half loaded. */
async function expectPicturesLoaded(canvasElement: HTMLElement) {
  for (const picture of canvasElement.querySelectorAll('img')) {
    await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
  }
  const banner = canvasElement.querySelector('header')!.firstElementChild!
  const url = /url\("(.+)"\)/.exec(getComputedStyle(banner).backgroundImage)?.[1]
  if (url) {
    const image = new Image()
    image.src = url
    await image.decode()
  }
}

function isWide() {
  return matchMedia('(width >= 768px)').matches
}

const LIGHT_OR_DARK = {
  page: ['rgb(255, 255, 255)', 'rgb(14, 17, 19)'],
  fill: ['rgb(229, 235, 238)', 'rgb(42, 50, 54)'],
  name: ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'],
  weak: ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'],
  nsfw: ['rgb(178, 0, 127)', 'rgb(253, 174, 218)'],
} as const

/** The parts of a header and their boxes, relative to the header's top left corner. */
function partsOf(canvasElement: HTMLElement) {
  const header = canvasElement.querySelector('header')!
  const origin = header.getBoundingClientRect()
  const rel = (element: Element | null) => {
    const box = element!.getBoundingClientRect()
    return {
      left: Math.round(box.left - origin.left),
      right: Math.round(box.right - origin.left),
      top: Math.round(box.top - origin.top),
      bottom: Math.round(box.bottom - origin.top),
      width: Math.round(box.width),
      height: Math.round(box.height),
    }
  }
  const banner = header.firstElementChild!
  const icon = header.querySelector('[class*="_icon_"]')
  const h1 = header.querySelector('h1')
  const actions = header.querySelector('[class*="_actions_"]')
  const meta = header.querySelector('[class*="_meta_"]')
  const description = header.querySelector('[class*="_description_"]')
  return { header, banner, icon, h1, actions, meta, description, rel, width: origin.width }
}

/** Nothing sticks out sideways: the header and everything in it fits its own width. */
async function expectNoOverflow(header: HTMLElement) {
  const right = header.getBoundingClientRect().right + 0.5
  await expect(header.scrollWidth).toBeLessThanOrEqual(Math.ceil(header.clientWidth))
  for (const element of header.querySelectorAll('*')) {
    await expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(right)
  }
}

/**
 * A joined member's header, as reddit.com draws it: a 64px banner, an 88px icon from 768px that
 * hangs 36px over the banner's edge (a 48px ring-and-icon in its own row below that), the name
 * at 32px (18px below 768px), the member count under it, and the actions at the right of the
 * name (under it on a phone, 8px down, starting at 16px). A community with no title of its own
 * gets no tagline line, and no room kept for one.
 *
 * @summary a joined member's header with both buttons
 */
export const Joined = meta.story({
  args: { actions: joined },
  play: async ({ canvas, canvasElement }) => {
    const wide = isWide()
    const { header, banner, icon, h1, actions, meta, description, rel, width } =
      partsOf(canvasElement)
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(1)
    await expect(canvas.getByRole('heading', { level: 1, name: 'r/reactjs' })).toBe(h1)
    await expect(canvas.getByText('518K members')).toBeVisible()

    // The banner is decoration: no role, no name, no picture element.
    await expect(banner.getAttribute('role')).toBeNull()
    await expect(banner.getAttribute('aria-label')).toBeNull()
    await expect(banner.querySelector('img')).toBeNull()
    await expect(getComputedStyle(banner).backgroundSize).toBe('cover')
    await expect(getComputedStyle(banner).backgroundPosition).toBe('50% 50%')
    await expect(rel(banner).height).toBe(64)
    await expect(rel(banner).width).toBe(Math.round(width))
    await expect(getComputedStyle(banner).borderRadius).toBe(wide ? '8px' : '0px')
    await expect(rel(banner).top).toBe(wide ? 8 : 0)

    const ring = getComputedStyle(icon!)
    await expect(ring.borderTopWidth).toBe('4px')
    await expect(ring.borderTopColor).toBe(byTheme(...LIGHT_OR_DARK.page))
    await expect(ring.borderRadius).toBe('999px')
    await expect(rel(icon).left).toBe(16)
    if (wide) {
      await expect(boxOf(icon!)).toEqual({ width: 88, height: 88 })
      // 36px of the icon hangs over the banner's bottom edge.
      await expect(rel(banner).bottom - rel(icon).top).toBe(36)
    } else {
      await expect(boxOf(icon!)).toEqual({ width: 48, height: 48 })
      await expect(rel(icon).top).toBe(rel(banner).bottom + 8)
    }

    const name = getComputedStyle(h1!)
    await expect(name.fontWeight).toBe('700')
    await expect(name.fontSize).toBe(wide ? '32px' : '18px')
    await expect(name.lineHeight).toBe(wide ? '36px' : '24px')
    await expect(name.color).toBe(byTheme(...LIGHT_OR_DARK.name))
    await expect(rel(h1).left).toBe(rel(icon).right + 8)
    await expect(rel(h1).height).toBe(wide ? 36 : 24)

    const count = getComputedStyle(meta!)
    await expect(count.fontSize).toBe('12px')
    await expect(count.lineHeight).toBe('16px')
    await expect(count.color).toBe(byTheme(...LIGHT_OR_DARK.weak))
    await expect(rel(meta).top).toBe(rel(h1).bottom)
    await expect(rel(meta).bottom).toBe(rel(icon).bottom)

    const buttons = [...actions!.querySelectorAll('button')]
    await expect(buttons.map((button) => rel(button).height)).toEqual([40, 40])
    await expect(rel(buttons[1]!).left - rel(buttons[0]!).right).toBe(12)
    if (wide) {
      await expect(rel(buttons[1]!).right).toBe(Math.round(width) - 16)
      await expect(rel(buttons[1]!).bottom).toBe(rel(icon).bottom)
      // 124px of banner and identity, then the description 8px below.
      await expect(rel(description).top).toBe(124 + 8)
    } else {
      await expect(rel(buttons[0]!).left).toBe(16)
      await expect(rel(buttons[0]!).top).toBe(rel(icon).bottom + 8)
      // The buttons keep their own width, they don't stretch across the row.
      await expect(rel(buttons[1]!).right).toBeLessThan(Math.round(width) / 2)
    }
    await expect(canvasElement.querySelectorAll('header > p')).toHaveLength(0)
    await expectNoOverflow(header)
    await expectPicturesLoaded(canvasElement)
    await expectApprovedLook(canvasElement, 'community-header-joined', { forcedStates: false })
  },
})

/**
 * A reader who hasn't joined: Join is the one filled button, and "+ Multi" is outlined beside it.
 *
 * @summary a header with Join as the main action
 */
export const NotJoined = meta.story({
  name: 'Not joined',
  args: { actions: notJoined },
  play: async ({ canvas, canvasElement }) => {
    const join = canvas.getByRole('button', { name: 'Join' })
    await expect(getComputedStyle(join).backgroundColor).toBe(
      byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'),
    )
    const multi = canvas.getByRole('button', { name: '+ Multi' })
    await expect(multi).toBeVisible()
    await expect(getComputedStyle(multi).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(multi).borderTopWidth).toBe('1px')
    await expectNoOverflow(canvasElement.querySelector('header')!)
    await expectPicturesLoaded(canvasElement)
    await expectApprovedLook(canvasElement, 'community-header-not-joined', { forcedStates: false })
  },
})

/**
 * A community with no banner picture gets the plain gray band, #E5EBEE (#2A3236 in dark).
 *
 * @summary a header with no banner picture
 */
export const NoBanner = meta.story({
  name: 'No banner',
  args: { actions: joined, banner: null },
  play: async ({ canvasElement }) => {
    const { banner, rel } = partsOf(canvasElement)
    await expect(getComputedStyle(banner).backgroundImage).toBe('none')
    await expect(getComputedStyle(banner).backgroundColor).toBe(byTheme(...LIGHT_OR_DARK.fill))
    await expect(rel(banner).height).toBe(64)
    await expectPicturesLoaded(canvasElement)
    await expectApprovedLook(canvasElement, 'community-header-no-banner', { forcedStates: false })
  },
})

/**
 * A community with no picture gets Reddit's round "r/" icon, in the community's color.
 *
 * @summary a header with no icon picture
 */
export const NoIcon = meta.story({
  name: 'No icon',
  tags: HIDDEN,
  args: { actions: joined, icon: null },
  play: async ({ canvasElement }) => {
    const { icon, h1, rel } = partsOf(canvasElement)
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(icon!.querySelector('svg')).not.toBeNull()
    await expect(getComputedStyle(icon!).color).toBe('rgb(255, 69, 0)')
    await expect(boxOf(icon!)).toEqual(
      isWide() ? { width: 88, height: 88 } : { width: 48, height: 48 },
    )
    await expect(rel(h1).left).toBe(rel(icon).right + 8)
    await expectPicturesLoaded(canvasElement)
    await expectApprovedLook(canvasElement, 'community-header-no-icon', { forcedStates: false })
  },
})

/**
 * An adult community: the NSFW label shares the member count's line.
 *
 * @summary a header with the NSFW label
 */
export const Nsfw = meta.story({
  name: 'NSFW',
  args: { actions: joined, nsfw: true },
  play: async ({ canvas, canvasElement }) => {
    const label = canvas.getByText('NSFW')
    await expect(getComputedStyle(label).color).toBe(byTheme(...LIGHT_OR_DARK.nsfw))
    const count = canvas.getByText('518K members')
    await expect(
      Math.abs(label.getBoundingClientRect().top - count.getBoundingClientRect().top),
    ).toBeLessThan(2)
    await expect(label.getBoundingClientRect().left).toBeGreaterThan(
      count.getBoundingClientRect().right,
    )
    await expectNoOverflow(canvasElement.querySelector('header')!)
    await expectPicturesLoaded(canvasElement)
    await expectApprovedLook(canvasElement, 'community-header-nsfw', { forcedStates: false })
  },
})

/**
 * An NSFW community whose member count is missing. The label stands alone, with no separator read
 * before it.
 *
 * @summary an NSFW header with no member count
 */
export const NsfwNoCount = meta.story({
  name: 'NSFW, no count',
  tags: HIDDEN,
  args: { actions: joined, members: null, nsfw: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('NSFW').parentElement).toHaveTextContent(/^NSFW$/)
  },
})

/**
 * A description of several paragraphs and a list, shown in full with no truncation.
 *
 * @summary a header with a long description
 */
export const LongDescription = meta.story({
  name: 'Long description',
  args: { actions: joined, description: LONG_DESCRIPTION },
  play: async ({ canvasElement }) => {
    const { header, description, rel, width } = partsOf(canvasElement)
    await expect(description!.scrollHeight).toBe(description!.clientHeight)
    await expect(getComputedStyle(description!).overflow).toBe('visible')
    await expect(rel(description).left).toBe(0)
    await expect(getComputedStyle(description!).paddingLeft).toBe('16px')
    await expect(getComputedStyle(description!).fontSize).toBe('14px')
    await expect(getComputedStyle(description!).lineHeight).toBe('20px')
    await expect(rel(description).width).toBe(Math.round(width))
    await expect(description!.textContent).toContain('no job ads outside the monthly thread')
    await expectNoOverflow(header)
  },
})

/**
 * An adult community under the blur setting: the banner and the picture are blurred alike.
 *
 * @summary a header with blurred pictures
 */
export const Blurred = meta.story({
  args: { actions: joined, blurred: true, nsfw: true },
  play: async ({ canvasElement }) => {
    const { banner, icon } = partsOf(canvasElement)
    await expect(getComputedStyle(banner).filter).toBe('blur(8px)')
    // Clipped, so the blur stays inside the banner's own shape.
    await expect(getComputedStyle(banner).clipPath).toContain('inset(0')
    await expect(getComputedStyle(icon!.querySelector('img')!).filter).toBe('blur(8px)')
    await expectPicturesLoaded(canvasElement)
  },
})

/**
 * The blur setting with no banner picture: the gray band has nothing to hide, so it stays sharp.
 *
 * @summary a blurred header with no banner picture
 */
export const BlurredNoBanner = meta.story({
  name: 'Blurred, no banner',
  tags: HIDDEN,
  args: { actions: joined, banner: null, blurred: true, nsfw: true },
  play: async ({ canvasElement }) => {
    await expect(getComputedStyle(partsOf(canvasElement).banner).filter).toBe('none')
    await expectPicturesLoaded(canvasElement)
  },
})

/**
 * No member count, no icon picture, no description and no actions: the name still lines up with
 * the icon and nothing else is left behind.
 *
 * @summary a header with only a name
 */
export const NoDetails = meta.story({
  name: 'No details',
  args: { icon: null, members: null, description: null, actions: null },
  play: async ({ canvasElement }) => {
    const { header, icon, h1, meta, actions, description, rel } = partsOf(canvasElement)
    await expect(meta).toBeNull()
    await expect(actions).toBeNull()
    await expect(description).toBeNull()
    await expect(rel(h1).left).toBe(rel(icon).right + 8)
    // The name sits at the bottom of the icon's box, as reddit.com's does.
    await expect(rel(h1).bottom).toBe(rel(icon).bottom)
    await expect(header.getBoundingClientRect().height).toBe(isWide() ? 124 : 120)
    await expectNoOverflow(header)
  },
})

/**
 * The placeholder while the header loads. It has the size of a header with a banner, count, two
 * buttons and a one-line description.
 *
 * @summary the header while it loads
 */
export const Skeleton = meta.story({
  render: () => <CommunityHeaderSkeleton />,
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('Loading community…').className).toContain('visually-hidden')
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(root.querySelector('[aria-hidden="true"]')).not.toBeNull()
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(0)
    await expect(Math.round(root.getBoundingClientRect().height)).toBe(isWide() ? 152 : 196)
    await expectSteadyLook(canvasElement, 'community-header-skeleton')
  },
})

/**
 * The skeleton above a real header: both are the same height, so the page doesn't jump when the
 * header arrives.
 *
 * @summary a skeleton next to a real header
 */
export const NextToAHeader = meta.story({
  name: 'Next to a header',
  tags: HIDDEN,
  args: {
    actions: joined,
    description: (
      <FormattedText place="post">
        <p>A place for pictures.</p>
      </FormattedText>
    ),
  },
  render: (args) => (
    <>
      <CommunityHeaderSkeleton />
      <CommunityHeader {...args} />
    </>
  ),
  play: async ({ canvasElement }) => {
    const placeholder = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    const header = canvasElement.querySelector('header')!
    await waitFor(() =>
      expect(
        Math.abs(
          placeholder.getBoundingClientRect().height - header.getBoundingClientRect().height,
        ),
      ).toBeLessThanOrEqual(1),
    )
  },
})

/** What a community that can't be shown draws: no picture, banner, count or actions. */
const refused = {
  banner: null,
  color: null,
  description: undefined,
  icon: null,
  members: null,
}

/** The header over the message that takes the posts' place. */
function over(title: string, detail: string, action?: ReactNode) {
  return (args: ComponentProps<typeof CommunityHeader>) => (
    <>
      <CommunityHeader {...args} />
      <EmptyState action={action} title={title}>
        {detail}
      </EmptyState>
    </>
  )
}

/** Checks the header names the community and offers nothing, then compares its look. */
function expectRefused(look: string) {
  return async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    await expect(canvasElement.querySelector('h1')).toBeVisible()
    await expect(canvasElement.querySelector('button')).toBeNull()
    await expectApprovedLook(canvasElement, `community-header-${look}`, { forcedStates: false })
  }
}

/** @summary a private community */
export const Private = meta.story({
  args: { ...refused, name: 'examplequiet', status: { icon: 'lock', label: 'Private' } },
  render: over('This community is private', 'Only approved members can see its posts.'),
  play: expectRefused('private'),
})

/** @summary a banned community */
export const Banned = meta.story({
  tags: HIDDEN,
  args: { ...refused, name: 'examplegone', status: { icon: 'subtract-circle', label: 'Banned' } },
  render: over('This community was banned', "Reddit has banned it, so there's nothing to show."),
  play: expectRefused('banned'),
})

/** @summary a quarantined community, with a link to opt in */
export const Quarantined = meta.story({
  args: { ...refused, name: 'examplecaution', status: { icon: 'alert', label: 'Quarantined' } },
  render: over(
    'This community is quarantined',
    'Reddit requires opting in on reddit.com before its posts can be shown.',
    <ButtonLink
      href="https://www.reddit.com/r/examplecaution"
      rel="noopener noreferrer"
      target="_blank"
      variant="secondary"
    >
      Open on Reddit
    </ButtonLink>,
  ),
  play: expectRefused('quarantined'),
})

/** @summary a community for Premium members */
export const PremiumOnly = meta.story({
  name: 'Premium only',
  tags: HIDDEN,
  args: { ...refused, name: 'examplelounge', status: { icon: 'lock', label: 'Premium only' } },
  render: over(
    'This community is for Reddit Premium members',
    'Reddit only shows it to Premium accounts.',
  ),
  play: expectRefused('premium'),
})

/** @summary a refusal with no known reason */
export const Refused = meta.story({
  tags: HIDDEN,
  args: { ...refused, name: 'exampleother' },
  render: over("Reddit won't show this", 'Reddit refused access to this page.'),
  play: expectRefused('refused'),
})

const TAGLINE = 'The library for web and native user interfaces'
const LONG_TAGLINE = `${'Components, hooks, routing and everything else about React. '.repeat(3)}${'unbroken'.repeat(12)}`

/** The community's own title, as a muted line between the name's row and the description. */
export const WithTagline = meta.story({
  name: 'With tagline',
  args: { actions: joined, tagline: TAGLINE },
  play: async ({ canvas }) => {
    const tagline = canvas.getByText(TAGLINE)
    await expect(tagline).toBeVisible()
    await expect(getComputedStyle(tagline).color).toBe(
      byTheme(LIGHT_OR_DARK.weak[0], LIGHT_OR_DARK.weak[1]),
    )
    await expect(getComputedStyle(tagline).fontSize).toBe('12px')
  },
})

/** A title that only repeats the name is left out. */
export const TaglineRepeatsName = meta.story({
  name: 'Tagline repeats the name',
  tags: HIDDEN,
  args: { actions: joined, tagline: taglineOf('r/ReactJS', 'reactjs') },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByText('r/ReactJS')).toBeNull()
    await expect(canvasElement.querySelectorAll('header > p')).toHaveLength(0)
  },
})

/**
 * A very long title wraps inside a 320px screen. Under it, a 21-character name wraps under
 * itself in two lines at most and never pushes the actions off the edge. On a phone that header
 * sits in a 320px box too. The story viewports are 390px and up, so 320px is the one width they
 * can't show on its own.
 *
 * @summary headers with a very long tagline and a long community name
 */
export const LongTagline = meta.story({
  name: 'Long name and tagline',
  args: { actions: joined, tagline: LONG_TAGLINE },
  // Each header sits in a section, so the two aren't both page banners.
  render: (args) => (
    <>
      <section data-case="tagline" style={{ maxWidth: 320 }}>
        <CommunityHeader {...args} />
      </section>
      {/* 320px is the narrowest screen the phone layout has to hold. */}
      <section data-case="name" style={{ marginTop: 16, maxWidth: isWide() ? undefined : 320 }}>
        <CommunityHeader {...args} name="AskReallyLongSubredd" tagline={undefined} />
      </section>
    </>
  ),
  play: async ({ canvasElement }) => {
    const tagline = within(caseOf(canvasElement, 'tagline')).getByText(LONG_TAGLINE)
    await expect(tagline.scrollWidth).toBeLessThanOrEqual(tagline.clientWidth)

    const named = caseOf(canvasElement, 'name')
    await expect(
      within(named).getByRole('heading', { level: 1, name: 'r/AskReallyLongSubredd' }),
    ).toBeVisible()
    const { header, h1, actions, rel } = partsOf(named)
    if (!isWide()) await expect(header.getBoundingClientRect().width).toBeLessThanOrEqual(320)
    // The name wraps under itself in two lines at most, never a character to a line.
    const lineHeight = parseFloat(getComputedStyle(h1!).lineHeight)
    await expect(Math.round(rel(h1).height / lineHeight)).toBeLessThanOrEqual(2)
    // The name stays left of the actions when they share a row.
    if (isWide()) await expect(rel(h1).right).toBeLessThanOrEqual(rel(actions).left)
    await expectNoOverflow(header)
  },
})

/**
 * A profile with no picture: the person icon in the avatar's colors, under the name `u/<username>`.
 *
 * @summary a profile's header with no picture
 */
export const ProfileNoIcon = meta.story({
  name: 'Profile, no icon',
  tags: HIDDEN,
  args: { actions: joined, icon: null, name: 'u_fernfan' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1, name: 'u/fernfan' })).toBeVisible()
    const icon = partsOf(canvasElement).icon!
    await expect(getComputedStyle(icon).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    const svg = icon.querySelector('svg')!
    await expect(Math.round(boxOf(svg).width)).toBeLessThan(Math.round(boxOf(icon).width * 0.75))
  },
})
