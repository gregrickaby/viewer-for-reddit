import type { CSSProperties } from 'react'
import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { VoteArrow, type VoteState } from '@/components/design/post/vote-arrow'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
} from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'

const clear = 'rgba(0, 0, 0, 0)'

/** The pill a post's arrow sits on, so the story shows what the arrow sits on in the app. */
function pillStyle(place: 'post' | 'comment', vote: VoteState, disabled = false): CSSProperties {
  if (place === 'comment') return { color: 'var(--text-2)' }
  if (disabled) return { background: 'var(--fill-disabled)', color: 'var(--text-disabled)' }
  if (vote === 'up') return { background: 'var(--upvote-fill)', color: 'var(--text-on-dark)' }
  if (vote === 'down') return { background: 'var(--downvote-fill)', color: 'var(--text-on-dark)' }
  return { background: 'var(--action-fill)', color: 'var(--action-contrast)' }
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Atoms/Vote arrow',
  component: VoteArrow,
  args: {
    direction: 'up',
    label: 'Upvote post, score 1,204',
    onClick: fn(),
    place: 'post',
    vote: 'none',
  },
  decorators: [
    (Story, { args }) => (
      <span
        style={{
          ...pillStyle(args.place, args.vote, args.disabled),
          display: 'inline-flex',
          borderRadius: 16,
        }}
      >
        <Story />
      </span>
    ),
  ],
})

/**
 * The up arrow on a post, not voted. Hover or press lights only its 32px circle and turns the
 * icon orange.
 *
 * @summary an up arrow on a post before a vote
 */
export const Up = meta.story({
  tags: HIDDEN,
  play: async ({ args, canvas, userEvent }) => {
    const arrow = canvas.getByRole('button', { name: /^Upvote/ })
    // reddit.com's arrow is a 32px circle around a 16px icon.
    await expect(boxOf(arrow)).toEqual({ width: 32, height: 32 })
    await expect(boxOf(arrow.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expectTapArea(arrow)
    await expect(arrow).toHaveAttribute('aria-pressed', 'false')
    await expect(arrow).toHaveAttribute('name', 'target')
    await expect(arrow).toHaveAttribute('value', '1')

    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).backgroundColor).toBe(
        byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
      )
      await expect(getComputedStyle(arrow).color).toBe('rgb(255, 69, 0)')
    }

    await userEvent.click(arrow)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
    arrow.focus()
    await userEvent.keyboard('{Enter}')
    await expect(args.onClick).toHaveBeenCalledTimes(2)
    await userEvent.keyboard(' ')
    await expect(args.onClick).toHaveBeenCalledTimes(3)
  },
})

/**
 * The down arrow on a post, not voted. Hover or press lights its circle and turns the icon
 * purple.
 *
 * @summary a down arrow on a post before a vote
 */
export const Down = meta.story({
  tags: HIDDEN,
  args: { direction: 'down', label: 'Downvote post, score 1,204' },
  play: async ({ canvas }) => {
    const arrow = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(arrow).toHaveAttribute('value', '-1')
    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).backgroundColor).toBe(
        byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
      )
      await expect(getComputedStyle(arrow).color).toBe('rgb(106, 92, 255)')
    }
  },
})

/**
 * An arrow on a post you upvoted. The pill is orange and the icon is filled and white. Hover
 * lights the circle a darker orange and keeps the icon white.
 *
 * @summary a pressed up arrow on an orange post pill
 */
export const Voted = meta.story({
  tags: HIDDEN,
  args: { vote: 'up' },
  play: async ({ canvas }) => {
    const arrow = canvas.getByRole('button', { name: /^Upvote/ })
    await expect(arrow).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(arrow).color).toBe('rgb(255, 255, 255)')
    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).backgroundColor).toBe('rgb(174, 44, 0)')
      await expect(getComputedStyle(arrow).color).toBe('rgb(255, 255, 255)')
    }
  },
})

/**
 * The other arrow while you have upvoted. It isn't pressed, but its hover takes the color of
 * your vote, so the circle is the darker orange.
 *
 * @summary the unpressed down arrow on an orange post pill
 */
