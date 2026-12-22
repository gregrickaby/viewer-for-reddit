import { useState } from 'react'
import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { VotePost, type VoteState } from '@/components/design/post/vote'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
} from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Vote on a post',
  component: VotePost,
  args: { count: '1.2K', score: 1204, vote: 'none', onVote: fn() },
})

/**
 * A post nobody has voted on, or that you haven't voted on. The pill is gray.
 *
 * @summary the vote pill before a vote is cast
 */
export const NotVoted = meta.story({
  name: 'Not voted',
  tags: HIDDEN,
  play: async ({ args, canvas, userEvent }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(group).toHaveTextContent('1.2K')
    await expect(getComputedStyle(canvas.getByRole('group')).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    // reddit.com's vote pill is 32px high and its arrows are 16px.
    await expect(boxOf(canvas.getByRole('group')).height).toBe(32)
    for (const arrow of [up, down]) {
      await expect(boxOf(arrow.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
      await expectTapArea(arrow)
    }

    await userEvent.click(up)
    await expect(args.onVote).toHaveBeenCalledTimes(1)
    await expect(args.onVote).toHaveBeenLastCalledWith('up')
    await userEvent.click(down)
    await expect(args.onVote).toHaveBeenCalledTimes(2)
    await expect(args.onVote).toHaveBeenLastCalledWith('down')

    up.focus()
    await userEvent.keyboard('{Enter}')
    await expect(args.onVote).toHaveBeenCalledTimes(3)
    await userEvent.keyboard(' ')
    await expect(args.onVote).toHaveBeenCalledTimes(4)
    await expect(args.onVote).toHaveBeenLastCalledWith('up')
  },
})

/**
 * Hover or press lights only the arrow's own 32px circle, not the pill, the count or the other
 * arrow, as on reddit.com. The icon takes the arrow's color: orange for up, purple for down.
 *
 * @summary hover lights one arrow's circle on a post nobody has voted on
 */
export const ArrowHover = meta.story({
  name: 'Arrow hover',
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    const clear = 'rgba(0, 0, 0, 0)'
    const pill = byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)')
    const lit = byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)')
    if (!(await hoverWithMouse(up))) return
    await expect(getComputedStyle(up).backgroundColor).toBe(lit)
    await expect(getComputedStyle(up).color).toBe('rgb(255, 69, 0)')
    await expect(getComputedStyle(down).backgroundColor).toBe(clear)
    await expect(getComputedStyle(group).backgroundColor).toBe(pill)
    await hoverWithMouse(down)
    await expect(getComputedStyle(down).backgroundColor).toBe(lit)
    await expect(getComputedStyle(down).color).toBe('rgb(106, 92, 255)')
    await expect(getComputedStyle(up).backgroundColor).toBe(clear)
    await expect(getComputedStyle(group).backgroundColor).toBe(pill)
  },
})

/**
 * Your upvote fills the whole pill orange, as on reddit.com. The up arrow is filled and
 * pressed.
 *
 * @summary the pill after an upvote, filled orange
 */
