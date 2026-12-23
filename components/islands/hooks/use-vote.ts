'use client'

import { useOptimistic } from 'react'

import { vote } from '@/app/actions/things'
import { keep, useKept } from '@/components/islands/kept'
import type { Vote } from '@/lib/view-models'

import { useEnhancedForm } from './use-enhanced-form'

export interface VoteState {
  likes: Vote
  score: number
}

/** Pressing the active arrow clears the vote; the score moves by the difference. */
export function applyVote(state: VoteState, target: 1 | -1): VoteState {
  const likes: Vote = state.likes === target ? 0 : target
  return { likes, score: state.score - state.likes + likes }
}

function targetOf(formData: FormData): 1 | -1 {
  return formData.get('target') === '-1' ? -1 : 1
}

/**
 * The vote the page showed, moved at once when an arrow is pressed, confirmed when Reddit
 * accepts it and rolled back with a message when it doesn't. A vote confirmed since this page
 * was rendered moves this page's own score. Spread `formProps` on the form.
 */
export function useVote(fullname: string, initial: VoteState) {
  const kept = useKept('vote', fullname)
  const confirmed =
    kept === undefined ? initial : { likes: kept, score: initial.score - initial.likes + kept }
  const [view, setView] = useOptimistic(confirmed)

  const { formProps } = useEnhancedForm(vote, {
    optimistic: (formData) => setView(applyVote(view, targetOf(formData))),
    settled: (result) => {
      // Reddit's answer, not the pressed arrow: an earlier press may have failed.
      if (result.ok) keep('vote', fullname, result.data.likes)
    },
  })

  return { view, formProps }
}
