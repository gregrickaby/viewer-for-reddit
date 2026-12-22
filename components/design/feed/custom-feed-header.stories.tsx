import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  CommunitiesHeader,
  CustomFeedHeader,
  CustomFeedHeaderSkeleton,
} from '@/components/design/feed/custom-feed-header'
import { boxOf, byTheme, expectSteadyLook, expectTapArea } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

const meta = preview.meta({
  title: 'Organisms/Custom feed header',
  parameters: { layout: 'fullscreen' },
  component: CustomFeedHeader,
  args: {
    name: 'Weekend reads',
    icon: sampleAvatar(3),
    owner: { name: 'fernfan', href: '/user/fernfan' },
    communityCount: 12,
    actions: null,
  },
})

const edit = (
  <Button size="sm" variant="outlined">
    Edit
  </Button>
)

function isWide() {
  return matchMedia('(width >= 768px)').matches
}

function isWidest() {
  return matchMedia('(width >= 960px)').matches
}

/** The icon box, the name and the row padding at the width being tested: phone, 768 and 960. */
function sizes() {
  if (isWidest()) return { icon: 88, name: 28, nameSize: '24px', padding: 24 }
  if (isWide()) return { icon: 56, name: 28, nameSize: '24px', padding: 12 }
  return { icon: 48, name: 24, nameSize: '18px', padding: 12 }
}

const LIGHT_OR_DARK = {
  name: ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'],
  weak: ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'],
  fill: ['rgb(229, 235, 238)', 'rgb(42, 50, 54)'],
} as const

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
  return {
    header,
    icon: header.querySelector('[class*="_icon_"]'),
    h1: header.querySelector('h1'),
    meta: header.querySelector('[class*="_meta_"]'),
    actions: header.querySelector('[class*="_actions_"]'),
    rel,
  }
}

/** Nothing sticks out sideways: the header and everything in it fits its own width. */
async function expectNoOverflow(header: HTMLElement) {
  const right = header.getBoundingClientRect().right + 0.5
  await expect(header.scrollWidth).toBeLessThanOrEqual(Math.ceil(header.clientWidth))
  for (const element of header.querySelectorAll('*')) {
    await expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(right)
  }
}

async function expectPicturesLoaded(canvasElement: HTMLElement) {
  for (const picture of canvasElement.querySelectorAll('img')) {
    await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
  }
}

/**
 * The viewer's own custom feed: a 12px-corner picture box (48px on a phone, 56px from 768px, 88px
 * from 960px), the name as the one `h1`, "Created by" and the community count under it, and Edit
 * at the end of the row. From 960px the picture, text and button share a bottom edge.
 *
 * @summary a custom feed's header with Edit
 */
export const Own = meta.story({
  args: { actions: edit },
  play: async ({ canvas, canvasElement }) => {
    const size = sizes()
    const { header, icon, h1, meta, actions, rel } = partsOf(canvasElement)
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(1)
    await expect(canvas.getByRole('heading', { level: 1, name: 'Weekend reads' })).toBe(h1)
    await expect(canvas.getByText('12 communities')).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'u/fernfan' })).toHaveAttribute(
      'href',
      '/user/fernfan',
    )

    await expect(boxOf(icon!)).toEqual({ width: size.icon, height: size.icon })
    await expect(getComputedStyle(icon!).borderRadius).toBe('12px')
    await expect(rel(icon).top).toBe(size.padding)
    await expect(header.getBoundingClientRect().height).toBe(size.icon + 2 * size.padding)

    const name = getComputedStyle(h1!)
    await expect(name.fontWeight).toBe('700')
    await expect(name.fontSize).toBe(size.nameSize)
    await expect(name.lineHeight).toBe(`${size.name}px`)
    await expect(name.color).toBe(byTheme(...LIGHT_OR_DARK.name))
    await expect(rel(h1).left).toBe(rel(icon).right + 8)

    const line = getComputedStyle(meta!)
    await expect(line.fontSize).toBe('14px')
    await expect(line.lineHeight).toBe('21px')
    await expect(line.color).toBe(byTheme(...LIGHT_OR_DARK.weak))
    await expect(rel(meta).top).toBe(rel(h1).bottom)

    const button = canvas.getByRole('button', { name: 'Edit' })
    await expect(rel(button).height).toBe(32)
    await expect(rel(button).right).toBeLessThanOrEqual(Math.round(header.clientWidth))
    if (isWidest()) {
      await expect(rel(meta).bottom).toBe(rel(icon).bottom)
      await expect(rel(button).bottom).toBe(rel(icon).bottom)
    } else {
      const middle = (box: { top: number; bottom: number }) => (box.top + box.bottom) / 2
      await expect(Math.abs(middle(rel(button)) - middle(rel(icon)))).toBeLessThanOrEqual(1)
    }
    await expect(actions).not.toBeNull()
    await expectNoOverflow(header)
    await expectPicturesLoaded(canvasElement)
    await expectSteadyLook(canvasElement, 'custom-feed-header-own')
  },
})

