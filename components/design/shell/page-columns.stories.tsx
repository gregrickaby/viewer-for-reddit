import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PageColumns } from '@/components/design/shell/page-columns'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

/** Stands in for a page's column. */
const page = (
  <article aria-label="Page">
    <h1>Our pug learned to open the back door</h1>
    <p>Here is how we got it to stop.</p>
  </article>
)

const meta = preview.meta({
  title: 'Templates/Page columns',
  component: PageColumns,
  parameters: { layout: 'padded' },
  args: { children: page },
  tags: ['webkit'],
})

/**
 * The page with a 316px sidebar 24px to its right. Under 768px the sidebar is hidden.
 *
 * @summary a page column with its sidebar
 */
export const WithSidebar = meta.story({
  name: 'With a sidebar',
  args: {
    sidebar: (
      <aside aria-label="About r/PugLife">
        <h2>r/PugLife</h2>
        <p>Pugs and the people they live with.</p>
      </aside>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const aside = canvasElement.querySelector('aside')!
    await expect(canvasElement.querySelectorAll('aside')).toHaveLength(1)
    if (!matchMedia('(width >= 768px)').matches) {
      await expect(aside).not.toBeVisible()
      return
    }
    const column = canvas.getByRole('article', { name: 'Page' }).getBoundingClientRect()
    const side = aside.getBoundingClientRect()
    await expect(Math.round(side.width)).toBe(316)
    await expect(Math.round(side.left - column.right)).toBe(24)
    await expect(column.width).toBeLessThanOrEqual(732)
    await expect(Math.round(side.top)).toBe(Math.round(column.top))
  },
})

/**
 * Without a sidebar, nothing is added around the page.
 *
 * @summary a page column alone
 */
export const WithoutSidebar = meta.story({
  name: 'Without a sidebar',
  tags: HIDDEN,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-page-columns], aside')).toBeNull()
  },
})
