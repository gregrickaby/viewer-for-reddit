import type { ComponentType } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ActivityComment, ReplyLine } from '@/components/design/comments/activity-comment'
import { CommentMenu } from '@/components/design/comments/comment-menu'
import { VoteComment } from '@/components/design/post/vote'
import { noop } from '@/components/design/story/menu-play'
import { boxOf, hoverWithMouse, interact, withMoves } from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'
import { FormattedText, Spoiler, TableScroll } from '@/components/design/ui/formatted-text'

const TEXT_1 = 'rgb(24, 28, 31)'
const STRONG = 'rgb(19, 19, 19)'
const TEXT_2 = 'rgb(92, 108, 116)'
const HOVER = 'rgb(246, 248, 249)'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Organisms/Activity comment',
  component: ActivityComment,
  parameters: { layout: 'fullscreen' },
  decorators: [inColumn],
  args: {
    author: 'fernfan',
    authorHref: '/user/fernfan',
    body: (
      <FormattedText>
        <p>
          I had the same thing happen with mine last spring. Cut back the yellow fronds and let the
          soil dry out between waterings.
        </p>
      </FormattedText>
    ),
    community: { name: 'PlantClinic', href: '/r/PlantClinic', src: sampleAvatar(2) },
    dateTime: '2026-12-13T12:00:00.000Z',
    more: (
      <CommentMenu
        commentId="k3x9a"
        copyMarkdown={{ onClick: noop }}
        openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
      />
    ),
    permalink: '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/k3x9a',
    postHref: '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern',
    postTitle: 'Repotting a rootbound fern',
    replyAction: <Action icon="comment" label="Reply" place="comment" />,
    share: <Action icon="share" label="Share" place="comment" />,
    time: '18 hr. ago',
    timeTitle: 'December 13, 2026 at 12:00 PM',
    vote: <VoteComment count="128" score={128} vote="none" />,
  },
})

function inColumn(Story: ComponentType) {
  return (
    <div className={columns.column}>
      <Story />
    </div>
  )
}

function inNarrowest(Story: ComponentType) {
  return (
    <div className={columns.narrowest}>
      <Story />
    </div>
  )
}

/** Nothing sticks out of the row, and the page doesn't scroll sideways. */
async function expectNoOverflow(canvasElement: HTMLElement) {
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
  const row = canvasElement.querySelector('article')!.getBoundingClientRect()
  for (const part of canvasElement.querySelectorAll('article *')) {
    if (part.closest('[popover]')) continue
    await expect(Math.floor(part.getBoundingClientRect().right)).toBeLessThanOrEqual(
      Math.ceil(row.right),
    )
  }
}

/**
 * A top-level comment: the community's picture and name, a dot and the post's title; then the
 * author, "commented" and the time; the text; the vote, Reply, Share and "..." actions.
 *
 * @summary a comment on a post, with the community line, text and actions
 */
