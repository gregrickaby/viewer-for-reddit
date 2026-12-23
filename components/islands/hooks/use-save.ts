'use client'

import { useOptimistic, useState } from 'react'

import { setSaved } from '@/app/actions/things'
import { keep, saveSent, useKept } from '@/components/islands/kept'

import { useEnhancedForm } from './use-enhanced-form'

/**
 * Save and unsave, the same optimistic pattern as voting with a boolean. The form posts the
 * state to set in `saved`. Spread `formProps` on the form.
 */
export function useSave(fullname: string, saved: boolean) {
  const confirmed = useKept('saved', fullname) ?? saved
  const [view, setView] = useOptimistic(confirmed)
  const [sent] = useState(() => new WeakMap<FormData, (accepted: boolean) => void>())

  const { formProps } = useEnhancedForm(setSaved, {
    optimistic: (formData) => {
      sent.set(formData, saveSent())
      setView(formData.get('saved') === 'true')
    },
    success: (result) => (result.data.saved ? 'Saved' : 'Removed from saved'),
    settled: (result, formData) => {
      if (result.ok) keep('saved', fullname, result.data.saved)
      sent.get(formData)?.(result.ok)
    },
  })

  return { view, formProps }
}
