import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { LiveVersionLink } from '@/components/design/post/live-version-link'
import { expectTapArea } from '@/components/design/story/play'
import { FormattedText, TableScroll } from '@/components/design/ui/formatted-text'

const HREF = 'https://sh.reddit.com/r/nfl/comments/abc123/game_thread/'

const meta = preview.meta({
  title: 'Molecules/Live version link',
  component: LiveVersionLink,
  args: { href: HREF },
})

/**
 * Above the text of a game thread that runs only on Reddit: the link first, then the tables the
 * post still has.
 *
 * @summary the link above a game thread's tables
 */
export const AboveText = meta.story({
  name: 'Above the post text',
  render: (args) => (
    <>
      <LiveVersionLink {...args} />
      <FormattedText place="post">
        <TableScroll label="Table: Team, Score">
          <table>
            <thead>
              <tr>
                <th>Team</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Ferns</td>
                <td>14</td>
              </tr>
              <tr>
                <td>Mosses</td>
                <td>10</td>
              </tr>
            </tbody>
          </table>
        </TableScroll>
      </FormattedText>
    </>
  ),
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'View live version on Reddit' })
    await expect(link).toHaveAttribute('href', HREF)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(link.getBoundingClientRect().bottom).toBeLessThan(
      canvas.getByRole('table').getBoundingClientRect().top,
    )
    await expectTapArea(link)
  },
})
