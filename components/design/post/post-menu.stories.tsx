import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostMenu } from '@/components/design/post/post-menu'
import { expectOpenPanel, noop, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { expectApprovedLook } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Post menu',
  component: PostMenu,
  parameters: { layout: 'fullscreen' },
})

const REDDIT =
  'https://www.reddit.com/r/PugLife/comments/abc123/our_pug_learned_to_open_the_back_door/'

/** The rows' labels in the order they appear. */
function labelsIn(panel: HTMLElement) {
  return [...panel.querySelectorAll('li')].map((row) => row.textContent)
}

/**
 * The post card's "..." menu with every row, titled Options: Follow post, Hide, Report, Copy as
 * Markdown and Open on Reddit. Each row has a 24px icon from reddit.com's set, and the last one
 * opens a new tab. Copy as Markdown uses the share arrow, because the set has no copy icon.
 *
 * @summary the post menu with all five rows
 */
export const Open = meta.story({
  name: 'Open',
  render: () => (
    <MenuStage>
      <PostMenu
        copyMarkdown={{ onClick: noop }}
        follow={{ following: false, onClick: noop }}
        hide={{ onClick: noop }}
        openOnReddit={REDDIT}
        postId="abc123"
        report={{ onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectOpenPanel(canvasElement)
    const { panel } = await openMenu(canvasElement)
    await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('Options')
    await expect(labelsIn(panel)).toEqual([
      'Follow post',
      'Hide',
      'Report',
      'Copy as Markdown',
      'Open on Reddit',
    ])
    const link = panel.querySelector('a')!
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await expectApprovedLook(canvasElement, 'post-menu-open', { forcedStates: false })
  },
})

/**
 * The post's author gets Delete post, last, with the trash icon, and no Report.
 *
 * @summary the menu on the reader's own post
 */
export const YourOwn = meta.story({
  name: 'Your own',
  render: () => (
    <MenuStage>
      <PostMenu
        copyMarkdown={{ onClick: noop }}
        delete={{ onClick: noop }}
        follow={{ following: false, onClick: noop }}
        hide={{ onClick: noop }}
        openOnReddit={REDDIT}
        postId="abc123"
      />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual([
      'Follow post',
      'Hide',
      'Copy as Markdown',
      'Open on Reddit',
      'Delete post',
    ])
    await expect(canvas.getByRole('button', { name: 'Delete post' })).toBeVisible()
  },
})

/**
 * A post the reader follows: the first row says Following, on a gray row with `aria-pressed`,
 * and Hide is running, so it is dimmed and reads as busy.
 *
 * @summary following the post, with Hide pending
 */
export const Following = meta.story({
  name: 'Following',
  render: () => (
    <MenuStage>
      <PostMenu
        copyMarkdown={{ onClick: noop }}
        follow={{ following: true, onClick: noop }}
        hide={{ action: '/hide', pending: true }}
        openOnReddit={REDDIT}
        postId="abc123"
        report={{ onClick: noop }}
      />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)[0]).toBe('Following')
    await expect(canvas.getByRole('button', { name: 'Following' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(canvas.getByRole('button', { name: 'Hide' })).toHaveAttribute('aria-busy', 'true')
  },
})

/**
 * A signed-out reader, or a post that is gone, gets the rows that still work and no others: here
 * Copy as Markdown and Open on Reddit. With no rows the menu draws nothing at all.
 *
 * @summary fewer rows for a signed-out reader
 */
export const FewerRows = meta.story({
  name: 'Fewer rows',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <MenuStage>
      <PostMenu copyMarkdown={{ onClick: noop }} openOnReddit={REDDIT} postId="abc123" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual(['Copy as Markdown', 'Open on Reddit'])
  },
})

/** Follow as a plain link, for a page with no script. */
export const FollowAsLink = meta.story({
  name: 'Follow as a link',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <MenuStage>
      <PostMenu follow={{ following: false, href: '/follow' }} postId="abc123" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(labelsIn(panel)).toEqual(['Follow post'])
    await expect(canvas.getByRole('link', { name: 'Follow post' })).toHaveAttribute(
      'href',
      '/follow',
    )
  },
})

/** A post with nothing to do to it has no menu and no button. */
export const NoRows = meta.story({
  name: 'No rows',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <MenuStage>
      <PostMenu postId="abc123" />
    </MenuStage>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('button')).toBeNull()
  },
})
