import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentMenu } from '@/components/design/comments/comment-menu'
import { noop, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'

const meta = preview.meta({
  title: 'Molecules/Comment menu',
  component: CommentMenu,
  parameters: { layout: 'fullscreen' },
  tags: ['webkit'],
})

const REDDIT =
  'https://www.reddit.com/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/k3x9a/'

/** The rows' labels in the order they appear. */
function labelsIn(panel: HTMLElement) {
  return [...panel.querySelectorAll('li')].map((row) => row.textContent)
}

/**
 * Someone else's comment: Save, Copy as Markdown and Open on Reddit, titled Options. The last
 * row opens a new tab.
 *
 * @summary another reader's comment menu
 */
export const Open = meta.story({
  name: 'Open',
  render: () => (
    <MenuStage>
      <CommentMenu
        commentId="k3x9a"
        copyMarkdown={{ onClick: noop }}
        openOnReddit={REDDIT}
        save={{ saved: false, onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual(['Save', 'Copy as Markdown', 'Open on Reddit'])
  },
})

/**
 * The comment's author also gets Edit comment and Delete comment, with Copy as Markdown and Open
 * on Reddit. The comment here is saved, so the Save row says Remove
 * from saved, with the filled icon and no pressed state.
 *
 * @summary the comment author's own menu for a saved comment
 */
export const YourOwnComment = meta.story({
  name: 'Your own, saved',
  render: () => (
    <MenuStage>
      <CommentMenu
        commentId="k3x9a"
        copyMarkdown={{ onClick: noop }}
        delete={{ onClick: noop }}
        edit={{ onClick: noop }}
        openOnReddit={REDDIT}
        save={{ saved: true, onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual([
      'Edit comment',
      'Remove from saved',
      'Copy as Markdown',
      'Open on Reddit',
      'Delete comment',
    ])
    const row = canvas.getByRole('button', { hidden: true, name: 'Remove from saved' })
    await expect(row.getAttribute('aria-pressed')).toBeNull()
  },
})

/**
 * A saved comment: the Save row says Remove from saved, with the filled icon and no pressed
 * state. The rest of the menu is the same as for another reader's comment.
 *
 * @summary the menu for a saved comment
 */
export const Saved = meta.story({
  name: 'Saved',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <MenuStage>
      <CommentMenu
        commentId="k3x9a"
        copyMarkdown={{ onClick: noop }}
        openOnReddit={REDDIT}
        save={{ saved: true, onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual([
      'Remove from saved',
      'Copy as Markdown',
      'Open on Reddit',
    ])
    const row = canvas.getByRole('button', { hidden: true, name: 'Remove from saved' })
    await expect(row.getAttribute('aria-pressed')).toBeNull()
  },
})