export const Commented = meta.story({
  name: 'Commented',
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const row = canvasElement.querySelector('article')!
    await expect(getComputedStyle(row).borderRadius).toBe('16px')
    await expect(getComputedStyle(row).paddingTop).toBe('12px')
    await expect(getComputedStyle(row).backgroundColor).toBe('rgba(0, 0, 0, 0)')

    const community = canvas.getByRole('link', { name: 'r/PlantClinic' })
    await expect(getComputedStyle(community).fontWeight).toBe('600')
    await expect(getComputedStyle(community).color).toBe(STRONG)
    const post = canvas.getByRole('link', { name: 'Repotting a rootbound fern' })
    await expect(getComputedStyle(post).color).toBe(TEXT_1)
    await expect(getComputedStyle(post).fontWeight).toBe('400')

    const author = canvas.getByRole('link', { name: 'fernfan' })
    await expect(getComputedStyle(author).fontWeight).toBe('700')
    await expect(getComputedStyle(author).fontSize).toBe('12px')
    await expect(row).toHaveTextContent(/fernfan commented/)
    await expect(row).not.toHaveTextContent(/replied/)
    await expect(canvas.getByText('18 hr. ago').closest('time')).toHaveAttribute(
      'datetime',
      '2026-12-13T12:00:00.000Z',
    )
    await expect(getComputedStyle(canvas.getByText('18 hr. ago')).color).toBe(TEXT_2)

    // The author line and the text start under the community's name, 32px in.
    const left = row.getBoundingClientRect().left + 16
    await expect(Math.round(author.getBoundingClientRect().left - left)).toBe(32)
    const text = canvas.getByText(/same thing happen/)
    await expect(Math.round(text.getBoundingClientRect().left - left)).toBe(32)
    await expect(getComputedStyle(text).fontSize).toBe('14px')
    await expect(getComputedStyle(text).lineHeight).toBe('21px')

    const reply = canvas.getByRole('button', { name: 'Reply' })
    await expect(boxOf(reply).height).toBe(32)
    await expect(canvas.getByRole('button', { name: 'More' })).toBeVisible()
    await expect(canvas.getByRole('group', { name: 'Comment actions' })).toBeVisible()

    // The whole row is one link, and it opens the comment.
    const stretch = canvas.getByRole('link', {
      name: "Thread for fernfan's comment on Repotting a rootbound fern",
    })
    await expect(stretch).toHaveAttribute(
      'href',
      '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/k3x9a',
    )
    await expect(boxOf(stretch)).toEqual(boxOf(row))
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A reply names the person it answers. The OP mark shows when the commenter wrote the post.
 *
 * @summary a reply to a named person, by the post's author
 */
export const RepliedTo = meta.story({
  name: 'Replied to',
  args: { op: true, reply: true, replyTo: 'ivydan' },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const row = canvasElement.querySelector('article')!
    await expect(row).toHaveTextContent(/fernfan\s*OP\s*replied to ivydan/)
    await expect(canvas.getByText('OP')).toHaveAttribute('title', 'Original poster')
    const target = canvas.getByText('ivydan')
    await expect(getComputedStyle(target).fontWeight).toBe('700')
    await expect(getComputedStyle(target).color).toBe(STRONG)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * When the person answered can't be named (deleted, or not loaded), the line reads "replied".
 *
 * @summary a reply with no name to show
 */
export const RepliedAlone = meta.story({
  name: 'Replied alone',
  tags: HIDDEN,
  args: { reply: true },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('article')!
    await expect(row).toHaveTextContent(/fernfan replied/)
    await expect(row).not.toHaveTextContent(/replied to/)
    await expect(row).not.toHaveTextContent(/commented/)
  },
})

/**
 * A list that reads the name late gives the line as a slot, and it looks as `replyTo` does.
 *
 * @summary a reply whose line comes as a slot
 */
export const ReplyLineSlot = meta.story({
  name: 'Reply line slot',
  tags: HIDDEN,
  args: { reply: true, replyLine: <ReplyLine name="ivydan" /> },
  play: async ({ canvas, canvasElement }) => {
    const row = canvasElement.querySelector('article')!
    await expect(row).toHaveTextContent(/fernfan replied to ivydan/)
    await expect(getComputedStyle(canvas.getByText('ivydan')).color).toBe(STRONG)
  },
})

/**
 * The text is never clamped: every paragraph and list shows, and the row grows with it.
 *
 * @summary a long comment shown in full
 */
export const LongText = meta.story({
  name: 'Long text',
  args: {
    body: (
      <FormattedText>
        <p>
          First, check the roots. A rootbound fern circles the pot, and the soil stops taking water,
          so it runs off the top. Water that never reaches the middle is the usual reason for yellow
          fronds.
        </p>
        <ul>
          <li>Pick a pot one size up, not two.</li>
          <li>Loosen the outer roots with your fingers.</li>
          <li>Water until it drains, then leave it for a week.</li>
        </ul>
        <p>
          If the fronds still brown after a month, move it away from the heater. Ferns like steady,
          humid air, and a dry room does more harm than any pot.
        </p>
        <p>
          Last, don&apos;t feed it until spring. New growth comes first, and fertilizer on tired
          roots only burns them.
        </p>
      </FormattedText>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const last = canvas.getByText(/Last, don/)
    await expect(last).toBeVisible()
    const row = canvasElement.querySelector('article')!
    await expect(boxOf(row).height).toBeGreaterThan(300)
    await expect(canvas.getByText('Pick a pot one size up, not two.')).toBeVisible()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A long title wraps under the community's name, and a long unbroken name or word wraps too.
 *
 * @summary long names and titles at 320px
 */
export const LongTitleNarrow = meta.story({
  name: 'Long title, narrow',
  tags: HIDDEN,
  decorators: [inNarrowest],
  args: {
    author: 'a_very_long_account_name_that_never_fits_in_a_phone_column',
    authorHref: '/user/a_very_long_account_name_that_never_fits_in_a_phone_column',
    community: { name: 'AVeryLongCommunityNameThatNeverFits', href: '/r/x', src: null },
    postTitle:
      'Why does my fern keep dropping its fronds every single winter even though I water it, mist it and keep it by the window',
    reply: true,
    replyTo: 'another_extremely_long_account_name_for_the_person_answered',
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('article')!.getBoundingClientRect().width).toBe(320)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A community with no picture gets Reddit's round "r/" icon in its own color, and a deleted
 * account shows as plain text.
 *
 * @summary no community picture, deleted author
 */
export const MissingParts = meta.story({
  name: 'Missing parts',
  args: {
    author: null,
    authorHref: undefined,
    community: { name: 'PlantClinic', href: '/r/PlantClinic', src: null, color: '#ff4500' },
    more: undefined,
    replyAction: undefined,
    share: undefined,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(canvasElement.querySelector('article svg')).not.toBeNull()
    await expect(canvas.getByText('[deleted]')).toBeVisible()
    await expect(canvas.queryByRole('link', { name: '[deleted]' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Reply' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'More' })).toBeNull()
    await expect(canvas.getByRole('button', { name: /^Upvote/ })).toBeVisible()
  },
})

/**
 * A moderator's comment, locked, with flair. The marks keep their words, not only their color.
 *
 * @summary MOD mark, lock and flair
 */
export const Marked = meta.story({
  name: 'Marked',
  args: {
    distinguished: 'moderator',
    flair: {
      backgroundColor: null,
      parts: [{ kind: 'text', text: 'Fern keeper' }],
      textColor: 'dark',
    },
    locked: true,
    vote: <VoteComment count="Vote" disabled score="hidden" vote="none" />,
  },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(
      canvas.getByRole('img', { name: 'Comment distinguished by moderator' }),
    ).toBeVisible()
    await expect(canvas.getByRole('img', { name: 'Locked comment' })).toBeVisible()
    await expect(canvas.getByText('Fern keeper')).toBeVisible()
    await expect(canvas.getByText('MOD')).toBeVisible()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A deleted or removed comment shows a line saying so where the text was, with no actions.
 *
 * @summary a removed comment
 */
export const Removed = meta.story({
  name: 'Removed',
  args: { more: undefined, removal: 'removed' },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByText('Comment removed')).toBeVisible()
    await expect(canvas.queryByRole('group', { name: 'Comment actions' })).toBeNull()
    await expect(canvas.queryByText(/same thing happen/)).toBeNull()
  },
})

/**
 * A saved comment that was deleted or removed keeps its "..." menu, to take it off the list.
 * The vote, Reply and Share are left out.
 *
 * @summary a removed comment that is still saved
 */
export const RemovedSaved = meta.story({
  name: 'Removed, saved',
  args: {
    more: (
      <CommentMenu
        commentId="k3x9a"
        openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
        save={{ saved: true, onClick: noop }}
      />
    ),
    removal: 'deleted',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Comment deleted by user')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'More' })).toBeVisible()
    await expect(canvas.queryByRole('button', { name: 'Reply' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Share' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: /^Upvote/ })).toBeNull()
  },
})

/**
 * On a phone the row is the full width, and the actions wrap if they can't fit.
 *
 * @summary the row at 320px
 */
export const Phone = meta.story({
  name: 'Phone width',
  tags: HIDDEN,
  decorators: [inNarrowest],
  args: { op: true, reply: true, replyTo: 'ivydan' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Reply' })).toBeVisible()
    await expectNoOverflow(canvasElement)
  },
})

async function hoverRow({ canvasElement }: { canvasElement: HTMLElement }) {
  const row = canvasElement.querySelector('article')!
  const post = within(canvasElement).getByRole('link', { name: 'Repotting a rootbound fern' })
  await interact(async () => {
    if (!(await hoverWithMouse(post))) return
    await expect(getComputedStyle(row).backgroundColor).toBe(HOVER)
    await expect(getComputedStyle(post).textDecorationLine).toBe('underline')
  })
}

/**
 * Hovering the row tints it, and a link in it turns blue and underlined.
 *
 * @summary the row's hover tint
 */
export const Hovered = meta.story({
  name: 'Hovered',
  play: hoverRow,
})

/** The hover steps, which the story above skips while a person looks. */
export const HoveredRow = meta.story({
  name: 'Hovered, checked',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(hoverRow),
})

/** @summary a comment in a profile's community, named as the person */
export const Profile = meta.story({
  tags: HIDDEN,
  args: { community: { name: 'u_fernfan', href: '/user/fernfan' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'u/fernfan' })).toHaveAttribute(
      'href',
      '/user/fernfan',
    )
  },
})

/**
 * The stretched link covers the row, so what a reader presses in the text sits above it.
 *
 * @summary spoilers, tables and code take presses
 */
export const PressableText = meta.story({
  name: 'Pressable text',
  tags: HIDDEN,
  args: {
    body: (
      <FormattedText>
        <p>
          The ending: <Spoiler>the fern lives</Spoiler>
        </p>
        <TableScroll label="Watering">
          <table>
            <tbody>
              <tr>
                <td>Summer</td>
                <td>Twice a week</td>
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <pre>
          <code>water --every 7d</code>
        </pre>
      </FormattedText>
    ),
  },
  play: withMoves(async ({ canvasElement }) => {
    const hitIn = async (selector: string) => {
      const part = canvasElement.querySelector(selector)!
      part.scrollIntoView({ block: 'center' })
      const box = part.getClientRects()[0]!
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      await expect(part.contains(hit)).toBe(true)
      return hit as HTMLElement
    }
    await hitIn('[data-table-scroll]')
    await hitIn('pre')
    const spoiler = await hitIn('[data-spoiler]')
    await interact(async () => {
      await userEvent.click(spoiler)
      await expect(canvasElement.querySelector('[data-spoiler] input')).toBeChecked()
    })
  }),
})
