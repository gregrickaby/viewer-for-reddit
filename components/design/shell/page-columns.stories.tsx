import Link from 'next/link'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PageColumns } from '@/components/design/shell/page-columns'
import { hoverWithMouse } from '@/components/design/story/play'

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

const HIDDEN = ['!dev', '!autodocs', '!manifest']

// `--divider` in light, and no color.
const DIVIDER = 'rgba(0, 0, 0, 0.2)'
const CLEAR = 'rgba(0, 0, 0, 0)'

const RELATED = [
  'Pug',
  'Frenchie',
  'Corgi',
  'Beagle',
  'Dachshund',
  'Husky',
  'Shiba',
  'Collie',
  'Boxer',
  'Poodle',
  'Akita',
  'Samoyed',
  'Whippet',
  'Borzoi',
  'Vizsla',
  'Setter',
].flatMap((dog) => ['Life', 'Gifs', 'Training', 'Pics', 'Memes', 'Advice'].map((of) => dog + of))

/**
 * A sidebar taller than the window scrolls inside itself while the page stays put, with a thumb
 * only under a mouse or around keyboard focus.
 *
 * @summary a page column with a long sidebar that scrolls on its own
 */
export const ScrollingSidebar = meta.story({
  name: 'Scrolling sidebar',
  tags: HIDDEN,
  args: {
    sidebarScrolls: true,
    sidebar: (
      <aside aria-label="Related communities">
        <h2>Related communities</h2>
        <ul>
          {RELATED.map((name) => (
            <li key={name}>
              <Link href={`/r/${name}`}>r/{name}</Link>
            </li>
          ))}
        </ul>
      </aside>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const aside = canvasElement.querySelector('aside')!
    if (!matchMedia('(width >= 768px)').matches) {
      await expect(aside).not.toBeVisible()
      return
    }
    const column = aside.parentElement!
    const style = getComputedStyle(column)
    await expect(style.position).toBe('sticky')
    await expect(style.scrollbarWidth).toBe('thin')
    await expect(style.scrollbarGutter).toBe('stable')
    await expect(column.scrollHeight).toBeGreaterThan(column.clientHeight)

    const link = canvas.getByRole('link', { name: `r/${RELATED[0]}` })
    const elsewhere = canvas.getByRole('heading', { level: 1 })
    if (await hoverWithMouse(elsewhere)) {
      await waitFor(() => expect(style.scrollbarColor).toBe(`${CLEAR} ${CLEAR}`))
      await hoverWithMouse(column)
      await waitFor(() => expect(style.scrollbarColor).toBe(`${DIVIDER} ${CLEAR}`))
      await hoverWithMouse(elsewhere)
      await waitFor(() => expect(style.scrollbarColor).toBe(`${CLEAR} ${CLEAR}`))
    }
    link.focus()
    await waitFor(() => expect(style.scrollbarColor).toBe(`${DIVIDER} ${CLEAR}`))
    link.blur()

    column.scrollTop = column.scrollHeight
    await waitFor(() => expect(column.scrollTop).toBeGreaterThan(0))
    await expect(window.scrollY).toBe(0)
  },
})

/**
 * A sidebar shorter than the window has nothing to scroll.
 *
 * @summary a page column with a short sidebar that could scroll
 */
export const ShortScrollingSidebar = meta.story({
  name: 'Short scrolling sidebar',
  tags: HIDDEN,
  args: { ...WithSidebar.input.args, sidebarScrolls: true },
  play: async ({ canvasElement }) => {
    const aside = canvasElement.querySelector('aside')!
    if (!matchMedia('(width >= 768px)').matches) {
      await expect(aside).not.toBeVisible()
      return
    }
    const column = aside.parentElement!
    await expect(getComputedStyle(column).overflowY).toBe('auto')
    await expect(column.clientHeight).toBeLessThan(window.innerHeight)
    await expect(column.scrollHeight).toBe(column.clientHeight)
  },
})
