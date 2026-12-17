import type { ComponentType, ReactNode } from 'react'
import { expect, userEvent } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Action } from '@/components/design/action'
import { Comment } from '@/components/design/comment'
import { CommentThread } from '@/components/design/comment-thread'
import { Menu, MenuItem } from '@/components/design/menu'
import { openMenu } from '@/components/design/story/menu-play'
import { noop } from '@/components/design/story/menu-play'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  interact,
  isCoarsePointer,
  withMoves,
} from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import { isWide } from '@/components/design/story/post-card-kit'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { VoteComment } from '@/components/design/vote'

const BODY = (
  <p>
    I had the same thing happen with mine last spring. Cut back the yellow fronds and let the soil
    dry out between waterings.
  </p>
)

const PERMALINK = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/k3x9a'

/** A flat 16px picture, as a stand-in for a community emoji. */
const FERN_EMOJI =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#3f8f4a"/><rect x="4" y="4" width="8" height="8" fill="#b6e3a8"/></svg>',
  )

const base = {
  author: 'fernfan',
  authorHref: '/user/fernfan',
  avatar: sampleAvatar(1),
  body: BODY,
  dateTime: '2026-12-13T12:00:00.000Z',
  depth: 0,
  id: 'k3x9a',
  more: (
    <Menu id="comment-menu-k3x9a" title="Options" triggerLabel="More">
      <MenuItem icon="share" onClick={noop}>
        Copy as Markdown
      </MenuItem>
      <MenuItem
        href="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
        icon="external"
      >
        Open on Reddit
      </MenuItem>
    </Menu>
  ),
  permalink: PERMALINK,
  reply: <Action icon="comment" label="Reply" place="comment" />,
  score: 128,
  share: <Action icon="share" label="Share" place="comment" />,
  time: '3d ago',
  vote: <VoteComment count="128" score={128} vote="none" />,
}

function inColumn(Story: ComponentType) {
  return (
    <div className={columns.column}>
      <Story />
    </div>
  )
}

/** 320px, or 360px where Share shows: three levels in, a third-level row with Share is wider than 320px. */
function inNarrowestThread(Story: ComponentType) {
  return (
    <div className={isWide() ? columns.narrow : columns.narrowest}>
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

const meta = preview.meta({
  title: 'Organisms/Comment',
  component: Comment,
  args: base,
  decorators: [inColumn],
  parameters: { layout: 'fullscreen' },
})

/** The name, time and body of a comment, and the nothing-pressed state of its actions. */
async function expectDefaultLook(canvasElement: HTMLElement) {
  const wide = isWide()
  const root = canvasElement.querySelector('article')!
  const avatar = root.querySelector('header > span')!
  const name = root.querySelector('header a')!
  const time = root.querySelector('time')!
  const body = root.children[1]!
  const paragraph = body.querySelector('p')!
  const avatarSize = wide ? 32 : 24
  await expect(boxOf(avatar)).toEqual({ width: avatarSize, height: avatarSize })
  await expect(
    Math.round(name.getBoundingClientRect().left - avatar.getBoundingClientRect().right),
  ).toBe(8)
  const nameStyle = getComputedStyle(name)
  await expect(nameStyle.fontSize).toBe('12px')
  await expect(nameStyle.lineHeight).toBe('16px')
  await expect(nameStyle.fontWeight).toBe('700')
  await expect(nameStyle.color).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))
  const timeStyle = getComputedStyle(time)
  await expect(timeStyle.fontSize).toBe('12px')
  await expect(timeStyle.fontWeight).toBe('400')
  await expect(timeStyle.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
  const bodyStyle = getComputedStyle(body)
  await expect(bodyStyle.fontSize).toBe('14px')
  await expect(bodyStyle.lineHeight).toBe('20px')
  await expect(bodyStyle.color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))
  await expect(bodyStyle.paddingTop).toBe('4px')
  await expect(bodyStyle.paddingBottom).toBe('4px')
  await expect(bodyStyle.paddingLeft).toBe(wide ? '8px' : '4px')
  await expect(getComputedStyle(paragraph).marginTop).toBe('0px')
  await expect(getComputedStyle(paragraph).marginBottom).toBe('0px')
  const actions = root.querySelector<HTMLElement>('[role="group"][aria-label="Comment actions"]')!
  await expect(boxOf(actions).height).toBeGreaterThanOrEqual(32)
  await expect(getComputedStyle(actions).marginBottom).toBe('4px')
}

/**
 * On a touch screen, a tap `half` px above and below the center of a link must still reach it,
 * which is the tap area the style gives a 16px line. It does nothing when the pointer is fine.
 */
async function expectReach(element: HTMLElement, half: number) {
  if (!isCoarsePointer()) return
  const body = element.ownerDocument.body
  const padding = body.style.padding
  body.style.padding = '48px'
  try {
    const { left, top, width, height } = element.getBoundingClientRect()
    const x = left + Math.min(width / 2, 12)
    for (const y of [top + height / 2 - half, top + height / 2 + half]) {
      const hit = element.ownerDocument.elementFromPoint(x, y)
      await expect(hit === element || element.contains(hit)).toBe(true)
    }
  } finally {
    body.style.padding = padding
  }
}

/** Nothing sticks out of the comment's column. */
async function expectNoOverflow(canvasElement: HTMLElement) {
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
  const column = canvasElement.querySelector('article')!.getBoundingClientRect()
  for (const part of canvasElement.querySelectorAll('article *')) {
    if (part.closest('[popover]')) continue
    await expect(Math.floor(part.getBoundingClientRect().right)).toBeLessThanOrEqual(
      Math.ceil(column.right),
    )
  }
}

