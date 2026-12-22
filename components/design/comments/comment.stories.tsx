import type { ComponentProps, ComponentType, ReactNode } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Comment, ReplyToggle } from '@/components/design/comments/comment'
import { CommentBox } from '@/components/design/comments/comment-box'
import { CommentMenu } from '@/components/design/comments/comment-menu'
import { CommentMore } from '@/components/design/comments/comment-more'
import { CommentThread, SingleThreadNotice } from '@/components/design/comments/comment-thread'
import { Avatar } from '@/components/design/people/avatar'
import { VoteComment } from '@/components/design/post/vote'
import { inDeepColumn, PERMALINK_BASE } from '@/components/design/story/comment-sample'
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
  pressKeys,
  withMoves,
} from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import { isWide } from '@/components/design/story/post-card-kit'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'
import { FormattedText } from '@/components/design/ui/formatted-text'

const BODY = (
  <FormattedText>
    <p>
      I had the same thing happen with mine last spring. Cut back the yellow fronds and let the soil
      dry out between waterings.
    </p>
  </FormattedText>
)

const PERMALINK = `${PERMALINK_BASE}k3x9a`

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
    <CommentMenu
      commentId="k3x9a"
      copyMarkdown={{ onClick: noop }}
      openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
    />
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

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Organisms/Comment',
  component: Comment,
  args: base,
  decorators: [inColumn],
  parameters: { layout: 'fullscreen' },
})

/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

/** Comments one under another, with room between them. */
const STACK = { display: 'flex', flexDirection: 'column', gap: 16 } as const