export const Upvoted = meta.story({
  tags: HIDDEN,
  args: { vote: 'up' },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('button', { name: /^Upvote/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(getComputedStyle(canvas.getByRole('group')).backgroundColor).toBe(
      'rgb(217, 57, 0)',
    )
    // Hover lights only the hovered circle, darker than the pill, in the color of the vote.
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    const group = canvas.getByRole('group', { name: 'Vote' })
    if (await hoverWithMouse(down)) {
      await expect(getComputedStyle(down).backgroundColor).toBe('rgb(174, 44, 0)')
      await expect(getComputedStyle(down).color).toBe('rgb(255, 255, 255)')
      await expect(getComputedStyle(up).backgroundColor).toBe('rgba(0, 0, 0, 0)')
      await expect(getComputedStyle(group).backgroundColor).toBe('rgb(217, 57, 0)')
    }
    // Pressing the active arrow again asks for no vote.
    await userEvent.click(up)
    await expect(args.onVote).toHaveBeenLastCalledWith('none')
  },
})

/**
 * Your downvote fills the whole pill purple, as on reddit.com.
 *
 * @summary the pill after a downvote, filled purple
 */
export const Downvoted = meta.story({
  tags: HIDDEN,
  args: { vote: 'down' },
  play: async ({ canvas }) => {
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    await expect(canvas.getByRole('button', { name: /^Downvote/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(getComputedStyle(canvas.getByRole('group')).backgroundColor).toBe(
      'rgb(106, 92, 255)',
    )
    // Either arrow lights in the color of the vote, and the icon stays white.
    if (await hoverWithMouse(up)) {
      await expect(getComputedStyle(up).backgroundColor).toBe('rgb(82, 61, 255)')
      await expect(getComputedStyle(up).color).toBe('rgb(255, 255, 255)')
      await expect(getComputedStyle(canvas.getByRole('group')).backgroundColor).toBe(
        'rgb(106, 92, 255)',
      )
    }
  },
})

/**
 * Use it for an archived post. Both arrows are off.
 *
 * @summary the pill when voting is closed
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(up).toBeDisabled()
    await expect(down).toBeDisabled()
    await userEvent.click(up)
    await userEvent.click(down)
    await expect(args.onVote).not.toHaveBeenCalled()
  },
})

/**
 * An archived post you voted on. The vote fill goes with the open pill, so the pill is the gray
 * disabled one and the cast arrow keeps its filled icon in a faded orange. The look follows
 * Reddit's stylesheet, where only an enabled pill takes the vote fill.
 *
 * @summary a disabled pill after an upvote, with a faded orange arrow
 */
export const UpvotedDisabled = meta.story({
  name: 'Upvoted, disabled',
  tags: HIDDEN,
  args: { vote: 'up', disabled: true },
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(getComputedStyle(group).backgroundColor).toBe(
      byTheme('rgba(0, 0, 0, 0.047)', 'rgba(255, 255, 255, 0.047)'),
    )
    await expect(getComputedStyle(up).color).toBe(
      byTheme('rgba(174, 44, 0, 0.3)', 'rgba(255, 69, 0, 0.3)'),
    )
    await expect(getComputedStyle(down).color).toBe(
      byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'),
    )
    await expect(getComputedStyle(canvas.getByText('1.2K')).color).toBe(
      byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'),
    )
  },
})

/**
 * An archived post you downvoted. The pill is the gray disabled one and the cast arrow is a
 * faded purple, from Reddit's stylesheet.
 *
 * @summary a disabled pill after a downvote, with a faded purple arrow
 */
export const DownvotedDisabled = meta.story({
  name: 'Downvoted, disabled',
  tags: HIDDEN,
  args: { vote: 'down', disabled: true },
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(getComputedStyle(group).backgroundColor).toBe(
      byTheme('rgba(0, 0, 0, 0.047)', 'rgba(255, 255, 255, 0.047)'),
    )
    await expect(getComputedStyle(down).color).toBe(
      byTheme('rgba(82, 61, 255, 0.3)', 'rgba(149, 128, 255, 0.3)'),
    )
    await expect(getComputedStyle(up).color).toBe(
      byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'),
    )
  },
})

/**
 * The component holds no state, so the parent keeps the vote and passes it back in from
 * `onVote`. Pressing the active arrow again clears the vote. The two arrows are separate
 * buttons: Tab moves from up to down.
 *
 * @summary a parent that keeps the vote in state and passes it back in
 */
export const Controlled = meta.story({
  tags: HIDDEN,
  render: function Render(args) {
    const [vote, setVote] = useState<VoteState>(args.vote)
    return (
      <VotePost
        {...args}
        onVote={(next) => {
          args.onVote?.(next)
          setVote(next)
        }}
        vote={vote}
      />
    )
  },
  play: async ({ args, canvas, userEvent }) => {
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })

    await userEvent.tab()
    await expect(up).toHaveFocus()
    await userEvent.tab()
    await expect(down).toHaveFocus()

    await userEvent.click(up)
    await expect(args.onVote).toHaveBeenLastCalledWith('up')
    await expect(up).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(down)
    await expect(args.onVote).toHaveBeenLastCalledWith('down')
    await expect(up).toHaveAttribute('aria-pressed', 'false')
    await expect(down).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(down)
    await expect(args.onVote).toHaveBeenLastCalledWith('none')
    await expect(down).toHaveAttribute('aria-pressed', 'false')
  },
})

/**
 * Not voted, upvoted and downvoted in the four states. The Disabled cells for a cast vote (gray pill, faded cast arrow) come from Reddit's stylesheet, not from a measured page.
 */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  // Only one arrow is pressed at a time: the up arrow, or the down arrow on a downvoted post.
  parameters: {
    pseudo: {
      ...FORCED_STATES.pseudo,
      active: [
        '[data-state="pressed"] [data-vote="none"] button:first-of-type',
        '[data-state="pressed"] [data-vote="up"] button:first-of-type',
        '[data-state="pressed"] [data-vote="down"] button:last-of-type',
      ].join(', '),
    },
  },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'vote-post-all-states')
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused', 'Disabled']
    const rows: { label: string; vote: VoteState }[] = [
      { label: 'Not voted', vote: 'none' },
      { label: 'Upvoted', vote: 'up' },
      { label: 'Downvoted', vote: 'down' },
    ]
    return (
      <StateTable
        columns={states}
        note="As on reddit.com: your vote fills the whole pill; hover and press light only one arrow's circle."
        rows={rows.map(({ label, vote }) => ({
          label,
          cells: states.map((state) => (
            <span data-vote={vote} key={state} style={{ display: 'contents' }}>
              <VotePost count="1.2K" disabled={state === 'Disabled'} vote={vote} />
            </span>
          )),
        }))}
        title="Vote on a post"
      />
    )
  },
})
