import type { ComponentType } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Action } from '@/components/design/action'
import { Comment } from '@/components/design/comment'
import { Menu, MenuItem } from '@/components/design/menu'
import { openMenu } from '@/components/design/story/menu-play'
import { noop } from '@/components/design/story/menu-play'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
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
