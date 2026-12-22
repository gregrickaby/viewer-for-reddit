'use client'

import { useOptimistic, useState } from 'react'

import { setBlurNsfw } from '@/app/actions/settings'
import { Switch } from '@/components/design/ui/switch'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'

/**
 * The blur setting as a design `Switch` in its own form. The switch flips at once; the action
 * sets the cookie and re-renders the page with or without the reveal wrappers. A failed save
 * shows its message as a toast and the switch goes back. Without JavaScript the button posts
 * its own `name` and `value`.
 */
export function SettingSwitch({
  checked,
  label,
  description,
}: {
  checked: boolean
  label: string
  description?: string
}) {
  const [confirmed, setConfirmed] = useState(checked)
  // The other copy of this switch, or another page, changed it: show what the server says now.
  const [seen, setSeen] = useState(checked)
  if (seen !== checked) {
    setSeen(checked)
    setConfirmed(checked)
  }
  const [view, setView] = useOptimistic(confirmed)

  const { formProps } = useEnhancedForm(setBlurNsfw, {
    optimistic: (formData) => setView(formData.get('blur') === 'on'),
    settled: (result) => {
      if (result.ok) setConfirmed(result.data.blur)
    },
  })

  return (
    <form {...formProps}>
      <Switch
        description={description}
        label={label}
        name="blur"
        on={view}
        value={view ? 'off' : 'on'}
      />
    </form>
  )
}