/** The name, time and body of a comment, and the nothing-pressed state of its actions. */
async function expectDefaultLook(canvasElement: HTMLElement) {
  const wide = isWide()
  const root = canvasElement.querySelector('article')!
  const avatar = root.querySelector('header > span')!
  const name = root.querySelector('header a')!
  const time = root.querySelector('time')!
  const body = root.querySelector(':scope > details > div')!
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
  for (const part of canvasElement.querySelectorAll(
    'article *, [data-comment-more], [data-comment-more] *',
  )) {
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
    await expect(more).toHaveAttribute('popovertarget', 'comment-menu-k3x9a')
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
  tags: HIDDEN,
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
  tags: HIDDEN,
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
  tags: HIDDEN,
  args: { author: 'reddit_staff', authorHref: '/user/reddit_staff', distinguished: 'admin' },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByRole('img', { name: 'Comment distinguished by admin' })
    await expect(mark).toHaveTextContent('ADMIN')
    await expect(getComputedStyle(mark).color).toBe(byTheme('rgb(217, 57, 0)', 'rgb(255, 69, 0)'))
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Flair, on its own line under the name. With its own color it is the post card's pill. With no
 * color it has a 1px outline in the border color and no fill. A community emoji is drawn 16px
 * high, and a flair longer than the column is cut with an ellipsis on one line.
 *
 * @summary comments with colored, plain, emoji and very long flair
 */
export const FlairColored = meta.story({
  name: 'Flair',
  args: {
    flair: {
      backgroundColor: '#46d160',
      parts: [{ kind: 'text', text: 'Fern whisperer' }],
      textColor: 'dark',
    },
  },
  render: (args) => (
    <div style={STACK}>
      <div data-case="colored">
        <Comment {...args} />
      </div>
      <div data-case="plain">
        <Comment
          {...args}
          flair={{
            backgroundColor: null,
            parts: [{ kind: 'text', text: 'Houseplant newbie' }],
            textColor: 'dark',
          }}
          id="flair-plain"
          more={moreFor('flair-plain')}
        />
      </div>
      <div data-case="emoji">
        <Comment
          {...args}
          flair={{
            backgroundColor: null,
            parts: [
              { kind: 'emoji', name: 'fern', src: FERN_EMOJI },
              { kind: 'text', text: ' Fern whisperer' },
            ],
            textColor: 'dark',
          }}
          id="flair-emoji"
          more={moreFor('flair-emoji')}
        />
      </div>
      <div className={columns.narrowest} data-case="long">
        <Comment
          {...args}
          flair={{
            backgroundColor: '#0079d3',
            parts: [
              {
                kind: 'text',
                text: 'Grows ferns, orchids, calatheas and anything else that makes a windowsill hard to dust',
              },
            ],
            textColor: 'light',
          }}
          id="flair-long"
          more={moreFor('flair-long')}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const colored = caseOf(canvasElement, 'colored')
    const pill = colored.querySelector<HTMLElement>('[data-flair]')!
    const name = colored.querySelector('header a')!
    await expect(boxOf(pill).height).toBe(16)
    await expect(getComputedStyle(pill).backgroundColor).toBe('rgb(70, 209, 96)')
    await expect(getComputedStyle(pill).borderRadius).toBe('20px')
    await expect(pill.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      name.getBoundingClientRect().bottom,
    )
    await expect(Math.round(pill.getBoundingClientRect().left)).toBe(
      Math.round(name.getBoundingClientRect().left),
    )
    await expectNoOverflow(colored)

    const plain = caseOf(canvasElement, 'plain')
    const style = getComputedStyle(plain.querySelector<HTMLElement>('[data-flair]')!)
    await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(style.outlineWidth).toBe('1px')
    await expect(style.outlineStyle).toBe('solid')
    await expect(style.outlineColor).toBe(
      byTheme('rgba(0, 0, 0, 0.098)', 'rgba(255, 255, 255, 0.098)'),
    )
    await expectNoOverflow(plain)

    const withEmoji = caseOf(canvasElement, 'emoji')
    const emoji = within(withEmoji).getByRole('img', { name: ':fern:' })
    await expect(boxOf(emoji)).toEqual({ width: 16, height: 16 })
    await expect(boxOf(withEmoji.querySelector('[data-flair]')!).height).toBe(16)
    await expectNoOverflow(withEmoji)

    const long = caseOf(canvasElement, 'long')
    const longPill = long.querySelector<HTMLElement>('[data-flair]')!
    await expect(boxOf(longPill).height).toBe(16)
    await expect(longPill.scrollWidth).toBeGreaterThan(longPill.clientWidth)
    await expect(getComputedStyle(longPill).textOverflow).toBe('ellipsis')
    await expectNoOverflow(long)
  },
})

/**
 * The vote control's states. Upvoted, the arrow and the count turn orange, and downvoted they
 * turn purple. A community that hides scores gets a dot where the count goes. A score of 12.3K
 * in the narrowest column keeps every action visible and inside the column.
 *
 * @summary comments upvoted, downvoted, with a hidden score and with 12.3K at 320px
 */
export const Upvoted = meta.story({
  name: 'Votes and scores',
  args: { score: 129, vote: <VoteComment count="129" score={129} vote="up" /> },
  render: (args) => (
    <div style={STACK}>
      <div data-case="up">
        <Comment {...args} />
      </div>
      <div data-case="down">
        <Comment
          {...args}
          id="vote-down"
          more={moreFor('vote-down')}
          score={127}
          vote={<VoteComment count="127" score={127} vote="down" />}
        />
      </div>
      <div data-case="hidden">
        <Comment
          {...args}
          id="vote-hidden"
          more={moreFor('vote-hidden')}
          score="hidden"
          vote={<VoteComment count="•" score="hidden" vote="none" />}
        />
      </div>
      <div className={columns.narrowest} data-case="big">
        <Comment
          {...args}
          id="vote-big"
          more={moreFor('vote-big')}
          score={12345}
          vote={<VoteComment count="12.3K" score={12345} vote="none" />}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const up = within(caseOf(canvasElement, 'up')).getByRole('button', { name: /^Upvote/ })
    await expect(up).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(up).color).toBe('rgb(255, 69, 0)')

    const down = within(caseOf(canvasElement, 'down')).getByRole('button', { name: /^Downvote/ })
    await expect(down).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(down).color).toBe('rgb(106, 92, 255)')

    const hidden = caseOf(canvasElement, 'hidden')
    await expect(hidden.querySelector('article')).toHaveAttribute('data-comment-score', 'hidden')
    await expect(
      within(hidden).getByRole('button', { name: 'Upvote comment, score hidden' }),
    ).toBeVisible()

    const big = caseOf(canvasElement, 'big')
    const column = big.querySelector('article')!.getBoundingClientRect()
    const actions = [
      within(big).getByRole('group', { name: 'Vote' }),
      within(big).getByRole('button', { name: 'Reply' }),
      within(big).getByRole('button', { name: 'More' }),
    ]
    if (isWide()) actions.push(within(big).getByRole('button', { name: 'Share' }))
    for (const action of actions) {
      await expect(action).toBeVisible()
      await expect(Math.ceil(action.getBoundingClientRect().right)).toBeLessThanOrEqual(
        Math.ceil(column.right),
      )
    }
    await expectNoOverflow(big)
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
  tags: HIDDEN,
  args: {
    body: (
      <FormattedText>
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
      </FormattedText>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const paragraphs = canvasElement.querySelectorAll('article p')
    const link = canvas.getByRole('link', { name: /^https:\/\/example\.com/ })
    await expect(link).toBeVisible()
    await expect(getComputedStyle(link).color).toBe(
      byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'),
    )
    const body = canvasElement.querySelector('article > details > div')!
    const text = [...paragraphs].filter((p) => body.contains(p))
    await expect(text).toHaveLength(3)
    await expect(getComputedStyle(text[0]!).marginTop).toBe('0px')
    await expect(
      Math.round(text[1]!.getBoundingClientRect().top - text[0]!.getBoundingClientRect().bottom),
    ).toBe(16)
    await expect(getComputedStyle(text[2]!).marginBottom).toBe('0px')
    await expectNoOverflow(canvasElement)
  },
})

/**
 * An author with no picture: a person icon fills the circle. Under it, a deleted account: the
 * name reads [deleted] as plain text, with no link.
 *
 * @summary comments with no avatar picture and from a deleted account
 */
export const NoAvatar = meta.story({
  name: 'No avatar',
  args: { avatar: null },
  render: (args) => (
    <div style={STACK}>
      <div data-case="no-picture">
        <Comment {...args} />
      </div>
      <div data-case="deleted">
        <Comment
          {...args}
          author={null}
          authorHref={undefined}
          id="deleted-author"
          more={moreFor('deleted-author')}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const noPicture = caseOf(canvasElement, 'no-picture')
    const avatar = noPicture.querySelector('header > span')!
    await expect(avatar.querySelector('img')).toBeNull()
    await expect(avatar.querySelector('svg')).not.toBeNull()
    await expect(boxOf(avatar).width).toBe(isWide() ? 32 : 24)
    await expectNoOverflow(noPicture)

    const deleted = caseOf(canvasElement, 'deleted')
    await expect(within(deleted).getByText('[deleted]')).toBeVisible()
    await expect(within(deleted).queryByRole('link', { name: '[deleted]' })).toBeNull()
    await expect(deleted.querySelector('article')).not.toHaveAttribute('data-comment-author')
  },
})

/**
 * A picture from an NSFW profile, for a reader who blurs NSFW: the app passes the `Avatar`
 * itself, blurred, in place of the address.
 *
 * @summary a comment with a blurred profile picture
 */
export const BlurredPicture = meta.story({
  name: 'Blurred picture',
  args: { avatar: <Avatar blurred size={32} src={sampleAvatar(1)} /> },
  play: async ({ canvasElement }) => {
    const slot = canvasElement.querySelector('header > span')!
    await expect(getComputedStyle(slot.querySelector('img')!).filter).toBe('blur(8px)')
    await expect(boxOf(slot.firstElementChild!).width).toBe(isWide() ? 32 : 24)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * The narrowest screen, 320px wide, with a long name, OP, a MOD mark, flair and a long link: the
 * name gives way with an ellipsis, the marks and the time keep their size, and nothing
 * overflows.
 *
 * @summary a comment with a long name and text in a 320px column
 */
export const Narrow = meta.story({
  name: 'Long name and text',
  args: {
    author: 'the_most_patient_fern_gardener_in_all_of_northern_california',
    authorHref: '/user/the_most_patient_fern_gardener_in_all_of_northern_california',
    distinguished: 'moderator',
    flair: {
      backgroundColor: null,
      parts: [{ kind: 'text', text: 'Fern whisperer' }],
      textColor: 'dark',
    },
    op: true,
    body: (
      <FormattedText>
        <p>
          Here is the guide:{' '}
          <a href="https://example.com/ferns/repotting/a-very-long-address-that-has-no-spaces-in-it-at-all-and-keeps-going">
            https://example.com/ferns/repotting/a-very-long-address-that-has-no-spaces-in-it-at-all-and-keeps-going
          </a>
        </p>
      </FormattedText>
    ),
  },
  decorators: [inNarrowest],
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('link', { name: /^https:\/\/example\.com/ })).toBeVisible()
    await expect(boxOf(canvasElement.querySelector('article')!).width).toBe(320)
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

/** The "..." button opens a real menu with Copy as Markdown and Open on Reddit. */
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
    await expect(panel.querySelectorAll('li > a, li > button, li button, li a')).toHaveLength(2)
    await expect(panel).toHaveTextContent('Copy as Markdown')
    await expect(panel).toHaveTextContent('Open on Reddit')
  }),
})

/** The "..." menu of a comment with its own id, for stories that show several comments. */
function moreFor(id: string) {
  return (
    <CommentMenu
      commentId={id}
      copyMarkdown={{ onClick: noop }}
      openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
    />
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
  /** The comment a link points to. */
  linked?: boolean
  replies?: Sample[]
  /** A "more replies" link after the replies. */
  more?: { count?: number; pending?: boolean }
  /** The link that takes the place of the replies on the last level a narrow list shows. */
  deeper?: { count?: number }
}

/** One sample comment with its replies, a level deeper each. */
function sampleComment(sample: Sample, depth = 0): ReactNode {
  return (
    <Comment
      {...base}
      author={sample.author}
      authorHref={`/user/${sample.author}`}
      avatar={sampleAvatar(sample.avatar ?? 1)}
      body={
        <FormattedText>
          <p>{sample.text}</p>
        </FormattedText>
      }
      collapsed={sample.collapsed}
      deeper={
        sample.deeper ? (
          <CommentMore
            count={sample.deeper.count}
            href={`${PERMALINK.replace(/k3x9a$/, '')}${sample.id}`}
            key={`${sample.id}-deeper`}
          />
        ) : undefined
      }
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
      linked={sample.linked}
      more={moreFor(sample.id)}
      op={sample.op}
      permalink={`${PERMALINK.replace(/k3x9a$/, '')}${sample.id}`}
      replies={[
        ...(sample.replies ?? []).map((reply) => sampleComment(reply, depth + 1)),
        sample.more ? (
          <CommentMore
            count={sample.more.count}
            href={`${PERMALINK.replace(/k3x9a$/, '')}${sample.id}`}
            key={`${sample.id}-more`}
            pending={sample.more.pending}
          />
        ) : null,
      ]}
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

/** The space from a folded reply's header to the reply after it, which the list ends must not move. */
const GAP_AFTER_FOLDED = 0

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
    await expectApprovedLook(canvasElement, 'comment-thread', {
      forcedStates: false,
      allowedPixels: 200,
    })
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
  tags: HIDDEN,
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
    await expect(canvasElement.querySelectorAll('summary')).toHaveLength(5)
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
  tags: HIDDEN,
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
  tags: HIDDEN,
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
  tags: HIDDEN,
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
    const row = above.querySelector(':scope > details > [role="group"]')!
    // With no replies, the line stops at the circle, and the circle stays clear of the row and the next comment.
    const leaf = partsOf(above)
    const circle = leaf.fold.getBoundingClientRect()
    await expect(leaf.line.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      center(circle).y + 0.5,
    )
    await expect(circle.right).toBeLessThanOrEqual(
      row.querySelector('button')!.getBoundingClientRect().left,
    )
    await expect(circle.bottom).toBeLessThanOrEqual(folded.getBoundingClientRect().top)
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

/** Where a "more replies" row sits against its parent's thread line and a reply's picture. */
async function expectMoreRow(
  canvasElement: HTMLElement,
  parentId: string,
  siblingId?: string,
  { pending = false, wrapped = false } = {},
) {
  const wide = isWide()
  const avatar = wide ? 32 : 24
  const parent = articleOf(canvasElement, parentId)
  const list = [...parent.querySelectorAll<HTMLElement>(':scope > details > ul')].find((ul) =>
    ul.checkVisibility(),
  )!
  const row = list.querySelector<HTMLElement>(':scope > li:last-child')!
  const link = row.querySelector<HTMLElement>(':scope > [data-comment-more]')!
  await expect(link).not.toBeNull()
  const icon = [...link.querySelectorAll('svg')].find((svg) => svg.getBoundingClientRect().width)!
  await expect(boxOf(icon)).toEqual({ width: 16, height: 16 })
  const circle = icon.getBoundingClientRect()
  const curve = getComputedStyle(row, '::before')
  await expect(curve.borderBottomLeftRadius).toBe('12px')
  await expect(curve.width).toBe(wide ? '24.5px' : '20.5px')
  // The curve's end is its right edge, and its line is the bottom 1px of its box.
  const rowBox = row.getBoundingClientRect()
  const end = {
    x: rowBox.left + parseFloat(curve.insetInlineStart) + parseFloat(curve.width),
    y: rowBox.top + parseFloat(curve.height) - 0.5,
  }
  await expect(Math.abs(circle.left - end.x - 4)).toBeLessThanOrEqual(1)
  await expect(Math.abs(end.y - (circle.top + circle.height / 2))).toBeLessThanOrEqual(1)
  // The circle starts 12px past where a reply's picture starts, one picture width in from the parent.
  const pictureLeft = parent.getBoundingClientRect().left + avatar
  await expect(Math.abs(circle.left - (pictureLeft + 12))).toBeLessThanOrEqual(1)
  if (siblingId) {
    const sibling = articleOf(canvasElement, siblingId).querySelector(':scope > header > span')!
    await expect(
      Math.abs(circle.left - (sibling.getBoundingClientRect().left + 12)),
    ).toBeLessThanOrEqual(1)
  }
  // The parent's line ends in this curve.
  const line = partsOf(parent).line.getBoundingClientRect()
  await expect(Math.abs(line.bottom - rowBox.top)).toBeLessThanOrEqual(1)
  await expect(curve.borderBottomColor).toBe(byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)'))
  const text = link.querySelector('span')!
  const style = getComputedStyle(text)
  await expect(style.fontSize).toBe('12px')
  await expect(style.lineHeight).toBe('16px')
  const gray = byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)')
  await expect(style.color).toBe(gray)
  await expect(getComputedStyle(icon).color).toBe(
    pending ? gray : byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
  )
  await expect(Math.round(text.getBoundingClientRect().left - circle.right)).toBe(8)
  // The circle is level with the first line of the text, which is the middle of the row when the text is one line.
  const range = document.createRange()
  range.selectNodeContents(text)
  const first = range.getClientRects()[0]!
  await expect(
    Math.abs(first.top + first.height / 2 - (circle.top + circle.height / 2)),
  ).toBeLessThanOrEqual(1)
  if (wrapped) await expect(boxOf(link).height).toBeGreaterThan(wide ? 32 : 24)
  else await expect(boxOf(link).height).toBe(wide ? 32 : 24)
  await expectNoOverflow(canvasElement)
  return { link, row }
}

const MORE_PARENT: Sample = {
  id: 'mr1',
  author: 'fernfan',
  text: 'What do you all do about fungus gnats in a fern pot?',
  score: 56,
  replies: [
    {
      id: 'mr2',
      author: 'mossandmortar',
      avatar: 2,
      text: 'Yellow sticky traps and a layer of sand on top.',
      score: 31,
    },
  ],
}

/**
 * A comment with a reply and, at the end of its replies, the link to four more. The comment's
 * thread line ends in a curve to the link's plus circle, which starts 8px past where a reply's
 * picture starts.
 *
 * @summary a thread that ends in a link to more replies
 */
export const MoreReplies = meta.story({
  name: 'More replies',
  render: () => sampleThread([{ ...MORE_PARENT, more: { count: 4 } }]),
  play: async ({ canvas, canvasElement }) => {
    const { link } = await expectMoreRow(canvasElement, 'mr1', 'mr2')
    await expect(link).toHaveTextContent('4 more replies')
    await expect(canvas.getByRole('link', { name: '4 more replies' })).toHaveAttribute(
      'href',
      '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/mr1',
    )
    await expectApprovedLook(canvasElement, 'comment-more-replies', { forcedStates: false })
  },
})

/**
 * The same link with one hidden reply, alone in the list: the line runs from the picture to the
 * curve and nothing else.
 *
 * @summary a link to one more reply, alone under its comment
 */
export const MoreReply = meta.story({
  name: 'More reply, only item',
  tags: HIDDEN,
  render: () =>
    sampleThread([
      {
        id: 'mo1',
        author: 'fernfan',
        text: 'What do you all do about fungus gnats in a fern pot?',
        score: 56,
        more: { count: 1 },
      },
    ]),
  play: async ({ canvas, canvasElement }) => {
    const { link, row } = await expectMoreRow(canvasElement, 'mo1')
    await expect(link).toHaveTextContent('1 more reply')
    await expect(canvas.getByRole('link', { name: '1 more reply' })).toBeVisible()
    await expect(row.parentElement!.children).toHaveLength(1)
  },
})

/**
 * The link at the end of a list in three states. A reply with no count continues a thread that
 * goes on too deep to show here. While the replies load it turns gray and stays where it is. At
 * the end of the top-level comments it has no line and no curve and starts at the edge of the
 * column, with its plus circle.
 *
 * @summary reply links that continue a thread, load, and end the top-level comments
 */
export const ContinueThread = meta.story({
  name: 'Reply links',
  render: () => (
    <div style={STACK}>
      <div data-case="continue">{sampleThread([{ ...MORE_PARENT, id: 'ct1', more: {} }])}</div>
      <div data-case="loading">
        {sampleThread([
          {
            ...MORE_PARENT,
            id: 'lr1',
            more: { count: 4, pending: true },
            replies: MORE_PARENT.replies!.map((reply) => ({ ...reply, id: 'lr2' })),
          },
        ])}
      </div>
      <div data-case="top-level">
        <CommentThread label="Comments">
          {[
            sampleComment({
              id: 'tl1',
              author: 'fernfan',
              text: 'What do you all do about fungus gnats in a fern pot?',
              score: 56,
            }),
            <CommentMore count={12} href={PERMALINK} key="more" />,
          ]}
        </CommentThread>
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const continued = caseOf(canvasElement, 'continue')
    const { link } = await expectMoreRow(continued, 'ct1', 'mr2')
    await expect(link).toHaveTextContent('Continue this thread')
    await expect(
      within(continued).getByRole('link', { name: 'Continue this thread' }),
    ).toBeVisible()

    const loading = caseOf(canvasElement, 'loading')
    const { link: pending } = await expectMoreRow(loading, 'lr1', 'lr2', { pending: true })
    await expect(pending).toHaveTextContent('Loading replies...')
    await expect(pending).toHaveAttribute('aria-busy', 'true')
    await expect(within(loading).getByRole('link', { name: 'Loading replies...' })).toBeVisible()

    const topLevel = caseOf(canvasElement, 'top-level')
    const more = within(topLevel).getByRole('link', { name: '12 more replies' })
    const row = more.closest('li')!
    await expect(getComputedStyle(row, '::before').content).toBe('none')
    await expect(getComputedStyle(more).marginInlineStart).toBe('0px')
    const circle = [...more.querySelectorAll('svg')].find(
      (svg) => svg.getBoundingClientRect().width,
    )!
    await expect(
      Math.round(circle.getBoundingClientRect().left - row.getBoundingClientRect().left),
    ).toBe(0)
    await expect(topLevel.querySelectorAll('li > a[data-comment-more]')).toHaveLength(1)
    await expect(row.closest('article')).toBeNull()
    await expectNoOverflow(topLevel)
  },
})

/** A chain of replies ten levels deep, each with a link to the rest, ending in "Continue this thread". */
function chain(levels: number, links = true): Sample {
  let sample: Sample = {
    id: `lv${levels}`,
    author: 'fernfan',
    text: 'The roots were a soggy mat, so I am repotting today.',
    score: 3,
    more: links ? {} : undefined,
  }
  for (let level = levels - 1; level >= 1; level--) {
    sample = {
      id: `lv${level}`,
      author: level % 2 ? 'fernfan' : 'orchid_dad',
      avatar: (level % 4) + 1,
      text: 'Cut back the yellow fronds and let the soil dry out.',
      score: level,
      replies: [sample],
      deeper: links ? { count: levels - level } : undefined,
    }
  }
  return sample
}

/** How many comments of a deep thread show, and where the link that replaces the rest is. */
async function expectLevels(canvasElement: HTMLElement, levels: number) {
  const shown = [...canvasElement.querySelectorAll('article')].filter((a) => a.checkVisibility())
  await expect(shown.map((a) => a.id)).toEqual(
    Array.from({ length: levels }, (_, i) => `c-lv${i + 1}`),
  )
  const links = [...canvasElement.querySelectorAll('[data-comment-more]')]
  const visible = links.filter((link) => link.checkVisibility())
  await expect(visible).toHaveLength(1)
  const last = `lv${levels}`
  await expect(visible[0]!.closest('article')!.id).toBe(`c-${last}`)
  await expect(visible[0]).toHaveTextContent(
    levels === 10
      ? 'Continue this thread'
      : levels === 9
        ? '1 more reply'
        : `${10 - levels} more replies`,
  )
  // What is hidden is out of the page: no box, so nothing in the tab order or the accessibility tree.
  for (const link of links.filter((l) => l !== visible[0])) {
    await expect(link.checkVisibility()).toBe(false)
  }
  if (levels < 10) {
    const own = articleOf(canvasElement, last).querySelectorAll(':scope > details > ul')
    await expect(own).toHaveLength(2)
    await expect(getComputedStyle(own[0]!).display).toBe('none')
    await expect(getComputedStyle(own[1]!).display).toBe('block')
  }
  await expectMoreRow(canvasElement, last)
  await expectNoOverflow(canvasElement)
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
}

/**
 * The same ten levels of replies in a column as wide as a phone page with 16px of padding
 * (358px on a 390px phone), where four levels show, or 640px from 768px, where all ten do. The
 * comment on the last level shows a link to the replies below it, and ends the thread.
 *
 * @summary a thread ten levels deep, cut to the levels that fit
 */
export const DeepThread = meta.story({
  name: 'Deep thread',
  render: () => sampleThread([chain(10)]),
  decorators: [inDeepColumn(640, 358)],
  play: async ({ canvasElement }) => {
    await expectLevels(canvasElement, isWide() ? 10 : 4)
  },
})

/**
 * The same thread in a 288px column, a 320px phone page with 16px of padding, where three
 * levels show (a 448px column from 768px, where four do).
 *
 * @summary a thread ten levels deep on a 320px phone
 */
export const DeepThreadNarrow = meta.story({
  name: 'Deep thread, 320px',
  tags: HIDDEN,
  render: () => sampleThread([chain(10)]),
  decorators: [inDeepColumn(448, 288)],
  play: async ({ canvasElement }) => {
    await expectLevels(canvasElement, isWide() ? 4 : 3)
  },
})

/** Each width where the number of levels changes, and the one before it. */
export const DeepThreadBoundaries = meta.story({
  name: 'Deep thread, boundaries',
  tags: HIDDEN,
  render: () => sampleThread([chain(10)]),
  decorators: [inDeepColumn(640, 358)],
  play: async ({ canvasElement }) => {
    const column = canvasElement.querySelector<HTMLElement>('[data-deep-column]')!
    const steps: [number, number][] = isWide()
      ? [
          [640, 10],
          [639, 9],
          [608, 9],
          [607, 8],
          [384, 2],
          [383, 1],
        ]
      : [
          [304, 4],
          [303, 3],
          [286, 3],
          [285, 2],
          [268, 2],
          [267, 1],
        ]
    for (const [width, levels] of steps) {
      column.style.width = `${width}px`
      await expect(Math.round(column.querySelector('ul')!.getBoundingClientRect().width)).toBe(
        width,
      )
      await expectLevels(canvasElement, levels)
    }
  },
})

/**
 * Replies ten levels deep with no thread around them, so nothing is cut: in a 320px column the
 * Reply icon and the "..." button keep their size and the row wraps. At the tenth level the
 * 72px text column is narrower than the 77px Reply button, which alone sticks out, by 5px; a
 * thread never shows that level on a phone.
 */
export const DeepRepliesUncut = meta.story({
  name: 'Deep replies, uncut',
  tags: HIDDEN,
  render: () => <>{sampleComment(chain(10, false))}</>,
  decorators: [
    (Story) => (
      <div className={isWide() ? columns.column : columns.narrowest}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('article')).toHaveLength(10)
    const column = canvasElement.querySelector('article')!.getBoundingClientRect()
    for (const article of canvasElement.querySelectorAll('article')) {
      const actions = article.querySelector(
        ':scope > details > [role="group"], :scope > [role="group"]',
      )!
      for (const icon of actions.querySelectorAll('svg')) {
        if (!icon.getBoundingClientRect().width) continue
        await expect(boxOf(icon)).toEqual({ width: 16, height: 16 })
      }
      const more = actions.querySelector('button[aria-label="More"]')!
      await expect(more.getBoundingClientRect().width).toBeGreaterThan(0)
      await expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(Math.ceil(column.right))
    }
    if (isWide()) {
      await expectNoOverflow(canvasElement)
      return
    }
    const row = articleOf(canvasElement, 'lv9').querySelector('[role="group"]')!
    const [vote, reply] = [...row.children]
    await expect(reply!.getBoundingClientRect().top).toBeGreaterThan(
      vote!.getBoundingClientRect().bottom - 1,
    )
    const stuck = [...canvasElement.querySelectorAll('article *')].filter(
      (part) => Math.floor(part.getBoundingClientRect().right) > Math.ceil(column.right),
    )
    for (const part of stuck) {
      await expect(part.closest('button')?.closest('#c-lv10')).not.toBeNull()
      // It sticks out 5px in the macOS font and 9.91px in the wider Linux one, so 10px at most:
      // the button starts where the row does, stays on the screen, and a tap on its outer edge
      // reaches it.
      const button = part.closest('button')!
      const row = button.closest('[role="group"]')!.getBoundingClientRect()
      const box = button.getBoundingClientRect()
      await expect(box.left).toBeCloseTo(row.left, 0)
      await expect(part.getBoundingClientRect().right - column.right).toBeLessThanOrEqual(10)
      await expect(box.right).toBeLessThanOrEqual(innerWidth)
      button.scrollIntoView({ block: 'center', behavior: 'instant' })
      const edge = button.getBoundingClientRect()
      await expect(
        button.contains(document.elementFromPoint(edge.right - 2, edge.top + edge.height / 2)),
      ).toBe(true)
    }
  },
})

/**
 * The link as a person uses it: Tab reaches it with a focus ring around the link, hovering
 * underlines the text and nothing else, and the plus circle never gets an underline.
 */
export const MoreKeyboard = meta.story({
  name: 'More replies, keyboard and hover',
  tags: HIDDEN,
  render: () => sampleThread([{ ...MORE_PARENT, id: 'mk1', more: { count: 4 } }]),
  play: withMoves(async ({ canvasElement }) => {
    const link = canvasElement.querySelector<HTMLElement>('[data-comment-more]')!
    await expect(link.tagName).toBe('A')
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
    await interact(async () => {
      if (await hoverWithMouse(link)) {
        const text = link.querySelector('span')!
        await expect(getComputedStyle(text).textDecorationLine).toBe('underline')
        await expect(getComputedStyle(link).textDecorationLine).toBe('none')
      }
      if (!('__vitest_browser__' in globalThis)) return
      const { userEvent: real } = await import('vitest/browser')
      const before = articleOf(canvasElement, 'mk1').querySelector<HTMLElement>(
        ':scope > details > ul > li:first-child [role="group"] button[aria-label="More"]',
      )!
      before.focus()
      // Safari leaves links out of the Tab order unless the user turns that on.
      if (navigator.userAgent.includes('Chrome/')) {
        await real.keyboard('{Tab}')
        await expect(document.activeElement).toBe(link)
        await expect(getComputedStyle(link).outlineStyle).toBe('solid')
        await expect(getComputedStyle(link).outlineWidth).toBe('2px')
      }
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
    })
  }),
})

/**
 * The link is as tall as the row, 24px on a phone and 32px from 768px, and has no larger tap
 * area: it keeps the look of the row.
 */
export const MoreTapArea = meta.story({
  name: 'More replies, tap area',
  tags: HIDDEN,
  render: () => sampleThread([{ ...MORE_PARENT, id: 'mt1', more: { count: 4 } }]),
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector<HTMLElement>('[data-comment-more]')!
    const box = link.getBoundingClientRect()
    await expect(Math.round(box.height)).toBe(isWide() ? 32 : 24)
    // Icon, gap and text make the whole width, with nothing else around them. The text width
    // depends on the device font, so it's measured, not fixed.
    const icon = link.querySelector('svg')!.getBoundingClientRect()
    const text = link.querySelector('span')!.getBoundingClientRect()
    const gap = parseFloat(getComputedStyle(link).columnGap)
    await expect(icon.width).toBe(16)
    await expect(gap).toBe(8)
    await expect(Math.round(box.width)).toBe(Math.round(icon.width + gap + text.width))
    // A tap in the middle of the row reaches the link, and the row sits clear of the reply above.
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    await expect(link.contains(hit)).toBe(true)
  },
})

/**
 * In a column too narrow for the text on one line the link wraps between words, never inside
 * one, and the plus circle stays level with the first line.
 */
export const MoreWraps = meta.story({
  name: 'More replies, wrapped',
  tags: HIDDEN,
  render: () => (
    <div style={{ width: 90 }}>
      <CommentMore href={PERMALINK} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector<HTMLElement>('[data-comment-more]')!
    const text = link.querySelector('span')!
    await expect(getComputedStyle(text).overflowWrap).toBe('break-word')
    await expect(boxOf(link).height).toBeGreaterThan(isWide() ? 32 : 24)
    const range = document.createRange()
    range.selectNodeContents(text)
    const lines = [...range.getClientRects()]
    await expect(lines).toHaveLength(2)
    // "Continue" alone on the first line is whole: as wide as it is on its own.
    const whole = document.createElement('span')
    whole.style.cssText =
      'position:absolute;visibility:hidden;white-space:nowrap;font:400 12px/16px var(--font-ui)'
    whole.textContent = 'Continue'
    document.body.append(whole)
    const width = whole.getBoundingClientRect().width
    whole.remove()
    await expect(Math.abs(lines[0]!.width - width)).toBeLessThanOrEqual(1)
    const icon = [...link.querySelectorAll('svg')].find((svg) => svg.getBoundingClientRect().width)!
    const circle = icon.getBoundingClientRect()
    await expect(
      Math.abs(lines[0]!.top + lines[0]!.height / 2 - (circle.top + circle.height / 2)),
    ).toBeLessThanOrEqual(1)
  },
})

/** A chain of replies `levels` deep, ending in the sample given. */
function endingIn(prefix: string, levels: number, last: Partial<Sample>): Sample {
  let sample: Sample = {
    id: `${prefix}${levels}`,
    author: 'fernfan',
    text: 'Cut back the yellow fronds.',
    score: 3,
    ...last,
  }
  for (let level = levels - 1; level >= 1; level--) {
    sample = {
      id: `${prefix}${level}`,
      author: 'orchid_dad',
      avatar: 2,
      text: 'Let the soil dry out.',
      score: level,
      replies: [sample],
    }
  }
  return sample
}

/** The space between the bottom of a list and the bottom of what it shows last. */
async function expectListEndsAt(list: Element, content: Element) {
  const gap = list.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom
  await expect(Math.abs(gap)).toBeLessThanOrEqual(0.5)
}

/**
 * Where a thread ends: in an ordinary comment, in a comment with a link to deeper replies that
 * its shown replies hide, in a link to more replies six levels down, and in a folded comment six
 * levels down, the list ends at the last thing it shows, with no space left over. A folded
 * reply followed by a sibling keeps its gap.
 */
export const ListEnds = meta.story({
  name: 'List ends',
  tags: HIDDEN,
  render: () => (
    <>
      {sampleThread([{ id: 'ed1', author: 'fernfan', text: 'An ordinary comment.', score: 3 }])}
      {sampleThread([
        {
          id: 'ea1',
          author: 'fernfan',
          text: 'Has deeper replies.',
          score: 3,
          deeper: { count: 4 },
          replies: [{ id: 'ea2', author: 'orchid_dad', avatar: 2, text: 'A reply.', score: 1 }],
        },
      ])}
      {sampleThread([endingIn('eb', 7, { more: { count: 2 } })])}
      {sampleThread([endingIn('ec', 7, { collapsed: true })])}
      {sampleThread([
        {
          id: 'ef1',
          author: 'fernfan',
          text: 'Siblings after endings.',
          score: 3,
          replies: [
            {
              id: 'ef2',
              author: 'orchid_dad',
              avatar: 2,
              text: 'Ends folded.',
              score: 1,
              replies: [
                {
                  id: 'ef3',
                  author: 'mossandmortar',
                  avatar: 3,
                  text: 'Folded.',
                  score: 1,
                  collapsed: true,
                },
              ],
            },
            {
              id: 'ef4',
              author: 'orchid_dad',
              avatar: 2,
              text: 'Ends in a link.',
              score: 1,
              more: { count: 2 },
            },
            { id: 'ef5', author: 'mossandmortar', avatar: 3, text: 'Last.', score: 1 },
          ],
        },
      ])}
      {sampleThread([
        {
          id: 'ee1',
          author: 'fernfan',
          text: 'Two replies.',
          score: 3,
          replies: [
            {
              id: 'ee2',
              author: 'orchid_dad',
              avatar: 2,
              text: 'Folded.',
              score: 1,
              collapsed: true,
            },
            { id: 'ee3', author: 'mossandmortar', avatar: 3, text: 'After it.', score: 1 },
          ],
        },
      ])}
    </>
  ),
  play: async ({ canvasElement }) => {
    const lists = [...canvasElement.querySelectorAll('ul[aria-label]')]
    const group = (id: string) => articleOf(canvasElement, id).querySelector('[role="group"]')!
    await expectListEndsAt(lists[0]!, group('ed1'))
    await expectListEndsAt(lists[1]!, group('ea2'))
    await expectListEndsAt(lists[2]!, lists[2]!.querySelector('[data-comment-more]')!)
    await expectListEndsAt(lists[3]!, articleOf(canvasElement, 'ec7').querySelector('header')!)
    await expectListEndsAt(lists[4]!, group('ef5'))
    await expectListEndsAt(lists[5]!, group('ee3'))
    const folded = articleOf(canvasElement, 'ee2').querySelector('header')!.getBoundingClientRect()
    const after = articleOf(canvasElement, 'ee3').getBoundingClientRect()
    await expect(Math.round(after.top - folded.bottom)).toBe(GAP_AFTER_FOLDED)
    // A sibling after a subtree that ends folded or in a link starts right under that ending.
    const header = (id: string) => articleOf(canvasElement, id).querySelector('header')!
    await expect(
      Math.round(
        articleOf(canvasElement, 'ef4').getBoundingClientRect().top -
          header('ef3').getBoundingClientRect().bottom,
      ),
    ).toBe(0)
    const link = articleOf(canvasElement, 'ef4').querySelector('[data-comment-more]')!
    await expect(
      Math.round(
        articleOf(canvasElement, 'ef5').getBoundingClientRect().top -
          link.getBoundingClientRect().bottom,
      ),
    ).toBe(0)
  },
})

/**
 * A thread passed a depth past the last level its width shows: the first comment is on the
 * last level already, so it swaps its replies for the link and nothing sticks out.
 */
export const DeepFirstComment = meta.story({
  name: 'Deep thread, first comment too deep',
  tags: HIDDEN,
  render: () => (
    <CommentThread label="Comments">
      {sampleComment(
        {
          id: 'df1',
          author: 'fernfan',
          text: 'Already deep.',
          score: 3,
          deeper: { count: 2 },
          replies: [{ id: 'df2', author: 'orchid_dad', avatar: 2, text: 'Hidden.', score: 1 }],
        },
        isWide() ? 12 : 5,
      )}
    </CommentThread>
  ),
  play: async ({ canvasElement }) => {
    await expect(articleOf(canvasElement, 'df1')).toBeVisible()
    await expect(articleOf(canvasElement, 'df2').checkVisibility()).toBe(false)
    const link = canvasElement.querySelector<HTMLElement>('[data-comment-more]')!
    await expect(link.checkVisibility()).toBe(true)
    await expect(link).toHaveTextContent('2 more replies')
    await expectNoOverflow(canvasElement)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
  },
})

const EDITED = { dateTime: '2026-12-13T12:30:00.000Z', title: 'Dec 13, 2026, 12:30 PM' }

function text1() {
  return byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)')
}
function text2() {
  return byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)')
}
function textBody() {
  return byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)')
}
function gold() {
  return byTheme('rgb(183, 136, 0)', 'rgb(221, 189, 55)')
}
function moderatorGreen() {
  return byTheme('rgb(0, 138, 16)', 'rgb(70, 209, 96)')
}
function adminRed() {
  return byTheme('rgb(217, 57, 0)', 'rgb(255, 69, 0)')
}