/**
 * A comment with its picture, name, time, text and the action row: vote, Reply, Share and the
 * "..." menu. Under 768px the picture is 24px and Share is hidden.
 *
 * @summary a plain comment
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expectDefaultLook(canvasElement)
    const wide = isWide()
    await expect(canvas.getByRole('link', { name: 'fernfan' })).toHaveAttribute(
      'href',
      '/user/fernfan',
    )
    await expect(canvas.getByText('3d ago').closest('a')).toHaveAttribute('href', PERMALINK)
    await expect(canvas.queryByText('OP')).toBeNull()
    await expect(canvas.queryByRole('img', { name: /distinguished/ })).toBeNull()
    await expect(canvasElement.querySelector('[data-flair]')).toBeNull()
    const article = canvasElement.querySelector('article')!
    await expect(article).toHaveAttribute('id', 'c-k3x9a')
    await expect(article).toHaveAttribute('data-comment-depth', '0')
    const reply = canvas.getByRole('button', { name: 'Reply' })
    const share = canvas.getByRole('button', { hidden: true, name: 'Share' })
    const more = canvas.getByRole('button', { name: 'More' })
    await expect(boxOf(reply).height).toBe(32)
    await expect(getComputedStyle(reply).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(boxOf(reply.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expect(getComputedStyle(more).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expectReach(canvas.getByRole('link', { name: 'fernfan' }), 13)
    await expectReach(canvas.getByText('3d ago').closest('a')!, 13)
    for (const control of [reply, more, canvas.getByRole('button', { name: /^Upvote/ })]) {
      await expectTapArea(control)
    }
    if (wide) {
      await expect(share).toBeVisible()
      await expectTapArea(share)
    } else {
      await expect(share).not.toBeVisible()
    }
    await expectNoOverflow(canvasElement)
    await expectApprovedLook(canvasElement, 'comment', { forcedStates: false })
  },
})

/**
 * The author of the post: "OP" right after the name, bold, in OP blue.
 *
 * @summary a comment by the post's author
 */
