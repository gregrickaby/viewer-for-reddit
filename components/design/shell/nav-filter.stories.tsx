import { useState, type ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { NavFilter } from '@/components/design/shell/nav-filter'
import { NavList, type NavRow } from '@/components/design/shell/nav-list'
import { boxOf, expectTapArea, interact, withMoves } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { filterNeedle, filterRows, matchNotice } from '@/lib/nav-filter'

const NAMES = ['CozyPlaces', 'woodworking', 'houseplants', 'Baking', 'Astronomy', 'AskReddit']
const MANY_NAMES = Array.from({ length: 10 }, (_, round) =>
  NAMES.map((name) => (round ? `${name}${round + 1}` : name)),
).flat()

const MANAGE: NavRow = { href: '/subreddits', icon: 'settings', label: 'Manage communities' }

function communities(names: string[]): NavRow[] {
  return names.map((name, index) => ({
    href: `/r/${name}`,
    label: `r/${name}`,
    src: sampleAvatar((index % 4) + 1),
  }))
}

/** The box with the narrowing the sidebar gives it, over a Communities section. */
function Demo({ names = NAMES }: { names?: string[] }): ReactNode {
  const [query, setQuery] = useState('')
  const needle = filterNeedle(query)
  const matches = filterRows(communities(names), needle)
  return (
    <div style={{ inlineSize: 231, maxInlineSize: '100%', margin: 16 }}>
      <NavList
        rows={[]}
        sections={[
          {
            lead: (
              <NavFilter
                announcement={needle ? matchNotice(matches.length) : ''}
                empty={
                  needle && matches.length === 0
                    ? `No communities match "${query.trim()}".`
                    : undefined
                }
                label="Filter sidebar communities"
                onValueChange={setQuery}
                placeholder="Filter communities"
                value={query}
              />
            ),
            open: true,
            rows: [MANAGE, ...matches],
            title: 'Communities',
          },
        ]}
      />
    </div>
  )
}

const meta = preview.meta({
  title: 'Molecules/Community filter',
  component: NavFilter,
  parameters: { layout: 'fullscreen' },
  args: {
    announcement: '',
    label: 'Filter sidebar communities',
    onValueChange: () => {},
    placeholder: 'Filter communities',
    value: '',
  },
})

/** Nothing typed: every community, and no Clear button. */
export const Empty = meta.story({
  render: () => <Demo />,
  play: async ({ canvas }) => {
    const field = canvas.getByRole('searchbox', { name: 'Filter sidebar communities' })
    await expect(field).toHaveAttribute('placeholder', 'Filter communities')
    await expect(field).toHaveValue('')
    await expect(canvas.getAllByRole('link')).toHaveLength(NAMES.length + 1)
    await expect(canvas.queryByRole('button', { name: 'Clear filter' })).toBeNull()
    const touch = matchMedia('(pointer: coarse)').matches
    await expect(getComputedStyle(field).fontSize).toBe(touch ? '16px' : '14px')
    await expectTapArea(field.parentElement!)
  },
})

/** Typed text with matches: only those rows, under the Manage row. */
export const Matches = meta.story({
  name: 'Typing with matches',
  render: () => <Demo />,
  play: withMoves(async ({ canvas, userEvent }) => {
    await interact(async () => {
      await userEvent.type(canvas.getByRole('searchbox'), 'r/wood')
      await expect(canvas.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Manage communities',
        'r/woodworking',
      ])
      await expect(canvas.getByRole('status')).toHaveTextContent('1 community matches')
      await expect(canvas.getByRole('button', { name: 'Clear filter' })).toBeVisible()
    })
  }),
})

/** Nothing matches: a sentence says so. */
export const NoMatches = meta.story({
  name: 'No matches',
  render: () => <Demo />,
  play: withMoves(async ({ canvas, userEvent }) => {
    await interact(async () => {
      await userEvent.type(canvas.getByRole('searchbox'), 'zzz')
      await expect(canvas.getByText('No communities match "zzz".')).toBeVisible()
      await expect(canvas.getAllByRole('link')).toHaveLength(1)
    })
  }),
})

/** Sixty communities: the box stays above the heading while the rows narrow. */
export const ManyCommunities = meta.story({
  name: 'Many communities',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => <Demo names={MANY_NAMES} />,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('link')).toHaveLength(MANY_NAMES.length + 1)
    await expect(canvas.getByRole('searchbox')).toBeVisible()
  },
})

/** At the phone width: the box is 32px high with a 44px tap area, and the text is 16px on touch. */
export const Phone = meta.story({
  name: 'Phone width',
  tags: ['!dev', '!autodocs', '!manifest'],
  globals: { viewport: { value: 'phone', isRotated: false } },
  render: () => <Demo />,
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('searchbox').parentElement!
    if (matchMedia('(width < 768px)').matches) await expect(boxOf(box).height).toBe(32)
    await expectTapArea(box)
    const page = canvasElement.ownerDocument.documentElement
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth)
  },
})

/** Clears with Escape, and opens a closed section to show a match. */
export const ClearAndReopen = meta.story({
  name: 'Clear and reopen',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => <Demo />,
  play: withMoves(async ({ canvas, canvasElement, userEvent }) => {
    await interact(async () => {
      const section = canvasElement.querySelector('details')!
      section.open = false
      const field = canvas.getByRole('searchbox')
      await userEvent.type(field, 'bak')
      await waitFor(() => expect(canvas.getByRole('link', { name: 'r/Baking' })).toBeVisible())
      await userEvent.keyboard('{Escape}')
      await expect(field).toHaveValue('')
      await expect(section.open).toBe(false)
    })
  }),
})

function Alone() {
  const [value, setValue] = useState('')
  return (
    <NavFilter
      announcement=""
      label="Filter sidebar communities"
      onValueChange={setValue}
      placeholder="Filter communities"
      value={value}
    />
  )
}

/** With no section under it, the box still takes text and clears it. */
export const NoSection = meta.story({
  name: 'No section under it',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => <Alone />,
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole('searchbox')
    await userEvent.type(field, 'bak')
    await expect(field).toHaveValue('bak')
    await userEvent.click(canvas.getByRole('button', { name: 'Clear filter' }))
    await expect(field).toHaveValue('')
    await expect(field).toHaveFocus()
  },
})