/** A reply with its own text and actions, for a deleted comment to hold. */
function replyTo(id: string, text: string, depth: number, replies?: ReactNode) {
  return (
    <Comment
      {...base}
      author="orchid_dad"
      authorHref="/user/orchid_dad"
      avatar={sampleAvatar(2)}
      body={
        <FormattedText>
          <p>{text}</p>
        </FormattedText>
      }
      depth={depth}
      id={id}
      key={id}
      permalink={PERMALINK.replace(/k3x9a$/, id)}
      replies={replies}
      score={14}
      vote={<VoteComment count="14" score={14} vote="none" />}
    />
  )
}

const GONE_REPLIES = replyTo(
  'gr1',
  'Same here. Mine came back after I moved it to a brighter window.',
  1,
  replyTo('gr2', 'How bright? Mine sits by an east window.', 2),
)

function headerOf(article: Element) {
  return article.querySelector<HTMLElement>(':scope > header')!
}

/** The deleted or removed line, which stands where the text and the actions were. */
function goneLineOf(article: Element) {
  return article.querySelector<HTMLElement>(':scope > p, :scope > details > p')!
}

/** The line says what happened, in gray 14px type on the text's left edge, with a 16px bin first. */
async function expectGoneLine(article: HTMLElement, text: string) {
  const wide = isWide()
  const line = goneLineOf(article)
  await expect(line).toHaveTextContent(text)
  const style = getComputedStyle(line)
  await expect(style.color).toBe(text2())
  await expect(style.fontSize).toBe('14px')
  await expect(style.lineHeight).toBe('20px')
  await expect(style.fontStyle).toBe('normal')
  const icon = line.querySelector('svg')!
  await expect(boxOf(icon)).toEqual({ width: 16, height: 16 })
  const avatar = headerOf(article).querySelector('span')!.getBoundingClientRect()
  await expect(Math.round(icon.getBoundingClientRect().left - avatar.right - (wide ? 8 : 4))).toBe(
    0,
  )
  const range = document.createRange()
  range.selectNodeContents(line.lastChild!)
  await expect(
    Math.round(range.getBoundingClientRect().left - icon.getBoundingClientRect().right),
  ).toBe(8)
  await expect(
    article.querySelector(':scope > [role="group"], :scope > details > [role="group"]'),
  ).toBeNull()
}

