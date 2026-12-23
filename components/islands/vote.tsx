'use client'

import { VoteComment, VotePost, type VoteState } from '@/components/design/post/vote'
import { useVote } from '@/components/islands/hooks/use-vote'
import { compactNumber } from '@/lib/format'
import type { Vote as VoteDirection } from '@/lib/view-models'

import styles from './form.module.css'

interface VoteProps {
  fullname: string
  likes: VoteDirection
  score: number
  hideScore: boolean
  /** Archived posts can't be voted on. */
  disabled?: boolean
  /** `comment` is the plain control on a comment; `post` (the default) is the pill. */
  place?: 'post' | 'comment'
}

const STATES: Record<VoteDirection, VoteState> = { 1: 'up', 0: 'none', '-1': 'down' }

/**
 * The vote pill: the vote shows at once and rolls back with a
 * message when Reddit refuses it. Without JavaScript the arrows post the form.
 */
export function Vote({ fullname, likes, score, hideScore, disabled, place = 'post' }: VoteProps) {
  const { view, formProps } = useVote(fullname, { likes, score })
  const Control = place === 'comment' ? VoteComment : VotePost

  return (
    <form {...formProps} className={styles.form}>
      <input name="id" type="hidden" value={fullname} />
      <input name="current" type="hidden" value={view.likes} />
      <Control
        count={hideScore ? '•' : compactNumber(view.score)}
        disabled={disabled}
        score={hideScore ? 'hidden' : view.score}
        vote={STATES[view.likes]}
      />
    </form>
  )
}
