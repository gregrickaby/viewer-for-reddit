import { useState } from 'react'
import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { VoteComment, type VoteState } from '@/components/design/post/vote'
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
  title: 'Molecules/Vote on a comment',
  component: VoteComment,
  args: { count: '1.2K', score: 1204, vote: 'none', onVote: fn() },
})

/**
 * A comment you haven't voted on. Both arrows and the count are gray, with no pill.
 *
 * @summary the vote control before a vote is cast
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
      'rgba(0, 0, 0, 0)',
    )
    await expect(getComputedStyle(up).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    // The arrow buttons are 32px high around 16px icons.
    await expect(boxOf(up).height).toBe(32)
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
 * Hover or press fills only the arrow's own 32px circle, not the whole control, as on
 * reddit.com. The other arrow and the count stay plain.
 *
 * @summary hover fills one arrow's circle
 */
export const ArrowHover = meta.story({
  name: 'Arrow hover',
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    const clear = 'rgba(0, 0, 0, 0)'
    if (!(await hoverWithMouse(up))) return
    await expect(getComputedStyle(up).backgroundColor).toBe(
      byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
    )
    await expect(getComputedStyle(up).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expect(getComputedStyle(down).backgroundColor).toBe(clear)
    await expect(getComputedStyle(group).backgroundColor).toBe(clear)
  },
})

/**
 * Your upvote fills only the up arrow, orange. The count stays gray, as on reddit.com.
 *
 * @summary the control after an upvote, with an orange arrow
 */
export const Upvoted = meta.story({
  tags: HIDDEN,
  args: { vote: 'up' },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('button', { name: /^Upvote/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(getComputedStyle(canvas.getByRole('button', { name: /^Upvote/ })).color).toBe(
      'rgb(255, 69, 0)',
    )
    // Pressing the active arrow again asks for no vote.
    await userEvent.click(canvas.getByRole('button', { name: /^Upvote/ }))
    await expect(args.onVote).toHaveBeenLastCalledWith('none')
  },
})

/**
 * Your downvote fills only the down arrow, purple.
 *
 * @summary the control after a downvote, with a purple arrow
 */
export const Downvoted = meta.story({
  tags: HIDDEN,
  args: { vote: 'down' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /^Downvote/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(getComputedStyle(canvas.getByRole('button', { name: /^Downvote/ })).color).toBe(
      'rgb(106, 92, 255)',
    )
  },
})

/**
 * Use it for a comment that is locked or archived. Both arrows fade and are off; the count
 * stays gray.
 *
 * @summary the control when voting is closed
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(up).toBeDisabled()
    await expect(down).toBeDisabled()
    // The arrows fade; the count keeps the quiet gray.
    const faded = byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)')
    await expect(getComputedStyle(up).color).toBe(faded)
    await expect(getComputedStyle(down).color).toBe(faded)
    await expect(getComputedStyle(canvas.getByText('1.2K')).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await userEvent.click(up)
    await userEvent.click(down)
    await expect(args.onVote).not.toHaveBeenCalled()
  },
})

/**
 * A locked or archived comment you voted on. The cast arrow keeps its filled icon in a faded
 * orange; the other arrow is the normal disabled color, and the count stays gray. The look follows
 * Reddit's stylesheet.
 *
 * @summary a disabled control after an upvote, with a faded orange arrow
 */
export const UpvotedDisabled = meta.story({
  name: 'Upvoted, disabled',
  tags: HIDDEN,
  args: { vote: 'up', disabled: true },
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(getComputedStyle(group).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(up).color).toBe(
      byTheme('rgba(174, 44, 0, 0.3)', 'rgba(255, 69, 0, 0.3)'),
    )
    await expect(getComputedStyle(down).color).toBe(
      byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'),
    )
    await expect(getComputedStyle(canvas.getByText('1.2K')).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
  },
})

/**
 * A locked or archived comment you downvoted. The cast arrow is a faded purple, from
 * Reddit's stylesheet.
 *
 * @summary a disabled control after a downvote, with a faded purple arrow
 */
export const DownvotedDisabled = meta.story({
  name: 'Downvoted, disabled',
  tags: HIDDEN,
  args: { vote: 'down', disabled: true },
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Vote' })
    const up = canvas.getByRole('button', { name: /^Upvote/ })
    const down = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(getComputedStyle(group).backgroundColor).toBe('rgba(0, 0, 0, 0)')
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
      <VoteComment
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
 * Not voted, upvoted and downvoted in the four states. The Disabled cells for a cast vote (faded arrows, cast one tinted) come from Reddit's stylesheet, not from a measured page.
 */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  // Only one arrow is pressed at a time, so Pressed forces the up arrow, as Focused does.
  parameters: {
    pseudo: {
      ...FORCED_STATES.pseudo,
      active: '[data-state="pressed"] :is(button, a):first-of-type',
    },
  },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'vote-comment-all-states')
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
        note="As on reddit.com: no pill. A cast vote colors its arrow; hover and press fill one arrow's circle."
        rows={rows.map(({ label, vote }) => ({
          label,
          cells: states.map((state) => (
            <VoteComment count="1.2K" disabled={state === 'Disabled'} key={state} vote={vote} />
          )),
        }))}
        title="Vote on a comment"
      />
    )
  },
})
