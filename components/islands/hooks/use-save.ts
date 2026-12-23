'use client'

import { useOptimistic } from 'react'

import { setSaved } from '@/app/actions/things'
import { keep, useKept } from '@/components/islands/kept'

import { useEnhancedForm } from './use-enhanced-form'

/**
 * Save and unsave, the same optimistic pattern as voting with a boolean. The form posts the
 * state to set in `saved`. Spread `formProps` on the form.
 */
export function useSave(fullname: string, saved: boolean) {
  const confirmed = useKept('saved', fullname) ?? saved
  const [view, setView] = useOptimistic(confirmed)

  const { formProps } = useEnhancedForm(setSaved, {
    optimistic: (formData) => setView(formData.get('saved') === 'true'),
    success: (result) => (result.data.saved ? 'Saved' : 'Removed from saved'),
    settled: (result) => {
      if (result.ok) keep('saved', fullname, result.data.saved)
    },
  })

  return { view, formProps }
}