export const Op = meta.story({
  name: 'OP',
  args: { author: 'CntrlAltDad', authorHref: '/user/CntrlAltDad', op: true },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByText('OP')
    const name = canvas.getByRole('link', { name: 'CntrlAltDad' })
    const style = getComputedStyle(mark)
    await expect(style.color).toBe('rgb(17, 91, 202)')
    await expect(style.fontWeight).toBe('700')
    await expect(style.fontSize).toBe('12px')
    await expect(
      Math.round(mark.getBoundingClientRect().left - name.getBoundingClientRect().right),
    ).toBe(4)
    const dot = canvas.getByText('•')
    await expect(getComputedStyle(dot).marginLeft).toBe('4px')
    await expect(getComputedStyle(dot).marginRight).toBe('4px')
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A moderator's comment: the green MOD mark, named by text for screen readers.
 *
 * @summary a comment a moderator distinguished
 */
export const Moderator = meta.story({
  name: 'MOD',
  args: { author: 'AutoModerator', authorHref: '/user/AutoModerator', distinguished: 'moderator' },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByRole('img', { name: 'Comment distinguished by moderator' })
    await expect(mark).toHaveTextContent('MOD')
    await expect(getComputedStyle(mark).color).toBe(byTheme('rgb(0, 138, 16)', 'rgb(70, 209, 96)'))
    await expectNoOverflow(canvasElement)
  },
})

/**
 * An admin's comment: the orange ADMIN mark.
 *
 * @summary a comment an admin distinguished
 */
export const Admin = meta.story({
  name: 'ADMIN',
  args: { author: 'reddit_staff', authorHref: '/user/reddit_staff', distinguished: 'admin' },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByRole('img', { name: 'Comment distinguished by admin' })
    await expect(mark).toHaveTextContent('ADMIN')
    await expect(getComputedStyle(mark).color).toBe(byTheme('rgb(217, 57, 0)', 'rgb(255, 69, 0)'))
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Flair with its own color: the post card's pill, on its own line under the name.
 *
 * @summary a comment with colored flair
 */
export const FlairColored = meta.story({
  name: 'Flair, colored',
  args: {
    flair: {
      backgroundColor: '#46d160',
      parts: [{ kind: 'text', text: 'Fern whisperer' }],
      textColor: 'dark',
    },
  },
  play: async ({ canvasElement }) => {
    const pill = canvasElement.querySelector<HTMLElement>('[data-flair]')!
    const name = canvasElement.querySelector('header a')!
    await expect(boxOf(pill).height).toBe(16)
    await expect(getComputedStyle(pill).backgroundColor).toBe('rgb(70, 209, 96)')
    await expect(getComputedStyle(pill).borderRadius).toBe('20px')
    await expect(pill.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      name.getBoundingClientRect().bottom,
    )
    await expect(Math.round(pill.getBoundingClientRect().left)).toBe(
      Math.round(name.getBoundingClientRect().left),
    )
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Flair with no color of its own: a 1px outline in the border color and no fill.
 *
 * @summary a comment with flair that has no color
 */
export const FlairPlain = meta.story({
  name: 'Flair, no color',
  args: {
    flair: {
      backgroundColor: null,
      parts: [{ kind: 'text', text: 'Houseplant newbie' }],
      textColor: 'dark',
    },
  },
  play: async ({ canvasElement }) => {
    const pill = canvasElement.querySelector<HTMLElement>('[data-flair]')!
    const style = getComputedStyle(pill)
    await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(style.outlineWidth).toBe('1px')
    await expect(style.outlineStyle).toBe('solid')
    await expect(style.outlineColor).toBe(
      byTheme('rgba(0, 0, 0, 0.098)', 'rgba(255, 255, 255, 0.098)'),
    )
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Flair that starts with a community emoji, drawn 16px high.
 *
 * @summary a comment with an emoji in its flair
 */
export const FlairEmoji = meta.story({
  name: 'Flair, with emoji',
  args: {
    flair: {
      backgroundColor: null,
      parts: [
        { kind: 'emoji', name: 'fern', src: FERN_EMOJI },
        { kind: 'text', text: ' Fern whisperer' },
      ],
      textColor: 'dark',
    },
  },
  play: async ({ canvas, canvasElement }) => {
    const emoji = canvas.getByRole('img', { name: ':fern:' })
    await expect(boxOf(emoji)).toEqual({ width: 16, height: 16 })
    await expect(boxOf(canvasElement.querySelector('[data-flair]')!).height).toBe(16)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A flair longer than the column is cut with an ellipsis on one line.
 *
 * @summary a comment with a very long flair
 */
export const FlairLong = meta.story({
  name: 'Flair, long',
  args: {
    flair: {
      backgroundColor: '#0079d3',
      parts: [
        {
          kind: 'text',
          text: 'Grows ferns, orchids, calatheas and anything else that makes a windowsill hard to dust',
        },
      ],
      textColor: 'light',
    },
  },
  decorators: [inNarrowest],
  play: async ({ canvasElement }) => {
    const pill = canvasElement.querySelector<HTMLElement>('[data-flair]')!
    await expect(boxOf(pill).height).toBe(16)
    await expect(pill.scrollWidth).toBeGreaterThan(pill.clientWidth)
    await expect(getComputedStyle(pill).textOverflow).toBe('ellipsis')
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A community that hides scores: the vote control shows a dot where the count goes.
 *
 * @summary a comment whose score is hidden
 */
export const ScoreHidden = meta.story({
  name: 'Score hidden',
  args: { score: 'hidden', vote: <VoteComment count="•" score="hidden" vote="none" /> },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('article')).toHaveAttribute(
      'data-comment-score',
      'hidden',
    )
    await expect(canvas.getByRole('button', { name: 'Upvote comment, score hidden' })).toBeVisible()
  },
})

/**
 * A comment the reader upvoted: the arrow and the count turn orange.
 *
 * @summary an upvoted comment
 */
export const Upvoted = meta.story({
  args: { score: 129, vote: <VoteComment count="129" score={129} vote="up" /> },
  play: async ({ canvas }) => {
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    await expect(up).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(up).color).toBe('rgb(255, 69, 0)')
  },
})

/**
 * A comment the reader downvoted: the arrow and the count turn purple.
 *
 * @summary a downvoted comment
 */
export const Downvoted = meta.story({
  args: { score: 127, vote: <VoteComment count="127" score={127} vote="down" /> },
  play: async ({ canvas }) => {
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(down).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(down).color).toBe('rgb(106, 92, 255)')
  },
})

/**
 * A long name with OP, a MOD mark and flair together: the name gives way with an ellipsis, and
 * the marks and the time keep their size.
 *
 * @summary a comment with a long name, OP, MOD and flair
 */
export const LongNameWithMarks = meta.story({
  name: 'Long name with marks',
  args: {
    author: 'the_most_patient_fern_gardener_in_all_of_northern_california',
    authorHref: '/user/the_most_patient_fern_gardener_in_all_of_northern_california',
    distinguished: 'moderator',
    flair: {
      backgroundColor: '#ff4500',
      parts: [{ kind: 'text', text: 'Community mod and plant doctor' }],
      textColor: 'light',
    },
    op: true,
  },
  decorators: [inNarrowest],
  play: async ({ canvas, canvasElement }) => {
    const name = canvas.getByRole('link', { name: /^the_most_patient/ }).firstElementChild!
    await expect(name.scrollWidth).toBeGreaterThan(name.clientWidth)
    // The marks and the time keep their natural width: only the name is cut.
    for (const part of [
      canvas.getByText('OP'),
      canvas.getByRole('img', { name: /distinguished/ }),
      canvas.getByText('3d ago'),
    ]) {
      await expect(part).toBeVisible()
      await expect(part.scrollWidth).toBeLessThanOrEqual(part.clientWidth)
      await expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(
        canvasElement.getBoundingClientRect().right,
      )
    }
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Several paragraphs, a list and a link, and a long address with no spaces: the text wraps in
 * the column, with no margin above the first paragraph or below the last.
 *
 * @summary a comment with a lot of text
 */
export const LongText = meta.story({
  name: 'Long text',
  args: {
    body: (
      <>
        <p>
          Root rot is the most likely cause. A fern that has outgrown its pot dries out in a day and
          then sits in a soggy mat of roots, so the yellow fronds are a symptom, not the problem.
        </p>
        <p>
          Here is the guide I followed:{' '}
          <a href="https://example.com/ferns/repotting/a-very-long-address-that-has-no-spaces-in-it-at-all-and-keeps-going">
            https://example.com/ferns/repotting/a-very-long-address-that-has-no-spaces-in-it-at-all-and-keeps-going
          </a>
        </p>
        <p>
          Soak it for ten minutes, tease the roots apart, and go up one pot size only. Keep it out
          of direct sun for a week afterwards.
        </p>
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const paragraphs = canvasElement.querySelectorAll('article p')
    const link = canvas.getByRole('link', { name: /^https:\/\/example\.com/ })
    await expect(link).toBeVisible()
    await expect(getComputedStyle(link).color).toBe(
      byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'),
    )
    const body = canvasElement.querySelector('article > div')!
    const text = [...paragraphs].filter((p) => body.contains(p))
    await expect(text).toHaveLength(3)
    await expect(getComputedStyle(text[0]!).marginTop).toBe('0px')
    await expect(getComputedStyle(text[1]!).marginTop).toBe('8px')
    await expect(getComputedStyle(text[2]!).marginBottom).toBe('0px')
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A score of 12.3k in the narrowest column: every action stays visible and inside the column.
 *
 * @summary a comment with a five-character score at 320px
 */
export const BigScoreNarrow = meta.story({
  name: 'Score 12.3k, narrow',
  args: { score: 12345, vote: <VoteComment count="12.3k" score={12345} vote="none" /> },
  decorators: [inNarrowest],
  play: async ({ canvas, canvasElement }) => {
    const column = canvasElement.querySelector('article')!.getBoundingClientRect()
    const actions = [
      canvas.getByRole('group', { name: 'Vote' }),
      canvas.getByRole('button', { name: 'Reply' }),
      canvas.getByRole('button', { name: 'More' }),
    ]
    if (isWide()) actions.push(canvas.getByRole('button', { name: 'Share' }))
    for (const action of actions) {
      await expect(action).toBeVisible()
      await expect(Math.ceil(action.getBoundingClientRect().right)).toBeLessThanOrEqual(
        Math.ceil(column.right),
      )
    }
    await expectNoOverflow(canvasElement)
  },
})

/**
 * An author with no picture: a person icon fills the circle.
 *
 * @summary a comment from an author with no avatar picture
 */
export const NoAvatar = meta.story({
  name: 'No avatar picture',
  args: { avatar: null },
  play: async ({ canvasElement }) => {
    const avatar = canvasElement.querySelector('header > span')!
    await expect(avatar.querySelector('img')).toBeNull()
    await expect(avatar.querySelector('svg')).not.toBeNull()
    await expect(boxOf(avatar).width).toBe(isWide() ? 32 : 24)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A deleted account: the name reads [deleted] as plain text, with no link.
 *
 * @summary a comment from a deleted account
 */
export const DeletedAuthor = meta.story({
  name: 'Deleted author',
  args: { author: null, authorHref: undefined, avatar: null },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('[deleted]')).toBeVisible()
    await expect(canvas.queryByRole('link', { name: '[deleted]' })).toBeNull()
    await expect(canvasElement.querySelector('article')).not.toHaveAttribute('data-comment-author')
  },
})

/**
 * The narrowest screen, 320px wide, with OP, a MOD mark, flair and a long link: nothing
 * overflows.
 *
 * @summary a comment in a 320px column
 */
export const Narrow = meta.story({
  args: {
    author: 'repotting_enthusiast_2026',
    authorHref: '/user/repotting_enthusiast_2026',
    distinguished: 'moderator',
    flair: {
      backgroundColor: null,
      parts: [{ kind: 'text', text: 'Fern whisperer' }],
      textColor: 'dark',
    },
    op: true,
    body: (
      <p>
        Here is the guide:{' '}
        <a href="https://example.com/ferns/repotting/a-very-long-address-that-has-no-spaces-in-it-at-all-and-keeps-going">
          https://example.com/ferns/repotting/a-very-long-address-that-has-no-spaces-in-it-at-all-and-keeps-going
        </a>
      </p>
    ),
  },
  decorators: [inNarrowest],
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('link', { name: /^https:\/\/example\.com/ })).toBeVisible()
    await expect(boxOf(canvasElement.querySelector('article')!).width).toBe(320)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * The "..." button opens a real menu with Copy as Markdown and Open on Reddit.
 *
 * @summary the comment's options menu, closed
 */
export const OptionsMenu = meta.story({
  name: 'Options menu',
  play: async ({ canvas, canvasElement }) => {
    const more = canvas.getByRole('button', { name: 'More' })
    await expect(more).toHaveAttribute('popovertarget', 'comment-menu-k3x9a')
    await interact(async () => {
      const { panel } = await openMenu(canvasElement)
      const rows = panel.querySelectorAll('li > a, li > button, li button, li a')
      await expect(rows).toHaveLength(2)
      await expect(panel).toHaveTextContent('Copy as Markdown')
      await expect(panel).toHaveTextContent('Open on Reddit')
    })
  },
})

/** The options menu pressed open, which the story above never does while a person looks. */
export const OptionsMenuOpen = meta.story({
  name: 'Options menu, open',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(canvas.getByRole('button', { name: 'More' })).toHaveAttribute(
      'popovertarget',
      'comment-menu-k3x9a',
    )
    await expect(panel.matches(':popover-open')).toBe(true)
    await expect(panel).toHaveTextContent('Copy as Markdown')
    await expect(panel).toHaveTextContent('Open on Reddit')
  }),
})

/** The "..." menu of a comment with its own id, for stories that show several comments. */
function moreFor(id: string) {
  return (
    <Menu id={`comment-menu-${id}`} title="Options" triggerLabel="More">
      <MenuItem icon="share" onClick={noop}>
        Copy as Markdown
      </MenuItem>
    </Menu>
  )
}

/**
 * A comment with flair right under another comment. On a touch screen the flaired comment's
 * name and time tap areas must stop short of the buttons above, so a tap on the bottom edge of
 * the upper comment's vote, Reply and "..." still reaches them. Only a phone is touch in the
 * test runs, so this covers the layout under 768px.
 *
 * @summary tap areas of a flaired comment under another comment
 */
export const StackedWithFlair = meta.story({
  name: 'Stacked, with flair',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <>
      <Comment {...base} id="upper" more={moreFor('upper')} />
      <Comment
        {...base}
        flair={{
          backgroundColor: null,
          parts: [{ kind: 'text', text: 'Houseplant newbie' }],
          textColor: 'dark',
        }}
        id="lower"
        more={moreFor('lower')}
      />
    </>
  ),
  play: async ({ canvasElement }) => {
    if (!isCoarsePointer()) return
    const upper = canvasElement.querySelector<HTMLElement>('#c-upper')!
    const actions = upper.querySelector('[role="group"][aria-label="Comment actions"]')!
    const buttons = [
      actions.querySelector<HTMLElement>('button[aria-label^="Upvote"]')!,
      actions.querySelector<HTMLElement>('button[aria-label^="Reply"], button:not([aria-label])')!,
      actions.querySelector<HTMLElement>('button[aria-label="More"]')!,
    ]
    for (const button of buttons) {
      const { bottom, left, width } = button.getBoundingClientRect()
      const hit = document.elementFromPoint(left + width / 2, bottom - 1)
      await expect(hit === button || button.contains(hit)).toBe(true)
    }
  },
})

interface Sample {
  id: string
  author: string
  text: string
  score: number
  avatar?: number
  op?: boolean
  flair?: string
  collapsed?: boolean
  replies?: Sample[]
}

/** One sample comment with its replies, a level deeper each. */
function sampleComment(sample: Sample, depth = 0): ReactNode {
  return (
    <Comment
      {...base}
      author={sample.author}
      authorHref={`/user/${sample.author}`}
      avatar={sampleAvatar(sample.avatar ?? 1)}
      body={<p>{sample.text}</p>}
      collapsed={sample.collapsed}
      depth={depth}
      flair={
        sample.flair
          ? {
              backgroundColor: null,
              parts: [{ kind: 'text', text: sample.flair }],
              textColor: 'dark',
            }
          : null
      }
      id={sample.id}
      key={sample.id}
      more={moreFor(sample.id)}
      op={sample.op}
      permalink={`${PERMALINK.replace(/k3x9a$/, '')}${sample.id}`}
      replies={sample.replies?.map((reply) => sampleComment(reply, depth + 1))}
      score={sample.score}
      vote={<VoteComment count={String(sample.score)} score={sample.score} vote="none" />}
    />
  )
}

function sampleThread(samples: Sample[]) {
  return (
    <CommentThread label="Comments">{samples.map((sample) => sampleComment(sample))}</CommentThread>
  )
}

const REFERENCE_THREAD: Sample[] = [
  {
    id: 'ref1',
    author: 'itsmleonard',
    avatar: 2,
    flair: 'Annual passholder',
    text: 'Would just turn around and leave.',
    score: 125,
    replies: [
      {
        id: 'ref2',
        author: 'CntrlAltDad',
        avatar: 3,
        op: true,
        text: 'Almost did lol.',
        score: 21,
        replies: [
          {
            id: 'ref3',
            author: 'itsmleonard',
            avatar: 2,
            flair: 'Annual passholder',
            text: "It's not too late bro",
            score: 18,
          },
        ],
      },
    ],
  },
  {
    id: 'ref4',
    author: 'deetman68',
    avatar: 4,
    text: "This post-Thanksgiving December has been the busiest I've ever seen (at least since moving to Orlando in 1989). Several days have approached Xmas week business. Wild.",
    score: 98,
    replies: [
      {
        id: 'ref5',
        author: 'Steecie41',
        avatar: 3,
        text: "Florida weather has been very rainy and us locals just stay home. This is the last weekend before many passes have block out days for Christmas. We're all here. Lol...",
        score: 31,
        replies: [
          {
            id: 'ref6',
            author: 'Optimal_Spend779',
            avatar: 4,
            text: "No, we aren't lol",
            score: 11,
          },
        ],
      },
    ],
  },
]

const LONG_THREAD: Sample[] = [
  {
    id: 'lt1',
    author: 'fernfan',
    avatar: 1,
    text: 'Root rot is the most likely cause. Cut back the yellow fronds and let the soil dry out.',
    score: 214,
    replies: [
      {
        id: 'lt2',
        author: 'mossandmortar',
        avatar: 2,
        text: 'Seconding this. Mine looked the same until I checked the roots.',
        score: 64,
        replies: [
          {
            id: 'lt3',
            author: 'CntrlAltDad',
            avatar: 3,
            op: true,
            text: 'The roots were a soggy mat. Repotting today.',
            score: 40,
            replies: [
              {
                id: 'lt4',
                author: 'fernfan',
                avatar: 1,
                text: 'Go up one pot size only, and keep it out of direct sun for a week.',
                score: 22,
              },
            ],
          },
        ],
      },
      {
        id: 'lt5',
        author: 'orchid_dad',
        avatar: 4,
        text: 'A saucer of pebbles under the pot helps with the humidity too.',
        score: 17,
      },
    ],
  },
  {
    id: 'lt6',
    author: 'calathea_queen',
    avatar: 3,
    text: 'How bright is the spot? Ferns scorch fast in a south window.',
    score: 88,
    replies: [
      {
        id: 'lt7',
        author: 'CntrlAltDad',
        avatar: 3,
        op: true,
        text: 'East window, a few feet back. It gets about four hours of soft sun.',
        score: 30,
      },
    ],
  },
  {
    id: 'lt8',
    author: 'repotting_enthusiast_2026',
    avatar: 4,
    text: 'Photos would help, but yellow fronds on a rootbound fern usually mean the same thing.',
    score: 12,
  },
  {
    id: 'lt9',
    author: 'windowsill_botanist',
    avatar: 2,
    text: 'Mist it less. Wet fronds invite fungus.',
    score: 5,
  },
]

const HIDDEN = ['!dev', '!autodocs', '!manifest']

/** The circle part and the line part of a comment's summary, and its action row. */
function partsOf(article: Element) {
  const summary = article.querySelector<HTMLElement>(':scope > details > summary')!
  const [line, fold] = [...summary.children] as HTMLElement[]
  return {
    summary,
    line: line!,
    fold: fold!,
    glyph: [...fold!.querySelectorAll('svg')].find((svg) => svg.getBoundingClientRect().width)!,
    actions: article.querySelector<HTMLElement>(':scope > details > [role="group"]'),
    header: article.querySelector<HTMLElement>(':scope > header')!,
    details: article.querySelector<HTMLDetailsElement>(':scope > details')!,
  }
}

function articleOf(canvasElement: HTMLElement, id: string) {
  return canvasElement.querySelector<HTMLElement>(`#c-${id}`)!
}

function center(box: DOMRect) {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

/** Each fold circle sits beside its own comment's action row, centered on its thread line. */
async function expectCirclesBesideActions(canvasElement: HTMLElement, atLeast: number) {
  const summaries = [...canvasElement.querySelectorAll('article > details > summary')]
  await expect(summaries.length).toBeGreaterThanOrEqual(atLeast)
  for (const summary of summaries) {
    const article = summary.closest('article')!
    const { actions, glyph, line } = partsOf(article)
    const circle = center(glyph.getBoundingClientRect())
    const row = center(actions!.getBoundingClientRect())
    const lineX = center(line.getBoundingClientRect()).x
    const avatar = article.querySelector(':scope > header > span')!.getBoundingClientRect()
    await expect(Math.abs(circle.y - row.y)).toBeLessThanOrEqual(1)
    await expect(Math.abs(circle.x - lineX)).toBeLessThanOrEqual(1)
    await expect(Math.abs(lineX - (avatar.left + avatar.width / 2))).toBeLessThanOrEqual(1)
  }
}

/** A folded comment shows its header and the plus circle where the picture was, and nothing else. */
async function expectFolded(article: HTMLElement) {
  const { details, fold, glyph, header, line } = partsOf(article)
  await expect(details.open).toBe(false)
  await expect(header).toBeVisible()
  await expect(article.querySelector(':scope > details > div')).not.toBeVisible()
  await expect(line).not.toBeVisible()
  const avatar = header.querySelector('span')!
  await expect(getComputedStyle(avatar).visibility).toBe('hidden')
  const circle = center(glyph.getBoundingClientRect())
  const picture = center(avatar.getBoundingClientRect())
  const nameLine = center(header.querySelector('p')!.getBoundingClientRect())
  await expect(Math.abs(circle.x - picture.x)).toBeLessThanOrEqual(1)
  await expect(Math.abs(circle.y - nameLine.y)).toBeLessThanOrEqual(1)
  await expect(Math.abs(circle.y - picture.y)).toBeLessThanOrEqual(avatar.clientHeight)
  await expect(boxOf(glyph)).toEqual({ width: 16, height: 16 })
  await expect(fold).toBeVisible()
}

async function expectOpen(article: HTMLElement) {
  const { details, glyph } = partsOf(article)
  await expect(details.open).toBe(true)
  await expect(article.querySelector(':scope > details > div')).toBeVisible()
  await expect(boxOf(glyph)).toEqual({ width: 16, height: 16 })
}

/** Real keyboard and mouse input in the Vitest browser; a plain click on the summary in the Storybook UI. */
async function press(key: 'Enter' | 'Space', summary: HTMLElement) {
  if (!('__vitest_browser__' in globalThis)) {
    summary.click()
    return
  }
  const { userEvent: real } = await import('vitest/browser')
  summary.focus()
  await real.keyboard(key === 'Enter' ? '{Enter}' : ' ')
}

/** A point on the thread line near its top, clear of the fold circle beside the vote row. */
const LINE_TOP = { x: 6, y: 8 }

async function realClick(element: Element, position?: { x: number; y: number }) {
  if (!('__vitest_browser__' in globalThis)) {
    await userEvent.click(element)
    return
  }
  const { page } = await import('vitest/browser')
  await page.elementLocator(element).click({ position })
}

/**
 * Two top-level comments with replies three levels deep, as they read on reddit.com: a thread
 * line through each picture, a 12px curve to each reply, and a fold circle beside the vote
 * row. Each reply's picture starts where its parent's text column starts.
 *
 * @summary a thread of comments with replies three levels deep
 */
export const Thread = meta.story({
  render: () => sampleThread(REFERENCE_THREAD),
  play: async ({ canvasElement }) => {
    const wide = isWide()
    const avatar = wide ? 32 : 24
    const [first, second] = [...canvasElement.querySelectorAll('ul[aria-label] > li > article')]
    await expect(
      Math.round(second!.getBoundingClientRect().top - first!.getBoundingClientRect().bottom),
    ).toBe(20)
    const root = articleOf(canvasElement, 'ref1')
    const child = articleOf(canvasElement, 'ref2')
    const grandchild = articleOf(canvasElement, 'ref3')
    await expect(
      Math.round(child.getBoundingClientRect().left - root.getBoundingClientRect().left),
    ).toBe(avatar)
    await expect(
      Math.round(grandchild.getBoundingClientRect().left - child.getBoundingClientRect().left),
    ).toBe(avatar)
    const rootActions = partsOf(root).actions!.getBoundingClientRect()
    await expect(Math.round(child.getBoundingClientRect().top - rootActions.bottom)).toBe(4)
    const { line } = partsOf(root)
    const stroke = getComputedStyle(line, '::before')
    await expect(stroke.borderLeftWidth).toBe('1px')
    await expect(stroke.borderLeftColor).toBe(byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)'))
    const curve = getComputedStyle(child.parentElement!, '::before')
    await expect(curve.height).toBe('16px')
    await expect(curve.borderBottomLeftRadius).toBe('12px')
    await expect(curve.width).toBe(wide ? '16.5px' : '12.5px')
    await expect(curve.borderBottomColor).toBe(byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)'))
    await expectCirclesBesideActions(canvasElement, 4)
    const { fold, glyph } = partsOf(root)
    const rootRow = partsOf(root).actions!.getBoundingClientRect()
    await expect(boxOf(fold)).toEqual({ width: avatar, height: Math.round(rootRow.height) })
    const tapBox = fold.getBoundingClientRect()
    for (const y of [tapBox.top + 2, tapBox.bottom - 2]) {
      const hit = document.elementFromPoint(tapBox.left + tapBox.width / 2, y)
      await expect(fold.contains(hit)).toBe(true)
    }
    await expect(getComputedStyle(glyph).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectApprovedLook(canvasElement, 'comment-thread', { forcedStates: false })
  },
})

/**
 * One comment with four replies: a curve leaves the line for each, and the line ends in the
 * curve to the last.
 *
 * @summary a comment with several replies
 */
export const SeveralReplies = meta.story({
  name: 'Several replies',
  render: () => (
    <>
      {sampleComment({
        id: 'sr1',
        author: 'fernfan',
        text: 'What do you all do about fungus gnats in a fern pot?',
        score: 56,
        replies: [
          {
            id: 'sr2',
            author: 'mossandmortar',
            avatar: 2,
            text: 'Yellow sticky traps and a layer of sand on top.',
            score: 31,
          },
          {
            id: 'sr3',
            author: 'orchid_dad',
            avatar: 4,
            text: 'Let the top inch dry out. They hate that.',
            score: 24,
          },
          {
            id: 'sr4',
            author: 'calathea_queen',
            avatar: 3,
            text: 'Mosquito bits in the watering can, once a week for a month.',
            score: 9,
          },
          {
            id: 'sr5',
            author: 'windowsill_botanist',
            avatar: 1,
            text: 'Bottom watering fixed it for me.',
            score: 3,
          },
        ],
      })}
    </>
  ),
  play: async ({ canvasElement }) => {
    const root = articleOf(canvasElement, 'sr1')
    const items = [...root.querySelectorAll(':scope > details > ul > li')]
    await expect(items).toHaveLength(4)
    for (const item of items) {
      const curve = getComputedStyle(item, '::before')
      await expect(curve.height).toBe('16px')
      await expect(curve.borderBottomLeftRadius).toBe('12px')
      await expect(
        Math.round(item.getBoundingClientRect().left - root.getBoundingClientRect().left),
      ).toBe(isWide() ? 32 : 24)
    }
    const line = partsOf(root).line.getBoundingClientRect()
    const last = items.at(-1)!.getBoundingClientRect()
    await expect(Math.abs(line.bottom - last.top)).toBeLessThanOrEqual(1)
    await expectCirclesBesideActions(canvasElement, 1)
  },
})

/**
 * A comment folded with its replies inside: only the header shows, with the plus circle where
 * the picture was. The reply under it is folded too, and the comment after it is open.
 *
 * @summary a folded comment with replies
 */
export const Folded = meta.story({
  render: () =>
    sampleThread([
      {
        id: 'fd1',
        author: 'itsmleonard',
        avatar: 2,
        flair: 'Annual passholder',
        text: 'Would just turn around and leave.',
        score: 125,
        collapsed: true,
        replies: [
          {
            id: 'fd2',
            author: 'CntrlAltDad',
            avatar: 3,
            op: true,
            text: 'Almost did lol.',
            score: 21,
          },
        ],
      },
      {
        id: 'fd3',
        author: 'deetman68',
        avatar: 4,
        text: 'This post-Thanksgiving December has been the busiest I have ever seen.',
        score: 98,
        replies: [
          {
            id: 'fd4',
            author: 'Steecie41',
            avatar: 3,
            collapsed: true,
            text: 'Florida weather has been very rainy and us locals just stay home.',
            score: 31,
            replies: [
              {
                id: 'fd5',
                author: 'Optimal_Spend779',
                avatar: 4,
                text: "No, we aren't lol",
                score: 11,
              },
            ],
          },
        ],
      },
    ]),
  play: async ({ canvasElement }) => {
    await expectFolded(articleOf(canvasElement, 'fd1'))
    await expectFolded(articleOf(canvasElement, 'fd4'))
    await expectOpen(articleOf(canvasElement, 'fd3'))
    await expect(articleOf(canvasElement, 'fd2')).not.toBeVisible()
    await expect(canvasElement.querySelectorAll('summary')).toHaveLength(3)
    await expectApprovedLook(canvasElement, 'comment-folded', { forcedStates: false })
  },
})

/**
 * A comment folded by default with no replies: the same header and plus circle, so it can be
 * opened and closed.
 *
 * @summary a folded comment with no replies
 */
export const FoldedNoReplies = meta.story({
  name: 'Folded, no replies',
  args: { collapsed: true },
  play: async ({ canvasElement }) => {
    await expectFolded(canvasElement.querySelector('article')!)
    await expect(canvasElement.querySelector('article > details > ul')).toBeNull()
  },
})

/**
 * Nine comments, with siblings after the deep replies: every circle sits beside its own vote
 * row, and every curve ends in its own reply.
 *
 * @summary a long thread with siblings after deep replies
 */
export const LongThread = meta.story({
  name: 'Long thread',
  render: () => sampleThread([...LONG_THREAD, ...REFERENCE_THREAD]),
  play: async ({ canvasElement }) => {
    await expectCirclesBesideActions(canvasElement, 8)
    const lastReply = articleOf(canvasElement, 'lt5').parentElement!
    const rootLine = partsOf(articleOf(canvasElement, 'lt1')).line.getBoundingClientRect()
    await expect(
      Math.abs(rootLine.bottom - lastReply.getBoundingClientRect().top),
    ).toBeLessThanOrEqual(1)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
  },
})

/**
 * The thread in the narrowest column, 320px, three levels deep: nothing overflows.
 *
 * @summary a thread three levels deep at 320px
 */
export const ThreadNarrow = meta.story({
  name: 'Thread, narrow',
  render: () => sampleThread(REFERENCE_THREAD),
  decorators: [inNarrowestThread],
  play: async ({ canvasElement }) => {
    await expect(boxOf(canvasElement.querySelector('ul')!).width).toBe(isWide() ? 360 : 320)
    await expectNoOverflow(canvasElement)
    await expectCirclesBesideActions(canvasElement, 4)
  },
})

/**
 * Folding by pointer, keyboard and tap, which the stories above never do while a person looks:
 * the circle and the line each fold and open a comment, Enter and Space do too, and the
 * comment's parent and siblings stay as they were.
 */
export const Folding = meta.story({
  tags: HIDDEN,
  render: () => sampleThread(LONG_THREAD),
  play: withMoves(async ({ canvasElement }) => {
    const parent = articleOf(canvasElement, 'lt2')
    const mid = articleOf(canvasElement, 'lt3')
    const sibling = articleOf(canvasElement, 'lt5')
    const root = articleOf(canvasElement, 'lt1')
    const other = articleOf(canvasElement, 'lt6')
    async function expectOthersAsTheyWere() {
      for (const article of [root, parent, other]) await expectOpen(article)
      await expect(sibling).toBeVisible()
    }
    await interact(async () => {
      await realClick(partsOf(mid).glyph)
      await expectFolded(mid)
      await expectOthersAsTheyWere()
      await realClick(partsOf(mid).glyph)
      await expectOpen(mid)
      await realClick(partsOf(mid).line, LINE_TOP)
      await expectFolded(mid)
      await expectOthersAsTheyWere()
      await realClick(partsOf(mid).glyph)
      await expectOpen(mid)
      await press('Enter', partsOf(mid).summary)
      await expectFolded(mid)
      await press('Enter', partsOf(mid).summary)
      await expectOpen(mid)
      await press('Space', partsOf(mid).summary)
      await expectFolded(mid)
      await press('Space', partsOf(mid).summary)
      await expectOpen(mid)
      await expectOthersAsTheyWere()
      await realClick(partsOf(parent).glyph)
      await expectFolded(parent)
      await expect(articleOf(canvasElement, 'lt3')).not.toBeVisible()
      await expectOpen(root)
      await expect(sibling).toBeVisible()
      await realClick(partsOf(parent).glyph)
      await expectOpen(parent)
      await expectOpen(mid)
    })
  }),
})

/** A comment folded by default opens from its plus circle and folds again. */
export const FoldedOpens = meta.story({
  name: 'Folded, opens',
  tags: HIDDEN,
  args: { collapsed: true },
  play: withMoves(async ({ canvasElement }) => {
    const article = canvasElement.querySelector<HTMLElement>('article')!
    await expectFolded(article)
    await interact(async () => {
      await realClick(partsOf(article).glyph)
      await expect(partsOf(article).details.open).toBe(true)
      await expect(article.querySelector(':scope > details > div')).toBeVisible()
      await realClick(partsOf(article).glyph)
      await expectFolded(article)
    })
  }),
})

/**
 * The line and the circle darken together under the pointer, for that comment only: its
 * parent's and its replies' lines keep their color.
 */
export const LineHover = meta.story({
  name: 'Line, hover',
  tags: HIDDEN,
  render: () => sampleThread(LONG_THREAD),
  play: withMoves(async ({ canvasElement }) => {
    const rest = byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)')
    const hover = byTheme('rgb(67, 67, 67)', 'rgb(172, 172, 172)')
    const stroke = (id: string) =>
      getComputedStyle(partsOf(articleOf(canvasElement, id)).line, '::before').borderLeftColor
    const curve = (id: string) =>
      getComputedStyle(articleOf(canvasElement, id).parentElement!, '::before').borderBottomColor
    await interact(async () => {
      if (!(await hoverWithMouse(partsOf(articleOf(canvasElement, 'lt2')).glyph))) return
      await expect(stroke('lt2')).toBe(hover)
      await expect(curve('lt3')).toBe(hover)
      await expect(stroke('lt1')).toBe(rest)
      await expect(stroke('lt3')).toBe(rest)
      await expect(curve('lt2')).toBe(rest)
      await expect(curve('lt5')).toBe(rest)
      const { page } = await import('vitest/browser')
      await page
        .elementLocator(partsOf(articleOf(canvasElement, 'lt3')).line)
        .hover({ position: LINE_TOP })
      await expect(stroke('lt3')).toBe(hover)
      await expect(stroke('lt2')).toBe(rest)
      await expect(curve('lt3')).toBe(rest)
    })
  }),
})

/**
 * The name, the time and the fold circle are reachable by keyboard, open and folded: Tab goes
 * name, time, circle, and Enter on a link activates it.
 */
export const KeyboardReach = meta.story({
  name: 'Keyboard reach',
  tags: HIDDEN,
  render: () =>
    sampleThread([
      {
        id: 'kb1',
        author: 'fernfan',
        text: 'Open.',
        score: 3,
        replies: [{ id: 'kb2', author: 'orchid_dad', text: 'Reply.', score: 1 }],
      },
      { id: 'kb3', author: 'mossandmortar', text: 'Folded.', score: 2, collapsed: true },
    ]),
  play: async ({ canvasElement }) => {
    if (!('__vitest_browser__' in globalThis)) return
    const { userEvent: real } = await import('vitest/browser')
    for (const id of ['kb1', 'kb3']) {
      const article = articleOf(canvasElement, id)
      const name = article.querySelector<HTMLElement>(':scope > header a')!
      const time = article.querySelector<HTMLElement>(':scope > header time')!.closest('a')!
      const { summary } = partsOf(article)
      name.focus()
      await expect(document.activeElement).toBe(name)
      // Safari leaves links out of the Tab order unless the user turns that on.
      if (navigator.userAgent.includes('Chrome/')) {
        await real.keyboard('{Tab}')
        await expect(document.activeElement).toBe(time)
        await real.keyboard('{Tab}')
        await expect(document.activeElement).toBe(summary)
      }
      await expect(boxOf(partsOf(article).glyph)).toEqual({ width: 16, height: 16 })
      if (navigator.userAgent.includes('Chrome/')) {
        await expect(getComputedStyle(partsOf(article).glyph.parentElement!).outlineStyle).toBe(
          'solid',
        )
      }
      for (const link of [name, time]) {
        let clicked = false
        const stop = (event: Event) => {
          clicked = true
          event.preventDefault()
        }
        link.addEventListener('click', stop)
        link.focus()
        await real.keyboard('{Enter}')
        link.removeEventListener('click', stop)
        await expect(clicked).toBe(true)
      }
    }
  },
})

/** The control a point lands on is the control itself, never a thread line or a fold circle. */
async function expectOwnControl(control: Element) {
  control.scrollIntoView({ block: 'center' })
  const { x, y } = center(control.getBoundingClientRect())
  const hit = document.elementFromPoint(x, y)
  await expect(hit === control || control.contains(hit)).toBe(true)
  await expect(hit?.closest('summary')).toBeNull()
}

/**
 * What a tap lands on: in a thread three levels deep with a sibling after a deep reply, the
 * center of each upvote, "..." button, picture and name is that control and never a line or
 * circle, a point on a nested line is that comment's own summary and folds only it, and a
 * folded comment with flair directly under a sibling leaves the sibling's buttons alone.
 */
export const HitAreas = meta.story({
  name: 'Hit areas',
  tags: HIDDEN,
  render: () => (
    <>
      {sampleThread(LONG_THREAD)}
      {sampleThread([
        {
          id: 'ha1',
          author: 'fernfan',
          text: 'Which pot?',
          score: 4,
          replies: [
            { id: 'ha2', author: 'orchid_dad', text: 'Terracotta.', score: 2 },
            {
              id: 'ha3',
              author: 'mossandmortar',
              flair: 'Annual passholder',
              text: 'Plastic works too.',
              score: 1,
              collapsed: true,
              replies: [{ id: 'ha4', author: 'calathea_queen', text: 'Not for ferns.', score: 1 }],
            },
          ],
        },
      ])}
    </>
  ),
  play: withMoves(async ({ canvasElement }) => {
    for (const id of ['lt1', 'lt2', 'lt3', 'lt4', 'lt5', 'lt6', 'ha1', 'ha2']) {
      const article = articleOf(canvasElement, id)
      const header = article.querySelector(':scope > header')!
      await expectOwnControl(header.querySelector('span')!)
      await expectOwnControl(header.querySelector('a')!)
      const actions = article.querySelector(
        ':scope > details > [role="group"], :scope > [role="group"]',
      )!
      await expectOwnControl(actions.querySelector('button[aria-label^="Upvote"]')!)
      await expectOwnControl(actions.querySelector('button[aria-label="More"]')!)
    }
    // The folded comment with flair sits right under its sibling: its circle stays clear of the sibling's row.
    articleOf(canvasElement, 'ha3').scrollIntoView({ block: 'center' })
    const above = articleOf(canvasElement, 'ha2')
    const folded = articleOf(canvasElement, 'ha3')
    const { fold } = partsOf(folded)
    const row = above.querySelector(':scope > [role="group"]')!
    await expect(fold.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      row.getBoundingClientRect().bottom,
    )
    for (const button of row.querySelectorAll('button')) {
      const { bottom, left, width } = button.getBoundingClientRect()
      if (!width) continue
      const hit = document.elementFromPoint(left + width / 2, bottom - 1)
      await expect(hit === button || button.contains(hit)).toBe(true)
    }
    // An element positioned over a circle, outside the comment (a sticky header), wins the point.
    const over = document.createElement('div')
    over.style.cssText = 'position:fixed;inset:0;z-index:1'
    document.body.append(over)
    try {
      const { glyph } = partsOf(articleOf(canvasElement, 'ha1'))
      const point = center(glyph.getBoundingClientRect())
      await expect(document.elementFromPoint(point.x, point.y)).toBe(over)
    } finally {
      over.remove()
    }
    await interact(async () => {
      // A point on a nested line, and on the root's line beside a deep reply, is that comment's own summary.
      articleOf(canvasElement, 'lt3').scrollIntoView({ block: 'center' })
      const nested = partsOf(articleOf(canvasElement, 'lt3')).line.getBoundingClientRect()
      const onNested = document.elementFromPoint(nested.left + 6, nested.top + 8)
      await expect(onNested?.closest('summary')).toBe(
        partsOf(articleOf(canvasElement, 'lt3')).summary,
      )
      articleOf(canvasElement, 'lt4').scrollIntoView({ block: 'center' })
      const rootLine = partsOf(articleOf(canvasElement, 'lt1')).line.getBoundingClientRect()
      const deep = articleOf(canvasElement, 'lt4').getBoundingClientRect()
      const onRoot = document.elementFromPoint(rootLine.left + 6, deep.top + deep.height / 2)
      await expect(onRoot?.closest('summary')).toBe(
        partsOf(articleOf(canvasElement, 'lt1')).summary,
      )
      await realClick(partsOf(articleOf(canvasElement, 'lt3')).line, LINE_TOP)
      await expectFolded(articleOf(canvasElement, 'lt3'))
      for (const id of ['lt1', 'lt2', 'lt6']) await expectOpen(articleOf(canvasElement, id))
      await expect(articleOf(canvasElement, 'lt5')).toBeVisible()
    })
  }),
})