/** The fold circle sits on the deleted line, centered on it and on the thread line, clear of the picture. */
async function expectCircleOnGoneLine(article: HTMLElement) {
  const { glyph, line } = partsOf(article)
  const row = center(goneLineOf(article).getBoundingClientRect())
  const circle = center(glyph.getBoundingClientRect())
  await expect(Math.abs(circle.y - row.y)).toBeLessThanOrEqual(1)
  await expect(Math.abs(circle.x - center(line.getBoundingClientRect()).x)).toBeLessThanOrEqual(1)
  const picture = headerOf(article).querySelector('span')!.getBoundingClientRect()
  await expect(glyph.getBoundingClientRect().top).toBeGreaterThanOrEqual(picture.bottom)
}

/**
 * The comment was edited: a gray "edited" after the time, with the exact date on hover.
 *
 * @summary an edited comment
 */
export const Edited = meta.story({
  tags: HIDDEN,
  args: { edited: EDITED },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByText('edited')
    await expect(mark.closest('time')).toHaveAttribute('datetime', EDITED.dateTime)
    await expect(mark).toHaveAttribute('title', EDITED.title)
    await expect(canvas.getByText(`edited ${EDITED.title}`)).toHaveClass('visually-hidden')
    const style = getComputedStyle(mark)
    await expect(style.color).toBe(text2())
    await expect(style.fontSize).toBe('12px')
    await expect(style.lineHeight).toBe('16px')
    const time = canvas.getByText('3d ago')
    await expect(mark.getBoundingClientRect().left).toBeGreaterThan(
      time.getBoundingClientRect().right,
    )
    await expect(
      Math.abs(center(mark.getBoundingClientRect()).y - center(time.getBoundingClientRect()).y),
    ).toBeLessThanOrEqual(1)
    await expect(canvas.queryByText('Stickied comment')).toBeNull()
    await expect(canvas.queryByRole('img', { name: 'Locked comment' })).toBeNull()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A moderator pinned the comment: a 16px pin and "Stickied comment" after the time, in the body
 * color. The words name it, so the icon is hidden from screen readers.
 *
 * @summary a pinned comment
 */
export const Pinned = meta.story({
  tags: HIDDEN,
  args: { stickied: true },
  play: async ({ canvas, canvasElement }) => {
    const label = canvas.getByText('Stickied comment')
    await expect(getComputedStyle(label).color).toBe(textBody())
    await expect(getComputedStyle(label).fontSize).toBe('12px')
    await expect(getComputedStyle(label).lineHeight).toBe('16px')
    const icon = label.querySelector('svg')!
    await expect(icon).toHaveAttribute('aria-hidden', 'true')
    await expect(boxOf(icon)).toEqual({ width: 16, height: 16 })
    const range = document.createRange()
    range.selectNodeContents(label.lastChild!)
    await expect(
      Math.round(range.getBoundingClientRect().left - icon.getBoundingClientRect().right),
    ).toBe(4)
    await expect(canvas.queryByRole('img', { name: 'Stickied comment' })).toBeNull()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Pinned and locked together: the pin loses its words and takes the color of who wrote the
 * comment (an admin, a moderator, the post's author, or anyone else), then the gold lock.
 *
 * @summary pinned and locked comments by an admin, a moderator, the post's author and a reader
 */
export const PinnedAndLocked = meta.story({
  name: 'Marks',
  render: () => (
    <>
      {(
        [
          { id: 'pl1', author: 'reddit_staff', distinguished: 'admin' },
          { id: 'pl2', author: 'plant_mod', distinguished: 'moderator' },
          { id: 'pl3', author: 'CntrlAltDad', op: true },
          { id: 'pl4', author: 'fernfan' },
        ] as const
      ).map((who) => (
        <Comment
          {...base}
          authorHref={`/user/${who.author}`}
          edited={EDITED}
          key={who.id}
          locked
          reply={undefined}
          stickied
          vote={<VoteComment count="128" disabled score={128} vote="none" />}
          {...who}
        />
      ))}
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    const pins = canvas.getAllByRole('img', { name: 'Stickied comment' })
    const locks = canvas.getAllByRole('img', { name: 'Locked comment' })
    await expect(pins).toHaveLength(4)
    await expect(locks).toHaveLength(4)
    await expect(canvas.queryByText('Stickied comment')).toBeNull()
    await expect(pins.map((pin) => getComputedStyle(pin).color)).toEqual([
      adminRed(),
      moderatorGreen(),
      text2(),
      text2(),
    ])
    for (const [index, pin] of pins.entries()) {
      await expect(boxOf(pin.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
      const lock = locks[index]!
      await expect(getComputedStyle(lock).color).toBe(gold())
      await expect(boxOf(lock.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
      await expect(
        Math.round(lock.getBoundingClientRect().left - pin.getBoundingClientRect().right),
      ).toBe(4)
    }
    await expectNoOverflow(canvasElement)
    await expectApprovedLook(canvasElement, 'comment-pinned-locked', { forcedStates: false })
  },
})

/**
 * Locked: a gold lock after the time, voting is off and Reply is gone. Share and "..." stay.
 *
 * @summary a locked comment
 */
export const Locked = meta.story({
  tags: HIDDEN,
  args: {
    locked: true,
    reply: undefined,
    vote: <VoteComment count="128" disabled score={128} vote="none" />,
  },
  play: async ({ canvas, canvasElement }) => {
    const lock = canvas.getByRole('img', { name: 'Locked comment' })
    await expect(getComputedStyle(lock).color).toBe(gold())
    await expect(boxOf(lock.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expect(canvas.queryByText('Locked comment')).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Reply' })).toBeNull()
    for (const arrow of canvas.getAllByRole('button', { name: /^(Upvote|Downvote)/ })) {
      await expect(arrow).toBeDisabled()
    }
    await expect(canvas.getByRole('button', { hidden: true, name: 'Share' })).toBeInTheDocument()
    await expect(canvas.getByRole('button', { name: 'More' })).toBeEnabled()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * Archived: the comment shows nothing of it, because Reddit marks the post. Voting is off and
 * Reply is gone.
 *
 * @summary an archived comment
 */
export const Archived = meta.story({
  tags: HIDDEN,
  args: {
    reply: undefined,
    vote: <VoteComment count="128" disabled score={128} vote="none" />,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('img', { name: 'Locked comment' })).toBeNull()
    await expect(canvas.queryByText('Stickied comment')).toBeNull()
    await expect(canvas.queryByText('edited')).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Reply' })).toBeNull()
    for (const arrow of canvas.getAllByRole('button', { name: /^(Upvote|Downvote)/ })) {
      await expect(arrow).toBeDisabled()
    }
    await expect(canvas.getByRole('button', { name: 'More' })).toBeEnabled()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * The author deleted the comment: "[deleted]" with no link, a bin and "Comment deleted by user"
 * where the text was, and no vote, Reply, Share or "...".
 *
 * @summary a comment its author deleted
 */
export const Deleted = meta.story({
  tags: HIDDEN,
  render: () => (
    <Comment {...base} author={null} authorHref={undefined} avatar={null} removal="deleted" />
  ),
  play: async ({ canvas, canvasElement }) => {
    const article = canvasElement.querySelector<HTMLElement>('article')!
    await expect(canvas.getByText('[deleted]')).toBeVisible()
    await expect(canvas.queryByRole('link', { name: '[deleted]' })).toBeNull()
    await expect(getComputedStyle(canvas.getByText('[deleted]')).color).toBe(text1())
    await expectGoneLine(article, 'Comment deleted by user')
    await expect(canvas.queryByRole('button')).toBeNull()
    await expect(canvas.queryByText('edited')).toBeNull()
    await expect(article.querySelector('details > summary')).not.toBeNull()
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A deleted comment with replies: the replies keep the thread line, the fold circle and the
 * reply curves. The circle is centered on the deleted line, in place of the action row.
 *
 * @summary a deleted comment with replies
 */
export const DeletedWithReplies = meta.story({
  name: 'Deleted with replies',
  render: () => (
    <Comment
      {...base}
      author={null}
      authorHref={undefined}
      avatar={null}
      removal="deleted"
      replies={GONE_REPLIES}
    />
  ),
  play: async ({ canvas, canvasElement }) => {
    const article = canvasElement.querySelector<HTMLElement>('#c-k3x9a')!
    await expectGoneLine(article, 'Comment deleted by user')
    await expectCircleOnGoneLine(article)
    await expect(articleOf(canvasElement, 'gr1')).toBeVisible()
    await expect(articleOf(canvasElement, 'gr2')).toBeVisible()
    await expect(canvas.getAllByRole('button', { name: 'Reply' })).toHaveLength(2)
    await expect(canvasElement.querySelectorAll('summary')).toHaveLength(3)
    await expectNoOverflow(canvasElement)
    await expectApprovedLook(canvasElement, 'comment-deleted', { forcedStates: false })
  },
})

/**
 * A moderator removed the comment: the name stays as given, with "Comment removed" where the
 * text was, and no vote, Reply, Share or "...". With replies, the circle is centered on that
 * line. Under it, a removed comment with none.
 *
 * @summary removed comments, with and without replies
 */
export const RemovedWithReplies = meta.story({
  name: 'Removed',
  render: () => (
    <div style={STACK}>
      <div data-case="replies">
        <Comment {...base} removal="removed" replies={GONE_REPLIES} />
      </div>
      <div data-case="alone">
        <Comment {...base} id="removed-alone" removal="removed" />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const replies = caseOf(canvasElement, 'replies')
    const article = replies.querySelector<HTMLElement>('#c-k3x9a')!
    await expectGoneLine(article, 'Comment removed')
    await expectCircleOnGoneLine(article)
    await expect(articleOf(replies, 'gr2')).toBeVisible()
    await expect(within(replies).getAllByRole('button', { name: 'Reply' })).toHaveLength(2)
    await expectNoOverflow(replies)

    const alone = caseOf(canvasElement, 'alone')
    await expect(within(alone).getByRole('link', { name: 'fernfan' })).toHaveAttribute(
      'href',
      '/user/fernfan',
    )
    await expectGoneLine(alone.querySelector<HTMLElement>('article')!, 'Comment removed')
    await expect(within(alone).queryByRole('button')).toBeNull()
    await expectNoOverflow(alone)
  },
})

const EVERY_MARK: Partial<ComponentProps<typeof Comment>> = {
  author: 'the_most_patient_fern_gardener_in_all_of_northern_california',
  authorHref: '/user/the_most_patient_fern_gardener_in_all_of_northern_california',
  distinguished: 'moderator',
  edited: EDITED,
  flair: {
    backgroundColor: '#ff4500',
    parts: [{ kind: 'text', text: 'Community mod and plant doctor' }],
    textColor: 'light',
  },
  op: true,
  stickied: true,
}

/**
 * Every wrapped line of the name row starts at the name's left edge, and no line starts or ends
 * with a dot: a dot that would start a line is cut off, left of the edge.
 */
async function expectLinesStartAtName(canvasElement: HTMLElement) {
  const row = canvasElement.querySelector<HTMLElement>('article > header p')!
  const rowTop = row.getBoundingClientRect().top
  const nameLeft = row.querySelector('a')!.getBoundingClientRect().left
  const firstOnLine = new Map<number, number>()
  const items = row.querySelectorAll(
    'a, abbr, [data-mark], time:not(a time), svg:not([data-mark] svg)',
  )
  for (const item of items) {
    const box = item.getBoundingClientRect()
    const line = Math.round((box.top - rowTop) / 16)
    firstOnLine.set(line, Math.min(firstOnLine.get(line) ?? Infinity, box.left))
  }
  await expect(firstOnLine.size).toBeGreaterThanOrEqual(2)
  for (const left of firstOnLine.values()) {
    await expect(Math.abs(left - nameLeft)).toBeLessThanOrEqual(0.5)
  }
  const dots = [...row.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].filter(
    (element) => element.textContent === '\u2022',
  )
  await expect(dots.length).toBeGreaterThan(0)
  for (const dot of dots) {
    const box = dot.getBoundingClientRect()
    const next = dot.nextElementSibling!.getBoundingClientRect()
    // A dot is never the last thing on its line, and one that starts a line sits left of the edge.
    await expect(Math.abs(center(box).y - center(next).y)).toBeLessThanOrEqual(1)
    const startsLine = box.left < nameLeft - 0.5
    if (startsLine) await expect(box.right).toBeLessThanOrEqual(nameLeft + 0.5)
    else await expect(box.left).toBeGreaterThan(nameLeft)
  }
}

/**
 * The narrowest screen with everything on: a long name, OP, MOD, flair, edited and pinned. The
 * line wraps and nothing sticks out.
 *
 * @summary a comment with every mark on in a 320px column
 */
export const EveryMark = meta.story({
  name: 'Every mark, narrow',
  tags: HIDDEN,
  args: EVERY_MARK,
  decorators: [inNarrowest],
  play: async ({ canvas, canvasElement }) => {
    await expect(boxOf(canvasElement.querySelector('article')!).width).toBe(320)
    for (const part of [
      canvas.getByText('OP'),
      canvas.getByRole('img', { name: /distinguished/ }),
      canvas.getByText('3d ago'),
      canvas.getByText('edited'),
      canvas.getByText('Stickied comment'),
    ]) {
      await expect(part).toBeVisible()
      await expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(
        canvasElement.getBoundingClientRect().right,
      )
    }
    const name = canvas.getByRole('link', { name: /^the_most_patient/ }).firstElementChild!
    await expect(name.clientWidth).toBeGreaterThan(100)
    await expectLinesStartAtName(canvasElement)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * The same crowded header folded: the plus circle sits beside the first line of the name, not
 * between two lines.
 */
export const EveryMarkFolded = meta.story({
  name: 'Every mark, folded',
  tags: HIDDEN,
  args: { ...EVERY_MARK, collapsed: true },
  decorators: [inNarrowest],
  play: async ({ canvasElement }) => {
    const article = canvasElement.querySelector<HTMLElement>('article')!
    const { details, glyph, header } = partsOf(article)
    await expect(details.open).toBe(false)
    const circle = center(glyph.getBoundingClientRect())
    const first = center(header.querySelector('a')!.getBoundingClientRect())
    const picture = center(header.querySelector('span')!.getBoundingClientRect())
    await expect(Math.abs(circle.y - first.y)).toBeLessThanOrEqual(1)
    await expect(Math.abs(circle.x - picture.x)).toBeLessThanOrEqual(1)
    await expectLinesStartAtName(canvasElement)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * A deleted comment folded by default: the plus circle where the picture was, as any folded
 * comment, with the line and the replies hidden.
 *
 * @summary a deleted comment with replies, folded
 */
export const DeletedFolded = meta.story({
  name: 'Deleted, folded',
  tags: HIDDEN,
  render: () => (
    <Comment
      {...base}
      author={null}
      authorHref={undefined}
      avatar={null}
      collapsed
      removal="deleted"
      replies={GONE_REPLIES}
    />
  ),
  play: async ({ canvasElement }) => {
    const article = canvasElement.querySelector<HTMLElement>('#c-k3x9a')!
    const { details, glyph, header, line } = partsOf(article)
    await expect(details.open).toBe(false)
    await expect(header).toBeVisible()
    await expect(goneLineOf(article)).not.toBeVisible()
    await expect(articleOf(canvasElement, 'gr1')).not.toBeVisible()
    await expect(line).not.toBeVisible()
    const picture = center(header.querySelector('span')!.getBoundingClientRect())
    const circle = center(glyph.getBoundingClientRect())
    const nameLine = center(header.querySelector('p')!.getBoundingClientRect())
    await expect(Math.abs(circle.x - picture.x)).toBeLessThanOrEqual(1)
    await expect(Math.abs(circle.y - nameLine.y)).toBeLessThanOrEqual(1)
  },
})

/** The replies of a deleted comment fold and open by mouse and keyboard, and the circle stays on the line. */
export const DeletedFolding = meta.story({
  name: 'Deleted, folding',
  tags: HIDDEN,
  render: () => <Comment {...base} removal="deleted" replies={GONE_REPLIES} />,
  play: withMoves(async ({ canvasElement }) => {
    const article = articleOf(canvasElement, 'k3x9a')
    const { details, summary } = partsOf(article)
    await expectCircleOnGoneLine(article)
    await interact(async () => {
      await realClick(partsOf(article).glyph)
      await expect(details.open).toBe(false)
      await expect(goneLineOf(article)).not.toBeVisible()
      await expect(articleOf(canvasElement, 'gr1')).not.toBeVisible()
      await realClick(partsOf(article).glyph)
      await expect(details.open).toBe(true)
      await expectCircleOnGoneLine(article)
      await press('Enter', summary)
      await expect(details.open).toBe(false)
      await press('Enter', summary)
      await expect(details.open).toBe(true)
      await press('Space', summary)
      await expect(details.open).toBe(false)
      await press('Space', summary)
      await expect(details.open).toBe(true)
      await expect(articleOf(canvasElement, 'gr2')).toBeVisible()
    })
  }),
})

/** The space between the name and the time, and between each part after it, with and without marks. */
export const DotSpacing = meta.story({
  name: 'Dot spacing',
  tags: HIDDEN,
  render: () => (
    <>
      <Comment {...base} id="dp1" />
      <Comment {...base} edited={EDITED} id="dp2" stickied />
    </>
  ),
  play: async ({ canvasElement }) => {
    const [plain, marked] = [...canvasElement.querySelectorAll('article')].map((article) => {
      const links = [...article.querySelectorAll<HTMLElement>(':scope > header a')]
      const name = links[0]!.getBoundingClientRect()
      const time = links[1]!.getBoundingClientRect()
      const edited = article
        .querySelector<HTMLElement>(':scope > header time:not(a time)')
        ?.getBoundingClientRect()
      const pin = article
        .querySelector<HTMLElement>(':scope > header svg:not([data-mark] svg)')
        ?.getBoundingClientRect()
      return { name, time, edited, pin }
    })
    const before = plain!.time.left - plain!.name.right
    await expect(Math.abs(marked!.time.left - marked!.name.right - before)).toBeLessThanOrEqual(0.5)
    await expect(Math.abs(marked!.edited!.left - marked!.time.right - before)).toBeLessThanOrEqual(
      0.5,
    )
    await expect(Math.abs(marked!.pin!.left - marked!.edited!.right - before)).toBeLessThanOrEqual(
      0.5,
    )
  },
})

const SINGLE_THREAD: Sample[] = [
  {
    id: 'sg1',
    author: 'itsmleonard',
    avatar: 2,
    text: 'Would just turn around and leave.',
    score: 125,
    replies: [
      {
        id: 'sg2',
        author: 'deetman68',
        avatar: 4,
        text: 'Almost did lol. The line was out the door.',
        score: 21,
        replies: [
          {
            id: 'sg3',
            author: 'fernfan',
            avatar: 1,
            linked: true,
            text: 'Root rot is the most likely cause. Cut back the yellow fronds and let the soil dry out between waterings.',
            score: 214,
            replies: [
              {
                id: 'sg4',
                author: 'mossandmortar',
                avatar: 2,
                text: 'Seconding this. Mine looked the same until I checked the roots.',
                score: 64,
                replies: [
                  {
                    id: 'sg5',
                    author: 'CntrlAltDad',
                    avatar: 3,
                    op: true,
                    text: 'The roots were a soggy mat. Repotting today.',
                    score: 40,
                  },
                ],
              },
              {
                id: 'sg6',
                author: 'orchid_dad',
                avatar: 4,
                text: 'A saucer of pebbles under the pot helps with the humidity too.',
                score: 17,
              },
            ],
          },
        ],
      },
    ],
  },
]

const TOP_LEVEL_LINKED: Sample[] = [
  {
    id: 'tl1',
    author: 'fernfan',
    avatar: 1,
    linked: true,
    text: 'Root rot is the most likely cause. Cut back the yellow fronds and let the soil dry out.',
    score: 214,
    replies: [
      {
        id: 'tl2',
        author: 'mossandmortar',
        avatar: 2,
        text: 'Seconding this. Mine looked the same until I checked the roots.',
        score: 64,
      },
    ],
  },
]

const ALL_COMMENTS = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern'

/** The notice over a thread that opened from a comment link, and the thread under it. */
function singleThread(samples: Sample[]) {
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <SingleThreadNotice href={ALL_COMMENTS} />
      {sampleThread(samples)}
    </div>
  )
}

/** The box behind a linked comment, as pixels on the screen: it is drawn by the comment's `::before`. */
function tintOf(article: HTMLElement) {
  const box = article.getBoundingClientRect()
  const style = getComputedStyle(article, '::before')
  const left = box.left + parseFloat(style.left)
  const top = box.top + parseFloat(style.top)
  return {
    style,
    left,
    top,
    right: left + parseFloat(style.width),
    bottom: top + parseFloat(style.height),
  }
}

async function expectNear(actual: number, expected: number, within = 1) {
  await expect(Math.abs(actual - expected)).toBeLessThanOrEqual(within)
}

/** The notice, its link, and what marks the one linked comment, which is `id`. */
async function expectSingleThreadParts(link: HTMLElement, root: HTMLElement, id: string) {
  await expect(link).toHaveAttribute('href', ALL_COMMENTS)
  await expect(link).toBeVisible()
  await expect(getComputedStyle(link).color).toBe(byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'))
  await expectTapArea(link)
  const notice = link.closest('p')!
  await expect(notice).toHaveTextContent(
    "You're viewing a single comment thread. View all comments",
  )
  await expect(notice).not.toHaveAttribute('role')
  const marked = root.querySelectorAll('[data-focus]')
  await expect(marked).toHaveLength(1)
  await expect(marked[0]).toBe(articleOf(root, id))
  await expect(marked[0]).toHaveAttribute('data-focus', '')
  const current = root.querySelectorAll('[aria-current]')
  await expect(current).toHaveLength(1)
  await expect(current[0]).toBe(marked[0])
  await expect(current[0]).toHaveAttribute('aria-current', 'true')
}

/**
 * The box behind the linked comment, with `bottom` the edge it ends at: its fill and radius, the
 * edge at the thread line, the comment's end edge, and a 4px reach under `bottom`.
 */
async function expectTint(article: HTMLElement, bottom: number) {
  const tint = tintOf(article)
  await expect(tint.style.backgroundColor).toBe(byTheme('rgb(255, 249, 224)', 'rgb(42, 50, 54)'))
  await expect(tint.style.borderLeftWidth).toBe('1px')
  await expect(tint.style.borderLeftColor).toBe(byTheme('rgb(255, 249, 224)', 'rgb(24, 28, 31)'))
  for (const corner of [
    tint.style.borderTopLeftRadius,
    tint.style.borderTopRightRadius,
    tint.style.borderBottomLeftRadius,
    tint.style.borderBottomRightRadius,
  ]) {
    await expect(corner).toBe('8px')
  }
  await expect(tint.style.animationName).toBe('none')
  await expect(tint.style.transitionDuration).toBe('0s')
  const box = article.getBoundingClientRect()
  // Every comment has a thread line in its summary.
  const line = (
    article.querySelector(':scope > details > summary')?.firstElementChild ?? article
  ).getBoundingClientRect()
  await expectNear(tint.left, box.left + (isWide() ? 16 : 12), 0.5)
  // Folded, the line is hidden: the start edge stays where the line was.
  if (line.width && line.width < 20) await expectNear(tint.left, line.left + line.width / 2, 0.5)
  await expectNear(tint.right, box.right, 0.5)
  await expectNear(tint.top, box.top, 0.5)
  await expectNear(tint.bottom, bottom, 0.5)
  return tint
}

/** The comment's parts keep their place and color on the tint. */
async function expectPartsOnTint(article: HTMLElement) {
  const wide = isWide()
  const header = headerOf(article)
  const picture = header.querySelector('span')!
  await expect(boxOf(picture)).toEqual({ width: wide ? 32 : 24, height: wide ? 32 : 24 })
  await expect(getComputedStyle(header.querySelector('a')!).color).toBe(text1())
  const body = article.querySelector<HTMLElement>(':scope > details > div, :scope > div')!
  await expect(getComputedStyle(body).color).toBe(textBody())
  await expect(getComputedStyle(body).paddingLeft).toBe(wide ? '8px' : '4px')
}

/**
 * A link to one comment opens its thread: a notice with a link to all comments, the two comments
 * above, the linked comment on a warm tint, and its replies below, one with a reply of its own.
 * The tint starts at the thread line and runs to the comment's end, behind the header, text and
 * actions only. The replies stay on the page.
 *
 * @summary a single comment thread
 */
export const SingleCommentThread = meta.story({
  name: 'Single comment thread',
  render: () => singleThread(SINGLE_THREAD),
  play: async ({ canvas, canvasElement }) => {
    await expectSingleThreadParts(
      canvas.getByRole('link', { name: 'View all comments' }),
      canvasElement,
      'sg3',
    )
    const article = articleOf(canvasElement, 'sg3')
    const actions = partsOf(article).actions!
    const tint = await expectTint(article, actions.getBoundingClientRect().bottom + 4)
    const reply = articleOf(canvasElement, 'sg4').getBoundingClientRect()
    await expectNear(reply.top - tint.bottom, 1, 0.5)
    await expect(Math.round(reply.left - article.getBoundingClientRect().left)).toBe(
      isWide() ? 32 : 24,
    )
    await expect(getComputedStyle(actions).paddingRight).toBe('12px')
    await expectPartsOnTint(article)
    for (const id of ['sg1', 'sg2', 'sg4', 'sg5', 'sg6']) {
      await expect(getComputedStyle(articleOf(canvasElement, id), '::before').content).toBe('none')
      await expect(articleOf(canvasElement, id)).not.toHaveAttribute('aria-current')
    }
    const { glyph, line } = partsOf(article)
    await expectNear(
      center(glyph.getBoundingClientRect()).y,
      center(actions.getBoundingClientRect()).y,
    )
    await expectNear(
      center(glyph.getBoundingClientRect()).x,
      center(line.getBoundingClientRect()).x,
    )
    await expect(getComputedStyle(glyph.closest('span')!.parentElement!).backgroundImage).toContain(
      'linear-gradient',
    )
    await expect(getComputedStyle(article).scrollMarginTop).toBe('68px')
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectApprovedLook(canvasElement, 'comment-single-thread', {
      forcedStates: false,
      allowedPixels: 200,
    })
  },
})

/**
 * The linked comment is a top-level one: the notice, the tint, and its reply, with no comments
 * above.
 *
 * @summary a linked comment with no parents
 */
export const LinkedTopLevel = meta.story({
  name: 'Linked, top level',
  tags: HIDDEN,
  render: () => singleThread(TOP_LEVEL_LINKED),
  play: async ({ canvas, canvasElement }) => {
    await expectSingleThreadParts(
      canvas.getByRole('link', { name: 'View all comments' }),
      canvasElement,
      'tl1',
    )
    await expect(canvasElement.querySelectorAll('ul[aria-label] > li')).toHaveLength(1)
    const article = articleOf(canvasElement, 'tl1')
    const tint = await expectTint(
      article,
      partsOf(article).actions!.getBoundingClientRect().bottom + 4,
    )
    await expectNear(
      articleOf(canvasElement, 'tl2').getBoundingClientRect().top - tint.bottom,
      1,
      0.5,
    )
    await expect(getComputedStyle(articleOf(canvasElement, 'tl2'), '::before').content).toBe('none')
    await expectPartsOnTint(article)
    await expectNoOverflow(canvasElement)
  },
})

/**
 * The linked comment was deleted by its author and has replies: the tint covers the header and
 * the "Comment deleted by user" line, and the replies stay outside it.
 *
 * @summary a linked comment that was deleted, with replies
 */
export const LinkedDeleted = meta.story({
  name: 'Linked, deleted with replies',
  tags: HIDDEN,
  render: () => (
    <div style={{ display: 'grid', gap: 16 }}>
      <SingleThreadNotice href={ALL_COMMENTS} />
      <CommentThread label="Comments">
        <Comment
          {...base}
          author={null}
          authorHref={undefined}
          avatar={null}
          linked
          removal="deleted"
          replies={GONE_REPLIES}
        />
      </CommentThread>
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expectSingleThreadParts(
      canvas.getByRole('link', { name: 'View all comments' }),
      canvasElement,
      'k3x9a',
    )
    const article = articleOf(canvasElement, 'k3x9a')
    const gone = goneLineOf(article)
    const tint = await expectTint(article, gone.getBoundingClientRect().bottom + 4)
    await expectNear(
      articleOf(canvasElement, 'gr1').getBoundingClientRect().top - tint.bottom,
      1,
      0.5,
    )
    await expectGoneLine(article, 'Comment deleted by user')
    await expectCircleOnGoneLine(article)
    await expect(getComputedStyle(articleOf(canvasElement, 'gr1'), '::before').content).toBe('none')
    await expectNoOverflow(canvasElement)
  },
})

/** The single thread at 320px, or 360px where Share shows: the notice wraps and nothing overflows. */
export const SingleCommentThreadNarrow = meta.story({
  name: 'Single comment thread, narrow',
  tags: HIDDEN,
  render: () => singleThread(SINGLE_THREAD),
  decorators: [inNarrowestThread],
  play: async ({ canvas, canvasElement }) => {
    await expect(boxOf(canvasElement.querySelector('ul')!).width).toBe(isWide() ? 360 : 320)
    const link = canvas.getByRole('link', { name: 'View all comments' })
    const notice = link.closest('p')!.getBoundingClientRect()
    await expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(notice.right)
    await expect(link.getBoundingClientRect().left).toBeGreaterThanOrEqual(notice.left)
    await expect(notice.height).toBeGreaterThanOrEqual(56)
    await expectTapArea(link)
    await expectNoOverflow(canvasElement)
    const article = articleOf(canvasElement, 'sg3')
    await expectTint(article, partsOf(article).actions!.getBoundingClientRect().bottom + 4)
  },
})

/** The linked comment folded by default: the tint covers its header only, with no box left below. */
export const LinkedFolded = meta.story({
  name: 'Linked, folded',
  tags: HIDDEN,
  render: () =>
    singleThread([
      {
        ...TOP_LEVEL_LINKED[0]!,
        collapsed: true,
      },
    ]),
  play: async ({ canvasElement }) => {
    const article = articleOf(canvasElement, 'tl1')
    await expectFolded(article)
    await expectTint(article, headerOf(article).getBoundingClientRect().bottom)
    await expect(article.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      headerOf(article).getBoundingClientRect().bottom + 4.5,
    )
    const disc = partsOf(article).glyph.closest('span')!.parentElement!
    await expect(getComputedStyle(disc).backgroundImage).toContain('linear-gradient')
  },
})

/** The linked comment folds and opens by mouse and keyboard, and the tint follows what shows. */
export const LinkedFolding = meta.story({
  name: 'Linked, folding',
  tags: HIDDEN,
  render: () => singleThread(TOP_LEVEL_LINKED),
  play: withMoves(async ({ canvasElement }) => {
    const article = articleOf(canvasElement, 'tl1')
    async function expectOpenTint() {
      await expectOpen(article)
      await expectTint(article, partsOf(article).actions!.getBoundingClientRect().bottom + 4)
    }
    async function expectFoldedTint() {
      await expectFolded(article)
      await expectTint(article, headerOf(article).getBoundingClientRect().bottom)
    }
    await expectOpenTint()
    await interact(async () => {
      await realClick(partsOf(article).glyph)
      await expectFoldedTint()
      await realClick(partsOf(article).glyph)
      await expectOpenTint()
      await press('Enter', partsOf(article).summary)
      await expectFoldedTint()
      await press('Enter', partsOf(article).summary)
      await expectOpenTint()
      await press('Space', partsOf(article).summary)
      await expectFoldedTint()
      await press('Space', partsOf(article).summary)
      await expectOpenTint()
      await expect(article).toHaveAttribute('aria-current', 'true')
    })
  }),
})

const NO_ACTIONS = {
  more: undefined,
  reply: undefined,
  share: undefined,
  vote: undefined,
}

/** The linked comment has text but no vote, Reply, Share or "...": the box ends 4px under the text. */
export const LinkedNoActions = meta.story({
  name: 'Linked, no actions',
  tags: HIDDEN,
  render: () => (
    <div style={{ display: 'grid', gap: 16 }}>
      <SingleThreadNotice href={ALL_COMMENTS} />
      <CommentThread label="Comments">
        <Comment {...base} {...NO_ACTIONS} id="na1" linked />
        <Comment
          {...base}
          {...NO_ACTIONS}
          id="na2"
          linked
          replies={<Comment {...base} {...NO_ACTIONS} depth={1} id="na3" />}
        />
      </CommentThread>
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const id of ['na1', 'na2']) {
      const article = articleOf(canvasElement, id)
      await expect(article.querySelector('[role="group"]')).toBeNull()
      const body = article.querySelector<HTMLElement>(':scope > div, :scope > details > div')!
      await expectTint(article, body.getBoundingClientRect().bottom + 4)
    }
    const reply = articleOf(canvasElement, 'na3').getBoundingClientRect()
    const tint = tintOf(articleOf(canvasElement, 'na2'))
    await expectNear(reply.top - tint.bottom, 1, 0.5)
  },
})

/**
 * Reply opens the box on its own row under the buttons, level with them, so the fold circle
 * stays beside the votes.
 *
 * @summary a comment with its reply box open
 */
export const ReplyOpen = meta.story({
  name: 'Reply open',
  args: {
    ...base,
    replies: <Comment {...base} depth={1} id="k3x9b" more={undefined} />,
    reply: <ReplyToggle />,
    replyBox: <CommentBox action={noop} id="reply" label="Reply" placeholder="Write a reply…" />,
  },
  play: async ({ canvas }) => {
    const textbox = () => canvas.queryByRole('textbox', { name: 'Reply' })
    await expect(textbox()).toBeNull()
    const actions = canvas.getAllByRole('group', { name: 'Comment actions' })[0]!
    const height = boxOf(actions).height
    await userEvent.click(canvas.getByText('Reply', { selector: 'summary span' }))
    await expect(textbox()).toBeVisible()
    await expect(boxOf(actions).height).toBe(height)
    await expect(textbox()!.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      actions.getBoundingClientRect().bottom,
    )
  },
})

/**
 * Cancel closes the reply box and its Reply. By keyboard, focus goes back to Reply.
 *
 * @summary a reply box closed by Cancel
 */
export const ReplyCancel = meta.story({
  args: ReplyOpen.input.args,
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas }) => {
    const toggle = canvas.getByText('Reply', { selector: 'summary span' }).closest('summary')!
    const textbox = () => canvas.queryByRole('textbox', { name: 'Reply' })
    const cancel = () => canvas.getByRole('button', { name: 'Cancel' })
    for (const text of ['', 'Draft']) {
      await realClick(toggle)
      await realClick(textbox()!)
      if (text) await userEvent.type(textbox()!, text)
      await realClick(cancel())
      await waitFor(() => expect(textbox()).toBeNull())

      await realClick(toggle)
      await expect(textbox()).toHaveValue('')
      await realClick(textbox()!)
      cancel().focus()
      await pressKeys('{Enter}')
      if (!('__vitest_browser__' in globalThis)) await userEvent.click(cancel())
      else await waitFor(() => expect(toggle).toHaveFocus())
      await waitFor(() => expect(textbox()).toBeNull())
    }
  },
})
