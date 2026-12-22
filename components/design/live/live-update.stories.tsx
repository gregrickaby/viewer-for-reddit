import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { LiveUpdate } from '@/components/design/live/live-update'
import { boxOf, byTheme, expectSteadyLook, expectTapArea } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Live update',
  component: LiveUpdate,
  render: (args) => (
    <ol style={{ listStyle: 'none', margin: 0, maxWidth: 620, padding: 16 }}>
      <LiveUpdate {...args} />
    </ol>
  ),
  args: {
    author: 'fernfan',
    authorHref: '/user/fernfan',
    time: '4 min. ago',
    children: <p>The vote count has just been certified.</p>,
  },
})

/**
 * One update in the thread's list: the time, then the author as a link, then the text. It is
 * a list item with a hairline box.
 *
 * @summary an update with an author
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const item = canvas.getByRole('listitem')
    await expect(item).not.toHaveAttribute('data-struck')
    await expect(getComputedStyle(item).borderTopWidth).toBe('1px')
    const link = canvas.getByRole('link', { name: 'u/fernfan' })
    await expect(link).toHaveAttribute('href', '/user/fernfan')
    await expect(getComputedStyle(link).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expectTapArea(link)
    await expect(canvas.getByText('4 min. ago')).toBeVisible()
    await expect(canvas.queryByText('Struck')).toBeNull()
    const body = canvas.getByText('The vote count has just been certified.').parentElement!
    await expect(getComputedStyle(body).textDecorationLine).toBe('none')
    await expectSteadyLook(canvasElement, 'live-update-default')
  },
})

/**
 * A struck update is crossed out and says "Struck" in the line above the text, so it isn't
 * only a look.
 *
 * @summary a struck update
 */
export const Struck = meta.story({
  args: { struck: true },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('Struck')).toBeVisible()
    const body = canvas.getByText('The vote count has just been certified.').parentElement!
    await expect(getComputedStyle(body).textDecorationLine).toBe('line-through')
    await expect(canvas.getByRole('listitem')).toHaveAttribute('data-struck')
    await expectSteadyLook(canvasElement, 'live-update-struck')
  },
})

/**
 * Without an author, the line shows the time alone.
 *
 * @summary an update with no author
 */
export const NoAuthor = meta.story({
  name: 'No author',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { author: null, authorHref: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('link')).toBeNull()
    await expect(canvas.getByText('4 min. ago')).toBeVisible()
  },
})

/**
 * Very long words and links wrap at 360px wide instead of pushing the page sideways.
 *
 * @summary long text at 360px wide
 */
export const LongText = meta.story({
  name: 'Long text',
  args: {
    author: 'AVeryLongUsernameThatKeepsGoingAndGoingAndGoingForever',
    authorHref: '/user/AVeryLongUsernameThatKeepsGoingAndGoingAndGoingForever',
    children: (
      <p>
        Read it at
        https://example.com/a/very/long/path/that/never/seems/to/end/and/keeps/going/on/and/on and
        PneumonoultramicroscopicsilicovolcanoconiosisPneumonoultramicroscopicsilicovolcanoconiosis.
      </p>
    ),
  },
  render: (args) => (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, width: 360 }}>
      <LiveUpdate {...args} />
    </ol>
  ),
  play: async ({ canvas, canvasElement }) => {
    const item = canvas.getByRole('listitem')
    await expect(boxOf(item).width).toBeLessThanOrEqual(360)
    await expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSteadyLook(canvasElement, 'live-update-long-text')
  },
})
