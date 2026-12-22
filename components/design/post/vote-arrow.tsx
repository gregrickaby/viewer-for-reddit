import { Icon } from '@/components/design/ui/icon'

import styles from './vote-arrow.module.css'

export type VoteState = 'none' | 'up' | 'down'

interface VoteArrowProps {
  /** Which way the arrow points. */
  direction: 'up' | 'down'
  /** Pill fill on a post, plain on a comment. */
  place: 'post' | 'comment'
  /** The reader's current vote. The arrow is pressed and filled when it matches `direction`. */
  vote: VoteState
  /** The accessible name, such as "Upvote post, score 1,204". */
  label: string
  /** Called when the arrow is pressed. */
  onClick?: () => void
  /** Turns the arrow off. */
  disabled?: boolean
}

/**
 * One arrow of a vote control: a 32px circle around a 16px icon. Hover or press lights only
 * this circle. It is a submit button named `target` with the value `1` (up) or `-1` (down), so
 * inside a `<form>` it votes without JavaScript.
 *
 * @summary a round up or down vote arrow that lights its own circle on hover
 */
export function VoteArrow({
  direction,
  disabled = false,
  label,
  onClick,
  place,
  vote,
}: VoteArrowProps) {
  const pressed = vote === direction
  const classes = [
    styles.arrow,
    styles[place],
    styles[direction],
    pressed ? styles.pressed : '',
    vote === 'none' ? '' : styles[vote === 'up' ? 'votedUp' : 'votedDown'],
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className={classes}
      disabled={disabled}
      name="target"
      onClick={onClick}
      type="submit"
      value={direction === 'up' ? '1' : '-1'}
    >
      <Icon name={pressed ? `${direction}vote-filled` : `${direction}vote`} size={16} />
    </button>
  )
}
