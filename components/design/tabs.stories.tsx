import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, byTheme, expectTapArea, isCoarsePointer } from '@/components/design/story/play'
import { Tabs, type Tab } from '@/components/design/tabs'

const TABS: Tab[] = [
  { href: '/r/PlantClinic', label: 'Posts', current: false },
  { href: '/r/PlantClinic/comments', label: 'Comments', current: true },
  { href: '/r/PlantClinic/about', label: 'About', current: false },
]

const MANY: Tab[] = [
  'Posts',
  'Comments',
  'About',
  'Media',
  'Saved',
  'Upvoted',
  'Downvoted',
  'Hidden',
].map((label) => ({
  href: `/r/PlantClinic/${label.toLowerCase()}`,
  label,
  current: label === 'Comments',
}))

const meta = preview.meta({
  title: 'Molecules/Tabs',
  component: Tabs,
  args: { label: 'Community pages', tabs: TABS },
})

/**
 * Three tabs with the middle one current. The current tab has bright text and a 2px bar across
 * its bottom edge, while the others have muted text.
 *
 * @summary a row of tabs with an underline on the current one
 */
export const Underline = meta.story({
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: 'Comments' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'Posts' })).not.toHaveAttribute('aria-current')
    await expect(canvas.getByRole('link', { name: 'About' })).not.toHaveAttribute('aria-current')
    await expect(getComputedStyle(current).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(canvas.getByRole('link', { name: 'Posts' })).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expect(boxOf(current).height).toBe(isCoarsePointer() ? 44 : 40)
    await expectTapArea(current)
  },
})

/**
 * The same three tabs in the pill look. The current tab is filled gray, and the others are plain.
 *
 * @summary a row of tabs with a pill on the current one
 */
export const Pill = meta.story({
  args: { look: 'pill' },
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: 'Comments' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(getComputedStyle(current).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(getComputedStyle(current).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    const other = canvas.getByRole('link', { name: 'Posts' })
    await expect(getComputedStyle(other).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expectTapArea(current)
  },
})

/**
 * Eight tabs that overflow a phone's width. The row stays on one line and scrolls sideways.
 *
 * @summary eight tabs that scroll on a phone
 */
export const Many = meta.story({
  args: { tabs: MANY },
  play: async ({ canvas }) => {
    const nav = canvas.getByRole('navigation', { name: 'Community pages' })
    const current = canvas.getByRole('link', { name: 'Comments' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    const links = [...nav.querySelectorAll('a')]
    await expect(links).toHaveLength(8)
    const tops = new Set(links.map((link) => Math.round(link.getBoundingClientRect().top)))
    await expect(tops.size).toBe(1)
    await expect(getComputedStyle(nav).overflowX).toBe('auto')
    if (window.innerWidth < 768) {
      await expect(nav.scrollWidth).toBeGreaterThan(nav.clientWidth)
    }
  },
})

/**
 * A tab with a long label. It stays on one line inside the scrolling row instead of wrapping
 * or widening the page.
 *
 * @summary a tab with a long label stays on one line
 */
export const LongLabel = meta.story({
  name: 'Long label',
  args: {
    tabs: [
      { href: '/r/PlantClinic', label: 'Posts', current: false },
      {
        href: '/r/PlantClinic/comments',
        label: 'Most helpful answers from people who have grown this plant for years',
        current: true,
      },
    ],
  },
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', {
      name: 'Most helpful answers from people who have grown this plant for years',
    })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(boxOf(current).height).toBe(isCoarsePointer() ? 44 : 40)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  },
})

/**
 * Tabs with counts after their labels. The current tab is the middle one, with 128 comments.
 *
 * @summary tabs with counts in the link text
 */
export const WithCounts = meta.story({
  name: 'With counts',
  args: {
    tabs: [
      { href: '/r/PlantClinic', label: 'Posts', count: '42', current: false },
      { href: '/r/PlantClinic/comments', label: 'Comments', count: '128', current: true },
      { href: '/r/PlantClinic/about', label: 'About', count: '3', current: false },
    ],
  },
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: 'Comments 128' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(current).toHaveTextContent('128')
    await expect(canvas.getByRole('link', { name: 'Posts 42' })).toHaveTextContent('42')
  },
})