/**
 * Someone else's feed: the owner is a link and no actions are drawn.
 *
 * @summary a custom feed's header with an owner and no actions
 */
export const OtherOwner = meta.story({
  name: 'Someone else’s',
  play: async ({ canvas, canvasElement }) => {
    const { header, actions } = partsOf(canvasElement)
    const owner = canvas.getByRole('link', { name: 'u/fernfan' })
    await expect(owner).toBeVisible()
    await expect(getComputedStyle(owner).fontWeight).toBe('600')
    await expect(getComputedStyle(owner).color).toBe(byTheme(...LIGHT_OR_DARK.weak))
    await expect(actions).toBeNull()
    await expect(canvas.queryByRole('button')).toBeNull()
    await expectNoOverflow(header)
    await expectPicturesLoaded(canvasElement)
    await expectSteadyLook(canvasElement, 'custom-feed-header-other-owner')
  },
})

/**
 * An NSFW feed under the blur setting: its picture is blurred inside the box.
 *
 * @summary a custom feed's header with a blurred picture
 */
export const Blurred = meta.story({
  args: { blurred: true },
  play: async ({ canvasElement }) => {
    await expect(getComputedStyle(canvasElement.querySelector('img')!).filter).toBe('blur(8px)')
  },
})

/**
 * No picture: the nearest approved icon on the action fill.
 *
 * @summary a custom feed's header with no icon picture
 */
export const NoIcon = meta.story({
  name: 'No icon',
  tags: HIDDEN,
  args: { icon: null, actions: edit },
  play: async ({ canvasElement }) => {
    const size = sizes()
    const { icon, h1, rel } = partsOf(canvasElement)
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(icon!.querySelector('svg')).not.toBeNull()
    await expect(getComputedStyle(icon!).backgroundColor).toBe(byTheme(...LIGHT_OR_DARK.fill))
    await expect(boxOf(icon!)).toEqual({ width: size.icon, height: size.icon })
    await expect(rel(h1).left).toBe(rel(icon).right + 8)
    await expectSteadyLook(canvasElement, 'custom-feed-header-no-icon')
  },
})

/**
 * A feed with one community: the count reads in the singular.
 *
 * @summary a custom feed's header with one community
 */
export const OneCommunity = meta.story({
  name: 'One community',
  tags: HIDDEN,
  args: { communityCount: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('1 community')).toBeVisible()
  },
})

/**
 * Either detail can be missing: with no owner and no count only the name is left.
 *
 * @summary a custom feed's header with only a name
 */
export const NameOnly = meta.story({
  name: 'Name only',
  args: { owner: null, communityCount: null, icon: null },
  play: async ({ canvasElement }) => {
    const { header, meta, h1, rel } = partsOf(canvasElement)
    await expect(meta).toBeNull()
    await expect(rel(h1).height).toBe(sizes().name)
    await expectNoOverflow(header)
  },
})

