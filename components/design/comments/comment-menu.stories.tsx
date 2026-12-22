import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentMenu } from '@/components/design/comments/comment-menu'
import { noop, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { expectApprovedLook } from '@/components/design/story/play'
import { type Canvas, isWide } from '@/components/design/story/post-card-kit'

const meta = preview.meta({
  title: 'Molecules/Comment menu',
  component: CommentMenu,
  parameters: { layout: 'fullscreen' },
})

const REDDIT =
  'https://www.reddit.com/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/k3x9a/'

/** The rows' labels in the order they appear. */
function labelsIn(panel: HTMLElement) {
  return [...panel.querySelectorAll('li')].map((row) => row.textContent)
}

/** Share shows under 768px and is hidden from 768px up. */
async function expectShareByWidth(canvas: Canvas) {
  const share = canvas.getByRole('button', { hidden: true, name: 'Share' })
  if (isWide()) {
    await expect(share).not.toBeVisible()
  } else {
    await expect(share).toBeVisible()
  }
}

/**
 * Someone else's comment: Report, Save, Copy as Markdown, Open on Reddit and Share, titled
 * Options. The last row opens a new tab and Share shows only under 768px.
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
        report={{ onClick: noop }}
        save={{ saved: false, onClick: noop }}
        share={{ onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('Options')
    await expect(labelsIn(panel)).toEqual([
      'Report',
      'Save',
      'Copy as Markdown',
      'Open on Reddit',
      'Share',
    ])
    const link = panel.querySelector('a')!
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await expectShareByWidth(canvas)
    await expectApprovedLook(canvasElement, 'comment-menu-open', { forcedStates: false })
  },
})

/**
 * The comment's author gets Edit comment and Delete comment in place of Report, with Copy as
 * Markdown, Open on Reddit and Share. The comment here is saved, so the Save row says Remove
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
        share={{ onClick: noop }}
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
      'Share',
    ])
    const row = canvas.getByRole('button', { hidden: true, name: 'Remove from saved' })
    await expect(row.getAttribute('aria-pressed')).toBeNull()
    await expectShareByWidth(canvas)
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
        report={{ onClick: noop }}
        save={{ saved: true, onClick: noop }}
        share={{ onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual([
      'Report',
      'Remove from saved',
      'Copy as Markdown',
      'Open on Reddit',
      'Share',
    ])
    const row = canvas.getByRole('button', { hidden: true, name: 'Remove from saved' })
    await expect(row.getAttribute('aria-pressed')).toBeNull()
    await expectShareByWidth(canvas)
  },
})

/**
 * A signed-out reader gets only Open on Reddit.
 *
 * @summary the comment menu with one row
 */
export const FewerRows = meta.story({
  name: 'Fewer rows',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <MenuStage>
      <CommentMenu commentId="k3x9a" openOnReddit={REDDIT} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual(['Open on Reddit'])
  },
})
