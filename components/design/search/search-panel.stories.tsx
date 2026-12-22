import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityRow } from '@/components/design/community/community-row'
import { PersonRow } from '@/components/design/people/person-row'
import { SearchPanel, SearchPanelGroup } from '@/components/design/search/search-panel'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'

const meta = preview.meta({
  title: 'Organisms/Search panel',
  component: SearchPanel,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 316 }}>
        <Story />
      </div>
    ),
  ],
})

const communities = ['gardening', 'houseplants', 'ferns'].map((name, index) => (
  <CommunityRow
    href={`/r/${name}`}
    join={<Button size="sm">Join</Button>}
    key={name}
    members={35200 - index * 9000}
    name={name}
    panel
    src={sampleAvatar(index + 1)}
  />
))

const people = [
  <PersonRow href="/user/fernfan" karma={731} key="a" name="fernfan" panel src={sampleAvatar(2)} />,
  <PersonRow href="/user/mosslover" karma={1} key="b" name="mosslover" panel />,
]

const PANEL = ['rgb(246, 248, 249)', 'rgb(0, 0, 0)'] as const
const LINK = ['rgb(17, 91, 202)', 'rgb(100, 142, 252)'] as const

/**
 * The side panel with communities and people. Each group has a small uppercase heading, its
 * rows and a link under them, and the second group has a hairline above it.
 *
 * @summary the search side panel with communities and people
 */
export const Groups = meta.story({
  args: {
    children: (
      <>
        <SearchPanelGroup
          moreHref="/search?q=fern&tab=communities"
          moreLabel="See more communities"
          title="Communities"
        >
          {communities}
        </SearchPanelGroup>
        <SearchPanelGroup
          moreHref="/search?q=fern&tab=people"
          moreLabel="See more profiles"
          title="People"
        >
          {people}
        </SearchPanelGroup>
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const panel = canvasElement.querySelector('aside')!
    await expect(getComputedStyle(panel).backgroundColor).toBe(byTheme(PANEL[0], PANEL[1]))
    await expect(getComputedStyle(panel).borderRadius).toBe('16px')
    await expect(getComputedStyle(panel).paddingTop).toBe('16px')
    await expect(canvas.getByRole('region', { name: 'Communities' })).toBeVisible()
    await expect(canvas.getByRole('region', { name: 'People' })).toBeVisible()
    const more = canvas.getByRole('link', { name: 'See more communities' })
    await expect(getComputedStyle(more).color).toBe(byTheme(LINK[0], LINK[1]))
    await expect(getComputedStyle(more).fontSize).toBe('12px')
    await expect(boxOf(canvas.getByRole('heading', { name: 'Communities' })).height).toBe(16)
    await expect(canvas.getAllByRole('listitem')).toHaveLength(5)
    await expectApprovedLook(canvasElement, 'search-panel-groups', { forcedStates: false })
  },
})

/** One group, with no link when there is nowhere to send it. */
export const OneGroup = meta.story({
  name: 'One group',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { children: <SearchPanelGroup title="People">{people}</SearchPanelGroup> },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.queryAllByRole('link', { name: /See more/ })).toHaveLength(0)
    await expect(canvas.getByRole('region', { name: 'People' })).toBeVisible()
    await expectApprovedLook(canvasElement, 'search-panel-one-group', { forcedStates: false })
  },
})

/** A 262px-wide column, as at the narrowest width the panel appears: long names are cut. */
export const Narrow = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    children: (
      <SearchPanelGroup moreHref="/search?q=fern&tab=people" title="People">
        <PersonRow
          follow={<Button size="sm">Follow</Button>}
          href="/user/long"
          karma={5}
          name="a_very_long_username_that_keeps_going_and_going"
          panel
        />
      </SearchPanelGroup>
    ),
  },
  render: (args) => (
    <div style={{ maxWidth: 294 }}>
      <SearchPanel {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const panel = canvasElement.querySelector('aside')!
    await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    await expectApprovedLook(canvasElement, 'search-panel-narrow', { forcedStates: false })
  },
})
