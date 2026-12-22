import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityRow } from '@/components/design/community/community-row'
import { PersonRow } from '@/components/design/people/person-row'
import { SearchPost } from '@/components/design/search/search-post'
import { SearchSection } from '@/components/design/search/search-section'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { sampleAvatar, sampleThumbnail } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'

const meta = preview.meta({
  title: 'Organisms/Search section',
  component: SearchSection,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 732 }}>
        <Story />
      </div>
    ),
  ],
  args: { moreHref: '/search?q=fern&tab=communities', title: 'Communities' },
})

const communities = ['gardening', 'houseplants', 'ferns'].map((name, index) => (
  <CommunityRow
    description={index === 1 ? undefined : 'Where people share how they grow things.'}
    href={`/r/${name}`}
    join={<Button size="sm">Join</Button>}
    key={name}
    members={35200 - index * 9000}
    name={name}
    src={sampleAvatar(index + 1)}
  />
))

const posts = [
  'Why do my fern tips turn brown every winter?',
  'Best light for a north-facing window',
  'Repotting a root-bound staghorn fern',
].map((title, index) => (
  <SearchPost
    commentCount={12 + index}
    community="gardening"
    communityHref="/r/gardening"
    communitySrc={sampleAvatar(1)}
    dateTime="2026-12-16T10:00:00Z"
    href={`/r/gardening/comments/p${index}/post`}
    key={title}
    postId={`p${index}`}
    score={5 + index}
    thumb={index === 1 ? null : { src: sampleThumbnail(1) }}
    time={`${index + 2}d ago`}
    title={title}
  />
))

const TEXT_BODY = ['rgb(51, 61, 66)', 'rgb(183, 202, 212)'] as const

/**
 * A section of communities: the heading in 18px type, "See more" at the end, and a hairline
 * under every row. The section is named by its heading.
 *
 * @summary a section of community rows with its heading and "See more"
 */
export const Communities = meta.story({
  args: { children: communities },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const section = canvas.getByRole('region', { name: 'Communities' })
    const heading = canvas.getByRole('heading', { level: 2, name: 'Communities' })
    await expect(getComputedStyle(heading).fontSize).toBe('18px')
    await expect(getComputedStyle(heading).lineHeight).toBe('27px')
    const more = canvas.getByRole('link', { name: 'See more' })
    await expect(more).toHaveAttribute('href', '/search?q=fern&tab=communities')
    await expect(getComputedStyle(more).color).toBe(byTheme(TEXT_BODY[0], TEXT_BODY[1]))
    await expect(boxOf(canvasElement.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
    await expect(section.querySelectorAll('li')).toHaveLength(3)
    const line = getComputedStyle(section.querySelector('li')!, '::after')
    await expect(line.height).toBe('1px')
    await expectApprovedLook(canvasElement, 'search-section-communities', { forcedStates: false })
  },
})

/** Posts with and without a picture. */
export const Posts = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { children: posts, moreHref: '/search?q=fern&tab=posts', title: 'Posts' },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByRole('region', { name: 'Posts' })).toBeVisible()
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3)
    await expectApprovedLook(canvasElement, 'search-section-posts', { forcedStates: false })
  },
})

/** People, with no "See more" when the page has nowhere to send it. */
export const People = meta.story({
  args: {
    children: [
      <PersonRow href="/user/fernfan" karma={731} key="a" name="fernfan" src={sampleAvatar(2)} />,
      <PersonRow href="/user/mosslover" karma={20} key="b" name="mosslover" />,
    ],
    moreHref: undefined,
    title: 'People',
  },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.queryByRole('link', { name: 'See more' })).toBeNull()
    await expect(canvas.getByRole('region', { name: 'People' })).toBeVisible()
    await expectApprovedLook(canvasElement, 'search-section-people', { forcedStates: false })
  },
})

/** A 320px box with a long heading: the link stays, and nothing scrolls sideways. */
export const Narrow = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { children: communities.slice(0, 1), title: 'Communities matching your long search' },
  render: (args) => (
    <div style={{ maxWidth: 320 }}>
      <SearchSection {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByRole('link', { name: 'See more' })).toBeVisible()
    const section = canvasElement.querySelector('section')!
    await expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth)
    await expectApprovedLook(canvasElement, 'search-section-narrow', { forcedStates: false })
  },
})
