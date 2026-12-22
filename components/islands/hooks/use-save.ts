'use client'

import { useOptimistic } from 'react'

import { setSaved } from '@/app/actions/things'

import { useEnhancedForm } from './use-enhanced-form'
import { useKept } from './use-kept'

/**
 * Save and unsave, the same optimistic pattern as voting with a boolean. The form posts the
 * state to set in `saved`. Spread `formProps` on the form.
 */
export function useSave(saved: boolean) {
  const [confirmed, setConfirmed] = useKept('saved', saved, String(saved))
  const [view, setView] = useOptimistic(confirmed)

  const { formProps } = useEnhancedForm(setSaved, {
    optimistic: (formData) => setView(formData.get('saved') === 'true'),
    success: (result) => (result.data.saved ? 'Saved' : 'Removed from saved'),
    settled: (result) => {
      if (result.ok) setConfirmed(() => result.data.saved)
    },
  })

  return { view, formProps }
}
