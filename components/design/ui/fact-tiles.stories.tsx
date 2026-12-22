import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { byTheme } from '@/components/design/story/play'
import { ButtonLink } from '@/components/design/ui/button'
import { FactTiles } from '@/components/design/ui/fact-tiles'
import { FEATURES, STEPS } from '@/lib/site'

const facts = FEATURES.slice(0, 3).map(({ title, text }) => ({ title, body: <p>{text}</p> }))

const meta = preview.meta({
  title: 'Molecules/Fact tiles',
  component: FactTiles,
  args: { items: facts },
})

/**
 * Three filled tiles across from 768px, one on phones.
 *
 * @summary three facts
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(3)
    const [tile] = canvas.getAllByRole('listitem')
    await expect(getComputedStyle(tile!).backgroundColor).toBe(
      byTheme('rgb(246, 248, 249)', 'rgb(0, 0, 0)'),
    )
    await expect(getComputedStyle(tile!).borderRadius).toBe('16px')
  },
})

/**
 * `numbered` counts the tiles and draws them with a line.
 *
 * @summary three numbered steps
 */
export const Numbered = meta.story({
  args: { items: STEPS.map(({ title, text }) => ({ title, body: <p>{text}</p> })), numbered: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('list').tagName).toBe('OL')
    const [tile] = canvas.getAllByRole('listitem')
    await expect(getComputedStyle(tile!).borderTopWidth).toBe('1px')
    await expect(getComputedStyle(tile!, '::before').content).toContain('counter')
  },
})

/**
 * Two across, with a button under the text of each. A tile's button sits at the same height as
 * its neighbor's.
 *
 * @summary two tiles with buttons
 */
export const WithButtons = meta.story({
  name: 'With buttons',
  args: {
    columns: 2,
    items: ['Venmo', 'PayPal'].map((label) => ({
      title: label,
      body: (
        <>
          <p>gregrickaby</p>
          <ButtonLink href="https://example.com/" variant="secondary">
            Give with {label}
          </ButtonLink>
        </>
      ),
    })),
  },
  play: async ({ canvas }) => {
    const tops = canvas.getAllByRole('link').map((link) => link.getBoundingClientRect().top)
    if (matchMedia('(width >= 768px)').matches) await expect(tops[0]).toBe(tops[1])
    else await expect(tops[0]).toBeLessThan(tops[1]!)
  },
})