/**
 * A 50-character name with no spaces. It wraps anywhere and nothing overflows, down to 360px.
 *
 * @summary a custom feed's header with a long unbroken name
 */
export const LongName = meta.story({
  name: 'Long name',
  args: { name: 'a'.repeat(50), actions: edit },
  render: (args) =>
    isWide() ? (
      <CustomFeedHeader {...args} />
    ) : (
      // 360px is the narrowest screen the phone layout has to hold.
      <div style={{ maxWidth: 360 }}>
        <CustomFeedHeader {...args} />
      </div>
    ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toBeVisible()
    const { header, h1, actions, rel } = partsOf(canvasElement)
    if (!isWide()) await expect(header.getBoundingClientRect().width).toBeLessThanOrEqual(360)
    if (!isWide()) await expect(rel(h1).height).toBeGreaterThan(sizes().name)
    await expect(rel(h1).right).toBeLessThanOrEqual(rel(actions).left)
    await expectNoOverflow(header)
    await expectSteadyLook(canvasElement, 'custom-feed-header-long-name')
  },
})

/**
 * A 20-character owner in a 360px column: the details stay on one line, the owner is cut with an
 * ellipsis and the header keeps its height.
 *
 * @summary a custom feed's header with a long owner name
 */
export const LongOwner = meta.story({
  name: 'Long owner',
  tags: HIDDEN,
  args: { owner: { name: 'WWWWWWWWWWWWWWWWWWWW', href: '/user/w' }, actions: edit },
  render: (args) => (
    <div style={{ maxWidth: 360 }}>
      <CustomFeedHeader {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const size = sizes()
    const { header, meta, rel } = partsOf(canvasElement)
    await expect(header.getBoundingClientRect().height).toBe(size.icon + 2 * size.padding)
    await expect(rel(meta).height).toBe(21)

    const link = canvas.getByRole('link', { name: `u/${'W'.repeat(20)}` })
    const name = link.querySelector('span')!
    await expect(getComputedStyle(name).textOverflow).toBe('ellipsis')
    await expect(name.scrollWidth).toBeGreaterThan(name.clientWidth)
    await expect(rel(link).right).toBeLessThanOrEqual(rel(meta).right)
    await expectTapArea(link)
    await userEvent.tab()
    await expect(link).toHaveFocus()
    await expect(getComputedStyle(link).outlineStyle).toBe('solid')
    link.blur()
  },
})

/**
 * A short owner in a column too narrow for the count as well: the owner stays whole and the count
 * is left out of sight, still read by screen readers.
 *
 * @summary a custom feed's header with no room for the community count
 */
export const NoRoomForCount = meta.story({
  name: 'No room for the count',
  tags: HIDDEN,
  args: { owner: { name: 'fern', href: '/user/fern' }, communityCount: 100_000, actions: edit },
  render: (args) => (
    <div style={{ maxWidth: 340 }}>
      <CustomFeedHeader {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const size = sizes()
    const { header, meta, rel } = partsOf(canvasElement)
    await expect(header.getBoundingClientRect().height).toBe(size.icon + 2 * size.padding)
    await expect(rel(meta).height).toBe(21)

    const name = canvas.getByRole('link', { name: 'u/fern' }).querySelector('span')!
    await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)

    // The count wraps below the area the line shows, which reaches 12px under it for taps.
    const count = canvas.getByText('100K communities')
    await expect(rel(count).top).toBeGreaterThanOrEqual(rel(meta).bottom + 12)
    const box = count.getBoundingClientRect()
    await expect(document.elementFromPoint(box.left + 4, box.top + box.height / 2)).not.toBe(count)
  },
})

/**
 * The page for several communities at once: the one `h1` holds each community's name as a link,
 * joined with " + ". There is no picture, owner or actions.
 *
 * @summary the heading of a page that merges communities
 */
export const Communities = meta.story({
  render: () => (
    <CommunitiesHeader
      communities={[
        { name: 'reactjs', href: '/r/reactjs' },
        { name: 'nextjs', href: '/r/nextjs' },
      ]}
    />
  ),
  play: async ({ canvas, canvasElement }) => {
    const { header, h1 } = partsOf(canvasElement)
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(1)
    await expect(h1!.textContent).toBe('r/reactjs + r/nextjs')
    await expect(canvas.getByRole('link', { name: 'r/reactjs' })).toHaveAttribute(
      'href',
      '/r/reactjs',
    )
    await expect(canvas.getByRole('link', { name: 'r/nextjs' })).toHaveAttribute(
      'href',
      '/r/nextjs',
    )
    await expect(canvasElement.querySelector('img, svg, button')).toBeNull()
    const name = getComputedStyle(h1!)
    await expect(name.fontSize).toBe(sizes().nameSize)
    await expect(name.fontWeight).toBe('700')
    await expectNoOverflow(header)
    await expectSteadyLook(canvasElement, 'custom-feed-header-communities')
  },
})

const EIGHT = [
  'reactjs',
  'nextjs',
  'typescript',
  'webdev',
  'javascript',
  'frontend',
  'node',
  'css',
].map((name) => ({ name, href: `/r/${name}` }))

/**
 * Eight communities in a 360px column: the names wrap onto more lines, the heading grows and
 * nothing overflows. Under it, a person's profile subreddit reads `u/name` and links to their
 * profile, among communities.
 *
 * @summary merged headings with eight communities and with a person
 */
export const EightCommunities = meta.story({
  name: 'Many communities',
  // Each heading sits in a section, so the two aren't both page banners.
  render: () => (
    <>
      <section data-case="eight" style={{ maxWidth: 360 }}>
        <CommunitiesHeader communities={EIGHT} />
      </section>
      <section data-case="person">
        <CommunitiesHeader
          communities={[
            { name: 'reactjs', href: '/r/reactjs' },
            { name: 'u_spez', href: '/user/spez', label: 'u/spez' },
          ]}
        />
      </section>
    </>
  ),
  play: async ({ canvasElement }) => {
    const eight = caseOf(canvasElement, 'eight')
    const { header, h1 } = partsOf(eight)
    await expect(within(eight).getAllByRole('link')).toHaveLength(8)
    const lineHeight = parseFloat(getComputedStyle(h1!).lineHeight)
    await expect(h1!.getBoundingClientRect().height).toBeGreaterThan(lineHeight * 2 - 1)
    await expectNoOverflow(header)

    const person = caseOf(canvasElement, 'person')
    await expect(partsOf(person).h1!.textContent).toBe('r/reactjs + u/spez')
    await expect(within(person).getByRole('link', { name: 'u/spez' })).toHaveAttribute(
      'href',
      '/user/spez',
    )
  },
})

/**
 * A community's name is a link to it, and it takes keyboard focus with a visible ring.
 *
 * @summary the links of a merged page take focus
 */
export const Focus = meta.story({
  tags: HIDDEN,
  render: () => <CommunitiesHeader communities={EIGHT.slice(0, 2)} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    const first = canvas.getByRole('link', { name: 'r/reactjs' })
    await expect(first).toHaveFocus()
    await expect(getComputedStyle(first).outlineStyle).toBe('solid')
  },
})

/**
 * The placeholder: the same height as a header at each width (72px, 80px, 136px).
 *
 * @summary the header while it loads
 */
export const Skeleton = meta.story({
  render: () => <CustomFeedHeaderSkeleton />,
  play: async ({ canvas, canvasElement }) => {
    const size = sizes()
    await expect(canvas.getByText('Loading custom feed…').className).toContain('visually-hidden')
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(0)
    await expect(Math.round(root.getBoundingClientRect().height)).toBe(size.icon + 2 * size.padding)
    await expectSteadyLook(canvasElement, 'custom-feed-header-skeleton')
  },
})
