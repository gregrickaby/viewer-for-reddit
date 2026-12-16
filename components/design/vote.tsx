import { Icon } from '@/components/design/icon'

import styles from './vote.module.css'

export type VoteState = 'none' | 'up' | 'down'

interface VoteProps {
  /** The reader's current vote. */
  vote: VoteState
  /** The score as it reads on screen, such as `1.2K`. */
  count: string
  /**
   * The exact score, said by screen readers on each arrow: "Upvote post, score 1,204". Pass
   * `'hidden'` when the community hides scores.
   */
  score?: number | 'hidden'
  /** Called with the vote the click asks for: pressing the active arrow again gives `none`. */
  onVote?: (next: VoteState) => void
  /** Turns both arrows off. Posts close to votes when archived, comments when locked or archived. */
  disabled?: boolean
}

function Vote({
  count,
  disabled = false,
  onVote,
  place,
  score,
  vote,
}: VoteProps & { place: 'post' | 'comment' }) {
  const about =
    score === undefined
      ? place
      : `${place}, score ${score === 'hidden' ? score : score.toLocaleString('en')}`
  const classes = [
    styles.vote,
    styles[place],
    vote === 'none' ? '' : styles[vote],
    disabled ? styles.disabled : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div
      aria-label="Vote"
      className={classes}
      data-long={count.length > 4 || undefined}
      role="group"
    >
      <button
        aria-label={`Upvote ${about}`}
        aria-pressed={vote === 'up'}
        className={`${styles.arrow} ${styles.upArrow}`}
        disabled={disabled}
        name="target"
        onClick={onVote && (() => onVote(vote === 'up' ? 'none' : 'up'))}
        type="submit"
        value="1"
      >
        <Icon name={vote === 'up' ? 'upvote-filled' : 'upvote'} size={16} />
      </button>
      <span aria-live="polite" className={styles.count}>
        {count}
      </span>
      <button
        aria-label={`Downvote ${about}`}
        aria-pressed={vote === 'down'}
        className={`${styles.arrow} ${styles.downArrow}`}
        disabled={disabled}
        name="target"
        onClick={onVote && (() => onVote(vote === 'down' ? 'none' : 'down'))}
        type="submit"
        value="-1"
      >
        <Icon name={vote === 'down' ? 'downvote-filled' : 'downvote'} size={16} />
      </button>
    </div>
  )
}

/**
 * The vote pill on a post. A cast vote fills the whole pill, as on reddit.com. It holds no
 * state: pass the vote in and update it from `onVote`. The arrows are submit buttons named
 * `target` with the values `1` and `-1`, so inside a `<form>` they vote without JavaScript.
 *
 * @summary a gray vote pill on a post that fills orange or purple when voted
 */
export function VotePost(props: VoteProps) {
  return <Vote {...props} place="post" />
}

/**
 * The vote control on a comment. It has no pill, and only the cast arrow changes color. It
 * holds no state: pass the vote in and update it from `onVote`. The arrows are submit buttons
 * named `target` with the values `1` and `-1`, so inside a `<form>` they vote without JavaScript.
 *
 * @summary a plain vote control on a comment where only the cast arrow is colored
 */
export function VoteComment(props: VoteProps) {
  return <Vote {...props} place="comment" />
}