export const OtherArrowWhenVoted = meta.story({
  name: 'Other arrow when voted',
  tags: HIDDEN,
  args: { direction: 'down', label: 'Downvote post, score 1,204', vote: 'up' },
  play: async ({ canvas }) => {
    const arrow = canvas.getByRole('button', { name: /^Downvote/ })
    await expect(arrow).toHaveAttribute('aria-pressed', 'false')
    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).backgroundColor).toBe('rgb(174, 44, 0)')
      await expect(getComputedStyle(arrow).color).toBe('rgb(255, 255, 255)')
    }
  },
})

/**
 * An arrow on a comment. There is no pill: only the arrow's circle lights on hover, and the
 * icon keeps its own color, gray or the color of the cast vote.
 *
 * @summary an arrow on a comment
 */
export const OnComment = meta.story({
  name: 'On a comment',
  tags: HIDDEN,
  args: { place: 'comment' },
  play: async ({ canvas }) => {
    const arrow = canvas.getByRole('button', { name: /^Upvote/ })
    const gray = byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)')
    await expect(getComputedStyle(arrow).color).toBe(gray)
    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).backgroundColor).toBe(
        byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
      )
      await expect(getComputedStyle(arrow).color).toBe(gray)
    }
  },
})

/**
 * A comment arrow you voted with: the icon is filled in the vote's color, and hover keeps it.
 *
 * @summary a pressed up arrow on a comment
 */
export const VotedOnComment = meta.story({
  name: 'Voted, on a comment',
  tags: HIDDEN,
  args: { place: 'comment', vote: 'up' },
  play: async ({ canvas }) => {
    const arrow = canvas.getByRole('button', { name: /^Upvote/ })
    await expect(arrow).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(arrow).color).toBe('rgb(255, 69, 0)')
    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).color).toBe('rgb(255, 69, 0)')
      await expect(getComputedStyle(arrow).backgroundColor).toBe(
        byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
      )
    }
  },
})

/**
 * An arrow that can't be used: voting is closed. It never lights up.
 *
 * @summary an arrow that can't be used
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const arrow = canvas.getByRole('button', { name: /^Upvote/ })
    await expect(arrow).toBeDisabled()
    if (await hoverWithMouse(arrow)) {
      await expect(getComputedStyle(arrow).backgroundColor).toBe(clear)
    }
    await userEvent.click(arrow)
    await expect(args.onClick).not.toHaveBeenCalled()
  },
})

/** Up and down on a post and a comment, not voted and voted, in the four states. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'vote-arrow-all-states')
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused', 'Disabled']
    const rows: {
      label: string
      place: 'post' | 'comment'
      direction: 'up' | 'down'
      vote: VoteState
    }[] = [
      { label: 'Post, up', place: 'post', direction: 'up', vote: 'none' },
      { label: 'Post, down', place: 'post', direction: 'down', vote: 'none' },
      { label: 'Post, upvoted', place: 'post', direction: 'up', vote: 'up' },
      { label: 'Post, downvoted', place: 'post', direction: 'down', vote: 'down' },
      { label: 'Comment, up', place: 'comment', direction: 'up', vote: 'none' },
      { label: 'Comment, upvoted', place: 'comment', direction: 'up', vote: 'up' },
      { label: 'Comment, downvoted', place: 'comment', direction: 'down', vote: 'down' },
    ]
    return (
      <StateTable
        columns={states}
        note="Pressed looks like hover: only the arrow's circle lights. On a post the icon takes the vote color, or on a cast vote the circle takes the darker fill and the icon stays white."
        rows={rows.map(({ direction, label, place, vote }) => ({
          label,
          cells: states.map((state) => (
            <span
              key={state}
              style={{
                ...pillStyle(place, vote, state === 'Disabled'),
                display: 'inline-flex',
                borderRadius: 16,
              }}
            >
              <VoteArrow
                direction={direction}
                disabled={state === 'Disabled'}
                label={`${direction === 'up' ? 'Upvote' : 'Downvote'} ${place}`}
                place={place}
                vote={vote}
              />
            </span>
          )),
        }))}
        title="Vote arrow"
      />
    )
  },
})
