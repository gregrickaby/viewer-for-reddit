import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SendingComment } from '@/components/design/comments/sending-comment'
import { byTheme } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Sending comment',
  component: SendingComment,
  args: { author: 'fernfan', text: 'A bigger pot and a spot away from the heater fixed it.' },
  render: (args) => (
    <div style={{ maxWidth: 620, padding: 16 }}>
      <SendingComment {...args} />
    </div>
  ),
})

/**
 * A comment on its way: name, "sending…" and the text at full strength, with no buttons.
 *
 * @summary a comment being sent
 */
export const Sending = meta.story({
  play: async ({ canvas }) => {
    const name = canvas.getByText('u/fernfan')
    await expect(name.parentElement).toHaveTextContent('u/fernfan · sending…')
    const text = canvas.getByText(/A bigger pot/)
    await expect(getComputedStyle(text).color).toBe(
      byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
    )
    await expect(canvas.queryByRole('button')).toBeNull()
  },
})

/**
 * A long name and an unbroken address wrap inside a 320px column.
 *
 * @summary a long comment being sent, narrow
 */
export const Long = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    author: 'a_very_long_username_20',
    text: `https://example.com/${'fern'.repeat(30)}`,
  },
  render: (args) => (
    <div style={{ width: 320 }}>
      <SendingComment {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const column = canvasElement.querySelector('div')!
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth)
  },
})
