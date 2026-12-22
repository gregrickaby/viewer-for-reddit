import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { byTheme } from '@/components/design/story/play'
import { inPublicFont } from '@/components/design/story/public-frame'
import { ButtonLink } from '@/components/design/ui/button'
import { FactTiles } from '@/components/design/ui/fact-tiles'
import { FeatureIcon } from '@/components/site/landing-icons'
import { FEATURES, STEPS } from '@/lib/site'

const facts = FEATURES.slice(0, 3).map(({ icon, title, text }) => ({
  icon: <FeatureIcon name={icon} />,
  title,
  body: <p>{text}</p>,
}))

const meta = preview.meta({
  title: 'Molecules/Fact tiles',
  decorators: [inPublicFont],
  component: FactTiles,
  args: { items: facts },
})

/**
 * Three bordered cards with icons: three across from 48rem, one below that.
 *
 * @summary three facts
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(3)
    const [tile] = canvas.getAllByRole('listitem')
    await expect(getComputedStyle(tile!).backgroundColor).toBe(
      byTheme('rgb(255, 255, 255)', 'rgb(26, 26, 27)'),
    )
    await expect(getComputedStyle(tile!).borderTopWidth).toBe('1px')
    await expect(tile!.querySelector('svg')).toBeVisible()
    await expect(getComputedStyle(tile!).borderRadius).toBe('16px')
  },
})

/**
 * More than three tiles go two across from 36rem and three from 60rem.
 *
 * @summary nine facts in a grid
 */
export const ManyFacts = meta.story({
  name: 'Many facts',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    items: FEATURES.map(({ icon, title, text }) => ({
      icon: <FeatureIcon name={icon} />,
      title,
      body: <p>{text}</p>,
    })),
  },
  play: async ({ canvas }) => {
    const lefts = canvas
      .getAllByRole('listitem')
      .map((tile) => Math.round(tile.getBoundingClientRect().left))
    const across = matchMedia('(width >= 60rem)').matches
      ? 3
      : matchMedia('(width >= 36rem)').matches
        ? 2
        : 1
    await expect(new Set(lefts).size).toBe(across)
  },
})

/**
 * `numbered` counts the tiles, each under an orange circle and with no box.
 *
 * @summary three numbered steps
 */
export const Numbered = meta.story({
  args: { items: STEPS.map(({ title, text }) => ({ title, body: <p>{text}</p> })), numbered: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('list').tagName).toBe('OL')
    const [tile] = canvas.getAllByRole('listitem')
    await expect(getComputedStyle(tile!).borderTopWidth).toBe('0px')
    await expect(getComputedStyle(tile!, '::before').backgroundColor).toBe('rgb(203, 52, 0)')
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
    if (matchMedia('(width >= 40rem)').matches) await expect(tops[0]).toBe(tops[1])
    else await expect(tops[0]).toBeLessThan(tops[1]!)
  },
})
