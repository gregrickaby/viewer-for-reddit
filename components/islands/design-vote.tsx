'use client'

import { VoteComment, VotePost, type VoteState } from '@/components/design/vote'
import { designCount } from '@/lib/design-format'
import type { Vote } from '@/lib/view-models'

import styles from './design-form.module.css'
import { useVote } from './use-vote'

export interface DesignVoteProps {
  fullname: string
  likes: Vote
  score: number
  hideScore: boolean
  /** Archived posts can't be voted on. */
  disabled?: boolean
  /** `comment` is the plain control on a comment; `post` (the default) is the pill. */
  place?: 'post' | 'comment'
}

const STATES: Record<Vote, VoteState> = { 1: 'up', 0: 'none', '-1': 'down' }

/**
 * The redesign's vote pill on today's vote action: the vote shows at once and rolls back with a
 * message when Reddit refuses it. Without JavaScript the arrows post the form.
 */
export function DesignVote({
  fullname,
  likes,
  score,
  hideScore,
  disabled,
  place = 'post',
}: DesignVoteProps) {
  const { view, formProps } = useVote({ likes, score })
  const Control = place === 'comment' ? VoteComment : VotePost

  return (
    <form {...formProps} className={styles.form}>
      <input name="id" type="hidden" value={fullname} />
      <input name="current" type="hidden" value={view.likes} />
      <Control
        count={hideScore ? '•' : designCount(view.score)}
        disabled={disabled}
        score={hideScore ? 'hidden' : view.score}
        vote={STATES[view.likes]}
      />
    </form>
  )
}
